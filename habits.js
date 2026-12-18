// Habit tracker: schedules, calendar, streaks, missed days, consistency, weekly/monthly charts.
import * as C from './core.js';
import { esc, icon, bar, form, confirmBox, toast, $ } from './ui.js';
import { barChart } from './stats.js';
const changed = () => dispatchEvent(new Event('jarvis:changed'));
let open = null, month = null, range = 'Weekly';

async function toggle(h, k) {
  const t = C.today();
  if (k > t || k < C.add(t, -1) || k < h.start) return;
  const done = { ...h.done }, id = `habit:${h.id}:${k}`;
  if (done[k]) { delete done[k]; await C.save('habits', { ...h, done }); await C.revoke(id); toast('Check-in undone, XP removed'); }
  else { done[k] = true; await C.save('habits', { ...h, done }); await C.grant(id, C.HABIT_XP, 'habit', h.name, k); toast('Habit logged'); }
  changed();
}
function habitForm(h = {}) {
  form(h.id ? 'Edit habit' : 'New habit', [
    { n: 'name', label: 'Habit', value: h.name, required: true },
    { n: 'category', label: 'Area', type: 'select', options: C.CATS, value: h.category || 'Health' },
    { n: 'kind', label: 'Schedule', type: 'select', options: [['daily', 'Every day'], ['weekly', 'A number of times per week'], ['custom', 'Specific weekdays']], value: h.kind || 'daily' },
    { n: 'target', label: 'Times per week (for weekly)', type: 'number', min: 1, max: 7, value: h.target || 3 },
    { n: 'days', label: 'Weekdays (for specific weekdays)', type: 'days', value: h.days || [1, 3, 5] },
  ], async v => {
    v.target = Number(v.target);
    if (v.kind === 'weekly' && !(Number.isInteger(v.target) && v.target >= 1 && v.target <= 7)) throw Error('Times per week must be from 1 to 7.');
    if (v.kind === 'custom' && !v.days.length) throw Error('Pick at least one weekday.');
    const old = h.id && C.S.habits.find(x => x.id === h.id);
    await C.save('habits', { done: {}, start: C.today(), ...old, ...v, id: h.id || C.uid() });
    changed();
  });
}
function calendarGrid(h) {
  const t = C.today(), d = C.parse(month), y = d.getFullYear(), m = d.getMonth();
  let out = ['M','T','W','T','F','S','S'].map(x => `<span class="h">${x}</span>`).join('') + '<span></span>'.repeat((d.getDay() + 6) % 7);
  for (let i = 1; i <= new Date(y, m + 1, 0).getDate(); i++) {
    const k = C.key(new Date(y, m, i)), hit = h.done?.[k], edit = k <= t && k >= C.add(t, -1) && k >= h.start;
    const miss = !hit && h.kind !== 'weekly' && k < t && C.habitDue(h, k);
    out += `<button data-day="${k}" class="${hit ? 'hit' : ''} ${miss ? 'miss' : ''} ${k === t ? 'today' : ''}" ${edit ? '' : 'disabled'} aria-label="${k}${hit ? ' done' : miss ? ' missed' : ''}">${i}</button>`;
  }
  return `<div class="row"><button class="btn" data-month="-1" aria-label="Previous month">‹</button><span class="grow" style="text-align:center">${C.fmt(month, { month: 'long', year: 'numeric' })}</span><button class="btn" data-month="1" aria-label="Next month">›</button></div><div class="cal">${out}</div><div class="small dim">You can log today or yesterday. A red underline is a missed day.</div>`;
}
function chart(h) {
  const t = C.today(), pts = [];
  if (range === 'Weekly') for (let i = 7; i >= 0; i--) {
    const w = C.add(C.weekStart(t), -7 * i);
    pts.push([C.fmt(w), [0,1,2,3,4,5,6].filter(j => h.done?.[C.add(w, j)]).length]);
  } else for (let i = 5; i >= 0; i--) {
    const d = C.parse(t), mk = C.key(new Date(d.getFullYear(), d.getMonth() - i, 1));
    pts.push([C.fmt(mk, { month: 'short' }), Object.keys(h.done || {}).filter(k => k.slice(0, 7) === mk.slice(0, 7)).length]);
  }
  return `<div class="tabs" style="margin:0">${['Weekly', 'Monthly'].map(x => `<button data-range="${x}" class="${x === range ? 'on' : ''}">${x}</button>`).join('')}</div>` + barChart(pts, 'check-ins');
}
export function habits(el, render) {
  const t = C.today();
  month ||= t.slice(0, 8) + '01';
  el.innerHTML = `<h1>Habits</h1><div class="stack">${C.S.habits.map(h => {
    const s = C.habitStats(h), o = open === h.id, due = C.habitDue(h, t), d = h.done?.[t];
    return `<div class="card" data-habit="${h.id}"><div class="row">
      <button class="check ${d ? 'on' : ''}" data-tick aria-label="${d ? 'Undo' : 'Log'} ${esc(h.name)}" ${due || d ? '' : 'disabled'}><i></i></button>
      <div class="grow"><div>${esc(h.name)}</div><div class="small dim">${s.streak}${s.unit} streak · ${s.pct}% consistent · ${s.missed} missed${h.kind === 'weekly' ? ` · ${s.week}/${h.target} this week` : ''}</div></div>
      <button class="btn ic" data-open aria-label="Details" aria-expanded="${o}">${icon(o ? 'up' : 'down')}</button></div>
      ${o ? `<div class="stack" style="margin-top:12px">${bar(s.pct)}${calendarGrid(h)}${chart(h)}
        <div class="row"><button class="btn grow" data-edit>${icon('edit')}Edit</button><button class="btn bad grow" data-del>${icon('trash')}Delete</button></div></div>` : ''}</div>`;
  }).join('') || '<p class="empty">No habits yet. Start with one or two.</p>'}</div>
  <button class="btn pri wide" style="margin-top:14px" id="new-habit">${icon('plus')}New habit</button>`;
  $('#new-habit').onclick = () => habitForm();
  el.querySelectorAll('[data-habit]').forEach(c => {
    const h = C.S.habits.find(x => x.id === c.dataset.habit);
    const on = (sel, f) => c.querySelectorAll(sel).forEach(b => b.onclick = () => f(b));
    on('[data-tick]', b => { b.disabled = true; toggle(h, t); });
    on('[data-day]', b => { b.disabled = true; toggle(h, b.dataset.day); });
    on('[data-open]', () => { open = open === h.id ? null : h.id; render(); });
    on('[data-edit]', () => habitForm(h));
    on('[data-month]', b => { const d = C.parse(month); month = C.key(new Date(d.getFullYear(), d.getMonth() + +b.dataset.month, 1)); render(); });
    on('[data-range]', b => { range = b.dataset.range; render(); });
    on('[data-del]', async () => {
      if (await confirmBox('Delete habit?', `"${h.name}" and its entire history will be permanently deleted.`)) { await C.remove('habits', h.id); changed(); }
    });
  });
}
