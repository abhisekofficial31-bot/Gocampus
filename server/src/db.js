const mongoose = require('mongoose');

let ready;
// Connect once and reuse (serverless functions are reused between requests).
exports.connect = () => {
  ready ||= (async () => {
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/gocampus');
    // these unique indexes must exist before the first write
    await Promise.all(['User', 'Review', 'DemoClaim', 'RateLimit', 'Group', 'Item', 'Order'].map((n) => require(`./models/${n}`).init()));
    for (const name of ['DemoJob', 'DemoClaim']) {
      try {
        await require(`./models/${name}`).collection.createIndex({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 3 });
      } catch (e) {
        console.warn(`Note: no auto-cleanup index for ${name}: ${e.message}`);
      }
    }
  })().catch((e) => { ready = null; throw e; });
  return ready;
};
