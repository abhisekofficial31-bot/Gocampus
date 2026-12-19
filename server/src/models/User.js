const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 6, select: false },
    college: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, maxlength: 15, default: '' }, // shown only to the other person on an accepted task
    upiId: { type: String, trim: true, lowercase: true, maxlength: 60, default: '' }, // seller's UPI, shown only to a buyer paying by UPI
    balance: { type: Number, default: 0, min: 0 }, // whole rupees held in the app
    premiumStart: Date, // Gigs Premium: 30 days, lets the person accept gigs
    premiumUntil: Date,
    premiumOrder: { type: String, default: '' }, // Razorpay order waiting for payment
    premiumPaid: { type: Number, default: 0 },
    premiumSettled: { type: Boolean, default: true }, // false while the money-back check is still waiting
    blocked: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    banned: { type: Boolean, default: false },
    locationPermission: { type: String, enum: ['unknown', 'granted', 'denied'], default: 'unknown' }, // what the phone told us; never the position itself
    locationPermissionAt: Date,
    acceptedTermsAt: Date,
  },
  { timestamps: true }
);

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.matchPassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

module.exports = mongoose.model('User', userSchema);
