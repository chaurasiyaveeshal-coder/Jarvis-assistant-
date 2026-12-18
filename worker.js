// JARVIS AI proxy (Cloudflare Worker). The AI provider key lives ONLY here, as a secret. The app never sees it.
const MAX_BODY = 80000, MAX_MSGS = 30, MAX_MSG = 8000, MAX_SYS = 30000;

function same(a, b) { // constant-time string compare
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
    const okOrigin = allowed.includes(origin);
    const cors = { 'Access-Control-Allow-Origin': okOrigin ? origin : (allowed[0] || 'null'), 'Access-Control-Allow-Headers': 'Content-Type, X-Jarvis-Pass', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Vary': 'Origin' };
    const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return out({ error: 'POST only' }, 405);
    if (!okOrigin) return out({ error: 'This website address is not allowed. Check ALLOWED_ORIGIN.' }, 403);
    if (!env.AI_API_KEY || !env.AI_BASE_URL || !env.AI_MODEL) return out({ error: 'Server is not fully set up (AI_API_KEY, AI_BASE_URL or AI_MODEL missing).' }, 500);
    if (!env.JARVIS_PASSCODE) return out({ error: 'Server has no JARVIS_PASSCODE secret set.' }, 500);
    if (!same(req.headers.get('X-Jarvis-Pass') || '', env.JARVIS_PASSCODE)) return out({ error: 'Wrong passcode.' }, 401);

    const raw = await req.text();
    if (raw.length > MAX_BODY) return out({ error: 'Request too large.' }, 413);
    let b; try { b = JSON.parse(raw); } catch { return out({ error: 'Invalid JSON.' }, 400); }
    const { system, messages } = b || {};
    if (typeof system !== 'string' || system.length > MAX_SYS) return out({ error: 'Invalid system text.' }, 400);
    if (!Array.isArray(messages) || !messages.length || messages.length > MAX_MSGS) return out({ error: 'Invalid messages.' }, 400);
    for (const m of messages) if (!m || !['user', 'assistant'].includes(m.role) || typeof m.content !== 'string' || !m.content || m.content.length > MAX_MSG) return out({ error: 'Invalid message.' }, 400);

    let r;
    try {
      r = await fetch(env.AI_BASE_URL.replace(/\/$/, '') + '/chat/completions', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + env.AI_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: env.AI_MODEL, temperature: 0.4, max_tokens: 1800, messages: [{ role: 'system', content: system }, ...messages.map(m => ({ role: m.role, content: m.content }))] }),
      });
    } catch { return out({ error: 'Could not reach the AI provider.' }, 502); }
    let data = {}; try { data = await r.json(); } catch {}
    if (!r.ok) return out({ error: `AI provider error ${r.status}: ${String(data?.error?.message || data?.[0]?.error?.message || '').slice(0, 200)}` }, 502);
    const reply = data?.choices?.[0]?.message?.content;
    if (typeof reply !== 'string' || !reply.trim()) return out({ error: 'The AI returned an empty answer. Try again.' }, 502);
    return out({ reply });
  },
};
