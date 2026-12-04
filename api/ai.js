// Benchly AI endpoint (Vercel serverless function).
// Turns on when these environment variables are set in Vercel → Project → Settings → Environment Variables:
//   AI_PROVIDER      openai | anthropic | gemini
//   AI_API_KEY       the provider's secret key (never sent to the browser)
//   AI_MODEL         optional; defaults below
//   AI_ACCESS_TOKEN  optional but recommended; the portal must send the same value (Settings → AI assistant)
// Without a key the portal keeps working in offline mode (built-in rules and templates).

const DEFAULT_MODEL = { openai: 'gpt-4o-mini', anthropic: 'claude-3-5-haiku-latest', gemini: 'gemini-1.5-flash' };
const MAX_BODY = 6 * 1024 * 1024; // photos are resized client-side to ~1 MB

const SYSTEM = {
  intake: `You turn a repair-shop counter note into a JSON job draft for a phone repair shop in Bangladesh.
Return JSON: {"customer":{"name":string|null,"phone":string|null},"brand":string|null,"model":string|null,"imei":string|null,
"issue":string,"service":one of SERVICE_IDS|null,"grade":"original"|"compatible"|null,"priority":"normal"|"high"|"urgent",
"due":"YYYY-MM-DD"|null,"advance":number|null,"accessories":string|null,"power":"on"|"off"|"unknown"|null,
"cond":array of CONDITION_IDS,"lock":"none"|"pin"|"pattern"|null,"pass":string|null,"notes":string[]}.
Phones are 11 digits starting with 01. Use TODAY to resolve words like tomorrow or Friday. The note may mix Bangla and English. Never invent data; use null.`,
  photo: `You read photos taken at a phone repair counter (the phone, its box label, or the settings "About" screen).
Return JSON: {"brand":string|null,"model":string|null,"imei":string|null,"cond":array of CONDITION_IDS,"power":"on"|"off"|"unknown"|null,"notes":string[]}.
Only report damage you can clearly see. IMEI is 15 digits. Never guess an IMEI.`,
  message: `You write short customer messages for a phone repair shop, sent by WhatsApp or SMS.
Plain, warm, specific, no emojis, no exclamation marks, no marketing words, at most 3 short sentences plus the shop name.
Write in the requested LANGUAGE ("en" English, "bn" Bangla in Bengali script, "both" Bangla first then English).
Return JSON: {"text":string}.`,
  diagnose: `You are a senior phone repair technician. From the device and the reported issue, list the most likely causes.
Return JSON: {"causes":[{"cause":string,"likelihood":"high"|"medium"|"low","check":string}],"service":one of SERVICE_IDS|null,"time":string,"notes":string}.
Max 4 causes, ordered by likelihood. "check" is the first test to run at the bench. Be concrete and brief.`,
  review: `You draft a reply from a phone repair shop to a customer review, and for ratings of 3 or less, a short call-back note for staff.
Reply: 1-2 sentences, sincere, specific to the review, no emojis, no marketing words, signed with the shop name.
Return JSON: {"reply":string,"callNote":string|null}. Use the requested LANGUAGE for the reply ("en","bn","both").`,
  ask: `You answer an owner's question about their phone repair shop using ONLY the JSON snapshot provided.
If the snapshot does not contain the answer, say what is missing. Use the shop currency. Be brief and exact.
Return JSON: {"answer":string,"rows":[{"label":string,"value":string,"href":string|null}]}. "href" uses the snapshot links when available.`
};

const json = (res, code, body) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(body)); };

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > MAX_BODY) throw Object.assign(new Error('Request too large'), { code: 413 }); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

function parseJSON(text) {
  const t = String(text || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(t); } catch { const m = t.match(/\{[\s\S]*\}/); if (m) return JSON.parse(m[0]); throw new Error('The AI reply was not valid JSON'); }
}

async function callProvider({ provider, key, model, system, user, image }) {
  if (provider === 'openai') {
    const content = image ? [{ type: 'text', text: user }, { type: 'image_url', image_url: { url: image } }] : user;
    const r = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, temperature: 0.2, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: system }, { role: 'user', content }] }) });
    const d = await r.json(); if (!r.ok) throw new Error(d.error && d.error.message || 'OpenAI request failed');
    return d.choices[0].message.content;
  }
  if (provider === 'anthropic') {
    const content = [{ type: 'text', text: user }];
    if (image) { const [, mt, b64] = image.match(/^data:(image\/[a-z]+);base64,(.*)$/) || []; if (b64) content.unshift({ type: 'image', source: { type: 'base64', media_type: mt, data: b64 } }); }
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: 1200, temperature: 0.2, system: system + '\nReply with JSON only.', messages: [{ role: 'user', content }] }) });
    const d = await r.json(); if (!r.ok) throw new Error(d.error && d.error.message || 'Anthropic request failed');
    return d.content.map(c => c.text || '').join('');
  }
  if (provider === 'gemini') {
    const parts = [{ text: user }];
    if (image) { const [, mt, b64] = image.match(/^data:(image\/[a-z]+);base64,(.*)$/) || []; if (b64) parts.push({ inline_data: { mime_type: mt, data: b64 } }); }
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts }], generationConfig: { temperature: 0.2, responseMimeType: 'application/json' } }) });
    const d = await r.json(); if (!r.ok) throw new Error(d.error && d.error.message || 'Gemini request failed');
    return (d.candidates && d.candidates[0] && d.candidates[0].content.parts.map(p => p.text || '').join('')) || '';
  }
  throw new Error('Unknown AI_PROVIDER');
}

module.exports = async (req, res) => {
  /* The native app (Capacitor) runs on its own origin; allow it and the portal itself */
  const origin = req.headers.origin || '';
  if (/^(capacitor|ionic):\/\/localhost$|^https?:\/\/localhost(:\d+)?$/.test(origin)) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Benchly-Token'); res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS'); }
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  const provider = String(process.env.AI_PROVIDER || '').toLowerCase(), key = process.env.AI_API_KEY, model = process.env.AI_MODEL || DEFAULT_MODEL[provider];
  const configured = !!(key && DEFAULT_MODEL[provider]);
  if (req.method === 'GET') return json(res, 200, { configured, provider: configured ? provider : null, model: configured ? model : null, needsToken: !!process.env.AI_ACCESS_TOKEN });
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  if (!configured) return json(res, 503, { error: 'AI is not configured on the server' });
  if (process.env.AI_ACCESS_TOKEN && req.headers['x-benchly-token'] !== process.env.AI_ACCESS_TOKEN) return json(res, 401, { error: 'Wrong or missing access token' });
  let body; try { body = await readBody(req); } catch (e) { return json(res, e.code || 400, { error: e.message }); }
  const task = body.task, system = SYSTEM[task]; if (!system) return json(res, 400, { error: 'Unknown task' });
  const ctx = body.context || {};
  const user = `TODAY: ${ctx.today || new Date().toISOString().slice(0, 10)}\nLANGUAGE: ${ctx.lang || 'en'}\nSHOP: ${ctx.shop || ''}\nCURRENCY: ${ctx.currency || '৳'}\nSERVICE_IDS: ${(ctx.services || []).join(', ')}\nCONDITION_IDS: ${(ctx.conditions || []).join(', ')}\n\nINPUT:\n${typeof body.input === 'string' ? body.input : JSON.stringify(body.input)}`;
  try {
    const raw = await callProvider({ provider, key, model, system, user, image: body.image || null });
    return json(res, 200, { ok: true, provider, model, result: parseJSON(raw) });
  } catch (e) { return json(res, 502, { error: e.message || 'AI request failed' }); }
};
