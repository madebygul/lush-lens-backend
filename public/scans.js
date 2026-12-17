const router = require('express').Router();
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const NailScan = require('../models/NailScan');
const { measureNails } = require('../services/nailMeasure');
const { COINS } = require('../config/coins');
const { asyncHandler, ApiError, normalizePhone } = require('../utils');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => EXT[file.mimetype] ? cb(null, true) : cb(new ApiError(400, 'Please upload a JPG, PNG or WebP photo'))
});

const publicView = s => ({
  scanId: s.publicId, status: s.status, hand: s.hand, issues: s.issues,
  coinDiameterMm: s.coinDiameterMm,
  nails: s.nails.map(n => ({
    finger: n.finger, widthMm: n.widthMm, lengthMm: n.lengthMm, size: n.size, altSize: n.altSize,
    borderline: n.borderline, keypoints: n.keypoints
  }))
});

// Customer uploads a hand photo with the coin
router.post('/', upload.single('photo'), asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, 'Please attach a photo (field name: photo)');
  const coinKey = String(req.body.coin || '');
  if (coinKey && !COINS[coinKey]) throw new ApiError(400, 'Unknown coin selected');
  const coinMm = coinKey ? COINS[coinKey].diameterMm : Number(process.env.COIN_DIAMETER_MM);
  if (!coinMm) throw new ApiError(400, 'Please choose which coin you used in the photo');

  let result;
  try {
    result = await measureNails(req.file.buffer, req.file.mimetype, coinMm);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    console.error('SCAN ERROR (measuring):', e);
    throw new ApiError(502, 'Measuring failed. Please try another photo. (Details are in the server terminal.)');
  }

  const filename = crypto.randomBytes(16).toString('hex') + '.' + EXT[req.file.mimetype];
  try {
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    await fs.writeFile(path.join(UPLOAD_DIR, filename), req.file.buffer);
  } catch (e) {
    console.error('SCAN ERROR (saving photo file):', e);
    throw new ApiError(500, 'Photo could not be saved on the server. (Details are in the server terminal.)');
  }

  let scan;
  try {
  scan = await NailScan.create({
    publicId: crypto.randomBytes(12).toString('hex'),
    phone: normalizePhone(req.body.phone) || undefined,
    imageFile: filename,
    hand: result.hand,
    coin: coinKey || 'env_default',
    coinDiameterMm: coinMm,
    mmPerPixel: result.mmPerPixel,
    nails: result.nails,
    issues: result.issues,
    status: result.status
  });
  } catch (e) {
    console.error('SCAN ERROR (saving):', e);
    throw new ApiError(500, 'Scan could not be saved. (Details are in the server terminal.)');
  }
  res.status(201).json(publicView(scan));
}));

// List of coins for the dropdown (must stay above /:scanId)
router.get('/coins', (req, res) => res.json(Object.entries(COINS).map(([key, c]) => ({ key, label: c.label }))));

router.get('/:scanId', asyncHandler(async (req, res) => {
  const scan = await NailScan.findOne({ publicId: String(req.params.scanId) });
  if (!scan) throw new ApiError(404, 'Scan not found');
  res.json(publicView(scan));
}));

module.exports = router;
module.exports.UPLOAD_DIR = UPLOAD_DIR;
