const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Order = require('../models/Order');
const { requireCustomer } = require('../middleware/auth');
const { asyncHandler, ApiError, normalizePhone, str } = require('../utils');

const token = u => jwt.sign({ sub: u.id, role: 'customer' }, process.env.JWT_SECRET, { expiresIn: '7d' });
const profile = u => ({ name: u.name, fatherName: u.fatherName, email: u.email, phone: u.phone, age: u.age });

// SIGNUP: check the data, hash the password with bcrypt, save the user
router.post('/signup', asyncHandler(async (req, res) => {
  const b = req.body || {};
  const name = str(b.name, 2, 80);
  const fatherName = b.fatherName ? str(b.fatherName, 2, 80) : '';
  const email = String(b.email || '').trim().toLowerCase();
  const phone = normalizePhone(b.phone);
  const age = b.age === undefined || b.age === '' ? undefined : Number(b.age);

  if (!name || fatherName === null) throw new ApiError(400, 'Please enter a valid name');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) throw new ApiError(400, 'Please enter a valid email');
  if (!phone) throw new ApiError(400, 'Please enter a valid mobile number (03XXXXXXXXX)');
  if (age !== undefined && (!Number.isInteger(age) || age < 1 || age > 120)) throw new ApiError(400, 'Please enter a valid age');
  if (typeof b.password !== 'string' || b.password.length < 8 || b.password.length > 72) throw new ApiError(400, 'Password must be 8 to 72 characters');
  if (b.password !== b.confirmPassword) throw new ApiError(400, 'Passwords do not match');

  if (await User.exists({ email })) throw new ApiError(409, 'Email already registered');
  let user;
  try {
    user = await User.create({ name, fatherName, email, phone, age, passwordHash: await bcrypt.hash(b.password, 10), role: 'customer' });
  } catch (e) {
    if (e.code === 11000) throw new ApiError(409, 'Email already registered');
    throw e;
  }
  res.status(201).json({ message: 'Signup successful', token: token(user), user: profile(user) });
}));

// LOGIN: find the user, compare the typed password with the stored hash
router.post('/login', asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const user = await User.findOne({ email });
  const ok = user && await bcrypt.compare(String(req.body.password || ''), user.passwordHash);
  if (!ok) throw new ApiError(401, 'Invalid email or password');
  if (user.role === 'admin') {   // the owner can use this same login page; it opens the admin page
    return res.json({ admin: true, token: jwt.sign({ sub: user.id, role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '8h' }) });
  }
  res.json({ message: 'Login successful. Welcome, ' + user.name + '!', token: token(user), user: profile(user) });
}));

router.get('/me', requireCustomer, asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw new ApiError(401, 'Please log in');
  res.json(profile(user));
}));

router.get('/me/orders', requireCustomer, asyncHandler(async (req, res) => {
  const orders = await Order.find({ user: req.userId }).sort({ createdAt: -1 }).limit(50).lean();
  res.json(orders.map(o => ({
    reference: o.reference, status: o.status, total: o.total, createdAt: o.createdAt,
    items: o.items.map(i => ({ name: i.name, category: i.category, quantity: i.quantity }))
  })));
}));

module.exports = router;
