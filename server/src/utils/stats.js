const Task = require('../models/Task');
const Review = require('../models/Review');

// Earnings and ratings are calculated from tasks and reviews, so they can never drift out of step.
exports.statsFor = async (userId) => {
  const [done, reviews] = await Promise.all([
    Task.find({ acceptedBy: userId, status: 'completed' }).select('budget').lean(),
    Review.find({ reviewee: userId }).select('rating').lean(),
  ]);
  const sum = reviews.reduce((s, r) => s + r.rating, 0);
  return {
    totalTasks: done.length,
    earnings: done.reduce((s, t) => s + t.budget, 0),
    ratingCount: reviews.length,
    rating: reviews.length ? Math.round((sum / reviews.length) * 10) / 10 : 0,
  };
};

// Many people at once, in two queries however long the list is (lists are refreshed every few seconds)
exports.ratingsFor = async (ids) => {
  const reviews = ids.length ? await Review.find({ reviewee: { $in: ids } }).select('reviewee rating').lean() : [];
  const sums = new Map();
  for (const r of reviews) {
    const s = sums.get(String(r.reviewee)) || { sum: 0, n: 0 };
    s.sum += r.rating; s.n += 1; sums.set(String(r.reviewee), s);
  }
  return (id) => { const s = sums.get(String(id)); return s ? Math.round((s.sum / s.n) * 10) / 10 : 0; };
};

exports.usersById = async (User, ids, fields) => {
  const list = ids.length ? await User.find({ _id: { $in: ids } }).select(fields).lean() : [];
  return new Map(list.map((u) => [String(u._id), u]));
};
