const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema(
  {
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reported: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: 'Task' }, // a report is about a task or a Bazaar post
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item' },
    reason: { type: String, required: true, trim: true, maxlength: 300 },
    open: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Report', reportSchema);
