# Lush Lens Backend

Node.js + Express + MongoDB backend for the Lush Lens press-on nails site.

**Features:** product catalogue in MongoDB, AI nail-size measuring from a hand photo with a coin, virtual try-on, orders with server-side pricing, order tracking (placed → confirmed → packing → shipped → out for delivery → delivered), admin API for the team.

## 1. Run locally
```bash
npm install
cp .env.example .env      # then fill in the values
npm run seed              # creates 30 designs + admin login
npm run dev               # http://localhost:5000
```
Put your front end into `public/`: `index.html` plus the three image folders (`royal intrigue`, `nude muse`, `cherry luxe`). Then add this line before `</body>` in `index.html`:
```html
<script src="lushlens-api.js"></script>
```

## 2. Set up the things in `.env`
- **MONGODB_URI**: create a free cluster on MongoDB Atlas, add a database user, allow your IP (or 0.0.0.0/0 for hosting), copy the connection string.
- **COIN_DIAMETER_MM**: pick ONE coin, measure its diameter in mm with a ruler/caliper, and tell customers to use exactly that coin. All size accuracy depends on this number.
- **ANTHROPIC_API_KEY**: from console.anthropic.com. It stays on the server.
- **config/sizes.js**: replace the size chart with your own size-to-mm table.

## 3. Push to GitHub
```bash
git init
git add .
git commit -m "Lush Lens backend"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/lush-lens.git
git push -u origin main
```
`.env` and `uploads/` are git-ignored, so your secrets and customers' photos are never uploaded.

## 4. Deploy (Render or Railway)
Connect the GitHub repo, build `npm install`, start `npm start`, and add every `.env` variable in the host's dashboard. Run `npm run seed` once (host shell, or locally against the Atlas URI).
Note: hosts like Render wipe the `uploads/` folder on redeploy unless you attach a persistent disk. For long-term storage of hand photos, move them to S3/Cloudinary.

## API
| Method | Path | Purpose |
|---|---|---|
| GET | /api/products?category= | designs |
| POST | /api/scans | multipart `photo` (+ optional `phone`) → sizes per finger |
| GET | /api/scans/:scanId | read a scan |
| POST | /api/orders | `{customer, items:[{id,quantity}], paymentMethod, scanId?}`; alternatively `nailSizing:{source:'manual',nails:[{finger,size}]}` with all five fingers and sizes 0–9 |
| GET | /api/orders/track/:reference?phone= | customer tracking |
| POST | /api/admin/login | → JWT |
| GET | /api/admin/orders?status=&search= | list orders |
| PATCH | /api/admin/orders/:ref/status | `{status, note, courier, trackingNumber}` |
| GET | /api/admin/scans, /scans/:id/image | team reviews photos |
| PATCH | /api/admin/scans/:id | `{nails:[{finger,size}], verified:true}` |

## Honest limits
- AI measuring is an **estimate** (roughly ±1 mm). Each order stores a permanent snapshot of the five-finger sizes. Orders with a scan should be checked by your team (admin scan routes) before making the set. Borderline sizes are flagged. Customers without a scan can select sizes 0–9 for each finger at checkout.
- Try-on is a flat 2D overlay. For realistic results, upload a transparent PNG of a single nail per design and save its path in the product's `nailTexture`.
- Payments are cash on delivery / bank transfer only (no online payment gateway yet).
