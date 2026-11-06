const router = require('express').Router();
const Review = require('../models/Review');
const Task = require('../models/Task');
const User = require('../models/User');
const { protect } = require('../middleware/auth');

router.use(protect);

// Poster reviews the helper after completion (one review per task)
router.post('/', async (req, res, next) => {
  try {
    const { taskId, rating, comment } = req.body;
    const r = Number(rating);
    if (!(r >= 1 && r <= 5)) return res.status(400).json({ message: 'Rating must be 1-5' });

    // Claim the review slot atomically so double-submits can't double-count
    const task = await Task.findOneAndUpdate(
      { _id: taskId, status: 'completed', postedBy: req.user._id, reviewed: false },
      { reviewed: true },
      { new: true }
    );
    if (!task) return res.status(409).json({ message: 'Task not found, not completed, or already reviewed' });

    const review = await Review.create({
      taskId, reviewer: req.user._id, reviewee: task.acceptedBy, rating: r, comment,
    });

    const helper = await User.findById(task.acceptedBy);
    const total = helper.rating * helper.ratingCount + r;
    helper.ratingCount += 1;
    helper.rating = Math.round((total / helper.ratingCount) * 10) / 10;
    await helper.save();

    res.status(201).json({ review });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
