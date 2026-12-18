// Daily missions: CRUD, priorities, recurrence, reminders, XP with undo protection.
import * as C from './core.js';
import { esc, icon, form, confirmBox, toast, $ } from './ui.js';
const changed = () => dispatchEvent(new Event('jarvis:changed'));
let tab = 'today';
const REPEAT = [['none', 'Does not repeat'], ['daily', 'Every day'], ['weekly', 'Every week'], ['monthly', 'Every month']];

export function taskRow(t, controls = true) {
  const d = C.taskDone(t), can = !C.recurring(t) || C.taskOccurs(t, C.today());
  const when = C.recurring(t) ? REPEAT.find(r => r[0] === t.repeat)[1] : t.due ? (t.due < C.today() && !d ? 'Overdue · ' : '') + C.fmt(t.due) : 'No date';
  return `<div class="item ${d ? 'done' : ''}"><button class="check ${d ? 'on' : ''}" data-check="${t.id}" aria-label="${d ? 'Undo' : 'Complete'} ${esc(t.title)}" ${can ? '' : 'disabled'}><i></i></button>
    <div class="grow"><div class="t">${esc(t.title)}</div><div class="small dim"><span class="badge p-${t.priority}">${t.priority}</span>${esc(when)}${t.remind ? ' · ' + t.remind : ''}</div></div>
    ${controls ? `<button class="btn ic" data-edit="${t.id}" aria-label="Edit">${icon('edit')}</button><button class="btn ic" data-del="${t.id}" aria-label="Delete">${icon('trash')}</button>` : ''}</div>`;
}
export async function toggleTask(id) {
  const t = C.S.tasks.find(x => x.id === id), k = C.today(), slot = C.taskSlot(t);
  if (C.recurring(t) && !C.taskOccurs(t, k)) return;
  const done = { ...t.done }, xid = `task:${t.id}:${slot}`;
  if (done[slot]) { delete done[slot]; await C.save('tasks', { ...t, done }); await C.revoke(xid); toast('Completion undone, XP removed'); }
  else {
    done[slot] = k;
    await C.save('tasks', { ...t, done });
    const before = C.totalXP();
    await C.grant(xid, C.PRI[t.priority], 'task', t.title);
    const got = C.totalXP() - before;
    toast(got ? `Mission complete  +${got} XP` : 'Mission complete');
  }
  changed();
}
export function bindTasks(el) {
  el.querySelectorAll('[data-check]').forEach(b => b.onclick = () => { b.disabled = true; toggleTask(b.dataset.check); });
}
export function taskForm(t = {}, preset = {}) {
  t = { priority: 'Medium', category: 'Education', repeat: 'none', due: C.today(), ...preset, ...t };
  form(t.id ? 'Edit mission' : 'New mission', [
    { n: 'title', label: 'Title', value: t.title, required: true },
    { n: 'priority', label: 'Priority', type: 'select', options: Object.keys(C.PRI).map(p => [p, `${p}  (+${C.PRI[p]} XP)`]), value: t.priority },
    { n: 'category', label: 'Area', type: 'select', options: C.CATS, value: t.category },
    { n: 'due', label: 'Due date (start date if it repeats)', type: 'date', value: t.due },
    { n: 'repeat', label: 'Repeat', type: 'select', options: REPEAT, value: t.repeat },
    { n: 'remind', label: 'Reminder time (optional)', type: 'time', value: t.remind },
    { n: 'goalId', label: 'Linked goal (optional)', type: 'select', options: [['', 'None'], ...C.S.goals.filter(g => !g.archived || g.id === t.goalId).map(g => [g.id, g.title])], value: t.goalId || '' },
  ], async v => {
    if (v.repeat !== 'none' && !v.due) throw Error('A repeating mission needs a start date.');
    if (v.remind && !v.due) throw Error('A reminder needs a date.');
    const old = t.id && C.S.tasks.find(x => x.id === t.id);
    if (old && C.recurring(old) !== (v.repeat !== 'none') && Object.keys(old.done || {}).length)
      throw Error('This mission already has completions. Create a new one to switch between one-time and repeating.');
    await C.save('tasks', { done: {}, created: C.today(), ...old, ...v, id: t.id || C.uid(), reminded: null });
    changed();
  });
}
export function tasks(el, render) {
  const k = C.today(), all = C.S.tasks, T = C.todaysTasks();
  const lists = {
    today: T,
    upcoming: all.filter(t => !C.taskDone(t) && (C.recurring(t) ? !C.taskOccurs(t, k) : t.due > k)),
    repeating: all.filter(C.recurring),
    done: all.filter(t => !C.recurring(t) && C.taskDone(t)),
  };
  const items = [...lists[tab]].sort((a, b) => C.taskDone(a) - C.taskDone(b) || (a.due || '9').localeCompare(b.due || '9'));
  const n = T.filter(t => C.taskDone(t)).length;
  el.innerHTML = `<h1>Missions</h1>
    <div class="card" style="margin-bottom:12px"><div class="row small"><span class="grow">Today's score</span><span>${n} / ${T.length} · ${T.length ? Math.round(n / T.length * 100) : 0}%</span></div><div class="bar" style="margin-top:6px"><b style="width:${T.length ? n / T.length * 100 : 0}%"></b></div></div>
    <div class="tabs">${Object.keys(lists).map(x => `<button data-tab="${x}" class="${x === tab ? 'on' : ''}">${x[0].toUpperCase() + x.slice(1)} (${lists[x].length})</button>`).join('')}</div>
    <div class="stack">${items.map(t => taskRow(t)).join('') || '<p class="empty">Nothing here.</p>'}</div>
    <button class="btn pri wide" style="margin-top:14px" id="new-task">${icon('plus')}New mission</button>`;
  bindTasks(el);
  $('#new-task').onclick = () => taskForm();
  el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; render(); });
  el.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => taskForm(all.find(t => t.id === b.dataset.edit)));
  el.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    const t = all.find(t => t.id === b.dataset.del);
    if (await confirmBox('Delete mission?', `"${t.title}" will be permanently deleted. XP you already earned stays.`)) { await C.remove('tasks', t.id); changed(); }
  });
}
