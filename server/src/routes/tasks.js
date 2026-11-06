const router = require('express').Router();
const Task = require('../models/Task');
const User = require('../models/User');
const { protect } = require('../middleware/auth');

router.use(protect);

const populate = (q) =>
  q.populate('postedBy', 'name college rating').populate('acceptedBy', 'name college rating');

// Create a task
router.post('/', async (req, res, next) => {
  try {
    const { title, description, location, budget, urgency } = req.body;
    const task = await Task.create({
      title, description, location, budget: Number(budget), urgency, postedBy: req.user._id,
    });
    res.status(201).json({ task });
  } catch (e) {
    next(e);
  }
});

// Browse open tasks posted by others
router.get('/', async (req, res, next) => {
  try {
    const filter = { status: 'pending', postedBy: { $ne: req.user._id } };
    if (req.query.q) {
      const rx = new RegExp(req.query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ title: rx }, { location: rx }, { description: rx }];
    }
    const tasks = await populate(Task.find(filter).sort({ createdAt: -1 }).limit(100));
    res.json({ tasks });
  } catch (e) {
    next(e);
  }
});

// My tasks: posted by me and accepted by me
router.get('/mine', async (req, res, next) => {
  try {
    const [posted, accepted] = await Promise.all([
      populate(Task.find({ postedBy: req.user._id }).sort({ createdAt: -1 })),
      populate(Task.find({ acceptedBy: req.user._id }).sort({ createdAt: -1 })),
    ]);
    res.json({ posted, accepted });
  } catch (e) {
    next(e);
  }
});

// Accept a task (atomic: only one helper can win)
router.patch('/:id/accept', async (req, res, next) => {
  try {
    const task = await Task.findOneAndUpdate(
      { _id: req.params.id, status: 'pending', postedBy: { $ne: req.user._id } },
      { status: 'accepted', acceptedBy: req.user._id },
      { new: true }
    );
    if (!task) return res.status(409).json({ message: 'Task is no longer available' });
    res.json({ task: await populate(Task.findById(task._id)) });
  } catch (e) {
    next(e);
  }
});

// Poster confirms completion -> helper is paid (earnings credited)
router.patch('/:id/complete', async (req, res, next) => {
  try {
    const task = await Task.findOneAndUpdate(
      { _id: req.params.id, status: 'accepted', postedBy: req.user._id },
      { status: 'completed', completedAt: new Date() },
      { new: true }
    );
    if (!task) return res.status(409).json({ message: 'Only the poster can complete an accepted task' });
    await User.findByIdAndUpdate(task.acceptedBy, { $inc: { totalTasks: 1, earnings: task.budget } });
    res.json({ task: await populate(Task.findById(task._id)) });
  } catch (e) {
    next(e);
  }
});

// Poster cancels a task that nobody has accepted yet
router.patch('/:id/cancel', async (req, res, next) => {
  try {
    const task = await Task.findOneAndUpdate(
      { _id: req.params.id, status: 'pending', postedBy: req.user._id },
      { status: 'cancelled' },
      { new: true }
    );
    if (!task) return res.status(409).json({ message: 'Only your pending tasks can be cancelled' });
    res.json({ task });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
