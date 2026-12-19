const mongoose = require('mongoose');

// A shop payment that a helper asks the customer to make. Only the facts needed are kept: no QR image, no banking details.
const schema = new mongoose.Schema({
  requestId: { type: String, required: true, unique: true }, // shown to people, e.g. GCP-7K2M9XQ4
  task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', required: true, index: true }, // the delivery
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  partner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  method: { type: String, enum: ['qr', 'upi', 'mobile'], default: 'qr' }, // how the helper gave us the receiver
  merchantName: { type: String, required: true },
  merchantUpi: { type: String, required: true }, // for method 'mobile' this is the 10 digit number
  amountPaise: { type: Number, required: true },
  currency: { type: String, default: 'INR' },
  hasPhoto: { type: Boolean, default: false },
  qrHash: { type: String, required: true }, // fingerprint of the scanned text, so the same QR is not sent twice
  qrQuery: { type: String, default: '' }, // the shop's own UPI parameters (no amount)
  qrRef: { type: String, default: '' }, // the shop's own transaction reference, if its QR had one
  mc: { type: String, default: '' },
  transactionReference: { type: String, required: true }, // ours, shown on the card
  status: { type: String, enum: ['CREATED', 'PENDING', 'PAID', 'FAILED', 'EXPIRED', 'CANCELLED'], default: 'CREATED', index: true },
  attempts: { type: Number, default: 0 },
  customerUtr: { type: String, default: '' }, // the number the customer's UPI app shows after paying (they type it in)
  createdAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true },
  verifiedAt: Date,
  verifiedBy: { type: String, default: '' },
  audit: [{ _id: false, status: String, by: String, note: String, at: { type: Date, default: Date.now } }],
});

module.exports = mongoose.model('PaymentRequest', schema);
