const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const User = require('../models/User');
const Order = require('../models/Order');
const NailScan = require('../models/NailScan');
const requireAdmin = require('../middleware/auth');
const { UPLOAD_DIR } = require('./scans');
const { asyncHandler, ApiError } = require('../utils');
const { isConfigured, sendOrderConfirmed } = require('../services/mailer');
const { SIZE_CHART } = require('../config/sizes');

const FLOW = ['placed', 'confirmed', 'packing', 'shipped', 'out_for_delivery', 'delivered'];

router.post('/login', asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: String(req.body.email || '').toLowerCase(), role: 'admin' });
  const ok = user && await bcrypt.compare(String(req.body.password || ''), user.passwordHash);
  if (!ok) throw new ApiError(401, 'Wrong email or password');
  const token = jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '8h' });
  res.json({ token });
}));

router.use(requireAdmin);

// ---- orders
router.get('/orders', asyncHandler(async (req, res) => {
  const q = {};
  if (Order.STATUSES.includes(req.query.status)) q.status = req.query.status;
  if (req.query.search) {
    const s = String(req.query.search).trim();
    q.$or = [{ reference: s.toUpperCase() }, { 'customer.phone': s }];
  }
  const orders = await Order.find(q).sort({ createdAt: -1 }).limit(100).lean();
  res.json(orders);
}));

router.get('/orders/:reference', asyncHandler(async (req, res) => {
  const o = await Order.findOne({ reference: req.params.reference.toUpperCase() }).lean();
  if (!o) throw new ApiError(404, 'Order not found');
  res.json(o);
}));

// Move an order forward: packing -> shipped -> out_for_delivery -> delivered (or cancel before shipping)
router.patch('/orders/:reference/status', asyncHandler(async (req, res) => {
  const order = await Order.findOne({ reference: req.params.reference.toUpperCase() });
  if (!order) throw new ApiError(404, 'Order not found');
  const next = req.body.status;
  if (!Order.STATUSES.includes(next)) throw new ApiError(400, 'Unknown status');
  const cur = FLOW.indexOf(order.status);
  if (['delivered', 'cancelled'].includes(order.status)) throw new ApiError(409, `Order is already ${order.status}`);
  if (next === 'cancelled') {
    if (cur >= FLOW.indexOf('shipped')) throw new ApiError(409, 'Cannot cancel after shipping');
  } else if (FLOW.indexOf(next) <= cur) {
    throw new ApiError(409, 'Status can only move forward');
  }
  order.status = next;
  if (req.body.courier) order.courier = String(req.body.courier).slice(0, 60);
  if (req.body.trackingNumber) order.trackingNumber = String(req.body.trackingNumber).slice(0, 60);
  order.statusHistory.push({ status: next, note: String(req.body.note || '').slice(0, 200) });
  await order.save();

  // Customer gets a short confirmation email when the admin confirms the order
  let emailStatus = 'not_needed';
  if (next === 'confirmed') {
    if (!order.customer.email) emailStatus = 'no_email';
    else if (order.confirmationEmailSent) emailStatus = 'already_sent';
    else if (!isConfigured()) emailStatus = 'not_configured';
    else {
      try {
        await sendOrderConfirmed(order);
        order.confirmationEmailSent = true;
        await order.save();
        emailStatus = 'sent';
      } catch (e) {
        console.error('EMAIL ERROR:', e.message);
        emailStatus = 'failed';
      }
    }
  }
  res.json({ ...order.toObject(), emailStatus });
}));

// ---- nail scans (team review)
router.get('/scans', asyncHandler(async (req, res) => {
  const q = ['ai_measured', 'needs_retake', 'team_verified'].includes(req.query.status) ? { status: req.query.status } : {};
  res.json(await NailScan.find(q).sort({ createdAt: -1 }).limit(100).select('-nails.keypoints').lean());
}));

router.get('/scans/:scanId/image', asyncHandler(async (req, res) => {
  const scan = await NailScan.findOne({ publicId: req.params.scanId });
  if (!scan) throw new ApiError(404, 'Scan not found');
  res.sendFile(path.join(UPLOAD_DIR, path.basename(scan.imageFile)));
}));

// Team corrects sizes after looking at the photo: { nails: [{finger:"thumb", size:1}], verified: true }
router.patch('/scans/:scanId', asyncHandler(async (req, res) => {
  const scan = await NailScan.findOne({ publicId: req.params.scanId });
  if (!scan) throw new ApiError(404, 'Scan not found');
  const valid = new Set(SIZE_CHART.map(s => s.size));
  for (const o of Array.isArray(req.body.nails) ? req.body.nails : []) {
    const nail = scan.nails.find(n => n.finger === o.finger);
    if (nail && valid.has(o.size)) nail.size = o.size;
  }
  if (req.body.verified === true) scan.status = 'team_verified';
  await scan.save();
  // Keep the order's permanent sizing snapshot in sync with team-verified sizes.
  await Order.updateMany({ scanPublicId: scan.publicId }, { $set: {
    'nailSizing.source': 'ai',
    'nailSizing.scanStatus': scan.status,
    'nailSizing.nails': scan.nails.map(n => ({ finger: n.finger, size: n.size, widthMm: n.widthMm, lengthMm: n.lengthMm, altSize: n.altSize, borderline: n.borderline }))
  }});
  res.json(scan);
}));

module.exports = router;
