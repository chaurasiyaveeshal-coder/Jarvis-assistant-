// Calendar: month + week views, events/exams/deadlines, countdowns; tasks and goals appear on their dates.
import * as C from './core.js';
import { esc, icon, form, confirmBox, $ } from './ui.js';
import { taskForm } from './tasks.js';
const changed = () => dispatchEvent(new Event('jarvis:changed'));
export const EVENT_TYPES = ['Event', 'Exam', 'Deadline', 'Milestone'];
let view = 'Month', sel = C.today(), cursor = C.today();

function items(k) {
  return [
    ...C.S.events.filter(e => e.date === k).map(e => ({ k: 'ev', id: e.id, t: e.title, sub: e.type + (e.pin ? ' · pinned' : '') })),
    ...C.S.tasks.filter(t => C.taskOccurs(t, k)).map(t => ({ t: t.title, sub: `Mission · ${t.priority}${C.taskDone(t, k) ? ' · done' : ''}` })),
    ...C.S.goals.filter(g => !g.archived && g.deadline === k).map(g => ({ t: g.title, sub: 'Goal deadline' })),
    ...C.S.goals.filter(g => !g.archived).flatMap(g => g.milestones.filter(m => m.date === k).map(m => ({ t: m.title, sub: `Goal milestone · ${g.title}${m.done ? ' · done' : ''}` }))),
  ];
}
export function eventForm(e = {}, date = C.today()) {
  form(e.id ? 'Edit event' : 'New event', [
    { n: 'title', label: 'Title', value: e.title, required: true },
    { n: 'date', label: 'Date', type: 'date', value: e.date || date, required: true },
    { n: 'type', label: 'Type', type: 'select', options: EVENT_TYPES, value: e.type || 'Event' },
    { n: 'pin', label: 'Countdown priority', type: 'select', options: [['', 'Normal'], ['1', 'Pinned (shown first)']], value: e.pin ? '1' : '' },
  ], async v => {
    await C.save('events', { id: e.id || C.uid(), title: v.title, date: v.date, type: v.type, pin: v.pin === '1', reminded: null });
    changed();
  });
}
const row = (i, ctl = true) => `<div class="item"><div class="grow" style="padding-left:10px"><div>${esc(i.t)}</div><div class="small dim">${esc(i.sub)}</div></div>${i.k === 'ev' && ctl ? `<button class="btn ic" data-evedit="${i.id}" aria-label="Edit event">${icon('edit')}</button><button class="btn ic" data-evdel="${i.id}" aria-label="Delete event">${icon('trash')}</button>` : ''}</div>`;

export function calendar(el, render) {
  const t = C.today(), cd = C.parse(cursor), ws = C.weekStart(cursor);
  let body;
  if (view === 'Month') {
    const y = cd.getFullYear(), m = cd.getMonth(), lead = (new Date(y, m, 1).getDay() + 6) % 7;
    let g = ['M','T','W','T','F','S','S'].map(x => `<span class="h">${x}</span>`).join('') + '<span></span>'.repeat(lead);
    for (let i = 1; i <= new Date(y, m + 1, 0).getDate(); i++) {
      const k = C.key(new Date(y, m, i)), n = Math.min(3, items(k).length);
      g += `<button data-day="${k}" class="${k === t ? 'today' : ''} ${k === sel ? 'sel' : ''}" aria-label="${C.fmt(k, { day: 'numeric', month: 'long' })}, ${items(k).length} items">${i}<span class="dots">${'<i></i>'.repeat(n)}</span></button>`;
    }
    body = `<div class="cal">${g}</div>`;
  } else {
    body = `<div class="stack">${[0,1,2,3,4,5,6].map(i => {
      const k = C.add(ws, i), its = items(k);
      return `<div class="card" data-wkday="${k}" style="${k === t ? 'border-color:var(--cyan)' : ''}"><h2 style="${k === t ? 'color:var(--cyan)' : ''}">${C.fmt(k, { weekday: 'long', day: 'numeric', month: 'short' })}</h2>${its.length ? `<div class="stack">${its.map(x => row(x)).join('')}</div>` : '<div class="small dim">Nothing scheduled</div>'}</div>`;
    }).join('')}</div>`;
  }
  const label = view === 'Month' ? C.fmt(cursor, { month: 'long', year: 'numeric' }) : `${C.fmt(ws)} – ${C.fmt(C.add(ws, 6))}`;
  const up = C.S.events.filter(e => e.date >= t).sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || a.date.localeCompare(b.date)).slice(0, 6);
  el.innerHTML = `<h1>Calendar</h1>
    <div class="card" style="margin-bottom:12px"><h2>Countdowns</h2><div class="stack">${up.map(e => { const n = C.diff(e.date, t); return `<div class="row"><span class="big" style="min-width:58px;color:var(--cyan)">${n}</span><span class="grow"><div>${esc(e.title)}</div><div class="small dim">${n === 0 ? 'Today' : n === 1 ? 'day left' : 'days left'} · ${esc(e.type)} · ${C.fmt(e.date)}</div></span></div>`; }).join('') || '<p class="empty">No upcoming events. Add an exam to start a countdown.</p>'}</div></div>
    <div class="tabs">${['Month', 'Week'].map(v => `<button data-view="${v}" class="${v === view ? 'on' : ''}">${v}</button>`).join('')}</div>
    <div class="row" style="margin-bottom:10px"><button class="btn" data-nav="-1" aria-label="Previous">‹</button><span class="grow" style="text-align:center">${label}</span><button class="btn" data-nav="1" aria-label="Next">›</button><button class="btn" id="cal-today">Today</button></div>
    ${body}
    ${view === 'Month' ? `<div class="card" style="margin-top:12px" id="day-panel"><h2>${C.fmt(sel, { weekday: 'long', day: 'numeric', month: 'long' })}</h2><div class="stack">${items(sel).map(x => row(x)).join('') || '<div class="small dim">Nothing scheduled</div>'}</div></div>` : ''}
    <div class="row" style="margin-top:12px"><button class="btn pri grow" id="new-event">${icon('plus')}New event</button><button class="btn grow" id="new-task-day">${icon('plus')}Mission on ${C.fmt(sel)}</button></div>`;
  el.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { view = b.dataset.view; render(); });
  el.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => {
    const d = +b.dataset.nav;
    cursor = view === 'Month' ? C.key(new Date(cd.getFullYear(), cd.getMonth() + d, 1)) : C.add(cursor, 7 * d);
    render();
  });
  $('#cal-today').onclick = () => { cursor = sel = t; render(); };
  el.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { sel = b.dataset.day; render(); });
  el.querySelectorAll('[data-wkday]').forEach(c => c.addEventListener('click', e => { if (!e.target.closest('button')) { sel = c.dataset.wkday; render(); } }));
  $('#new-event').onclick = () => eventForm({}, sel);
  $('#new-task-day').onclick = () => taskForm({}, { due: sel });
  el.querySelectorAll('[data-evedit]').forEach(b => b.onclick = () => eventForm(C.S.events.find(e => e.id === b.dataset.evedit)));
  el.querySelectorAll('[data-evdel]').forEach(b => b.onclick = async () => {
    const e = C.S.events.find(x => x.id === b.dataset.evdel);
    if (await confirmBox('Delete event?', `"${e.title}" will be permanently deleted.`)) { await C.remove('events', e.id); changed(); }
  });
}
