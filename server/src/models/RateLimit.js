const mongoose = require('mongoose');

const schema = new mongoose.Schema(
  { key: { type: String, unique: true, required: true }, hits: { type: Number, default: 0 }, createdAt: { type: Date, default: Date.now, expires: 7200 } },
  { versionKey: false }
);

module.exports = mongoose.model('RateLimit', schema);
