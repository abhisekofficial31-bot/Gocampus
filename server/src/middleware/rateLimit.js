const RateLimit = require('../models/RateLimit');

// Counted in the database so the limit holds across serverless instances.
// `who` picks what is counted. By default the IP address; campus wifi shares one IP, so keep those limits generous.
exports.limit = (name, max, minutes, who = (req) => req.ip) => async (req, res, next) => {
  try {
    if (req.method !== 'POST') return next();
    const slot = Math.floor(Date.now() / (minutes * 60000));
    const row = await RateLimit.findOneAndUpdate({ key: `${name}:${who(req)}:${slot}` }, { $inc: { hits: 1 } }, { upsert: true, new: true });
    if (row.hits > max) return res.status(429).json({ message: 'Too many attempts. Please try again later.' });
    next();
  } catch (e) {
    next(e);
  }
};
