const express = require('express');
const bodyParser = require('body-parser');
const webpush = require('web-push');
const cron = require('node-cron');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const { Low, JSONFile } = require('lowdb');

const app = express();
app.use(cors());
app.use(bodyParser.json());

// DB (lowdb)
const dbFile = path.join(__dirname, 'db.json');
const adapter = new JSONFile(dbFile);
const db = new Low(adapter);

async function initDb() {
  await db.read();
  db.data = db.data || { subscriptions: [] };
  await db.write();
}
initDb();

// VAPID keys - reemplaza con tus claves generadas
const vapidPath = path.join(__dirname, 'vapidKeys.json');
const vapid = JSON.parse(fs.readFileSync(vapidPath, 'utf8'));
webpush.setVapidDetails(vapid.contact, vapid.publicKey, vapid.privateKey);

// Mensajes
const messages = JSON.parse(fs.readFileSync(path.join(__dirname, 'messages.json'), 'utf8'));

// --- Función para obtener mensaje según día del año ---
function getMessageForDay(dayOfYear) {
  const index = dayOfYear % messages.length;
  return { index: index + 1, text: messages[index] }; // +1 para que empiece en 1
}

// --- Endpoints ---
app.get('/', (req, res) => res.send('Backend de mensajes activo'));

/**
 * Devuelve mensaje diario para frontend, incluyendo la fecha en hora de Argentina.
 */
app.get('/mensajes', (req, res) => {
  const now = new Date();
  
  // Cálculo del día del año (para el índice del mensaje)
  const startOfYear = new Date(now.getFullYear(), 0, 0);
  const diff = now - startOfYear;
  const oneDay = 1000 * 60 * 60 * 24;
  const dayOfYear = Math.floor(diff / oneDay);

  const message = getMessageForDay(dayOfYear);
  
  // Formateo de la fecha en hora de Argentina (Buenos Aires)
  const options = { 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric', 
      timeZone: 'America/Argentina/Buenos_Aires'
  };
  const dateString = now.toLocaleDateString('es-ES', options); 

  res.json({ 
      index: message.index, 
      mensaje: message.text, 
      fecha: dateString
  });
});

// VAPID public key
app.get('/vapid-public', (req, res) => {
  res.json({ publicKey: vapid.publicKey });
});

// Subscribe / unsubscribe
app.post('/subscribe', async (req, res) => {
  const sub = req.body;
  if (!sub || !sub.endpoint) return res.status(400).json({ error: 'invalid subscription' });
  await db.read();
  db.data = db.data || { subscriptions: [] };
  const exists = db.data.subscriptions.find(s => s.endpoint === sub.endpoint);
  if (!exists) db.data.subscriptions.push(sub);
  await db.write();
  res.json({ ok: true });
});

app.post('/unsubscribe', async (req, res) => {
  const { endpoint } = req.body;
  await db.read();
  db.data.subscriptions = (db.data.subscriptions || []).filter(s => s.endpoint !== endpoint);
  await db.write();
  res.json({ ok: true });
});

app.get('/subscriptions', async (req, res) => {
  await db.read();
  res.json(db.data.subscriptions || []);
});

// --- Push notifications ---
async function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function sendToAll(title, body) {
  await db.read();
  const subs = db.data.subscriptions || [];
  const payload = JSON.stringify({ title, body });
  const failed = [];

  await Promise.all(subs.map(async s => {
    try {
      await webpush.sendNotification(s, payload);
    } catch (err) {
      console.error('Failed to send, removing subscription', err && err.statusCode);
      failed.push(s.endpoint);
    }
  }));

  if (failed.length) {
    db.data.subscriptions = (db.data.subscriptions || []).filter(s => !failed.includes(s.endpoint));
    await db.write();
  }
}

// ☀️ Schedule notification: 09:30 AM Argentina time (Mañana)
cron.schedule('30 9 * * *', async () => {
  const now = new Date();
  const startOfYear = new Date(now.getFullYear(), 0, 0);
  const diff = now - startOfYear;
  const oneDay = 1000 * 60 * 60 * 24;
  const dayOfYear = Math.floor(diff / oneDay);

  const message = getMessageForDay(dayOfYear);
  const title = '🌞 Buenos días';
  console.log('Sending morning notifications', new Date().toString());
  await sendToAll(title, message.text);
}, { timezone: 'America/Argentina/Buenos_Aires' });

// 🌙 NOTIFICACIÓN DE LA NOCHE ELIMINADA.

// Endpoint para test de envío (Solo deja la opción de 'morning')
app.post('/send-test', async (req, res) => {
  // Ignoramos 'when' y solo enviamos la notificación de Buenos días para simplificar
  
  const now = new Date();
  const startOfYear = new Date(now.getFullYear(), 0, 0);
  const diff = now - startOfYear;
  const oneDay = 1000 * 60 * 60 * 24;
  const dayOfYear = Math.floor(diff / oneDay);

  const message = getMessageForDay(dayOfYear);
  const title = '🌞 Buenos días (Test)'; // Le agregamos "(Test)" para diferenciar
  await sendToAll(title, message.text);
  res.json({ ok: true, title, body: message.text });
});

// --- Start server ---
const PORT = process.env.PORT || 3500;
app.listen(PORT, () => console.log(`Backend listening on port ${PORT}`));
