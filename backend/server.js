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
        console.log('✅ Strava token refreshed');
    } catch (err) {
        console.error('❌ Error refreshing Strava token', err.response?.data || err.message);
    }
}

// refrescar token cada 55 minutos
setInterval(refreshToken, 55 * 60 * 1000);

// Endpoint de estado para monitoreo
app.get('/status', (req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString()
    });
});

// Proxy seguro a /api/ranking
app.get('/ranking', async (req, res) => {
    try {
        const response = await axios.get(`https://www.strava.com/api/v3/clubs/${STRAVA_CLUB_ID}/activities`, {
            headers: { Authorization: `Bearer ${STRAVA_ACCESS_TOKEN}` }
        });
        const activities = response.data;
        const ranking = {};
        activities.forEach(a => {
            const user = a.athlete.username || `${a.athlete.firstname || ''} ${a.athlete.lastname || ''}`.trim();
            if(!ranking[user]) ranking[user] = 0;
            ranking[user] += a.distance / 1000;
        });
        res.json(ranking);
    } catch (err) {
        console.error('❌ Error fetching Strava data', err.response?.data || err.message);
        res.status(500).json({ error: 'Error fetching Strava data' });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
