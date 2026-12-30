// npm run seed  -> creates the 30 designs (same prices as your front end) and the admin login
require('dotenv').config();
const bcrypt = require('bcryptjs');
const connectDB = require('../src/config/db');
const Product = require('../src/models/Product');
const User = require('../src/models/User');

const files = {
  royal: ['2.40.55 PM', '2.40.55 PM (1)', '2.40.55 PM (2)', '2.40.55 PM (3)', '2.40.54 PM', '2.40.54 PM (1)', '2.40.53 PM', '2.40.53 PM (1)', '2.40.53 PM (2)', '2.43.05 PM'],
  nude: ['12.49.32 PM', '12.40.55 PM', '12.40.56 PM', '12.40.56 PM (1)', '12.40.38 PM', '12.40.38 PM (1)', '12.40.37 PM', '12.40.37 PM (1)', '12.40.37 PM (2)', '12.40.36 PM'],
  cherry: ['2.25.04 PM (2)', '2.25.05 PM', '2.25.05 PM (1)', '2.25.05 PM (2)', '2.25.06 PM', '2.25.06 PM (1)', '2.27.20 PM', '2.25.03 PM', '2.25.04 PM', '2.25.04 PM (1)']
};
const folders = { royal: 'royal intrigue', nude: 'nude muse', cherry: 'cherry luxe' };
const prices = {
  royal: [2500, 1800, 1500, 1400, 1500, 1300, 1400, 1600, 1300, 1450],
  nude: [1200, 1400, 1700, 1400, 1700, 1500, 1500, 1200, 1400, 1300],
  cherry: [1300, 1400, 1600, 1500, 1500, 1900, 1800, 1200, 1400, 1400]
};

(async () => {
  await connectDB();
  for (const cat of Object.keys(files)) {
    for (let i = 0; i < 10; i++) {
      const code = `${cat}-${i + 1}`;
      await Product.updateOne({ code }, {
        $set: { category: cat, name: `Design ${i + 1}`, price: prices[cat][i], image: `${folders[cat]}/WhatsApp Image 2026-10-20 at ${files[cat][i]}.jpeg`, active: true }
      }, { upsert: true });
    }
  }
  console.log('30 designs ready');

  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (ADMIN_EMAIL && ADMIN_PASSWORD) {
    if (ADMIN_PASSWORD.length < 10) throw new Error('ADMIN_PASSWORD must be at least 10 characters');
    await User.updateOne({ email: ADMIN_EMAIL.toLowerCase() },
      { $set: { passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 12), role: 'admin' } }, { upsert: true });
    console.log('Admin login ready:', ADMIN_EMAIL);
  }
  process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
