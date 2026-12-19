const router = require('express').Router();
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Task = require('../models/Task');
const Review = require('../models/Review');
const Report = require('../models/Report');
const Group = require('../models/Group');
const Order = require('../models/Order');
const { protect, isAdmin } = require('../middleware/auth');
const { removeItems, cancelOrders, leaveGroup } = require('../utils/bazaar');
const { statsFor } = require('../utils/stats');
const { str, isClean } = require('../utils/text');

const sign = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '30d' });

const publicUser = async (u) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  college: u.college,
  phone: u.phone,
  isAdmin: isAdmin(u),
  ...(await statsFor(u._id)),
});

const validPhone = (p) => !p || /^\+?\d{10,14}$/.test(p);

router.post('/register', async (req, res, next) => {
  try {
    const [name, email, college, phone] = ['name', 'email', 'college', 'phone'].map((k) => str(req.body[k]));
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    if (!name || !email || !password) return res.status(400).json({ message: 'Name, email and password are required' });
    if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ message: 'Enter a valid email' });
    if (password.length < 6) return res.status(400).json({ message: 'Password must be at least 6 characters' });
    if (!validPhone(phone)) return res.status(400).json({ message: 'Enter a valid phone number' });
    if (req.body.acceptTerms !== true) return res.status(400).json({ message: 'Please accept the Terms and Privacy Policy' });
    if (!isClean(name, college)) return res.status(400).json({ message: 'Please use a respectful name' });

    if (await User.findOne({ email: email.toLowerCase() })) {
      return res.status(409).json({ message: 'Email already registered' });
    }
    const user = await User.create({ name, email, password, college, phone, acceptedTermsAt: new Date() });
    res.status(201).json({ token: sign(user._id), user: await publicUser(user) });
  } catch (e) {
    next(e);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const email = str(req.body.email).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    if (!email || !password) return res.status(400).json({ message: 'Email and password are required' });

    const user = await User.findOne({ email }).select('+password');
    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }
    if (user.banned) return res.status(403).json({ message: 'This account has been suspended.' });
    res.json({ token: sign(user._id), user: await publicUser(user) });
  } catch (e) {
    next(e);
  }
});

router.get('/me', protect, async (req, res, next) => {
  try {
    const posted = await Task.countDocuments({ postedBy: req.user._id });
    res.json({ user: { ...(await publicUser(req.user)), posted } });
  } catch (e) {
    next(e);
  }
});

// Delete my account and personal data (required by both app stores)
const Withdrawal = require('../models/Withdrawal');
const PeerAvailability = require('../models/PeerAvailability');
const AvailabilityHistory = require('../models/AvailabilityHistory');
router.delete('/me', protect, async (req, res, next) => {
  try {
    const me = await User.findById(req.user._id).select('+password');
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    if (!(await me.matchPassword(password))) return res.status(400).json({ message: 'Wrong password' });
    const id = me._id;
    if (me.balance > 0) return res.status(400).json({ message: 'Withdraw your balance first, then delete the account.' });
    if (await Withdrawal.countDocuments({ user: id, status: 'pending' })) return res.status(400).json({ message: 'You have a withdrawal waiting to be paid. Delete the account after it is paid.' });
    if (await Order.countDocuments({ buyer: id, status: 'reserved', pay: 'balance' })) return res.status(400).json({ message: 'Finish or cancel your open orders paid by balance first.' });
    // tasks I was helping with go back to open; my unfinished tasks are removed
    await Task.updateMany({ acceptedBy: id, status: 'accepted' }, { status: 'pending', acceptedBy: null });
    await Task.deleteMany({ postedBy: id, status: { $ne: 'completed' } });
    // completed history stays for the other person, without any link to me
    await Task.updateMany({ postedBy: id }, { postedBy: null, title: 'Deleted task', description: '', location: 'Removed' });
    await Task.updateMany({ acceptedBy: id }, { acceptedBy: null });
    await Review.deleteMany({ reviewee: id });
    await Review.updateMany({ reviewer: id }, { comment: '' });
    await Report.deleteMany({ reporter: id });
    // Bazaar: open orders are cancelled, my posts, photos and group memberships go
    await cancelOrders({ $or: [{ buyer: id }, { seller: id }] });
    await removeItems({ owner: id });
    for (const group of await Group.find({ members: id })) await leaveGroup(group, id);
    await Order.updateMany({ buyer: id }, { buyer: null });
    await Order.updateMany({ seller: id }, { seller: null, room: '', hostel: '', timing: '' });
    await User.updateMany({ blocked: id }, { $pull: { blocked: id } });
    await PeerAvailability.deleteMany({ user: id });
    await AvailabilityHistory.deleteMany({ user: id });
    await User.deleteOne({ _id: id });
    res.json({ deleted: true });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
