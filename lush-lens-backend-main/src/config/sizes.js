// Typical press-on size chart (width of the nail in mm). ADJUST THIS to match YOUR own size chart.
const SIZE_CHART = [
  { size: 0, mm: 18 }, { size: 1, mm: 17 }, { size: 2, mm: 16 }, { size: 3, mm: 15 }, { size: 4, mm: 14 },
  { size: 5, mm: 13 }, { size: 6, mm: 12 }, { size: 7, mm: 11 }, { size: 8, mm: 10 }, { size: 9, mm: 9 }
];

function recommendSize(widthMm) {
  const ranked = SIZE_CHART
    .map(s => ({ ...s, diff: Math.abs(s.mm - widthMm) }))
    .sort((a, b) => a.diff - b.diff);
  const [best, second] = ranked;
  return { size: best.size, altSize: second.size, borderline: second.diff - best.diff < 0.35 };
}

module.exports = { SIZE_CHART, recommendSize };
