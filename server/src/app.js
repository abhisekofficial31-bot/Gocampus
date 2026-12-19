require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { connect } = require('./db');
const { notFound, errorHandler } = require('./middleware/auth');
const { limit } = require('./middleware/rateLimit');

if (!process.env.JWT_SECRET) throw new Error('Missing JWT_SECRET. Copy server/.env.example to server/.env and set it.');

const app = express();
app.set('trust proxy', 1); // real client IP behind Vercel / Render

// web origins from CLIENT_URL, plus the two origins the installed Android and iOS apps use
const origins = [
  ...(process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((s) => s.trim()),
  'https://localhost',
  'capacitor://localhost',
];
app.use(cors({ origin: origins }));
app.use('/api/items', express.json({ limit: '2mb' })); // room for three small photos
app.use('/api/chat', express.json({ limit: '800kb' })); // room for one small QR photo
app.use(express.json({ limit: '50kb' }));

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api', async (req, res, next) => {
  try { await connect(); next(); } catch (e) { next(e); }
});
// Guessing one account's password is slowed down per account; the per-IP numbers are high because a whole campus can share one IP.
const emailOf = (req) => (typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 100) : '');
app.use('/api/auth/login', limit('login-ip', 400, 15), limit('login', 10, 15, (req) => `${req.ip}:${emailOf(req)}`), limit('login-acct', 30, 15, emailOf));
app.use('/api/auth/register', limit('register', 80, 60));
app.use('/api/demo/session', limit('guest', 200, 60));
app.use('/api/reports', limit('report', 100, 60));
app.use('/api/groups/join', limit('join', 200, 60));
app.use('/api/items', limit('bazaar', 1500, 60));
app.use('/api/wallet', limit('wallet', 120, 60));
app.use('/api/premium', limit('premium', 120, 60));
app.use('/api/chat', limit('chat', 600, 60, (req) => (req.headers.authorization || req.ip).slice(-24)));
app.use('/api/peers', limit('peers', 1500, 60, (req) => (req.headers.authorization || req.ip).slice(-24)));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/tasks', require('./routes/tasks'));
app.use('/api/reviews', require('./routes/reviews'));
app.use('/api/items', require('./routes/items'));
app.use('/api/groups', require('./routes/groups'));
app.use('/api/wallet', require('./routes/wallet'));
app.use('/api/premium', require('./routes/premium'));
app.use('/api/peers', require('./routes/peers'));
app.use('/api/chat', require('./routes/chat'));
app.use('/api', require('./routes/safety'));
// Demo Mode: separate guest sessions and a separate collection. Never touches real users or tasks.
app.use('/api/demo', require('./routes/demo'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
