const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', required: true, index: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  kind: { type: String, enum: ['text', 'payment'], default: 'text' },
  text: { type: String, default: '', maxlength: 500 },
  payment: { type: mongoose.Schema.Types.ObjectId, ref: 'PaymentRequest', default: null },
  at: { type: Date, default: Date.now },
});

module.exports = mongoose.model('GigMessage', schema);
