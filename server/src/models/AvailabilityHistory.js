const mongoose = require('mongoose');

// Every status change of a partner. No coordinates are kept here. Rows are deleted after 90 days.
const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  status: { type: String, required: true },
  reason: { type: String, default: '', maxlength: 100 },
  at: { type: Date, default: Date.now, expires: 90 * 86400 },
});

module.exports = mongoose.model('AvailabilityHistory', schema);
