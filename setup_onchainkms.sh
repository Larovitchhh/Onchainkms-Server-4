#!/bin/bash

# ==============================
# Miniapp OnChainKms Auto-Setup
# ==============================

# Variables
BACKEND_DIR=/root/onchainkms/backend
FRONTEND_DIR=/root/onchainkms/frontend
BUILD_DIR=/var/www/onchainkms

echo "💻 Creando backend..."
mkdir -p $BACKEND_DIR
cat > $BACKEND_DIR/server.js << 'EOF'
require('dotenv').config();
const express = require('express');
const axios = require('axios');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

let STRAVA_ACCESS_TOKEN = process.env.STRAVA_ACCESS_TOKEN;
const STRAVA_CLIENT_ID = process.env.STRAVA_CLIENT_ID;
const STRAVA_CLIENT_SECRET = process.env.STRAVA_CLIENT_SECRET;
const STRAVA_REFRESH_TOKEN = process.env.STRAVA_REFRESH_TOKEN;
const STRAVA_CLUB_ID = process.env.STRAVA_CLUB_ID;

async function refreshToken() {
    try {
        const response = await axios.post('https://www.strava.com/oauth/token', null, {
            params: {
                client_id: STRAVA_CLIENT_ID,
                client_secret: STRAVA_CLIENT_SECRET,
                grant_type: 'refresh_token',
                refresh_token: STRAVA_REFRESH_TOKEN
            }
        });
        STRAVA_ACCESS_TOKEN = response.data.access_token;
        console.log('Strava token refreshed');
    } catch (err) {
        console.error('Error refreshing Strava token', err.response?.data || err.message);
    }
}

// refrescar token cada 55 minutos
setInterval(refreshToken, 55 * 60 * 1000);
app.use('/ranking', async (req, res, next) => {
    await refreshToken();
    next();
});

app.get('/ranking', async (req, res) => {
    try {
        const response = await axios.get(`https://www.strava.com/api/v3/clubs/${STRAVA_CLUB_ID}/activities`, {
            headers: { Authorization: `Bearer ${STRAVA_ACCESS_TOKEN}` }
        });
        const activities = response.data;
        const ranking = {};
        activities.forEach(a => {
            if(!ranking[a.athlete.username]) ranking[a.athlete.username] = 0;
            ranking[a.athlete.username] += a.distance / 1000;
        });
        res.json(ranking);
    } catch (err) {
        console.error(err.response?.data || err.message);
        res.status(500).json({ error: 'Error fetching Strava data' });
    }
});

app.listen(process.env.PORT || 3000, () => console.log(`Server running on port ${process.env.PORT || 3000}`));
EOF

echo "🔑 Creando .env..."
cat > $BACKEND_DIR/.env << EOF
STRAVA_CLIENT_ID=182742
STRAVA_CLIENT_SECRET=c8625a40a4186c1030872d5585bd6ab16c765954
STRAVA_REFRESH_TOKEN=29800fa3e04f8f0ab0e9b6dbd495ac392102d5d0
STRAVA_ACCESS_TOKEN=0c8cac9e3d076d1771813d470665d70e0abf0cac
STRAVA_CLUB_ID=1814151
PORT=3000
EOF

echo "📦 Instalando dependencias backend..."
cd $BACKEND_DIR
npm init -y
npm install express axios cors dotenv

echo "🚀 Arrancando backend con PM2..."
pm2 start server.js --name onchainkms-backend
pm2 save

echo "🖼 Moviendo build de React..."
mkdir -p $BUILD_DIR
rm -rf $BUILD_DIR/*
cp -r $FRONTEND_DIR/build/* $BUILD_DIR/
chown -R www-data:www-data $BUILD_DIR
chmod -R 755 $BUILD_DIR

echo "🔧 Verificando Nginx..."
nginx -t
systemctl restart nginx

echo "✅ Setup completado."
echo "🔗 Backend: http://localhost:3000/ranking"
echo "🔗 Web: http://onchainkms.baseminiapps.com"
