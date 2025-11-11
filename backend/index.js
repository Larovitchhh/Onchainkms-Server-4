import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import cors from "cors";
import axios from "axios";
import dotenv from "dotenv";
import cron from "node-cron";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Config Strava
const STRAVA_CLIENT_ID = process.env.STRAVA_CLIENT_ID;
const STRAVA_CLIENT_SECRET = process.env.STRAVA_CLIENT_SECRET;
let STRAVA_ACCESS_TOKEN = process.env.STRAVA_ACCESS_TOKEN;
const STRAVA_REFRESH_TOKEN = process.env.STRAVA_REFRESH_TOKEN;
const STRAVA_CLUB_ID = process.env.STRAVA_CLUB_ID;

// Path de cache local
const DATA_PATH = path.join(__dirname, "data", "ranking.json");

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// 🔄 Refrescar access token si expira
async function refreshAccessToken() {
  try {
    const res = await axios.post("https://www.strava.com/oauth/token", {
      client_id: STRAVA_CLIENT_ID,
      client_secret: STRAVA_CLIENT_SECRET,
      grant_type: "refresh_token",
      refresh_token: STRAVA_REFRESH_TOKEN,
    });

    STRAVA_ACCESS_TOKEN = res.data.access_token;
    console.log("✅ Nuevo access token Strava generado correctamente");

    // Guardar en .env para persistirlo
    const envPath = path.join(__dirname, ".env");
    let envContent = fs.readFileSync(envPath, "utf8");
    envContent = envContent.replace(
      /STRAVA_ACCESS_TOKEN=.*/,
      `STRAVA_ACCESS_TOKEN=${STRAVA_ACCESS_TOKEN}`
    );
    fs.writeFileSync(envPath, envContent);
  } catch (err) {
    console.error("❌ Error al refrescar token de Strava:", err.response?.data || err.message);
  }
}

// 📊 Obtener ranking en vivo desde Strava
async function fetchStravaRanking() {
  console.log("⏳ Actualizando ranking desde Strava...");

  try {
    if (!STRAVA_ACCESS_TOKEN) {
      await refreshAccessToken();
    }

    const response = await axios.get(
      `https://www.strava.com/api/v3/clubs/${STRAVA_CLUB_ID}/activities?per_page=200`,
      {
        headers: { Authorization: `Bearer ${STRAVA_ACCESS_TOKEN}` },
      }
    );

    const activities = response.data;

    const rankingMap = {};

for (const act of activities) {
  const athleteName = act.athlete?.firstname || "Desconocido";
  const distanceKm = (act.distance || 0) / 1000;

  // 🧮 Determinar multiplicador XP
  let multiplier = 1;
  const type = (act.type || "").toLowerCase();

  if (["run", "walk", "hike"].includes(type)) multiplier = 5;
  else if (type === "mountainbikeride") multiplier = 2;
  else if (type === "ride") multiplier = 1;
  else if (type === "swim") multiplier = 10;

  const xp = distanceKm * multiplier;

  if (!rankingMap[athleteName]) {
    rankingMap[athleteName] = { distance_km: 0, xp: 0 };
  }

  rankingMap[athleteName].distance_km += distanceKm;
  rankingMap[athleteName].xp += xp;
}

const ranking = Object.entries(rankingMap)
  .map(([athlete, { distance_km, xp }]) => ({ athlete, distance_km, xp }))
  .sort((a, b) => b.xp - a.xp);

    const data = { updated_at: new Date().toISOString(), ranking };
    fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2));
    console.log(`✅ Ranking actualizado y guardado (${ranking.length} atletas)`);

    return data;
  } catch (err) {
    console.error("❌ Error obteniendo datos de Strava:", err.response?.data || err.message);
    return null;
  }
}

// 🔁 Cron job — cada 30 minutos
cron.schedule("*/30 * * * *", () => {
  fetchStravaRanking();
});

// 📡 Endpoint /api/ranking
app.get("/api/ranking", async (req, res) => {
  try {
    if (fs.existsSync(DATA_PATH)) {
      const cache = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
      const lastUpdate = new Date(cache.updated_at);
      const ageMinutes = (Date.now() - lastUpdate.getTime()) / 60000;

      // Si el cache tiene menos de 30 min, usamos ese
      if (ageMinutes < 30 && cache.ranking?.length) {
        return res.json(cache);
      }
    }

    // Si no hay cache o es viejo, refrescamos
    const fresh = await fetchStravaRanking();
    if (fresh) return res.json(fresh);
    res.status(500).json({ error: "No se pudo actualizar el ranking" });
  } catch (err) {
    console.error("❌ Error en /api/ranking:", err.message);
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

// 🧠 Endpoint /status
app.get("/status", (req, res) => {
  res.json({ status: "ok", updated: fs.existsSync(DATA_PATH) ? fs.statSync(DATA_PATH).mtime : null });
});

// SPA
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// 🚀 Iniciar servidor
app.listen(PORT, "0.0.0.0", () => {
  console.log(`✅ Servidor OnchainKMS corriendo en puerto ${PORT}`);
  fetchStravaRanking(); // cargar ranking al arrancar
});
