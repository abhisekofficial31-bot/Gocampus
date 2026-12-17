const User = require('../models/User');

// Accepting gigs, selling and buying need a UPI ID saved in the profile. The ID itself is never shown to other people.
module.exports = async (req, res, next) => {
  try {
    const me = await User.findById(req.user._id).select('upiId').lean();
    if (!me?.upiId) return res.status(403).json({ code: 'upi', message: 'Add your UPI ID in your profile first' });
    next();
  } catch (e) { next(e); }
};
