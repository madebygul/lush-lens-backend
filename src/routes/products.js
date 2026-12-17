const router = require('express').Router();
const Product = require('../models/Product');
const { asyncHandler, ApiError } = require('../utils');

router.get('/', asyncHandler(async (req, res) => {
  const q = { active: true };
  if (['royal', 'nude', 'cherry'].includes(req.query.category)) q.category = req.query.category;
  res.json(await Product.find(q).sort({ category: 1, code: 1 }).select('-__v -createdAt -updatedAt').lean());
}));

router.get('/:code', asyncHandler(async (req, res) => {
  const p = await Product.findOne({ code: req.params.code, active: true }).select('-__v').lean();
  if (!p) throw new ApiError(404, 'Design not found');
  res.json(p);
}));

module.exports = router;
