require('dns').setServers(['8.8.8.8', '1.1.1.1']); // some campus networks block SRV lookups
const app = require('./app');
const { connect } = require('./db');

const PORT = process.env.PORT || 5000;
connect()
  .then(() => app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`)))
  .catch((err) => {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  });
