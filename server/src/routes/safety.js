// Report, block and moderation (app store rules for user generated content).
const router = require('express').Router();
const Report = require('../models/Report');
const Task = require('../models/Task');
const User = require('../models/User');
const Item = require('../models/Item');
const { protect, isAdmin } = require('../middleware/auth');
const { liveFilter, removeItems, cancelOrders } = require('../utils/bazaar');
const Order = require('../models/Order');
const { str } = require('../utils/text');

// the other person on a task I can see
function otherOn(task, me) {
  if (!task) return null;
  if (String(task.postedBy) !== String(me)) return task.postedBy;
  return task.acceptedBy;
}

// Who a report or block is about, from a task I am on or a Bazaar post I can see
async function targetOf(req) {
  if (req.body.itemId) {
    const me = req.user._id;
    let item = await Item.findOne({ ...(await liveFilter(req.user)), _id: req.body.itemId });
    if (!item && (await Order.findOne({ item: req.body.itemId, $or: [{ buyer: me }, { seller: me }] }))) item = await Item.findById(req.body.itemId);
    if (!item) return {};
    let other = item.owner;
    if (String(other) === String(me)) {
      // my own post: the person on the other side of the order
      const order = await Order.findOne({ item: item._id, $or: [{ buyer: me }, { seller: me }] });
      other = order && (String(order.buyer) === String(me) ? order.seller : order.buyer);
    }
    return { other, about: { itemId: item._id } };
  }
  const task = await Task.findById(req.body.taskId);
  return { other: otherOn(task, req.user._id), about: task && { taskId: task._id } };
}

router.post('/reports', protect, async (req, res, next) => {
  try {
    const { other: reported, about } = await targetOf(req);
    if (!reported) return res.status(404).json({ message: 'Nothing to report here' });
    const reason = str(req.body.reason).slice(0, 300);
    if (!reason) return res.status(400).json({ message: 'Tell us what is wrong' });
    await Report.create({ reporter: req.user._id, reported, ...about, reason });
    res.status(201).json({ ok: true });
  } catch (e) {
    next(e);
  }
});

router.post('/blocks', protect, async (req, res, next) => {
  try {
    const { other } = await targetOf(req);
    if (!other) return res.status(404).json({ message: 'User not found' });
    await User.updateOne({ _id: req.user._id }, { $addToSet: { blocked: other } });
    // end any active task between the two
    await Task.updateMany(
      { status: 'accepted', $or: [{ postedBy: req.user._id, acceptedBy: other }, { postedBy: other, acceptedBy: req.user._id }] },
      { status: 'pending', acceptedBy: null }
    );
    const me = req.user._id;
    await cancelOrders({ $or: [{ buyer: me, seller: other }, { buyer: other, seller: me }] });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

const admin = (req, res, next) => (isAdmin(req.user) ? next() : res.status(403).json({ message: 'Admins only' }));

router.get('/admin/reports', protect, admin, async (req, res, next) => {
  try {
    const reports = await Report.find({ open: true })
      .sort({ createdAt: 1 }).limit(100)
      .populate('reporter', 'name email').populate('reported', 'name email').populate('taskId', 'title description location').populate('itemId', 'title description hostel photoCount');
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
    if (action === 'remove') {
      if (report.itemId) await removeItems({ _id: report.itemId });
      else await Task.deleteOne({ _id: report.taskId });
    }
    if (action === 'ban') {
      await User.updateOne({ _id: report.reported }, { banned: true });
      await Task.deleteMany({ postedBy: report.reported, status: { $ne: 'completed' } });
      await Task.updateMany({ acceptedBy: report.reported, status: 'accepted' }, { status: 'pending', acceptedBy: null });
      await removeItems({ owner: report.reported });
      await cancelOrders({ $or: [{ buyer: report.reported }, { seller: report.reported }] });
    }
    await Report.updateOne({ _id: report._id }, { open: false });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
