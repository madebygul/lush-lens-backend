const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  name: { type: String, trim: true },
  fatherName: { type: String, trim: true },
  phone: { type: String, trim: true },
  age: Number,
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['admin', 'customer'], default: 'customer' }
}, { timestamps: true });
module.exports = mongoose.model('User', schema);
