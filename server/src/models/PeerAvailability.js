const mongoose = require('mongoose');

// One row per delivery partner (a helper who can accept gigs). The position is kept only while the partner is online.
const schema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    online: { type: Boolean, default: false }, // the Go Online / Go Offline switch
    status: { type: String, enum: ['AVAILABLE', 'BUSY', 'OFFLINE', 'SUSPENDED'], default: 'OFFLINE', index: true },
    suspended: { type: Boolean, default: false },
    suspendedReason: { type: String, default: '', maxlength: 200 },
    loc: { type: { type: String, enum: ['Point'] }, coordinates: { type: [Number], default: undefined } }, // GeoJSON [longitude, latitude]
    accuracy: Number, // metres, as reported by the phone
    locAt: Date, // when the position was taken
    lastSeen: Date, // last heartbeat
    onlineSince: Date,
    gpsFlags: { type: Number, default: 0 }, // impossible jumps or very poor fixes
    flagged: { type: Boolean, default: false },
    flagNote: { type: String, default: '', maxlength: 200 },
  },
  { timestamps: true }
);
schema.index({ loc: '2dsphere' });

module.exports = mongoose.model('PeerAvailability', schema);
