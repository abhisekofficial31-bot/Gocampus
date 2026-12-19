const { isPremium } = require('../utils/premium');
const peers = require('../utils/peers');
const PeerAvailability = require('../models/PeerAvailability');
const PaymentRequest = require('../models/PaymentRequest');
const router = require('express').Router();
const HOUR = 3600000;
const MIN_STAY = Number(process.env.MIN_STAY_MINUTES) || 5; // env is only for tests
const MAX_STAY = 360; // minutes: "Anytime" is 6 hours, nothing stays longer
// open gigs that are still showing. Older gigs without a date last 1 hour from when they were posted.
const live = () => [{ expiresAt: { $gt: new Date() } }, { expiresAt: null, createdAt: { $gt: new Date(Date.now() - HOUR) } }];
const endsAt = (t) => t.expiresAt || new Date(new Date(t.createdAt).getTime() + HOUR);
const Task = require('../models/Task');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const { ratingsFor, usersById } = require('../utils/stats');
const { str, isClean } = require('../utils/text');

router.use(protect);

// Add names and ratings. Phone numbers are included only for the two people on an accepted task.
async function present(tasks, me) {
  const ids = [...new Set(tasks.flatMap((t) => [t.postedBy, t.acceptedBy]).filter(Boolean).map(String))];
  const [found, rating] = await Promise.all([usersById(User, ids, 'name college phone upiId'), ratingsFor(ids)]);
  const people = new Map([...found].map(([id, u]) => [id, { ...u, rating: rating(id) }]));
  return tasks.map((task) => {
    const t = task.toObject ? task.toObject() : task;
    const mine = [t.postedBy, t.acceptedBy].some((p) => String(p) === String(me));
    const person = (id) => {
      const u = id && people.get(String(id));
      if (!u) return null;
      const { phone, upiId, ...rest } = u; // a UPI ID is never sent as part of a person
      return mine && t.status === 'accepted' && String(id) !== String(me) && phone ? { ...rest, phone } : rest;
    };
    // only the poster of a finished gig gets what the pay button needs
    const helper = t.acceptedBy && people.get(String(t.acceptedBy));
    const payTo = t.status === 'completed' && String(t.postedBy) === String(me) && helper?.upiId ? { upi: helper.upiId, name: helper.name } : undefined;
    const end = endsAt(t);
    return { ...t, payTo, endsAt: end, expired: t.status === 'pending' && end <= new Date(), postedBy: person(t.postedBy), acceptedBy: person(t.acceptedBy) };
  });
}

// ids I blocked plus ids that blocked me
async function hiddenFor(user) {
  const blockedMe = await User.find({ blocked: user._id }).select('_id').lean();
  return [...user.blocked, ...blockedMe.map((u) => u._id)];
}

// Create a task
router.post('/', async (req, res, next) => {
  try {
    const [title, description, location] = ['title', 'description', 'location'].map((k) => str(req.body[k]));
    if (!isClean(title, description, location)) return res.status(400).json({ message: 'This gig breaks our community rules.' });
    const stay = req.body.stayMinutes === undefined || req.body.stayMinutes === '' ? 60 : Number(req.body.stayMinutes);
    if (!Number.isFinite(stay) || stay < MIN_STAY || stay > MAX_STAY) return res.status(400).json({ message: 'Pick how long the gig stays up (5 minutes to 6 hours).' });
    const [open, running] = await Promise.all([
      Task.countDocuments({ postedBy: req.user._id, status: 'pending', $or: live() }),
      Task.countDocuments({ postedBy: req.user._id, status: 'accepted' }),
    ]);
    if (open + running >= 20) return res.status(429).json({ message: 'You can have 20 unfinished gigs at a time.' });
    const task = await Task.create({
      title, description, location, budget: Number(req.body.budget), urgency: req.body.urgency, postedBy: req.user._id,
      expiresAt: new Date(Date.now() + stay * 60000),
    });
    res.status(201).json({ task });
  } catch (e) {
    next(e);
  }
});

// Browse open tasks posted by others
router.get('/', async (req, res, next) => {
  try {
    const filter = { status: 'pending', $and: [{ $or: live() }], postedBy: { $nin: [req.user._id, ...(await hiddenFor(req.user))] } };
    const q = str(req.query.q).slice(0, 100);
    if (q) {
      const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ title: rx }, { location: rx }, { description: rx }];
    }
    const tasks = await Task.find(filter).sort({ createdAt: -1 }).limit(100);
    res.json({ tasks: await present(tasks, req.user._id) });
  } catch (e) {
    next(e);
  }
});

// My tasks: posted by me and accepted by me
router.get('/mine', async (req, res, next) => {
  try {
    const [posted, accepted] = await Promise.all([
      Task.find({ postedBy: req.user._id }).sort({ createdAt: -1 }).limit(100),
      Task.find({ acceptedBy: req.user._id }).sort({ createdAt: -1 }).limit(100),
    ]);
    res.json({ posted: await present(posted, req.user._id), accepted: await present(accepted, req.user._id) });
  } catch (e) {
    next(e);
  }
});

// each action: who may do it, and what changes. One conditional update, so only one request can win.
const ACTIONS = {
  accept: async (req) => [
    { status: 'pending', $or: live(), postedBy: { $nin: [req.user._id, ...(await hiddenFor(req.user))] } },
    { status: 'accepted', acceptedBy: req.user._id }, 'This gig is no longer available'],
  complete: async (req) => [
    { status: 'accepted', postedBy: req.user._id },
    { status: 'completed', completedAt: new Date() }, 'Only the poster can complete an accepted task'],
  cancel: async (req) => [
    { status: { $in: ['pending', 'accepted'] }, postedBy: req.user._id },
    { status: 'cancelled' }, 'Only your open tasks can be cancelled'],
  // helper gives the task up, or poster removes a helper who disappeared
  release: async (req) => [
    { status: 'accepted', $or: [{ postedBy: req.user._id }, { acceptedBy: req.user._id }] },
    { status: 'pending', acceptedBy: null, expiresAt: new Date(Date.now() + HOUR) }, 'This task cannot be released'],
};

router.patch('/:id/:action', async (req, res, next) => {
  try {
    if (!Object.hasOwn(ACTIONS, req.params.action)) return res.status(404).json({ message: 'Route not found' });
    if (req.params.action === 'accept') {
      const me = await User.findById(req.user._id).select('upiId').lean();
      if (!me?.upiId) return res.status(403).json({ code: 'upi', message: 'Add your UPI ID in your profile first' });
    }
    if (req.params.action === 'accept' && !(await isPremium(req.user._id))) {
      return res.status(402).json({ code: 'premium', message: 'Accepting gigs needs Gigs Premium' });
    }
    if (req.params.action === 'accept' && (await PeerAvailability.findOne({ user: req.user._id, suspended: true }).select('_id').lean())) {
      return res.status(403).json({ code: 'suspended', message: 'Your delivery access is paused by an admin.' });
    }
    const [where, change, message] = await ACTIONS[req.params.action](req);
    const was = req.params.action === 'release' ? (await Task.findById(req.params.id).select('acceptedBy').lean())?.acceptedBy : null;
    const task = await Task.findOneAndUpdate({ _id: req.params.id, ...where }, change, { new: true });
    if (!task) return res.status(409).json({ message });
    if (req.params.action === 'cancel') {
      try { await PaymentRequest.updateMany({ task: task._id, status: { $in: ['CREATED', 'PENDING'] } }, { $set: { status: 'CANCELLED' } }); } catch { /* best effort */ }
    }
    // the helper becomes BUSY on accept, and is free again when the gig ends
    try {
      const helper = req.params.action === 'release' ? was : task.acceptedBy;
      if (helper) { await peers.ensure(helper); await peers.refresh(helper); }
    } catch { /* availability must never break a gig */ }
    res.json({ task: (await present([task], req.user._id))[0] });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
