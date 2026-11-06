const mongoose = require('mongoose');

// Demo jobs live in their OWN collection so they can never mix with real tasks.
// The OTP itself is never stored: only a random nonce is. The owner's OTP is derived
// from (server secret + job id + nonce), so a database leak alone does not reveal it.
const demoJobSchema = new mongoose.Schema(
  {
    item: { type: String, required: true, trim: true, maxlength: 100 },
    pickup: { type: String, required: true, trim: true, maxlength: 100 },
    dropoff: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    amount: { type: Number, required: true, min: 1, max: 10000 },
    urgency: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    status: { type: String, enum: ['pending', 'accepted', 'completed'], default: 'pending', index: true },

    ownerGuestId: { type: String, required: true, index: true },
    ownerName: { type: String, required: true },
    partnerGuestId: { type: String, default: null, index: true },
    partnerName: { type: String, default: null },

    // OTP state: only filled in AFTER a partner accepts
    otpNonce: { type: String, default: null }, // never returned by the API: serialisers whitelist fields
    otpExpiresAt: { type: Date, default: null },
    otpAttempts: { type: Number, default: 0 },

    acceptedAt: Date,
    completedAt: Date,

    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

module.exports = mongoose.model('DemoJob', demoJobSchema);
