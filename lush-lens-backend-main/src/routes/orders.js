const router = require('express').Router();
const crypto = require('crypto');
const Order = require('../models/Order');
const Product = require('../models/Product');
const NailScan = require('../models/NailScan');
const { asyncHandler, ApiError, normalizePhone, str } = require('../utils');
const { optionalCustomer } = require('../middleware/auth');

async function newReference() {
  for (let i = 0; i < 5; i++) {
    const ref = 'LL-' + crypto.randomBytes(4).toString('hex').toUpperCase();
    if (!(await Order.exists({ reference: ref }))) return ref;
  }
  throw new ApiError(500, 'Could not create order reference');
}

// Place an order. Prices are ALWAYS taken from the database, never from the browser.
router.post('/', optionalCustomer, asyncHandler(async (req, res) => {
  const b = req.body || {};
  const c = b.customer || {};
  const name = str(c.name, 2, 80), address = str(c.address, 10, 300), city = str(c.city, 2, 60);
  const phone = normalizePhone(c.phone);
  const notes = c.notes ? str(c.notes, 0, 500) : '';
  const email = c.email ? String(c.email).trim().toLowerCase() : '';
  if (email && (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new ApiError(400, 'Please enter a valid email address, or leave it empty');
  if (!name || !address || !city) throw new ApiError(400, 'Please fill in name, complete address and city');
  if (!phone) throw new ApiError(400, 'Please enter a valid Pakistani mobile number (03XXXXXXXXX)');
  if (notes === null) throw new ApiError(400, 'Order notes are too long');

  if (!Array.isArray(b.items) || b.items.length < 1 || b.items.length > 30) throw new ApiError(400, 'Your bag is empty');
  const qtyByCode = new Map();
  for (const it of b.items) {
    const q = Number(it.quantity);
    if (typeof it.id !== 'string' || !Number.isInteger(q) || q < 1 || q > 10) throw new ApiError(400, 'Invalid item in your bag');
    qtyByCode.set(it.id, (qtyByCode.get(it.id) || 0) + q);
  }
  const products = await Product.find({ code: { $in: [...qtyByCode.keys()] }, active: true });
  if (products.length !== qtyByCode.size) throw new ApiError(400, 'One of the designs is no longer available');

  const items = products.map(p => ({
    code: p.code, name: p.name, category: p.category, unitPrice: p.price, quantity: qtyByCode.get(p.code)
  }));
  const subtotal = items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const shippingFee = Number(process.env.SHIPPING_FEE) || 0;

  let scanPublicId;
  let nailSizing;
  const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
  if (b.nailSizing && b.nailSizing.source === 'manual') {
    const submitted = Array.isArray(b.nailSizing.nails) ? b.nailSizing.nails : [];
    const byFinger = new Map(submitted.map(n => [String(n.finger || '').toLowerCase(), Number(n.size)]));
    if (submitted.length !== 5 || FINGERS.some(f => !byFinger.has(f) || !submitted.some(n => String(n.finger || '').toLowerCase() === f && Number.isInteger(n.size)) || !Number.isInteger(byFinger.get(f)) || byFinger.get(f) < 0 || byFinger.get(f) > 9)) {
      throw new ApiError(400, 'Please select a nail size (0–9) for all five fingers');
    }
    nailSizing = { source: 'manual', scanStatus: 'customer_selected', nails: FINGERS.map(f => ({ finger: f, size: byFinger.get(f) })) };
  } else if (b.scanId) {
    const scan = await NailScan.findOne({ publicId: String(b.scanId) });
    if (!scan) throw new ApiError(400, 'Nail scan not found');
    scanPublicId = scan.publicId;
    nailSizing = {
      source: 'ai', scanStatus: scan.status,
      nails: scan.nails.map(n => ({ finger: n.finger, size: n.size, widthMm: n.widthMm, lengthMm: n.lengthMm, altSize: n.altSize, borderline: n.borderline }))
    };
  } else {
    throw new ApiError(400, 'Please measure your nails or select sizes manually before placing your order');
  }

  const order = await Order.create({
    reference: await newReference(),
    user: req.userId,
    customer: { name, phone, email, address, city, notes },
    items,
    paymentMethod: b.paymentMethod === 'Bank transfer' ? 'Bank transfer' : 'Cash on Delivery',
    subtotal, shippingFee, total: subtotal + shippingFee,
    scanPublicId,
    nailSizing,
    statusHistory: [{ status: 'placed', note: 'Order received' }]
  });
  res.status(201).json({ reference: order.reference, total: order.total, status: order.status });
}));

// Customer tracking: needs BOTH the reference and the phone number used at checkout
router.get('/track/:reference', asyncHandler(async (req, res) => {
  const phone = normalizePhone(req.query.phone);
  const order = phone && await Order.findOne({ reference: String(req.params.reference).toUpperCase(), 'customer.phone': phone });
  if (!order) throw new ApiError(404, 'No order found with that reference and phone number');
  res.json({
    reference: order.reference,
    status: order.status,
    statusHistory: order.statusHistory,
    courier: order.courier || null,
    trackingNumber: order.trackingNumber || null,
    items: order.items.map(i => ({ name: i.name, category: i.category, quantity: i.quantity })),
    total: order.total,
    placedAt: order.createdAt
  });
}));

module.exports = router;
