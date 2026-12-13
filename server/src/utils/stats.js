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
