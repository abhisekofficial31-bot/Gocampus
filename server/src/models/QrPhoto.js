const mongoose = require('mongoose');

// The photo of the shop's QR that the helper took. Kept apart so chat lists stay small; deleted after 30 days.
const schema = new mongoose.Schema({
  request: { type: mongoose.Schema.Types.ObjectId, ref: 'PaymentRequest', required: true, unique: true },
  data: { type: String, required: true, maxlength: 600000 },
  at: { type: Date, default: Date.now, expires: 30 * 86400 },
});

module.exports = mongoose.model('QrPhoto', schema);
