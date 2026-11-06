const crypto = require('crypto');
const jwt = require('jsonwebtoken');

// Guest tokens use a DIFFERENT signing key and a different claim from real-user tokens,
// so a guest token can never pass the real-user middleware (and vice versa).
const guestSecret = () => `${process.env.JWT_SECRET}::demo-guest`;

exports.OTP_TTL_MS = 30 * 60 * 1000; // OTP valid for 30 minutes
exports.MAX_OTP_ATTEMPTS = 5;
exports.MAX_OPEN_JOBS_PER_GUEST = 10;

exports.signGuest = (guestId, name) =>
  jwt.sign({ kind: 'guest', gid: guestId, name }, guestSecret(), { expiresIn: '3d' });

exports.newGuestId = () => crypto.randomBytes(12).toString('hex');
exports.newGuestName = () => `Guest ${crypto.randomInt(1000, 10000)}`;

// Express middleware: only valid guest tokens pass.
exports.guestOnly = (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ message: 'Start a demo session first' });
    const p = jwt.verify(token, guestSecret());
    if (p.kind !== 'guest' || !p.gid) throw new Error('not a guest token');
    req.guest = { id: p.gid, name: p.name };
    next();
  } catch {
    res.status(401).json({ message: 'Your demo session expired. Start a new one.' });
  }
};

exports.newNonce = () => crypto.randomBytes(16).toString('hex');

// 6-digit OTP derived from server secret + job id + nonce. Same inputs, same OTP.
exports.deriveOtp = (jobId, nonce) => {
  const mac = crypto.createHmac('sha256', guestSecret()).update(`${jobId}:${nonce}`).digest();
  return String(mac.readUInt32BE(0) % 1000000).padStart(6, '0');
};

exports.otpMatches = (expected, given) => {
  const a = Buffer.from(String(expected));
  const b = Buffer.from(String(given));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
