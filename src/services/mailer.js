const nodemailer = require('nodemailer');

let transporter;
const isConfigured = () => Boolean(process.env.EMAIL_USER && process.env.EMAIL_APP_PASSWORD);
function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_APP_PASSWORD }
    });
  }
  return transporter;
}

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rs = n => 'Rs ' + Number(n || 0).toLocaleString('en-PK');
const CATEGORY = { royal: 'Royal Intrigue', nude: 'Nude Muse', cherry: 'Cherry Luxe' };

// Short, warm, transactional: no promotions, no shouting, no images, plain text copy included.
function buildMessage(order) {
  const first = String(order.customer.name || 'there').trim().split(/\s+/)[0];
  const site = (process.env.SITE_URL || '').replace(/\/+$/, '');
  const trackUrl = site ? `${site}/track.html?ref=${encodeURIComponent(order.reference)}` : '';
  const lines = order.items.map(i => `${CATEGORY[i.category] || i.category} · ${i.name} × ${i.quantity} — ${rs(i.unitPrice * i.quantity)}`);

  const text = [
    `Hi ${first},`,
    '',
    'Good news: your Lush Lens order is confirmed, and we are getting your set ready with care.',
    '',
    `Order ${order.reference}`,
    ...lines.map(l => '  ' + l),
    `Total: ${rs(order.total)} (${order.paymentMethod})`,
    `Delivering to: ${order.customer.city}`,
    '',
    trackUrl
      ? `You can follow your order any time here: ${trackUrl}\nJust add the phone number you gave us at checkout.`
      : 'You can follow your order any time on our Track order page, with your order reference and the phone number you gave us.',
    '',
    'Little details make the whole look, and we cannot wait for you to wear yours.',
    '',
    'With care,',
    'Team Lush Lens'
  ].join('\n');

  const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#fbf7f4">
<div style="max-width:520px;margin:0 auto;padding:28px 22px;font-family:Georgia,'Times New Roman',serif;color:#332629;line-height:1.6">
<p style="font-size:22px;color:#824956;margin:0 0 14px">Lush Lens</p>
<p style="margin:0 0 14px">Hi ${esc(first)},</p>
<p style="margin:0 0 14px">Good news: your order is confirmed, and we are getting your set ready with care.</p>
<div style="background:#ffffff;border:1px solid #eadedb;padding:14px 16px;margin:0 0 14px;font-family:Arial,sans-serif;font-size:14px">
<div style="color:#88777a;font-size:12px;margin-bottom:6px">Order ${esc(order.reference)}</div>
${lines.map(l => `<div>${esc(l)}</div>`).join('')}
<div style="margin-top:8px;border-top:1px solid #eadedb;padding-top:8px"><strong>Total: ${esc(rs(order.total))}</strong> (${esc(order.paymentMethod)})<br>Delivering to: ${esc(order.customer.city)}</div>
</div>
<p style="margin:0 0 14px">${trackUrl
    ? `You can follow your order any time on our <a href="${esc(trackUrl)}" style="color:#824956">Track order page</a>, with the phone number you gave us at checkout.`
    : 'You can follow your order any time on our Track order page, with your order reference and the phone number you gave us.'}</p>
<p style="margin:0 0 14px">Little details make the whole look, and we cannot wait for you to wear yours.</p>
<p style="margin:0">With care,<br>Team Lush Lens</p>
</div></body></html>`;

  return {
    from: `"Lush Lens" <${process.env.EMAIL_USER}>`,
    to: order.customer.email,
    replyTo: process.env.EMAIL_REPLY_TO || process.env.EMAIL_USER,
    subject: `Your Lush Lens order ${order.reference} is confirmed`,
    text, html
  };
}

async function sendOrderConfirmed(order) {
  if (!isConfigured()) { const e = new Error('Email is not configured'); e.code = 'NOT_CONFIGURED'; throw e; }
  return getTransporter().sendMail(buildMessage(order));
}

module.exports = { isConfigured, buildMessage, sendOrderConfirmed };
