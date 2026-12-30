require('dotenv').config();
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const connectDB = require('./src/config/db');

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 24) {
  console.error('Set a long JWT_SECRET in .env'); process.exit(1);
}

const app = express();
app.set('trust proxy', 1);                       // needed behind Render/Railway so rate limits see real IPs
app.use(helmet({ contentSecurityPolicy: false })); // CSP off because the existing front end uses inline scripts
const origins = (process.env.CORS_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
app.use(cors({ origin: origins.length ? origins : false }));
app.use(express.json({ limit: '100kb' }));

const limiter = (windowMin, max) => rateLimit({ windowMs: windowMin * 60 * 1000, max, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' } });
app.use('/api', limiter(15, 300));
app.use('/api/admin/login', limiter(15, 10));
app.post('/api/scans', limiter(60, 30));   // only photo uploads are counted
app.use('/api/orders/track', limiter(15, 30));
app.post('/api/orders', limiter(60, 20));

app.get('/api/health', (req, res) => res.json({ ok: true, build: 'final-v3' }));
app.use('/api/products', require('./src/routes/products'));
app.use('/api/scans', require('./src/routes/scans'));
app.use('/api/orders', require('./src/routes/orders'));
app.use('/api/admin', require('./src/routes/admin'));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Front end (index.html + product image folders). Hand photos in /uploads are NOT served publicly.
app.use(express.static(path.join(__dirname, 'public')));

app.use((err, req, res, next) => {
  if (err.name === 'MulterError') return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Photo is too large (max 5 MB)' : err.message });
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong' : err.message });
});

const port = process.env.PORT || 5000;
connectDB()
  .then(() => app.listen(port, () => console.log(`Lush Lens running on port ${port}`)))
  .catch(e => { console.error('Startup failed:', e.message); process.exit(1); });
