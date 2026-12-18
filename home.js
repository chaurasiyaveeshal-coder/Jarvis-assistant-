// Command centre: customisable dashboard.
import * as C from './core.js';
import { esc, bar, icon, form, closeModal, $ } from './ui.js';
import { taskRow, bindTasks } from './tasks.js';

let timer;
const link = (h, t) => `<a class="btn wide x" style="margin-top:10px" href="#${h}">${t}</a>`;
const list = (rows, empty) => rows.length ? `<div class="stack">${rows.join('')}</div>` : `<p class="empty">${empty}</p>`;
const W = {
  score: ['Daily completion', () => {
    const k = C.today(), ts = C.todaysTasks();
    const hs = C.S.habits.filter(h => h.kind !== 'weekly' && C.habitDue(h, k));
    const total = ts.length + hs.length, done = ts.filter(t => C.taskDone(t)).length + hs.filter(h => h.done?.[k]).length;
    const p = total ? Math.round(done / total * 100) : 0, l = C.levelInfo(), c = 2 * Math.PI * 44;
    return `<div class="row" style="gap:16px"><div class="ring"><svg viewBox="0 0 104 104"><circle cx="52" cy="52" r="44"/><circle class="v" cx="52" cy="52" r="44" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p / 100)}"/></svg><span>${p}%</span></div>
      <div class="grow"><div class="dim small">${done} of ${total} done today</div><div class="big">Level ${l.level}</div>${bar(l.into / l.need * 100)}<div class="dim small" style="margin-top:5px">${l.into} / ${l.need} XP to level ${l.level + 1}</div><div class="small">${C.streaks().daily}-day streak</div></div></div>`;
  }],
  missions: ["Today's missions", () => {
    const order = Object.keys(C.PRI);
    const ts = C.todaysTasks().filter(t => !C.taskDone(t)).sort((a, b) => order.indexOf(b.priority) - order.indexOf(a.priority)).slice(0, 5);
    return list(ts.map(t => taskRow(t, false)), 'Nothing pending for today.') + link('tasks', 'Open missions');
  }],
  goals: ['Active goals', () => list(C.S.goals.filter(g => !g.archived && !g.achieved).slice(0, 4).map(g =>
    `<div><div class="row small"><span class="grow">${esc(g.title)}</span><span>${g.progress}%</span></div>${bar(g.progress)}</div>`), 'No active goals yet.') + link('goals', 'Open goals')],
  habits: ['Habits today', () => {
    const k = C.today(), hs = C.S.habits.filter(h => C.habitDue(h, k));
    return list(hs.map(h => `<div class="row small"><span class="grow">${esc(h.name)}</span><span class="${h.done?.[k] ? '' : 'dim'}">${h.done?.[k] ? 'Done' : 'Pending'}</span></div>`), 'No habits scheduled today.') + link('habits', 'Open habits');
  }],
  deadlines: ['Upcoming deadlines', () => {
    const k = C.today(), d = [
      ...C.S.tasks.filter(t => t.due && !C.recurring(t) && !C.taskDone(t)).map(t => [t.due, t.title]),
      ...C.S.goals.filter(g => g.deadline && !g.archived && !g.achieved).map(g => [g.deadline, 'Goal: ' + g.title]),
      ...C.S.goals.filter(g => !g.archived && !g.achieved).flatMap(g => g.milestones.filter(m => m.date && !m.done).map(m => [m.date, m.title])),
      ...C.S.events.filter(e => e.type === 'Deadline' && e.date >= k).map(e => [e.date, e.title]),
    ].sort().slice(0, 5);
    return list(d.map(([day, t]) => `<div class="row small"><span class="grow">${esc(t)}</span><span style="color:var(${day < k ? '--bad' : '--dim'})">${day < k ? 'Overdue · ' : ''}${C.fmt(day)}</span></div>`), 'No deadlines coming up.');
  }],
  countdown: ['Countdowns', () => {
    const k = C.today(), ev = C.S.events.filter(e => e.date >= k).sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || a.date.localeCompare(b.date)).slice(0, 3);
    return list(ev.map(e => { const n = C.diff(e.date, k); return `<div class="row"><span class="big" style="min-width:58px;color:var(--cyan)">${n}</span><span class="grow"><div>${esc(e.title)}</div><div class="small dim">${n === 0 ? 'Today' : n === 1 ? 'day left' : 'days left'} · ${C.fmt(e.date)}</div></span></div>`; }), 'Add an exam or event to see a countdown.') + link('calendar', 'Open calendar');
  }],
  week: ['This week', () => {
    const m = C.xpByDay(), t = C.today(), days = [6,5,4,3,2,1,0].map(i => C.add(t, -i)), max = Math.max(50, ...days.map(d => m[d] || 0));
    return `<svg class="chart" viewBox="0 0 280 100" role="img" aria-label="XP per day, last 7 days">${days.map((d, i) => { const h = (m[d] || 0) / max * 68; return `<rect class="b ${d === t ? 'sel' : ''}" x="${i * 40 + 9}" y="${82 - h}" width="22" height="${Math.max(h, 2)}" rx="4"/><text x="${i * 40 + 20}" y="96" text-anchor="middle">${C.fmt(d, { weekday: 'short' })}</text><text x="${i * 40 + 20}" y="${78 - h}" text-anchor="middle">${m[d] || ''}</text>`; }).join('')}</svg>` + link('stats', 'Full statistics');
  }],
};
function layout() {
  const saved = C.meta('layout', []), ids = Object.keys(W);
  const known = saved.filter(x => ids.includes(x.id));
  return [...known, ...ids.filter(id => !known.some(x => x.id === id)).map(id => ({ id, on: true }))];
}
function customise(render) {
  const L = layout(), r = $('#modal-root');
  const draw = () => {
    r.innerHTML = `<div class="modal"><div class="sheet"><h3>Customise dashboard</h3>${L.map((x, i) => `<div class="item"><label class="row grow" style="padding-left:10px;min-height:44px"><input type="checkbox" data-on="${i}" ${x.on ? 'checked' : ''}><span class="grow">${W[x.id][0]}</span></label>
      <button class="btn ic" data-mv="${i},-1" aria-label="Move up" ${i ? '' : 'disabled'}>${icon('up')}</button><button class="btn ic" data-mv="${i},1" aria-label="Move down" ${i < L.length - 1 ? '' : 'disabled'}>${icon('down')}</button></div>`).join('')}
      <button class="btn pri" id="lay-done">Done</button></div></div>`;
    r.querySelectorAll('[data-on]').forEach(c => c.onchange = () => L[c.dataset.on].on = c.checked);
    r.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => { const [i, d] = b.dataset.mv.split(',').map(Number); [L[i], L[i + d]] = [L[i + d], L[i]]; draw(); });
    $('#lay-done').onclick = async () => { await C.setMeta('layout', L); closeModal(); render(); };
  };
  draw();
}
export function home(el, render) {
  clearInterval(timer);
  const h = new Date().getHours(), name = C.meta('name', '');
  const greet = h < 5 ? 'Burning the midnight oil' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const compact = C.meta('compact', false);
  el.innerHTML = `<div class="${compact ? 'compact' : ''}">
    <div style="margin:4px 2px 14px"><div class="clock" id="clock"></div><div class="dim small">${C.fmt(C.today(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
    <div style="margin-top:6px;font-size:17px">${greet}${name ? ', ' + esc(name) : ''}.</div>${name ? '' : '<button class="btn" id="set-name" style="margin-top:8px">Tell JARVIS your name</button>'}</div>
    <div class="grid">${layout().filter(x => x.on).map(x => `<section class="card"><h2>${W[x.id][0]}</h2>${W[x.id][1]()}</section>`).join('')}</div>
    <div class="row" style="margin-top:14px"><button class="btn grow" id="cust">Customise</button><button class="btn grow" id="dens">${compact ? 'Expanded view' : 'Compact view'}</button></div></div>`;
  const tick = () => { const c = $('#clock'); if (!c) return clearInterval(timer); c.textContent = new Date().toLocaleTimeString('en-IN', { hour12: false }); };
  tick(); timer = setInterval(tick, 1000);
  bindTasks(el);
  $('#cust').onclick = () => customise(render);
  $('#dens').onclick = async () => { await C.setMeta('compact', !compact); render(); };
  const b = $('#set-name');
  if (b) b.onclick = () => form('Your name', [{ n: 'name', label: 'What should JARVIS call you?', required: true }], async v => { await C.setMeta('name', v.name); render(); });
}
