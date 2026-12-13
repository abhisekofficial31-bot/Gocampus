const router = require('express').Router();
const Task = require('../models/Task');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const { statsFor } = require('../utils/stats');
const { str, isClean } = require('../utils/text');

router.use(protect);

// Add names and ratings. Phone numbers are included only for the two people on an accepted task.
async function present(tasks, me) {
  const ids = [...new Set(tasks.flatMap((t) => [t.postedBy, t.acceptedBy]).filter(Boolean).map(String))];
  const people = new Map();
  await Promise.all(ids.map(async (id) => {
    const u = await User.findById(id).select('name college phone').lean();
    if (u) people.set(id, { ...u, rating: (await statsFor(u._id)).rating });
  }));
  return tasks.map((task) => {
    const t = task.toObject ? task.toObject() : task;
    const mine = [t.postedBy, t.acceptedBy].some((p) => String(p) === String(me));
    const person = (id) => {
      const u = id && people.get(String(id));
      if (!u) return null;
      const { phone, ...rest } = u;
      return mine && t.status === 'accepted' && String(id) !== String(me) && phone ? { ...rest, phone } : rest;
    };
    return { ...t, postedBy: person(t.postedBy), acceptedBy: person(t.acceptedBy) };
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
    if (!isClean(title, description, location)) return res.status(400).json({ message: 'This task breaks our community rules.' });
    const open = await Task.countDocuments({ postedBy: req.user._id, status: { $in: ['pending', 'accepted'] } });
    if (open >= 20) return res.status(429).json({ message: 'You can have 20 unfinished tasks at a time.' });
    const task = await Task.create({
      title, description, location, budget: Number(req.body.budget), urgency: req.body.urgency, postedBy: req.user._id,
    });
    res.status(201).json({ task });
  } catch (e) {
    next(e);
  }
});

// Browse open tasks posted by others
router.get('/', async (req, res, next) => {
  try {
    const filter = { status: 'pending', postedBy: { $nin: [req.user._id, ...(await hiddenFor(req.user))] } };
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
    { status: 'pending', postedBy: { $nin: [req.user._id, ...(await hiddenFor(req.user))] } },
    { status: 'accepted', acceptedBy: req.user._id }, 'Task is no longer available'],
  complete: async (req) => [
    { status: 'accepted', postedBy: req.user._id },
    { status: 'completed', completedAt: new Date() }, 'Only the poster can complete an accepted task'],
  cancel: async (req) => [
    { status: 'pending', postedBy: req.user._id },
    { status: 'cancelled' }, 'Only your pending tasks can be cancelled'],
  // helper gives the task up, or poster removes a helper who disappeared
  release: async (req) => [
    { status: 'accepted', $or: [{ postedBy: req.user._id }, { acceptedBy: req.user._id }] },
    { status: 'pending', acceptedBy: null }, 'This task cannot be released'],
};

router.patch('/:id/:action', async (req, res, next) => {
  try {
    if (!Object.hasOwn(ACTIONS, req.params.action)) return res.status(404).json({ message: 'Route not found' });
    const [where, change, message] = await ACTIONS[req.params.action](req);
    const task = await Task.findOneAndUpdate({ _id: req.params.id, ...where }, change, { new: true });
    if (!task) return res.status(409).json({ message });
    res.json({ task: (await present([task], req.user._id))[0] });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
