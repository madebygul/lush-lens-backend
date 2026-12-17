const sizeOf = require('image-size');
const { recommendSize } = require('../config/sizes');
const { ApiError } = require('../utils');

const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];

const SYSTEM = `You are a precise measurement assistant for a nail salon. You locate landmarks in a photo of ONE hand with a round coin lying flat next to it (same flat surface). Reply with ONE JSON object only, no markdown, no commentary.
All coordinates are NORMALIZED to the image: [x, y] with x = fraction of image width (0 = left edge) and y = fraction of image height (0 = top edge). Use 3-4 decimals.
JSON shape:
{
 "image_ok": boolean,
 "issues": [short strings, e.g. "coin not visible", "fingers blurry", "hand not flat"],
 "hand": "left" | "right" | "unknown",
 "coin": { "found": boolean, "edge_left": [x,y], "edge_right": [x,y], "edge_top": [x,y], "edge_bottom": [x,y] },
 "nails": [ { "finger": "thumb|index|middle|ring|pinky", "edge_left": [x,y], "edge_right": [x,y], "cuticle": [x,y], "tip": [x,y] } ]
}
Definitions: coin edges are the 4 outer extreme points of the coin's rim (left, right, top, bottom). For each fully visible fingernail: edge_left/edge_right are the two side edges of the nail plate at its WIDEST point (not the skin folds); cuticle is the centre of the nail's base where it meets the cuticle; tip is the centre of the nail's free end. Only include nails you can see clearly. Never guess hidden nails. If there is no coin, set coin.found=false.`;

const pt = p => {
  if (!Array.isArray(p) || p.length !== 2 || p.some(v => typeof v !== 'number' || !isFinite(v))) return null;
  return p.map(v => Math.min(1, Math.max(0, v)));
};

function extractJson(text) {
  const start = text.indexOf('{'), end = text.lastIndexOf('}');
  if (start < 0 || end < 0) throw new Error('no JSON');
  return JSON.parse(text.slice(start, end + 1));
}

const USER_TEXT = 'Locate the coin and every clearly visible fingernail. Return the JSON.';

// One place for network calls, so every provider gives the same clear errors
async function callApi(name, url, headers, body) {
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      signal: AbortSignal.timeout(60000),
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body)
    });
  } catch (e) {
    console.error(name, 'request failed:', (e.cause && (e.cause.code || e.cause.message)) || e.message);
    throw new ApiError(502, 'Cannot reach the measuring service. Please check the internet connection and try again.');
  }
  if (!res.ok) {
    console.error(name, 'API error', res.status, await res.text().catch(() => ''));
    throw new ApiError(502, 'The measuring service is unavailable, please try again');
  }
  return res.json();
}

// Choose the AI in .env with AI_PROVIDER = anthropic | gemini | openai
const PROVIDERS = {
  anthropic: async (buffer, mimeType) => {
    if (!process.env.ANTHROPIC_API_KEY) throw new ApiError(503, 'AI measuring is not configured yet');
    const data = await callApi('Anthropic', 'https://api.anthropic.com/v1/messages',
      { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      {
        model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
        max_tokens: 2000,
        system: SYSTEM,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: mimeType, data: buffer.toString('base64') } },
          { type: 'text', text: USER_TEXT }
        ] }]
      });
    return (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  },

  gemini: async (buffer, mimeType) => {
    if (!process.env.GEMINI_API_KEY) throw new ApiError(503, 'AI measuring is not configured yet');
    const model = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
    const data = await callApi('Gemini',
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      { 'x-goog-api-key': process.env.GEMINI_API_KEY },
      {
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: 'user', parts: [
          { inline_data: { mime_type: mimeType, data: buffer.toString('base64') } },
          { text: USER_TEXT }
        ] }],
        generationConfig: { responseMimeType: 'application/json' }
      });
    const parts = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
    return parts.map(p => p.text || '').join('');
  },

  openai: async (buffer, mimeType) => {
    if (!process.env.OPENAI_API_KEY || !process.env.OPENAI_MODEL) throw new ApiError(503, 'AI measuring is not configured yet');
    const data = await callApi('OpenAI', 'https://api.openai.com/v1/chat/completions',
      { Authorization: 'Bearer ' + process.env.OPENAI_API_KEY },
      {
        model: process.env.OPENAI_MODEL,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: [
            { type: 'text', text: USER_TEXT },
            { type: 'image_url', image_url: { url: `data:${mimeType};base64,${buffer.toString('base64')}` } }
          ] }
        ],
        response_format: { type: 'json_object' }
      });
    return (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
  }
};

async function askModel(buffer, mimeType) {
  const name = (process.env.AI_PROVIDER || 'anthropic').toLowerCase();
  const run = PROVIDERS[name];
  if (!run) throw new ApiError(503, 'AI_PROVIDER in .env must be anthropic, gemini or openai');
  const text = await run(buffer, mimeType);
  try { return extractJson(String(text || '')); }
  catch (e) { throw new ApiError(502, 'Could not read the measuring result, please retake the photo'); }
}

async function measureNails(buffer, mimeType, coinMm) {
  let dims;
  try { dims = sizeOf(buffer); } catch (e) { throw new ApiError(400, 'That file is not a valid image'); }
  if (dims.orientation && dims.orientation > 1) {
    throw new ApiError(422, 'Photo has rotation metadata. Please upload it through the scan page (it fixes this) or retake it.');
  }
  const W = dims.width, H = dims.height;
  const raw = await askModel(buffer, mimeType);
  const issues = Array.isArray(raw.issues) ? raw.issues.slice(0, 5).map(s => String(s).slice(0, 120)) : [];
  const px = p => [p[0] * W, p[1] * H];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  // 1) scale from the coin
  const c = raw.coin || {};
  const cl = pt(c.edge_left), cr = pt(c.edge_right), ct = pt(c.edge_top), cb = pt(c.edge_bottom);
  let mmPerPixel = null;
  if (c.found && cl && cr && ct && cb) {
    const diaPx = Math.max(dist(px(cl), px(cr)), dist(px(ct), px(cb))); // bigger axis = least squashed by perspective
    if (diaPx >= 30) mmPerPixel = coinMm / diaPx;
    else issues.push('coin looks too small in the photo, move closer');
  } else {
    issues.push('coin not detected');
  }

  // 2) nails
  const nails = [];
  if (mmPerPixel) {
    const seen = new Set();
    for (const n of Array.isArray(raw.nails) ? raw.nails : []) {
      const finger = String(n.finger || '').toLowerCase();
      const el = pt(n.edge_left), er = pt(n.edge_right), cu = pt(n.cuticle), tip = pt(n.tip);
      if (!FINGERS.includes(finger) || seen.has(finger) || !el || !er || !cu || !tip) continue;
      const widthMm = dist(px(el), px(er)) * mmPerPixel;
      const lengthMm = dist(px(cu), px(tip)) * mmPerPixel;
      if (widthMm < 6 || widthMm > 24 || lengthMm < 4 || lengthMm > 30) { issues.push(`${finger} measurement looked wrong and was skipped`); continue; }
      seen.add(finger);
      nails.push({
        finger,
        widthMm: Math.round(widthMm * 10) / 10,
        lengthMm: Math.round(lengthMm * 10) / 10,
        ...recommendSize(widthMm),
        keypoints: { edgeLeft: el, edgeRight: er, cuticle: cu, tip }
      });
    }
  }
  nails.sort((a, b) => FINGERS.indexOf(a.finger) - FINGERS.indexOf(b.finger));

  const status = mmPerPixel && nails.length >= 4 && raw.image_ok !== false ? 'ai_measured' : 'needs_retake';
  if (status === 'needs_retake' && mmPerPixel) issues.push('fewer than 4 nails could be measured');
  return {
    hand: ['left', 'right'].includes(raw.hand) ? raw.hand : 'unknown',
    mmPerPixel, nails, issues: [...new Set(issues)], status
  };
}

module.exports = { measureNails };
