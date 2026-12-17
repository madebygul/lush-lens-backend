const jwt = require('jsonwebtoken');
const { ApiError } = require('../utils');

const read = req => jwt.verify((req.headers.authorization || '').replace(/^Bearer /, ''), process.env.JWT_SECRET);

function requireAdmin(req, res, next) {
  try {
    const p = read(req);
    if (p.role !== 'admin') throw new Error('not admin');
    req.admin = p; next();
  } catch (e) { next(new ApiError(401, 'Admin login required')); }
}
function requireCustomer(req, res, next) {
  try {
    const p = read(req);
    if (p.role !== 'customer') throw new Error('not customer');
    req.userId = p.sub; next();
  } catch (e) { next(new ApiError(401, 'Please log in')); }
}
// Guest checkout still works; if a customer is logged in, the order is linked to the account
function optionalCustomer(req, res, next) {
  try { const p = read(req); if (p.role === 'customer') req.userId = p.sub; } catch (e) {}
  next();
}
module.exports = requireAdmin;
module.exports.requireCustomer = requireCustomer;
module.exports.optionalCustomer = optionalCustomer;
