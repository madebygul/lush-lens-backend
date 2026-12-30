const mongoose = require('mongoose');

const STATUSES = ['placed', 'confirmed', 'packing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'];

const schema = new mongoose.Schema({
  reference: { type: String, required: true, unique: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },   // set when a logged-in customer orders
  customer: {
    name: String, phone: { type: String, index: true }, email: String, address: String, city: String, notes: String
  },
  items: [{
    code: String, name: String, category: String,
    unitPrice: Number, quantity: Number
  }],
  paymentMethod: { type: String, enum: ['Cash on Delivery', 'Bank transfer'], default: 'Cash on Delivery' },
  subtotal: Number,
  shippingFee: { type: Number, default: 0 },
  total: Number,
  scanPublicId: String,                                               // nail-size scan attached to this order
  nailSizing: {
    source: { type: String, enum: ['ai', 'manual'] },
    scanStatus: String,
    nails: [{ finger: String, size: Number, widthMm: Number, lengthMm: Number, altSize: Number, borderline: Boolean, _id: false }]
  },                                                               // immutable sizing snapshot saved with this order
  status: { type: String, enum: STATUSES, default: 'placed', index: true },
  statusHistory: [{ status: String, note: String, at: { type: Date, default: Date.now }, _id: false }],
  courier: String,
  trackingNumber: String,
  confirmationEmailSent: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model('Order', schema);
module.exports.STATUSES = STATUSES;
