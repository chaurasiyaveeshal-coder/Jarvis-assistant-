// Life goals: categories, horizons, milestones, linked tasks, progress history, archive.
import * as C from './core.js';
import { esc, icon, bar, form, confirmBox, toast, $ } from './ui.js';
import { taskRow, bindTasks, taskForm } from './tasks.js';
const changed = () => dispatchEvent(new Event('jarvis:changed'));
let tab = 'Active', open = null;
export const HORIZONS = ['Short-term', 'Medium-term', 'Long-term'];

async function update(g, patch) {
  const next = { ...g, ...patch };
  if (patch.milestones && next.milestones.length) next.progress = Math.round(next.milestones.filter(m => m.done).length / next.milestones.length * 100);
  if (next.progress !== g.progress) {
    const k = C.today();
    next.history = [...g.history.filter(h => h.d !== k), { d: k, p: next.progress }];
  }
  await C.save('goals', next);
}
export function goalForm(g = {}) {
  form(g.id ? 'Edit goal' : 'New goal', [
    { n: 'title', label: 'Goal', value: g.title, required: true },
    { n: 'category', label: 'Category', type: 'select', options: C.CATS, value: g.category || 'Education' },
    { n: 'horizon', label: 'Timeframe', type: 'select', options: HORIZONS, value: g.horizon || 'Short-term' },
    { n: 'deadline', label: 'Deadline (optional)', type: 'date', value: g.deadline },
    { n: 'notes', label: 'Why this matters (optional)', type: 'textarea', value: g.notes },
  ], async v => {
    const old = g.id && C.S.goals.find(x => x.id === g.id);
    await C.save('goals', { progress: 0, milestones: [], history: [{ d: C.today(), p: 0 }], created: C.today(), ...old, ...v, id: g.id || C.uid() });
    changed();
  });
}
function card(g) {
  const linked = C.S.tasks.filter(t => t.goalId === g.id), o = open === g.id;
  return `<div class="card" data-goal="${g.id}"><div class="row"><div class="grow"><div>${esc(g.title)}</div>
    <div class="small dim">${esc(g.category)} · ${esc(g.horizon)}${g.deadline ? ' · ' + C.fmt(g.deadline) : ''}${g.achieved ? ' · Achieved' : ''}</div></div>
    <button class="btn ic" data-open aria-label="${o ? 'Collapse' : 'Expand'}" aria-expanded="${o}">${icon(o ? 'up' : 'down')}</button></div>
    <div class="row small"><div class="grow">${bar(g.progress)}</div><span>${g.progress}%</span></div>
    ${!o ? '' : `<div class="stack" style="margin-top:14px">
      ${g.notes ? `<div class="small dim" style="white-space:pre-wrap">${esc(g.notes)}</div>` : ''}
      ${g.milestones.length ? '<div class="small dim">Progress follows your milestones.</div>' : `<label class="field">Progress: <span data-pv>${g.progress}%</span><input type="range" min="0" max="100" step="5" value="${g.progress}" data-range></label>`}
      <h2 style="margin:6px 0 0">Milestones</h2>
      ${g.milestones.map(m => `<div class="item ${m.done ? 'done' : ''}"><button class="check ${m.done ? 'on' : ''}" data-ms="${m.id}" aria-label="Toggle ${esc(m.title)}"><i></i></button><div class="grow"><div class="t">${esc(m.title)}</div>${m.date ? `<div class="small dim">${C.fmt(m.date)}</div>` : ''}</div><button class="btn ic" data-msdel="${m.id}" aria-label="Delete milestone">${icon('trash')}</button></div>`).join('')}
      <button class="btn" data-msadd>${icon('plus')}Add milestone</button>
      <h2 style="margin:6px 0 0">Action tasks</h2>
      ${linked.map(t => taskRow(t, false)).join('')}
      <button class="btn" data-taskadd>${icon('plus')}Add task for this goal</button>
      <h2 style="margin:6px 0 0">Progress history</h2>
      <div class="small dim">${g.history.slice(-10).reverse().map(h => `${C.fmt(h.d)}: ${h.p}%`).join('<br>')}</div>
      <button class="btn ${g.achieved ? '' : 'pri'}" data-achieve>${g.achieved ? 'Reopen goal' : 'Mark as achieved'}</button>
      <div class="row"><button class="btn grow" data-edit>${icon('edit')}Edit</button><button class="btn grow" data-arch>${icon('box')}${g.archived ? 'Unarchive' : 'Archive'}</button><button class="btn ic" style="color:var(--bad)" data-del aria-label="Delete goal">${icon('trash')}</button></div>
    </div>`}</div>`;
}
export function goals(el, render) {
  const F = { Active: g => !g.archived && !g.achieved, Achieved: g => !g.archived && g.achieved, Archived: g => g.archived };
  el.innerHTML = `<h1>Life goals</h1><div class="tabs">${Object.keys(F).map(x => `<button data-tab="${x}" class="${x === tab ? 'on' : ''}">${x} (${C.S.goals.filter(F[x]).length})</button>`).join('')}</div>
    <div class="stack">${C.S.goals.filter(F[tab]).map(card).join('') || '<p class="empty">Nothing here.</p>'}</div>
    <button class="btn pri wide" style="margin-top:14px" id="new-goal">${icon('plus')}New goal</button>`;
  $('#new-goal').onclick = () => goalForm();
  bindTasks(el);
  el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; render(); });
  el.querySelectorAll('[data-goal]').forEach(c => {
    const g = C.S.goals.find(x => x.id === c.dataset.goal);
    const on = (sel, f) => c.querySelectorAll(sel).forEach(b => b.onclick = () => f(b));
    on('[data-open]', () => { open = open === g.id ? null : g.id; render(); });
    on('[data-edit]', () => goalForm(g));
    on('[data-taskadd]', () => taskForm({}, { goalId: g.id, category: g.category }));
    on('[data-arch]', async () => { await update(g, { archived: !g.archived }); changed(); });
    on('[data-del]', async () => {
      if (await confirmBox('Delete goal?', `"${g.title}", its milestones and its history will be permanently deleted. Consider archiving instead.`)) { await C.remove('goals', g.id); changed(); }
    });
    on('[data-achieve]', async () => {
      if (g.achieved) { await update(g, { achieved: null }); await C.revoke('goal:' + g.id); }
      else {
        if (!await confirmBox('Goal achieved?', `Confirm that you have really achieved "${g.title}".`, 'Yes, achieved', false)) return;
        await update(g, { achieved: C.today(), progress: 100 });
        await C.grant('goal:' + g.id, C.GOAL_XP, 'goal', g.title); toast('Objective secured');
      }
      changed();
    });
    on('[data-msadd]', () => form('New milestone', [
      { n: 'title', label: 'Milestone', required: true }, { n: 'date', label: 'Target date (optional)', type: 'date' },
    ], async v => { await update(g, { milestones: [...g.milestones, { id: C.uid(), ...v, done: false }] }); changed(); }));
    on('[data-ms]', async b => {
      b.disabled = true;
      const ms = g.milestones.map(m => m.id === b.dataset.ms ? { ...m, done: !m.done } : m), m = ms.find(m => m.id === b.dataset.ms);
      await update(g, { milestones: ms });
      await (m.done ? C.grant(`ms:${g.id}:${m.id}`, C.MILESTONE_XP, 'milestone', m.title) : C.revoke(`ms:${g.id}:${m.id}`));
      changed();
    });
    on('[data-msdel]', async b => {
      const m = g.milestones.find(m => m.id === b.dataset.msdel);
      if (await confirmBox('Delete milestone?', `"${m.title}" will be removed.`)) { await update(g, { milestones: g.milestones.filter(x => x !== m) }); changed(); }
    });
    const r = c.querySelector('[data-range]');
    if (r) { r.oninput = () => c.querySelector('[data-pv]').textContent = r.value + '%'; r.onchange = async () => { await update(g, { progress: +r.value }); changed(); }; }
  });
}
