const router = require('express').Router();
const Review = require('../models/Review');
const Task = require('../models/Task');
const { protect } = require('../middleware/auth');
const { str, isClean } = require('../utils/text');

router.use(protect);

// Poster reviews the helper after completion (the unique taskId index allows one review per task)
router.post('/', async (req, res, next) => {
  try {
    const r = Number(req.body.rating);
    const comment = str(req.body.comment);
    if (!Number.isInteger(r) || r < 1 || r > 5) return res.status(400).json({ message: 'Rating must be 1-5' });
    if (comment.length > 300 || !isClean(comment)) return res.status(400).json({ message: 'Please keep the comment short and respectful' });

    const task = await Task.findOne({ _id: req.body.taskId, status: 'completed', postedBy: req.user._id, reviewed: false });
    if (!task || !task.acceptedBy) return res.status(409).json({ message: 'Task not found, not completed, or already reviewed' });

    const review = await Review.create({ taskId: task._id, reviewer: req.user._id, reviewee: task.acceptedBy, rating: r, comment });
    await Task.updateOne({ _id: task._id }, { reviewed: true });
    res.status(201).json({ review });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
