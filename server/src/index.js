require('dotenv').config();
require('dns').setServers(['8.8.8.8', '1.1.1.1']); // some campus networks block SRV lookups
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { notFound, errorHandler } = require('./middleware/auth');

if (!process.env.JWT_SECRET) {
  console.error('Missing JWT_SECRET. Copy .env.example to .env and set it.');
  process.exit(1);
}

const app = express();
app.use(cors({ origin: (process.env.CLIENT_URL || 'http://localhost:5173').split(',') }));
app.use(express.json({ limit: '50kb' }));

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/tasks', require('./routes/tasks'));
app.use('/api/reviews', require('./routes/reviews'));
// Demo Mode: separate guest sessions and a separate collection. Never touches real users or tasks.
app.use('/api/demo', require('./routes/demo'));

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
mongoose
  .connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/gocampus')
  .then(() => {
    console.log('MongoDB connected');
    return require('./models/DemoClaim').init(); // make sure the unique index exists before serving
  })
  .then(async () => {
    // Demo data cleans itself up after 3 days (MongoDB TTL index). Optional: skipped if the database lacks TTL support.
    const THREE_DAYS = 60 * 60 * 24 * 3;
    for (const name of ['DemoJob', 'DemoClaim']) {
      try {
        await require(`./models/${name}`).collection.createIndex({ createdAt: 1 }, { expireAfterSeconds: THREE_DAYS });
      } catch (e) {
        console.warn(`Note: could not create the auto-cleanup index for ${name}: ${e.message}`);
      }
    }
  })
  .then(() => {
    app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  });
