const mongoose = require('mongoose');
const pt = { type: [Number], default: undefined };
const nailSchema = new mongoose.Schema({
  finger: String,
  widthMm: Number,
  lengthMm: Number,
  size: Number,
  altSize: Number,
  borderline: Boolean,
  keypoints: { edgeLeft: pt, edgeRight: pt, cuticle: pt, tip: pt }   // normalized 0..1, used for try-on
}, { _id: false });

const schema = new mongoose.Schema({
  publicId: { type: String, required: true, unique: true },          // random token the customer holds
  phone: String,
  imageFile: { type: String, required: true },                        // private, only admins can view it
  hand: { type: String, default: 'unknown' },
  coin: String,                                                       // which coin the customer chose
  coinDiameterMm: Number,
  mmPerPixel: Number,
  nails: [nailSchema],
  issues: [String],
  status: { type: String, enum: ['ai_measured', 'needs_retake', 'team_verified'], default: 'ai_measured', index: true }
}, { timestamps: true });
module.exports = mongoose.model('NailScan', schema);
