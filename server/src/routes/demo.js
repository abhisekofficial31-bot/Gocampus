const router = require('express').Router();
const mongoose = require('mongoose');
const DemoJob = require('../models/DemoJob');
const DemoClaim = require('../models/DemoClaim');
const {
  signGuest, newGuestId, newGuestName, guestOnly, newNonce, deriveOtp, otpMatches,
  OTP_TTL_MS, MAX_OTP_ATTEMPTS, MAX_OPEN_JOBS_PER_GUEST,
} = require('../utils/demo');

// ---------- Serialisers: decide exactly what each side may see ----------

// Public listing: no owner id, no OTP info at all.
const publicJob = (j) => ({
  _id: j._id, item: j.item, pickup: j.pickup, dropoff: j.dropoff, description: j.description,
  amount: j.amount, urgency: j.urgency, status: j.status, createdAt: j.createdAt, ownerName: j.ownerName,
});

// Owner's view: the OTP appears ONLY here, ONLY while the job is accepted and the OTP is valid.
const ownerJob = (j) => {
  const out = { ...publicJob(j), partnerName: j.partnerName, acceptedAt: j.acceptedAt, completedAt: j.completedAt, role: 'owner' };
  if (j.status === 'accepted') {
    const live = j.otpNonce && j.otpExpiresAt > new Date() && j.otpAttempts < MAX_OTP_ATTEMPTS;
    out.otp = live ? deriveOtp(j._id, j.otpNonce) : null;
    out.otpExpiresAt = j.otpExpiresAt;
    out.otpExpired = !live;
  }
  return out;
};

// Partner's view: never contains the OTP, only whether one is needed.
const partnerJob = (j) => {
  const out = { ...publicJob(j), partnerName: j.partnerName, acceptedAt: j.acceptedAt, completedAt: j.completedAt, role: 'partner' };
  if (j.status === 'accepted') {
    out.otpRequired = true;
    out.otpExpiresAt = j.otpExpiresAt;
    out.attemptsLeft = Math.max(0, MAX_OTP_ATTEMPTS - j.otpAttempts);
  }
  return out;
};

// Try to take the one-time lock for an action on a job. Returns true only for the single winner.
async function claim(action, jobId) {
  try {
    await DemoClaim.create({ key: `${action}:${jobId}` });
    return true;
  } catch (e) {
    if (e.code === 11000) return false;
    throw e;
  }
}
const release = (action, jobId) => DemoClaim.deleteOne({ key: `${action}:${jobId}` }).catch(() => {});
const validId = (id) => mongoose.Types.ObjectId.isValid(id);

// ---------- Session ----------

// Start a guest session: random unique id, signed token. Nothing is stored in the DB until a job is posted.
router.post('/session', (req, res) => {
  const id = newGuestId();
  const name = newGuestName();
  res.status(201).json({ token: signGuest(id, name), guest: { id, name } });
});

router.use(guestOnly);

router.get('/me', (req, res) => res.json({ guest: req.guest }));

// ---------- Jobs ----------

// Available = pending demo jobs posted by OTHER guests
router.get('/jobs', async (req, res, next) => {
  try {
    const jobs = await DemoJob.find({ status: 'pending', ownerGuestId: { $ne: req.guest.id } }).sort({ createdAt: -1 }).limit(100);
    res.json({ jobs: jobs.map(publicJob) });
  } catch (e) { next(e); }
});

// My posted + my accepted
router.get('/jobs/mine', async (req, res, next) => {
  try {
    const [posted, accepted] = await Promise.all([
      DemoJob.find({ ownerGuestId: req.guest.id }).sort({ createdAt: -1 }).limit(50),
      DemoJob.find({ partnerGuestId: req.guest.id }).sort({ createdAt: -1 }).limit(50),
    ]);
    res.json({ posted: posted.map(ownerJob), accepted: accepted.map(partnerJob) });
  } catch (e) { next(e); }
});

// Post a demo job (status Pending, no OTP yet)
router.post('/jobs', async (req, res, next) => {
  try {
    const open = await DemoJob.countDocuments({ ownerGuestId: req.guest.id, status: { $ne: 'completed' } });
    if (open >= MAX_OPEN_JOBS_PER_GUEST) {
      return res.status(429).json({ message: `You can have ${MAX_OPEN_JOBS_PER_GUEST} unfinished demo jobs at a time.` });
    }
    const { item, pickup, dropoff, description, amount, urgency } = req.body;
    const job = await DemoJob.create({
      item, pickup, dropoff, description, amount: Number(amount), urgency,
      ownerGuestId: req.guest.id, ownerName: req.guest.name,
    });
    res.status(201).json({ job: ownerJob(job) });
  } catch (e) { next(e); }
});

// Accept. Two guards, so exactly one guest can win even under simultaneous taps:
//  1) a unique-index claim (only one insert can succeed), then
//  2) a conditional update that only matches while the job is still pending and not mine.
// The OTP nonce is created in that same update, so an OTP exists only after a successful accept.
router.patch('/jobs/:id/accept', async (req, res, next) => {
  try {
    const taken = { message: 'This job is no longer available.' };
    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid job id' });

    // cheap pre-check so we never take the lock for a job that can't be accepted
    const current = await DemoJob.findById(req.params.id);
    if (!current || current.status !== 'pending' || current.ownerGuestId === req.guest.id) return res.status(409).json(taken);

    if (!(await claim('accept', current._id))) return res.status(409).json(taken);

    const job = await DemoJob.findOneAndUpdate(
      { _id: current._id, status: 'pending', ownerGuestId: { $ne: req.guest.id } },
      {
        status: 'accepted', partnerGuestId: req.guest.id, partnerName: req.guest.name, acceptedAt: new Date(),
        otpNonce: newNonce(), otpExpiresAt: new Date(Date.now() + OTP_TTL_MS), otpAttempts: 0,
      },
      { new: true }
    );
    if (!job) { await release('accept', current._id); return res.status(409).json(taken); }
    res.json({ job: partnerJob(job) });
  } catch (e) { next(e); }
});

// Owner asks for a fresh OTP (after expiry or too many wrong attempts)
router.patch('/jobs/:id/new-otp', async (req, res, next) => {
  try {
    const job = await DemoJob.findOneAndUpdate(
      { _id: req.params.id, status: 'accepted', ownerGuestId: req.guest.id },
      { otpNonce: newNonce(), otpExpiresAt: new Date(Date.now() + OTP_TTL_MS), otpAttempts: 0 },
      { new: true }
    );
    if (!job) return res.status(409).json({ message: 'Only the owner of an accepted job can get a new OTP.' });
    res.json({ job: ownerJob(job) });
  } catch (e) { next(e); }
});

// Verify OTP: assigned partner only. The backend compares; the OTP never leaves the server on this route.
router.post('/jobs/:id/verify-otp', async (req, res, next) => {
  try {
    const given = String(req.body.otp || '').trim();
    if (!/^\d{6}$/.test(given)) return res.status(400).json({ message: 'Enter the 6-digit OTP.' });

    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid job id' });
    const job = await DemoJob.findOne({ _id: req.params.id });
    if (!job || job.partnerGuestId !== req.guest.id) {
      return res.status(403).json({ message: 'Only the delivery partner of this job can verify the OTP.' });
    }
    if (job.status === 'completed') return res.status(409).json({ message: 'This delivery is already completed.' });
    if (job.status !== 'accepted') return res.status(409).json({ message: 'This job is not active.' });
    if (job.otpExpiresAt <= new Date()) {
      return res.status(410).json({ message: 'This OTP has expired. Ask the customer for a new one.', code: 'otp_expired' });
    }
    if (job.otpAttempts >= MAX_OTP_ATTEMPTS) {
      return res.status(429).json({ message: 'Too many wrong attempts. Ask the customer for a new OTP.', code: 'otp_locked' });
    }

    if (!otpMatches(deriveOtp(job._id, job.otpNonce), given)) {
      // Count the failed attempt atomically; the job status is NOT changed.
      const after = await DemoJob.findOneAndUpdate(
        { _id: job._id, status: 'accepted', partnerGuestId: req.guest.id },
        { $inc: { otpAttempts: 1 } },
        { new: true }
      );
      const left = after ? Math.max(0, MAX_OTP_ATTEMPTS - after.otpAttempts) : 0;
      return res.status(400).json({ message: left ? `Wrong OTP. ${left} attempt${left > 1 ? 's' : ''} left.` : 'Wrong OTP. No attempts left. Ask the customer for a new OTP.', attemptsLeft: left });
    }

    // Correct OTP: complete exactly once (unique claim + conditional update guard against double submit)
    if (!(await claim('complete', job._id))) return res.status(409).json({ message: 'This delivery was already completed.' });
    const done = await DemoJob.findOneAndUpdate(
      { _id: job._id, status: 'accepted', partnerGuestId: req.guest.id, otpExpiresAt: { $gt: new Date() }, otpAttempts: { $lt: MAX_OTP_ATTEMPTS } },
      { status: 'completed', completedAt: new Date(), otpNonce: null },
      { new: true }
    );
    if (!done) { await release('complete', job._id); return res.status(409).json({ message: 'This delivery was already completed or changed.' }); }
    res.json({ job: partnerJob(done), completed: true });
  } catch (e) { next(e); }
});

module.exports = router;
