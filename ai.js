// JARVIS assistant. Talks to YOUR proxy (worker/worker.js), never to an AI provider directly, so no key is in this app.
// It only sees a summary built from your real data, and it can only PROPOSE tasks/goals; nothing is created without your tap.
import * as C from './core.js';
import { esc, icon, form, toast, $ } from './ui.js';
import { summary } from './stats.js';
import { HORIZONS } from './goals.js';
const changed = () => dispatchEvent(new Event('jarvis:changed'));
const clip = (s, n = 120) => String(s ?? '').slice(0, n);
const REPEATS = ['none', 'daily', 'weekly', 'monthly'];
const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && C.key(C.parse(s)) === s;
let chat = [], draft = '', busy = false, redraw = () => {}, rec = null;

// Real numbers only. Journal TEXT is never sent (only the average mood).
export function context() {
  const t = C.today(), l = C.levelInfo(), s7 = summary(7), moods = C.S.notes.filter(n => n.mood && n.date >= C.add(t, -6)).map(n => +n.mood);
  const one = C.S.tasks.filter(x => !C.recurring(x) && !C.taskDone(x));
  const w = x => ({ missions: x.tasks, habitCheckins: x.habits, xp: x.xp, goalsAchieved: x.goals });
  return {
    today: t, weekday: C.parse(t).toLocaleDateString('en-IN', { weekday: 'long' }),
    level: l.level, totalXP: l.xp, xpToNextLevel: l.need - l.into, streaks: C.streaks(), dailyXPCap: C.DAILY_CAP,
    todaysMissions: C.todaysTasks().slice(0, 25).map(x => ({ title: clip(x.title), priority: x.priority, area: x.category, done: C.taskDone(x) })),
    overdueMissions: one.filter(x => x.due && x.due < t).slice(0, 15).map(x => ({ title: clip(x.title), priority: x.priority, due: x.due })),
    upcomingMissions: one.filter(x => x.due > t && x.due <= C.add(t, 14)).slice(0, 25).map(x => ({ title: clip(x.title), priority: x.priority, due: x.due })),
    repeatingMissions: C.S.tasks.filter(C.recurring).slice(0, 15).map(x => ({ title: clip(x.title), repeat: x.repeat, priority: x.priority })),
    activeGoals: C.S.goals.filter(g => !g.archived && !g.achieved).slice(0, 20).map(g => ({ title: clip(g.title), area: g.category, horizon: g.horizon, progressPercent: g.progress, deadline: g.deadline || null, milestones: g.milestones.slice(0, 12).map(m => ({ title: clip(m.title, 80), done: m.done, date: m.date || null })) })),
    habits: C.S.habits.slice(0, 20).map(h => { const x = C.habitStats(h); return { name: clip(h.name), schedule: h.kind, doneToday: !!h.done?.[t], currentStreak: x.streak + x.unit, consistencyPercent: x.pct, missedDays: x.missed }; }),
    upcomingEvents: C.S.events.filter(e => e.date >= t && e.date <= C.add(t, 90)).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 15).map(e => ({ title: clip(e.title), type: e.type, date: e.date, daysLeft: C.diff(e.date, t) })),
    last7Days: w(s7.now), previous7Days: w(s7.before),
    areasStrongestToWeakest: s7.areas.map(a => ({ area: a.name, completedPercent: a.pct, done: a.done, total: a.total })),
    averageMoodLast7Days: moods.length ? +(moods.reduce((a, b) => a + b) / moods.length).toFixed(1) : null,
  };
}
export function systemPrompt() {
  const about = clip(C.S.private.about, 600);
  return `You are JARVIS, the personal planning assistant inside the user's own Life OS app. Be calm, practical and concise; plain language; no hype.
RULES
1. For facts about the user, use ONLY the DATA below. Never invent tasks, numbers, streaks, dates or progress. If something is not in DATA, say you don't have it.
2. Today's date is in DATA. Use real calendar dates in plans. Keep plans realistic: protect rest, don't overload days, put the hardest work first, and respect existing deadlines and events.
3. You cannot change the app. To suggest creating tasks or goals, put ONE fenced block at the very end of your reply, labelled proposals, holding a JSON array (max 8 items). The user approves each item. Only add it when creating items is useful or was asked for. Never mention the block or JSON in your text.
   Task item: {"type":"task","title":"...","priority":"Low|Medium|High|Critical","category":"${C.CATS.join('|')}","due":"YYYY-MM-DD","repeat":"none|daily|weekly|monthly"}
   Goal item: {"type":"goal","title":"...","category":"(same list)","horizon":"${HORIZONS.join('|')}","deadline":"YYYY-MM-DD (optional)","milestones":["...","..."]}
${about ? `USER NOTE (written by the user): ${about}\n` : ''}DATA (JSON, generated from the app just now):
${JSON.stringify(context())}`;
}
export function parseReply(raw) {
  const m = raw.match(/```proposals\s*([\s\S]*?)```/i);
  const text = raw.replace(/```proposals[\s\S]*?```/i, '').trim();
  let list = []; try { const j = JSON.parse(m?.[1] || '[]'); if (Array.isArray(j)) list = j; } catch {}
  const props = [];
  for (const p of list.slice(0, 8)) {
    const title = clip(p?.title, 120).trim(); if (!title) continue;
    const category = C.CATS.includes(p.category) ? p.category : 'Personal Development';
    if (p.type === 'task') props.push({ type: 'task', title, category, priority: p.priority in C.PRI ? p.priority : 'Medium', due: validDate(p.due) ? p.due : C.today(), repeat: REPEATS.includes(p.repeat) ? p.repeat : 'none', status: 'pending' });
    else if (p.type === 'goal') props.push({ type: 'goal', title, category, horizon: HORIZONS.includes(p.horizon) ? p.horizon : 'Medium-term', deadline: validDate(p.deadline) ? p.deadline : '', milestones: (Array.isArray(p.milestones) ? p.milestones : []).slice(0, 8).map(x => clip(x, 100).trim()).filter(Boolean), status: 'pending' });
  }
  return { text, props };
}
async function approve(i, j) {
  const p = chat[i].props[j]; if (p.status !== 'pending') return;
  p.status = 'saving'; redraw();
  try {
    if (p.type === 'task') await C.save('tasks', { id: C.uid(), title: p.title, priority: p.priority, category: p.category, due: p.due, repeat: p.repeat, remind: '', done: {}, created: C.today(), reminded: null });
    else await C.save('goals', { id: C.uid(), title: p.title, category: p.category, horizon: p.horizon, deadline: p.deadline, notes: 'Suggested by JARVIS, approved by you.', progress: 0, archived: false, history: [{ d: C.today(), p: 0 }], created: C.today(), milestones: p.milestones.map(t => ({ id: C.uid(), title: t, date: '', done: false })) });
    p.status = 'approved'; toast(p.type === 'task' ? 'Mission added' : 'Goal added'); changed();
  } catch (e) { p.status = 'pending'; toast('Could not add it: ' + e.message); redraw(); }
}
async function send(text) {
  text = text.trim(); const cfg = C.S.private;
  if (!text || busy) return;
  if (!cfg.url) return connect();
  if (!navigator.onLine) { chat.push({ role: 'err', content: 'You are offline. The assistant needs internet. Everything else in JARVIS still works.' }); return redraw(); }
  chat.push({ role: 'user', content: text }); draft = ''; busy = true; redraw();
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 60000);
  try {
    let msgs = chat.filter(m => m.role === 'user' || m.role === 'assistant').slice(-12).map(m => ({ role: m.role, content: clip(m.content, 7000) }));
    while (msgs[0]?.role === 'assistant') msgs.shift();
    const r = await fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Jarvis-Pass': cfg.pass || '' }, body: JSON.stringify({ system: systemPrompt(), messages: msgs }), signal: ctl.signal });
    let j = {}; try { j = await r.json(); } catch {}
    if (!r.ok) throw Error(j.error || `The server replied with status ${r.status}.`);
    if (typeof j.reply !== 'string') throw Error('The server sent an unexpected answer.');
    const { text: t, props } = parseReply(j.reply);
    chat.push({ role: 'assistant', content: j.reply, text: t, props });
  } catch (e) {
    chat.push({ role: 'err', content: e.name === 'AbortError' ? 'The assistant took too long to answer. Try again.' : e instanceof TypeError ? 'Could not reach the assistant server. Check the address under Connection, and that ALLOWED_ORIGIN on the server matches this app\'s address.' : e.message });
  } finally { clearTimeout(timer); busy = false; redraw(); }
}
function connect() {
  const c = C.S.private;
  form('Connect to your AI server', [
    { n: 'url', label: 'Server address (your Cloudflare Worker URL)', type: 'url', value: c.url, required: true },
    { n: 'pass', label: 'Passcode (the JARVIS_PASSCODE you chose)', type: 'password', value: c.pass },
    { n: 'about', label: 'About you (optional, sent to the AI to personalise plans)', type: 'textarea', value: c.about },
  ], async v => {
    let u; try { u = new URL(v.url); } catch { throw Error('That is not a valid web address.'); }
    if (u.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(u.hostname)) throw Error('The address must start with https://');
    await C.savePrivate({ ...c, id: 'config', url: v.url, pass: v.pass, about: v.about }); redraw();
  });
}
const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const propHTML = (p, i, j) => `<div class="card" style="padding:10px"><div class="small dim">${p.type === 'task' ? 'Proposed mission' : 'Proposed goal'}</div><div>${esc(p.title)}</div>
  <div class="small dim">${p.type === 'task' ? `${p.priority} · ${esc(p.category)} · ${C.fmt(p.due)}${p.repeat !== 'none' ? ' · repeats ' + p.repeat : ''}` : `${esc(p.category)} · ${p.horizon}${p.deadline ? ' · by ' + C.fmt(p.deadline) : ''}${p.milestones.length ? '<br>Milestones: ' + p.milestones.map(esc).join(', ') : ''}`}</div>
  ${p.status === 'approved' ? '<div class="small" style="color:var(--ok)">Added</div>' : p.status === 'rejected' ? '<div class="small dim">Dismissed</div>' :
    `<div class="row" style="margin-top:8px"><button class="btn pri grow" data-ok="${i},${j}" ${p.status === 'saving' ? 'disabled' : ''}>Approve</button><button class="btn grow" data-no="${i},${j}" ${p.status === 'saving' ? 'disabled' : ''}>Dismiss</button></div>`}</div>`;
const CHIPS = [['Plan my day', 'Plan my day today using my real missions, habits and deadlines.'], ['Plan my week', 'Create a realistic plan for the next 7 days from my real data.'], ['What next?', 'What should I focus on next, and why?'], ['Analyze me', 'Analyze my productivity from the real numbers. What is going well and what should improve?'], ['Weekly summary', 'Summarize my last 7 days compared with the previous 7.'], ['Split a goal', 'Pick my most important active goal and break it into smaller actionable steps.']];
export function ai(el, render) {
  redraw = render; const cfg = C.S.private, SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  el.innerHTML = `<div class="row"><h1 class="grow">Jarvis</h1><button class="btn" id="a-conn">Connection</button></div>
    ${cfg.url ? '' : `<div class="card" style="margin-bottom:12px"><h2>Setup needed</h2><p class="small">The assistant runs through a small private server that keeps your AI key secret. Follow <b>docs/SETUP-GUIDE.md</b>, then tap Connection and paste the server address. Everything else in JARVIS works without it.</p><button class="btn pri" id="a-conn2">Connect now</button></div>`}
    <div class="small dim" style="margin-bottom:10px">Jarvis sees a summary of your missions, goals, habits, events and stats. Journal text is never sent. It can only suggest; nothing is added until you approve.</div>
    <div class="tabs">${CHIPS.map(([a], i) => `<button data-chip="${i}">${a}</button>`).join('')}</div>
    <div class="chat">${chat.map((m, i) => m.role === 'user' ? `<div class="msg user">${esc(m.content)}</div>` : m.role === 'err' ? `<div class="msg err" role="alert">${esc(m.content)}</div>` :
      `<div class="msg">${md(m.text || '(no text)')}${m.props.length ? `<div class="prop">${m.props.map((p, j) => propHTML(p, i, j)).join('')}</div>` : ''}</div>`).join('') || '<p class="empty">Ask anything about your own progress, or tap a shortcut above.</p>'}
      ${busy ? '<div class="msg dim">Thinking…</div>' : ''}</div>
    <div class="row" style="align-items:flex-end"><textarea id="a-in" rows="2" placeholder="Message Jarvis" style="min-height:48px;max-height:140px" aria-label="Message">${esc(draft)}</textarea>
    ${SR ? `<button class="btn ic" id="a-mic" aria-label="Dictate">${icon('mic')}</button>` : ''}<button class="btn pri ic" style="width:48px;color:#fff;background:var(--blue)" id="a-send" aria-label="Send" ${busy ? 'disabled' : ''}>${icon('send')}</button></div>
    ${chat.length ? '<button class="btn wide" style="margin-top:10px" id="a-clear">Clear conversation</button>' : ''}`;
  const input = $('#a-in'); input.oninput = () => draft = input.value;
  input.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(min-width:700px)').matches) { e.preventDefault(); send(input.value); } };
  $('#a-send').onclick = () => send(input.value);
  $('#a-conn').onclick = connect; const c2 = $('#a-conn2'); if (c2) c2.onclick = connect;
  el.querySelectorAll('[data-chip]').forEach(b => b.onclick = () => send(CHIPS[b.dataset.chip][1]));
  el.querySelectorAll('[data-ok]').forEach(b => b.onclick = () => approve(...b.dataset.ok.split(',').map(Number)));
  el.querySelectorAll('[data-no]').forEach(b => b.onclick = () => { const [i, j] = b.dataset.no.split(',').map(Number); chat[i].props[j].status = 'rejected'; redraw(); });
  const clr = $('#a-clear'); if (clr) clr.onclick = () => { chat = []; redraw(); };
  const mic = $('#a-mic');
  if (mic) mic.onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = 'en-IN'; rec.interimResults = false;
    rec.onresult = e => { draft = (draft + ' ' + e.results[0][0].transcript).trim(); };
    rec.onerror = e => toast('Voice input: ' + e.error);
    rec.onend = () => { rec = null; redraw(); };
    rec.start(); mic.style.color = 'var(--cyan)';
  };
  scrollTo(0, document.body.scrollHeight);
}
