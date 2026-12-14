const mongoose = require('mongoose');

// A private circle, such as room mates. People join with the invite code.
const groupSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name your group'], trim: true, minlength: [2, 'Name is too short'], maxlength: 40 },
    code: { type: String, required: true, unique: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Group', groupSchema);
