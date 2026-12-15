const mongoose = require('mongoose');

// Something put up in the Bazaar: for sale, or wanted. Each one is live for at most an hour at a time.
const itemSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: ['sale', 'wanted'], default: 'sale' },
    title: { type: String, required: [true, 'Give it a name'], trim: true, minlength: [2, 'Name is too short'], maxlength: 60 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    price: { type: Number, required: [true, 'Set a price'], min: [1, 'Price must be at least ₹1'], max: 100000 },
    qty: { type: Number, min: 1, max: 99, default: 1 },
    left: { type: Number, min: 0, max: 99, default: 1 },
    category: { type: String, enum: ['snacks', 'books', 'rides', 'stuff', 'other'], default: 'other' },
    hostel: { type: String, required: [function () { return !this.group; }, 'Say which hostel or block'], trim: true, maxlength: 40, default: '' },
    room: { type: String, trim: true, maxlength: 20, default: '' }, // only shown to the other person on an order
    timing: { type: String, trim: true, maxlength: 80, default: '' },
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', default: null }, // null: whole campus
    photoCount: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
    status: { type: String, enum: ['active', 'removed'], default: 'active' },
  },
  { timestamps: true }
);

// the Bazaar list asks for live posts by status and end time, newest first
itemSchema.index({ status: 1, expiresAt: 1 });
itemSchema.index({ group: 1, status: 1 });

module.exports = mongoose.model('Item', itemSchema);
