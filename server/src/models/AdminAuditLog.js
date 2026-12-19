const mongoose = require('mongoose');

// Every admin action on the Nearby Peers tools, including looking at a precise position. Never deleted automatically.
const schema = new mongoose.Schema({
  admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  adminEmail: { type: String, default: '' },
  action: { type: String, required: true },
  target: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reason: { type: String, default: '', maxlength: 200 },
  ip: { type: String, default: '' },
  at: { type: Date, default: Date.now, index: true },
});

module.exports = mongoose.model('AdminAuditLog', schema);
