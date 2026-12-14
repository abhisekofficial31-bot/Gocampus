// Private groups: create, join with a code, leave, remove a member.
const crypto = require('crypto');
const router = require('express').Router();
const Group = require('../models/Group');
const Item = require('../models/Item');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const { str, isClean } = require('../utils/text');
const { leaveGroup, hiddenFor } = require('../utils/bazaar');

router.use(protect);

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no look-alikes such as O and 0
const newCode = () => Array.from({ length: 6 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');

async function present(group, me) {
  const [members, live, hidden] = await Promise.all([
    Promise.all(group.members.map((id) => User.findById(id).select('name').lean())),
    Item.find({ group: group._id, status: 'active', left: { $gt: 0 }, expiresAt: { $gt: new Date() } }).select('owner').lean(),
    hiddenFor(me),
  ]);
  return {
    _id: group._id,
    name: group.name,
    code: group.code,
    isOwner: String(group.owner) === String(me._id),
    members: members.filter(Boolean).map((u) => ({ _id: u._id, name: u.name, me: String(u._id) === String(me._id) })),
    liveItems: live.filter((i) => !hidden.some((h) => String(h) === String(i.owner))).length,
  };
}

const mine = (req) => Group.findOne({ _id: req.params.id, members: req.user._id });

router.get('/', async (req, res, next) => {
  try {
    const groups = await Group.find({ members: req.user._id }).sort({ createdAt: 1 }).limit(20);
    res.json({ groups: await Promise.all(groups.map((g) => present(g, req.user))) });
  } catch (e) {
    next(e);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const name = str(req.body.name);
    if (!isClean(name)) return res.status(400).json({ message: 'Please use a respectful name' });
    if ((await Group.countDocuments({ members: req.user._id })) >= 10) return res.status(429).json({ message: 'You can be in 10 groups at a time.' });
    const group = await Group.create({ name, code: newCode(), owner: req.user._id, members: [req.user._id] });
    res.status(201).json({ group: await present(group, req.user) });
  } catch (e) {
    next(e);
  }
});

router.post('/join', async (req, res, next) => {
  try {
    const code = str(req.body.code).toUpperCase();
    const group = code && (await Group.findOne({ code }));
    if (!group) return res.status(404).json({ message: 'No group has that code' });
    const already = group.members.some((m) => String(m) === String(req.user._id));
    if (!already) {
      if (group.members.length >= 50) return res.status(409).json({ message: 'This group is full' });
      if ((await Group.countDocuments({ members: req.user._id })) >= 10) return res.status(429).json({ message: 'You can be in 10 groups at a time.' });
      await Group.updateOne({ _id: group._id }, { $addToSet: { members: req.user._id } });
    }
    res.json({ group: await present(await Group.findById(group._id), req.user) });
  } catch (e) {
    next(e);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const group = await mine(req);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    res.json({ group: await present(group, req.user) });
  } catch (e) {
    next(e);
  }
});

router.post('/:id/leave', async (req, res, next) => {
  try {
    const group = await mine(req);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    await leaveGroup(group, req.user._id);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// The owner removes someone. The code changes, so they cannot simply join again.
router.delete('/:id/members/:userId', async (req, res, next) => {
  try {
    const group = await mine(req);
    if (!group || String(group.owner) !== String(req.user._id)) return res.status(403).json({ message: 'Only the group owner can remove people' });
    const { userId } = req.params;
    if (userId === String(req.user._id) || !group.members.some((m) => String(m) === userId)) return res.status(400).json({ message: 'Bad request' });
    await leaveGroup(group, userId);
    await Group.updateOne({ _id: group._id }, { code: newCode() });
    res.json({ group: await present(await Group.findById(group._id), req.user) });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
