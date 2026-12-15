const mongoose = require('mongoose');

// Details are copied from the item, so an order still reads correctly after the item is gone.
const orderSchema = new mongoose.Schema(
  {
    item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
    buyer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    title: String,
    category: String,
    price: Number,
    qty: { type: Number, min: 1, required: true },
    hostel: String,
    room: String,
    timing: String,
    pay: { type: String, enum: ['balance', 'upi', 'cash'], default: 'cash' },
    total: { type: Number, default: 0 },
    status: { type: String, enum: ['reserved', 'delivered', 'cancelled'], default: 'reserved' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Order', orderSchema);
