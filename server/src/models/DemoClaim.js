const mongoose = require('mongoose');

// One row per state change that must happen exactly once (accepting a job, completing a job).
// The UNIQUE index on `key` is the lock: a second insert fails with a duplicate-key error,
// no matter how many requests arrive at the same moment or what the database's update isolation is.
const demoClaimSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

module.exports = mongoose.model('DemoClaim', demoClaimSchema);
