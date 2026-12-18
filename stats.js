// Analytics centre + levels, achievements and rewards screen.
import * as C from './core.js';
import { esc, icon, bar, form, confirmBox, $ } from './ui.js';
let range = 7;

export function barChart(pts, unit) {
  const W = 320, max = Math.max(1, ...pts.map(p => p[1])), step = W / pts.length, every = Math.ceil(pts.length / 6);
  return `<div><svg class="chart" viewBox="0 0 ${W} 112" data-unit="${esc(unit)}">${pts.map(([l, v], i) => {
    const h = v / max * 88;
    return `<rect class="b" x="${i * step + step * .15}" y="${94 - h}" width="${step * .7}" height="${Math.max(h, 1.5)}" rx="2"/>${i % every ? '' : `<text x="${i * step + 1}" y="108">${esc(l)}</text>`}<rect data-tip="${esc(unit === 'level' ? `${l}: level ${v}` : `${l}: ${v} ${unit}`)}" x="${i * step}" y="0" width="${step}" height="112" fill="transparent"/>`;
  }).join('')}</svg><div class="readout">Tap a bar for details</div></div>`;
}
document.addEventListener('click', e => {
  const t = e.target.closest?.('[data-tip]'); if (!t) return;
  const svg = t.closest('svg');
  svg.querySelectorAll('.b.sel').forEach(b => b.classList.remove('sel'));
  let b = t.previousElementSibling; while (b && !b.classList.contains('b')) b = b.previousElementSibling;
  b?.classList.add('sel');
  svg.nextElementSibling.textContent = t.dataset.tip;
});

export function summary(days) {
  const t = C.today(), m = C.xpByDay();
  const win = (from, to) => {
    const rows = C.S.xp.filter(e => !e.revoked && e.day >= from && e.day <= to);
    let xp = 0; for (let k = from; k <= to; k = C.add(k, 1)) xp += m[k] || 0;
    return { xp, tasks: rows.filter(e => e.kind === 'task').length, habits: rows.filter(e => e.kind === 'habit').length, goals: rows.filter(e => e.kind === 'goal').length };
  };
  const areas = {};
  const from = C.add(t, 1 - days), hit = (c, ok) => { (areas[c] ||= { done: 0, total: 0 }).total++; if (ok) areas[c].done++; };
  for (let k = from; k <= t; k = C.add(k, 1)) {
    for (const h of C.S.habits) if (h.kind !== 'weekly' && C.habitDue(h, k) && (k < t || h.done?.[k])) hit(h.category, h.done?.[k]);
    for (const x of C.S.tasks) if (C.recurring(x) && C.taskOccurs(x, k) && k >= x.created && (k < t || x.done?.[k])) hit(x.category, x.done?.[k]);
  }
  for (const x of C.S.tasks) if (!C.recurring(x)) {
    const d = x.done?.once;
    if (d ? d >= from : (x.due && x.due >= from && x.due < t)) hit(x.category, !!d);
  }
  return { from, now: win(from, t), before: win(C.add(from, -days), C.add(from, -1)),
    areas: Object.entries(areas).map(([name, a]) => ({ name, ...a, pct: Math.round(a.done / a.total * 100) })).sort((a, b) => b.pct - a.pct) };
}
export function stats(el, render) {
  const t = C.today(), m = C.xpByDay(), s = summary(range);
  const count = {}; for (const e of C.S.xp) if (!e.revoked && (e.kind === 'task' || e.kind === 'habit')) count[e.day] = (count[e.day] || 0) + 1;
  const series = src => {
    const out = [];
    if (range <= 30) for (let i = range - 1; i >= 0; i--) { const k = C.add(t, -i); out.push([C.fmt(k), src[k] || 0]); }
    else for (let i = 12; i >= 0; i--) { const to = C.add(t, -7 * i); let v = 0; for (let j = 0; j < 7 && i * 7 + j < range; j++) v += src[C.add(to, -j)] || 0; out.push([C.fmt(to), v]); }
    return out;
  };
  let run = 0, lv = [], earlier = 0;
  for (const [d, v] of Object.entries(m)) if (d < s.from) earlier += v;
  run = earlier;
  for (let k = s.from; k <= t; k = C.add(k, 1)) { run += m[k] || 0; lv.push([C.fmt(k), C.levelInfo(run).level]); }
  const oneoff = C.S.tasks.filter(x => !C.recurring(x)), done = oneoff.filter(x => C.taskDone(x)).length;
  const delta = (a, b) => a === b ? 'same as before' : `${a > b ? '▲' : '▼'} ${Math.abs(a - b)} vs previous ${range} days`;
  const insights = [];
  if (!s.now.tasks && !s.now.habits) insights.push('No completions in this period yet. Insights appear once you log some activity.');
  else {
    if (s.now.xp !== s.before.xp) insights.push(`You earned ${Math.abs(s.now.xp - s.before.xp)} ${s.now.xp > s.before.xp ? 'more' : 'less'} XP than in the previous ${range} days.`);
    const best = Object.entries(count).filter(([d]) => d >= s.from).sort((a, b) => b[1] - a[1])[0];
    if (best) insights.push(`Your most productive day was ${C.fmt(best[0])}, with ${best[1]} completion${best[1] > 1 ? 's' : ''}.`);
    if (s.areas.length > 1 && s.areas[0].pct !== s.areas.at(-1).pct) insights.push(`Strongest area: ${s.areas[0].name} (${s.areas[0].pct}%). Weakest: ${s.areas.at(-1).name} (${s.areas.at(-1).pct}%).`);
  }
  const overdue = oneoff.filter(x => !C.taskDone(x) && x.due && x.due < t).length;
  if (overdue) insights.push(`${overdue} mission${overdue > 1 ? 's are' : ' is'} overdue. Finish, reschedule or delete them.`);
  const tile = (label, v, sub) => `<div class="card"><h2>${label}</h2><div class="big">${v}</div><div class="small dim">${sub}</div></div>`;
  const hs = C.S.habits.map(h => [h.name, C.habitStats(h).pct]);
  el.innerHTML = `<h1>Statistics</h1>
    <div class="tabs">${[[7, 'Week'], [30, 'Month'], [90, '90 days']].map(([v, l]) => `<button data-r="${v}" class="${v === range ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="grid">
    ${tile('XP earned', s.now.xp, delta(s.now.xp, s.before.xp))}
    ${tile('Missions completed', s.now.tasks, delta(s.now.tasks, s.before.tasks))}
    ${tile('Habit check-ins', s.now.habits, delta(s.now.habits, s.before.habits))}
    ${tile('Goals completed', s.now.goals, `${C.S.goals.filter(g => g.achieved).length} all time`)}
    <div class="card"><h2>Productivity (completions)</h2>${barChart(series(count), 'completions')}</div>
    <div class="card"><h2>XP earned over time</h2>${barChart(series(m), 'XP')}</div>
    <div class="card"><h2>Level progression</h2>${barChart(range > 30 ? lv.filter((_, i) => (lv.length - 1 - i) % 7 === 0) : lv, 'level')}</div>
    <div class="card"><h2>One-time missions</h2><div class="row small"><span class="grow">${done} completed</span><span>${oneoff.length - done} pending</span></div>${bar(oneoff.length ? done / oneoff.length * 100 : 0)}</div>
    <div class="card"><h2>Areas, strongest to weakest</h2><div class="stack">${s.areas.map(a => `<div><div class="row small"><span class="grow">${esc(a.name)}</span><span>${a.done}/${a.total} · ${a.pct}%</span></div>${bar(a.pct)}</div>`).join('') || '<p class="empty">Not enough data yet.</p>'}</div></div>
    <div class="card"><h2>Habit consistency</h2><div class="stack">${hs.map(([n, p]) => `<div><div class="row small"><span class="grow">${esc(n)}</span><span>${p}%</span></div>${bar(p)}</div>`).join('') || '<p class="empty">No habits yet.</p>'}</div></div>
    <div class="card"><h2>Insights</h2><div class="stack small">${insights.map(x => `<div>${esc(x)}</div>`).join('') || '<div class="dim">Keep logging to see trends.</div>'}</div></div>
    </div>`;
  el.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { range = +b.dataset.r; render(); });
}
export function rewards(el) {
  const changed = () => dispatchEvent(new Event('jarvis:changed'));
  const l = C.levelInfo(), st = C.streaks(), c = C.challenge();
  const got = id => C.S.achievements.find(a => a.id === id);
  el.innerHTML = `<h1>Levels & achievements</h1><div class="grid">
    <div class="card"><h2>Progress</h2><div class="big">Level ${l.level}</div>${bar(l.into / l.need * 100)}<div class="small dim" style="margin-top:6px">${l.into} / ${l.need} XP to next level · ${l.xp} total</div>
      <div class="row small" style="margin-top:10px"><span class="grow">Daily streak: ${st.daily}</span><span>Weekly streak: ${st.weekly}</span></div></div>
    <div class="card"><h2>Daily challenge · +${C.CHALLENGE_XP} XP</h2><div>${c.text}</div><div class="small dim" style="margin:6px 0">${c.now} / ${c.goal}</div>${bar(c.now / c.goal * 100)}
      <button class="btn pri wide" style="margin-top:10px" id="claim" ${c.claimed || c.now < c.goal ? 'disabled' : ''}>${c.claimed ? 'Claimed today' : 'Claim reward'}</button></div>
    <div class="card"><h2>Milestone rewards</h2><div class="stack">${[...C.S.rewards].sort((a, b) => a.level - b.level).map(r => `<div class="item"><div class="grow" style="padding-left:10px"><div>${esc(r.title)}</div><div class="small dim">${l.level >= r.level ? 'Unlocked' : 'Locked'} · level ${r.level}</div></div><button class="btn ic" data-del="${r.id}" aria-label="Delete reward">${icon('trash')}</button></div>`).join('') || '<p class="empty">Promise yourself something real for reaching a level.</p>'}
      <button class="btn" id="add-reward">${icon('plus')}Add reward</button></div></div>
    <div class="card"><h2>How XP works</h2><div class="small dim">Missions: Low 10, Medium 20, High 35, Critical 50.<br>Habit check-in: ${C.HABIT_XP}. Milestone: ${C.MILESTONE_XP}. Goal achieved: ${C.GOAL_XP}.<br>Journal entry of 30+ words: ${C.JOURNAL_XP}, once a day.<br>Daily maximum: ${C.DAILY_CAP} XP.<br>Undo removes the XP. Redoing gives back the same XP, never extra.</div></div>
    <div class="card"><h2>Badges · ${C.S.achievements.length} / ${C.ACH.length}</h2><div class="stack">${C.ACH.map(([id, name, desc]) => `<div class="ach ${got(id) ? 'on' : ''}"><span class="m">${icon('trophy')}</span><span class="grow"><div>${name}</div><div class="small dim">${desc}</div></span></div>`).join('')}</div></div>
    <div class="card"><h2>Achievement history</h2><div class="stack small">${[...C.S.achievements].sort((a, b) => b.day.localeCompare(a.day)).map(a => `<div class="row"><span class="grow">${C.ACH.find(x => x[0] === a.id)?.[1] || esc(a.id)}</span><span class="dim">${C.fmt(a.day)}</span></div>`).join('') || '<p class="empty">Your unlocked badges will appear here.</p>'}</div></div>
    </div>`;
  $('#claim').onclick = async () => { await C.grant('challenge:' + C.today(), C.CHALLENGE_XP, 'challenge', c.text); changed(); };
  $('#add-reward').onclick = () => form('New milestone reward', [
    { n: 'title', label: 'Reward', required: true }, { n: 'level', label: 'Unlocks at level', type: 'number', min: 2, value: l.level + 1, required: true },
  ], async v => { const n = Number(v.level); if (!Number.isInteger(n) || n < 2) throw Error('Level must be a whole number, 2 or more.'); await C.save('rewards', { id: C.uid(), title: v.title, level: n }); changed(); });
  el.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    if (await confirmBox('Delete reward?', 'This reward will be removed.')) { await C.remove('rewards', b.dataset.del); changed(); }
  });
}
