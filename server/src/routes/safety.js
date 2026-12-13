// Report, block and moderation (app store rules for user generated content).
const router = require('express').Router();
const Report = require('../models/Report');
const Task = require('../models/Task');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const { str } = require('../utils/text');

// the other person on a task I can see
function otherOn(task, me) {
  if (!task) return null;
  if (String(task.postedBy) !== String(me)) return task.postedBy;
  return task.acceptedBy;
}

router.post('/reports', protect, async (req, res, next) => {
  try {
    const task = await Task.findById(req.body.taskId);
    const reported = otherOn(task, req.user._id);
    if (!reported) return res.status(404).json({ message: 'Nothing to report here' });
    const reason = str(req.body.reason).slice(0, 300);
    if (!reason) return res.status(400).json({ message: 'Tell us what is wrong' });
    await Report.create({ reporter: req.user._id, reported, taskId: task._id, reason });
    res.status(201).json({ ok: true });
  } catch (e) {
    next(e);
  }
});

router.post('/blocks', protect, async (req, res, next) => {
  try {
    const task = await Task.findById(req.body.taskId);
    const other = otherOn(task, req.user._id);
    if (!other) return res.status(404).json({ message: 'User not found' });
    await User.updateOne({ _id: req.user._id }, { $addToSet: { blocked: other } });
    // end any active task between the two
    await Task.updateMany(
      { status: 'accepted', $or: [{ postedBy: req.user._id, acceptedBy: other }, { postedBy: other, acceptedBy: req.user._id }] },
      { status: 'pending', acceptedBy: null }
    );
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

const admin = (req, res, next) => {
  const admins = (process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
  return admins.includes(req.user.email) ? next() : res.status(403).json({ message: 'Admins only' });
};

router.get('/admin/reports', protect, admin, async (req, res, next) => {
  try {
    const reports = await Report.find({ open: true })
      .sort({ createdAt: 1 }).limit(100)
      .populate('reporter', 'name email').populate('reported', 'name email').populate('taskId', 'title description location');
    res.json({ reports });
  } catch (e) {
    next(e);
  }
});

// action: dismiss | remove (delete the task) | ban (suspend the user and delete their open tasks)
router.patch('/admin/reports/:id', protect, admin, async (req, res, next) => {
  try {
    const report = await Report.findById(req.params.id);
    const { action } = req.body;
    if (!report || !['dismiss', 'remove', 'ban'].includes(action)) return res.status(400).json({ message: 'Bad request' });
    if (action === 'remove') await Task.deleteOne({ _id: report.taskId });
    if (action === 'ban') {
      await User.updateOne({ _id: report.reported }, { banned: true });
      await Task.deleteMany({ postedBy: report.reported, status: { $ne: 'completed' } });
      await Task.updateMany({ acceptedBy: report.reported, status: 'accepted' }, { status: 'pending', acceptedBy: null });
    }
    await Report.updateOne({ _id: report._id }, { open: false });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
