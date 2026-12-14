const mongoose = require('mongoose');

// Kept apart from items so lists stay small: a photo is only read when someone taps "view image".
const photoSchema = new mongoose.Schema({
  item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true, index: true },
  index: { type: Number, required: true },
  data: { type: String, required: true, maxlength: 600000 },
});

module.exports = mongoose.model('ItemPhoto', photoSchema);
