// Pakistani coins customers can place next to their hand. Diameters in mm.
// Source: State Bank of Pakistan (Rs 10 = 25.5, Rs 5 = 18.5, Rs 2 = 22.5, Re 1 = 20) and the older Rs 5 coin (24).
// Worn coins can be a little smaller: measure one of YOUR coins with a ruler/caliper and edit the number if it differs.
const COINS = {
  rs10:    { label: 'Rs 10 coin (yellow)',        diameterMm: 25.5 },
  rs5_new: { label: 'Rs 5 coin (newer, small)',   diameterMm: 18.5 },
  rs5_old: { label: 'Rs 5 coin (older, bigger)',  diameterMm: 24 },
  rs2:     { label: 'Rs 2 coin (white, light)',   diameterMm: 22.5 },
  rs1:     { label: 'Re 1 coin (white, light)',   diameterMm: 20 }
};
module.exports = { COINS };
