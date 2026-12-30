class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Accepts 03XXXXXXXXX, +923XXXXXXXXX, 923XXXXXXXXX (spaces/dashes ok). Returns 03XXXXXXXXX or null.
function normalizePhone(input) {
  const d = String(input || '').replace(/[\s-]/g, '');
  let m = d.match(/^(?:\+?92|0)(3\d{9})$/);
  return m ? '0' + m[1] : null;
}
const str = (v, min, max) => {
  const s = typeof v === 'string' ? v.trim() : '';
  return s.length >= min && s.length <= max ? s : null;
};
module.exports = { ApiError, asyncHandler, normalizePhone, str };
