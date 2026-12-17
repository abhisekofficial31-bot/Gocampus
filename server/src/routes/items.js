// Bazaar: put something up (or ask for it), look at it, order it.
const router = require('express').Router();
const requireUpi = require('../middleware/requireUpi');
const Item = require('../models/Item');
const ItemPhoto = require('../models/ItemPhoto');
const Order = require('../models/Order');
const Group = require('../models/Group');
const User = require('../models/User');
const { protect, isAdmin } = require('../middleware/auth');
const { ratingsFor, usersById } = require('../utils/stats');
const { str, isClean, isAllowedGoods } = require('../utils/text');
const { liveFilter, hiddenFor, removeItems, cancelOrders } = require('../utils/bazaar');

router.use(protect);

const MINUTES = [15, 30, 45, 60];
const HOUR = 60 * 60000;
const PHOTO = /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/;

// Public shape of items. The room number is never included here.
async function present(items, me) {
  const people = new Map();
  const groups = new Map();
  const ownerIds = [...new Set(items.map((i) => String(i.owner)))];
  const groupIds = [...new Set(items.map((i) => i.group && String(i.group)).filter(Boolean))];
  const [owners, rating, found] = await Promise.all([
    usersById(User, ownerIds, 'name college upiId'),
    ratingsFor(ownerIds),
    groupIds.length ? Group.find({ _id: { $in: groupIds } }).select('name').lean() : [],
  ]);
  for (const [id, u] of owners) people.set(id, { _id: u._id, name: u.name, college: u.college, hasUpi: !!u.upiId, rating: rating(id) });
  for (const g of found) groups.set(String(g._id), { _id: g._id, name: g.name });
  return items.map((item) => {
    const i = item.toObject ? item.toObject() : item;
    const { room, ...rest } = i;
    const mine = String(i.owner) === String(me);
    return { ...rest, ...(mine ? { room } : {}), mine, owner: people.get(String(i.owner)) || null, group: i.group ? groups.get(String(i.group)) || null : null };
  });
}

// An order as one of its two people sees it: now they get each other's phone and the room.
async function presentOrders(orders, me) {
  const others = await usersById(User, [...new Set(orders.map((o) => String(String(o.seller) === String(me) ? o.buyer : o.seller)).filter((x) => x !== 'null' && x !== 'undefined'))], 'name phone upiId');
  return Promise.all(orders.map(async (order) => {
    const o = order.toObject ? order.toObject() : order;
    const iSell = String(o.seller) === String(me);
    const otherId = iSell ? o.buyer : o.seller;
    const open = o.status === 'reserved';
    const u = otherId && others.get(String(otherId));
    const { room, buyer, seller, ...rest } = o;
    const payTo = open && !iSell && o.pay === 'upi' && u?.upiId ? { upi: u.upiId, name: u.name } : undefined;
    return { ...rest, ...(open ? { room } : {}), iSell, ...(payTo ? { payTo } : {}), other: u ? { name: u.name, ...(open && u.phone ? { phone: u.phone } : {}) } : null };
  }));
}

router.get('/', async (req, res, next) => {
  try {
    const filter = await liveFilter(req.user);
    const { category, group, kind } = req.query;
    if (typeof category === 'string' && category) filter.category = category;
    if (kind === 'sale' || kind === 'wanted') filter.kind = kind;
    if (typeof group === 'string' && group) {
      const member = await Group.findOne({ _id: group, members: req.user._id });
      if (!member) return res.status(404).json({ message: 'Group not found' });
      filter.group = member._id;
      delete filter.$or;
    }
    let items = await Item.find(filter).sort({ createdAt: -1 }).limit(100);
    const q = str(req.query.q).slice(0, 60).toLowerCase();
    if (q) items = items.filter((i) => `${i.title} ${i.description} ${i.hostel}`.toLowerCase().includes(q));
    res.json({ items: await present(items, req.user._id) });
  } catch (e) {
    next(e);
  }
});

// My posts and my orders
router.get('/mine', async (req, res, next) => {
  try {
    const me = req.user._id;
    const [items, selling, buying] = await Promise.all([
      Item.find({ owner: me, status: 'active' }).sort({ createdAt: -1 }).limit(50),
      Order.find({ seller: me }).sort({ createdAt: -1 }).limit(50),
      Order.find({ buyer: me }).sort({ createdAt: -1 }).limit(50),
    ]);
    res.json({ items: await present(items, me), selling: await presentOrders(selling, me), buying: await presentOrders(buying, me) });
  } catch (e) {
    next(e);
  }
});

router.post('/', requireUpi, async (req, res, next) => {
  try {
    const me = req.user._id;
    const [title, description, hostel, room, timing] = ['title', 'description', 'hostel', 'room', 'timing'].map((k) => str(req.body[k]));
    const kind = req.body.kind === 'wanted' ? 'wanted' : 'sale';
    if (!isClean(title, description, hostel, room, timing) || !isAllowedGoods(title, description)) {
      return res.status(400).json({ message: 'This cannot be sold on GoCampus. Please read the community rules.' });
    }
    const minutes = Number(req.body.minutes);
    if (!MINUTES.includes(minutes)) return res.status(400).json({ message: 'Choose up to 1 hour' });
    const photos = Array.isArray(req.body.photos) ? req.body.photos : [];
    if (photos.length > 3 || photos.some((p) => typeof p !== 'string' || p.length > 600000 || !PHOTO.test(p))) {
      return res.status(400).json({ message: 'Add up to 3 photos, each a small JPEG' });
    }
    // independent checks run together, not one after another
    const [g, , live] = await Promise.all([
      req.body.group ? Group.findOne({ _id: req.body.group, members: me }) : null,
      // old posts that ended days ago are cleared away to save space
      removeItems({ owner: me, status: 'active', expiresAt: { $lt: new Date(Date.now() - 72 * HOUR) } }),
      Item.countDocuments({ owner: me, status: 'active', expiresAt: { $gt: new Date() } }),
    ]);
    if (req.body.group && !g) return res.status(404).json({ message: 'Group not found' });
    const group = g ? g._id : null;
    if (live >= 10) return res.status(429).json({ message: 'You can have 10 posts up at a time.' });

    const qty = kind === 'wanted' ? 1 : (req.body.qty === undefined ? 1 : Number(req.body.qty));
    if (!Number.isInteger(qty)) return res.status(400).json({ message: 'How many must be a whole number' });
    const item = await Item.create({
      owner: me, kind, title, description, hostel, room, timing, group,
      price: Number(req.body.price), qty, left: qty, category: req.body.category || 'other',
      photoCount: photos.length, expiresAt: new Date(Date.now() + minutes * 60000),
    });
    if (photos.length) await ItemPhoto.insertMany(photos.map((data, index) => ({ item: item._id, index, data })));
    res.status(201).json({ item: (await present([item], me))[0] });
  } catch (e) {
    next(e);
  }
});

// The item if this user may see it: live in the Bazaar, their own, or one they have an order on
async function findVisible(req) {
  const live = await Item.findOne({ ...(await liveFilter(req.user)), _id: req.params.id });
  if (live) return live;
  const item = await Item.findById(req.params.id);
  if (!item) return null;
  if (String(item.owner) === String(req.user._id) || isAdmin(req.user)) return item;
  const mine = await Order.findOne({ item: item._id, $or: [{ buyer: req.user._id }, { seller: req.user._id }] });
  return mine ? item : null;
}

router.get('/:id', async (req, res, next) => {
  try {
    const item = await findVisible(req);
    if (!item || item.status !== 'active') return res.status(404).json({ message: 'This is no longer available' });
    res.json({ item: (await present([item], req.user._id))[0] });
  } catch (e) {
    next(e);
  }
});

router.get('/:id/photos', async (req, res, next) => {
  try {
    const item = await findVisible(req);
    if (!item) return res.status(404).json({ message: 'This is no longer available' });
    const photos = await ItemPhoto.find({ item: item._id }).sort({ index: 1 }).lean();
    res.json({ photos: photos.map((p) => p.data) });
  } catch (e) {
    next(e);
  }
});

// Add time. A post can never have more than an hour left.
router.post('/:id/extend', async (req, res, next) => {
  try {
    const minutes = Number(req.body.minutes);
    if (!MINUTES.includes(minutes)) return res.status(400).json({ message: 'Choose up to 1 hour' });
    const mine = { _id: req.params.id, owner: req.user._id, status: 'active', left: { $gt: 0 } };
    const item = await Item.findOne(mine);
    if (!item) return res.status(409).json({ message: 'This post can no longer be extended' });
    const from = Math.max(Date.now(), new Date(item.expiresAt).getTime());
    const expiresAt = new Date(Math.min(from + minutes * 60000, Date.now() + HOUR));
    const updated = await Item.findOneAndUpdate(mine, { expiresAt }, { new: true });
    if (!updated) return res.status(409).json({ message: 'This post can no longer be extended' });
    res.json({ item: (await present([updated], req.user._id))[0] });
  } catch (e) {
    next(e);
  }
});

// Cancel my post. Orders already placed stay, so they can still be delivered or cancelled.
router.delete('/:id', async (req, res, next) => {
  try {
    const item = await Item.findOne({ _id: req.params.id, owner: req.user._id });
    if (!item) return res.status(404).json({ message: 'Not found' });
    await removeItems({ _id: item._id });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// "I'll buy it" on a sale, or "I have it" on a wanted post
router.post('/:id/order', requireUpi, async (req, res, next) => {
  try {
    const me = req.user._id;
    const qty = (req.body.qty === undefined ? 1 : Number(req.body.qty));
    if (!Number.isInteger(qty) || qty < 1) return res.status(400).json({ message: 'Choose how many' });
    const open = await Order.countDocuments({ status: 'reserved', $or: [{ buyer: me }, { seller: me }] });
    if (open >= 20) return res.status(429).json({ message: 'Finish some of your open orders first.' });
    // one conditional update, so the same stock cannot be taken twice
    const live = await liveFilter(req.user);
    live.owner = { $nin: [me, ...(await hiddenFor(req.user))] };
    const item = await Item.findOneAndUpdate({ ...live, _id: req.params.id, left: { $gt: qty - 1 } }, { $inc: { left: -qty } }, { new: true });
    if (!item) return res.status(409).json({ message: 'Sorry, that is no longer available' });
    const wanted = item.kind === 'wanted';
    const total = item.price * qty;
    const pay = wanted ? 'cash' : req.body.pay;
    const undo = () => Item.updateOne({ _id: item._id }, { $inc: { left: qty } });
    if (!['balance', 'upi', 'cash'].includes(pay) || (!wanted && pay === 'cash')) {
      await undo();
      return res.status(400).json({ message: 'Choose how to pay' });
    }
    if (pay === 'upi') {
      const seller = await User.findById(item.owner).select('upiId').lean();
      if (!seller?.upiId) {
        await undo();
        return res.status(400).json({ message: 'This seller has not added a UPI ID. Pay by balance instead.' });
      }
    }
    if (pay === 'balance') {
      // take the money only if the balance covers it
      const paid = await User.findOneAndUpdate({ _id: me, balance: { $gte: total } }, { $inc: { balance: -total } }, { new: true });
      if (!paid) {
        await undo();
        return res.status(402).json({ message: 'Your balance is too low for this' });
      }
    }
    let order;
    try {
      order = await Order.create({
        item: item._id, qty, title: item.title, category: item.category, price: item.price,
        hostel: item.hostel, room: item.room, timing: item.timing,
        pay, total, buyer: wanted ? item.owner : me, seller: wanted ? me : item.owner,
      });
    } catch (e) {
      if (pay === 'balance') await User.updateOne({ _id: me }, { $inc: { balance: total } });
      await undo();
      throw e;
    }
    res.status(201).json({ order: (await presentOrders([order], me))[0] });
  } catch (e) {
    next(e);
  }
});

// cancel: either person. delivered: the person handing it over.
router.patch('/orders/:id/:action', async (req, res, next) => {
  try {
    const me = req.user._id;
    const { id, action } = req.params;
    if (action === 'cancel') {
      const order = await Order.findOne({ _id: id, status: 'reserved', $or: [{ buyer: me }, { seller: me }] });
      if (!order) return res.status(409).json({ message: 'This order cannot be cancelled' });
      await cancelOrders({ _id: order._id });
    } else if (action === 'delivered') {
      const done = await Order.findOneAndUpdate({ _id: id, status: 'reserved', seller: me }, { status: 'delivered' }, { new: true });
      if (!done) return res.status(409).json({ message: 'Only the person handing it over can mark this' });
      // balance payments reach the seller now that it is handed over
      if (done.pay === 'balance') await User.updateOne({ _id: me }, { $inc: { balance: done.total } });
    } else {
      return res.status(404).json({ message: 'Route not found' });
    }
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
