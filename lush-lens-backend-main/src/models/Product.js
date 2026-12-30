const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  code: { type: String, required: true, unique: true },          // e.g. "royal-1" (same ids the front end already uses)
  category: { type: String, enum: ['royal', 'nude', 'cherry'], required: true, index: true },
  name: { type: String, required: true },
  price: { type: Number, required: true, min: 0 },
  image: { type: String, default: '' },                           // product photo path under /public
  nailTexture: { type: String, default: '' },                     // optional: transparent PNG of ONE nail, gives much better try-on
  active: { type: Boolean, default: true }
}, { timestamps: true });
module.exports = mongoose.model('Product', schema);
