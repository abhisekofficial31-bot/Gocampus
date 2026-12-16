const mongoose = require('mongoose');

const taskSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    location: { type: String, required: true, trim: true, maxlength: 100 },
    budget: { type: Number, required: true, min: 1, max: 10000 },
    urgency: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    status: { type: String, enum: ['pending', 'accepted', 'completed', 'cancelled'], default: 'pending', index: true },
    postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // null once the poster deletes the account
    acceptedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    expiresAt: Date, // an open gig disappears from the list after this
    completedAt: Date,
    reviewed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Task', taskSchema);
