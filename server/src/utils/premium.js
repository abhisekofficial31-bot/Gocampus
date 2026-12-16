const User = require('../models/User');
const Task = require('../models/Task');

exports.PRICE = Number(process.env.PREMIUM_PRICE) || 50; // rupees; set PREMIUM_PRICE=1 on the server to test
exports.DAYS = Number(process.env.PREMIUM_DAYS) || 30; // PREMIUM_DAYS is only for tests

const active = (u) => !!u && !!u.premiumUntil && new Date(u.premiumUntil) > new Date();
exports.active = active;

exports.isPremium = async (userId) => active(await User.findById(userId).select('premiumUntil').lean());

// Money-back promise: when the 30 days are over and the gigs earned nothing, the price goes back to the balance.
// The flag is flipped in one atomic update, so the refund can only be paid once.
exports.settle = async (userId) => {
  const u = await User.findById(userId).select('premiumStart premiumUntil premiumPaid premiumSettled').lean();
  if (!u || u.premiumSettled !== false || !u.premiumUntil || active(u)) return null;
  const done = await Task.countDocuments({ acceptedBy: userId, status: 'completed', completedAt: { $gte: u.premiumStart } });
  const refund = done === 0 ? u.premiumPaid || 0 : 0;
  const won = await User.findOneAndUpdate(
    { _id: userId, premiumSettled: false },
    { $set: { premiumSettled: true }, ...(refund ? { $inc: { balance: refund } } : {}) },
    { new: true });
  return won ? { refunded: refund } : null;
};
