const Item = require('../models/Item');
const ItemPhoto = require('../models/ItemPhoto');
const Order = require('../models/Order');
const Group = require('../models/Group');
const User = require('../models/User');

// ids I blocked plus ids that blocked me
exports.hiddenFor = async (user) => {
  const blockedMe = await User.find({ blocked: user._id }).select('_id').lean();
  return [...(user.blocked || []), ...blockedMe.map((u) => u._id)];
};

const myGroupIds = async (userId) => (await Group.find({ members: userId }).select('_id').lean()).map((g) => g._id);
exports.myGroupIds = myGroupIds;

// What this user is allowed to see in the Bazaar right now
exports.liveFilter = async (user) => ({
  status: 'active',
  left: { $gt: 0 },
  expiresAt: { $gt: new Date() },
  owner: { $nin: await exports.hiddenFor(user) },
  $or: [{ group: null }, { group: { $in: await myGroupIds(user._id) } }],
});

// Take items off the Bazaar and free the space their photos used
exports.removeItems = async (filter) => {
  const items = await Item.find(filter).select('_id').lean();
  const ids = items.map((i) => i._id);
  if (!ids.length) return;
  await Item.updateMany({ _id: { $in: ids } }, { status: 'removed', photoCount: 0 });
  await ItemPhoto.deleteMany({ item: { $in: ids } });
};

// Cancel open orders and put the stock back
exports.cancelOrders = async (filter) => {
  const orders = await Order.find({ ...filter, status: 'reserved' }).lean();
  for (const o of orders) {
    const done = await Order.findOneAndUpdate({ _id: o._id, status: 'reserved' }, { status: 'cancelled' }, { new: true });
    if (!done) continue;
    await Item.updateOne({ _id: o.item }, { $inc: { left: o.qty } });
    // money held for this order goes back to the buyer
    if (o.pay === 'balance' && o.buyer) await User.updateOne({ _id: o.buyer }, { $inc: { balance: o.total } });
  }
};

// Leaving a group takes my posts out of it. The owner role passes on, and an empty group is deleted.
exports.leaveGroup = async (group, userId) => {
  await exports.removeItems({ group: group._id, owner: userId, status: 'active' });
  const members = group.members.filter((m) => String(m) !== String(userId));
  if (!members.length) return Group.deleteOne({ _id: group._id });
  const change = { $pull: { members: userId } };
  if (String(group.owner) === String(userId)) change.owner = members[0];
  return Group.updateOne({ _id: group._id }, change);
};
