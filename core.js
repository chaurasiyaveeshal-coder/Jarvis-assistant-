// State, dates, and the rules engine (XP, levels, streaks, achievements). No DOM code here.
import * as DB from './db.js';
export const S = {};
export const CATS = ['Education', 'Career', 'Business', 'Finance', 'Fitness', 'Health', 'Skills', 'Personal Development'];
export const PRI = { Low: 10, Medium: 20, High: 35, Critical: 50 };
export const DAILY_CAP = 500, HABIT_XP = 15, MILESTONE_XP = 40, GOAL_XP = 150, JOURNAL_XP = 20, CHALLENGE_XP = 50;
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);

export const key = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parse = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const add = (k, n) => { const d = parse(k); d.setDate(d.getDate() + n); return key(d); };
export const today = () => key();
export const diff = (a, b) => Math.round((parse(a) - parse(b)) / 864e5);
export const weekStart = k => add(k, -((parse(k).getDay() + 6) % 7));
export const fmt = (k, o = { day: 'numeric', month: 'short' }) => parse(k).toLocaleDateString('en-IN', o);

let onError = e => console.error(e);
export const setErrorHandler = f => onError = f;
export async function load() {
  await DB.open();
  for (const s of DB.STORES) S[s] = await DB.all(s);
  S.private = (await DB.get('private', 'config')) || { id: 'config' };
}
export async function reload() { for (const s of DB.STORES) S[s] = await DB.all(s); }
export async function savePrivate(cfg) { await DB.put('private', cfg); S.private = cfg; }
export async function save(s, v) {
  try { await DB.put(s, v); } catch (e) { onError(e); throw e; }
  const i = S[s].findIndex(x => x.id === v.id);
  if (i < 0) S[s].push(v); else S[s][i] = v;
}
export async function remove(s, id) {
  try { await DB.del(s, id); } catch (e) { onError(e); throw e; }
  S[s] = S[s].filter(x => x.id !== id);
}
export const meta = (id, fallback) => S.meta.find(x => x.id === id)?.v ?? fallback;
export const setMeta = (id, v) => save('meta', { id, v });

// ---------- schedules ----------
export function taskOccurs(t, k) {
  if (!t.repeat || t.repeat === 'none') return t.due === k;
  if (k < t.due) return false;
  if (t.repeat === 'daily') return true;
  if (t.repeat === 'weekly') return diff(k, t.due) % 7 === 0;
  const d = parse(k), last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return d.getDate() === Math.min(parse(t.due).getDate(), last);
}
export const recurring = t => t.repeat && t.repeat !== 'none';
export const taskSlot = (t, k = today()) => recurring(t) ? k : 'once';
export const taskDone = (t, k = today()) => !!t.done?.[taskSlot(t, k)];
export function todaysTasks() {
  const k = today();
  return S.tasks.filter(t => recurring(t) ? taskOccurs(t, k)
    : taskDone(t) ? t.done.once === k : (!t.due || t.due <= k));
}
export function habitDue(h, k) {
  if (k < h.start) return false;
  return h.kind !== 'custom' || h.days.includes(parse(k).getDay());
}
export function habitStats(h) {
  const t = today(), done = h.done || {};
  if (h.kind === 'weekly') {
    let streak = 0, met = 0, closed = 0;
    const count = w => [0,1,2,3,4,5,6].filter(i => done[add(w, i)]).length;
    const cur = weekStart(t);
    for (let w = weekStart(h.start); w < cur; w = add(w, 7)) {
      closed++;
      if (count(w) >= h.target) { met++; streak++; } else streak = 0;
    }
    const now = count(cur);
    if (now >= h.target) streak++;
    return { streak, unit: 'wk', missed: closed - met, pct: closed ? Math.round(met / closed * 100) : Math.min(100, Math.round(now / h.target * 100)), week: now };
  }
  let streak = 0, due = 0, hit = 0;
  for (let k = h.start; k <= t; k = add(k, 1)) {
    if (!habitDue(h, k)) continue;
    if (done[k]) { due++; hit++; streak++; }
    else if (k < t) { due++; streak = 0; }
  }
  return { streak, unit: 'd', missed: due - hit, pct: due ? Math.round(hit / due * 100) : 0 };
}

// ---------- XP ledger ----------
// One ledger row per rewardable action, with a deterministic id. Undo flags the row as
// revoked and redo un-flags the SAME row, so an action can never pay out twice.
export async function grant(id, xp, kind, label, day = today()) {
  const old = S.xp.find(e => e.id === id);
  if (old) { if (old.revoked) await save('xp', { ...old, revoked: false }); }
  else await save('xp', { id, xp, kind, label, day, revoked: false });
}
export async function revoke(id) {
  const e = S.xp.find(x => x.id === id);
  if (e && !e.revoked) await save('xp', { ...e, revoked: true });
}
export function xpByDay() {
  const m = {};
  for (const e of S.xp) if (!e.revoked) m[e.day] = (m[e.day] || 0) + e.xp;
  for (const d in m) m[d] = Math.min(m[d], DAILY_CAP);
  return m;
}
export const totalXP = () => Object.values(xpByDay()).reduce((a, b) => a + b, 0);
export function levelInfo(xp = totalXP()) {
  let level = 1, rest = xp;
  while (rest >= level * 100) { rest -= level * 100; level++; }
  return { level, into: rest, need: level * 100, xp };
}
export function streaks() {
  const days = new Set(S.xp.filter(e => !e.revoked && (e.kind === 'task' || e.kind === 'habit')).map(e => e.day));
  let daily = 0, k = today();
  if (!days.has(k)) k = add(k, -1);
  while (days.has(k)) { daily++; k = add(k, -1); }
  const n = w => [0,1,2,3,4,5,6].filter(i => days.has(add(w, i))).length;
  let weekly = 0, w = weekStart(today());
  if (n(w) >= 4) weekly++;
  for (w = add(w, -7); n(w) >= 4; w = add(w, -7)) weekly++;
  return { daily, weekly };
}

// ---------- daily challenge ----------
const live = (kind, k) => S.xp.filter(e => !e.revoked && e.kind === kind && e.day === k).length;
const CHALLENGES = [
  { text: 'Complete 3 tasks today', now: k => live('task', k), goal: 3 },
  { text: 'Tick off 2 habits today', now: k => live('habit', k), goal: 2 },
  { text: 'Complete 5 tasks or habits today', now: k => live('task', k) + live('habit', k), goal: 5 },
  { text: 'Write a journal entry (30+ words) today', now: k => live('journal', k), goal: 1 },
  { text: 'Finish 2 tasks and 1 habit today', now: k => Math.min(2, live('task', k)) + Math.min(1, live('habit', k)), goal: 3 },
];
export function challenge() {
  const k = today(), c = CHALLENGES[Math.abs(diff(k, '2026-01-01')) % CHALLENGES.length];
  const row = S.xp.find(e => e.id === 'challenge:' + k);
  return { text: c.text, goal: c.goal, now: Math.min(c.goal, c.now(k)), claimed: !!row && !row.revoked };
}

// ---------- achievements ----------
const n = kind => S.xp.filter(e => !e.revoked && e.kind === kind).length;
export const ACH = [
  ['first-task', 'First Mission', 'Complete 1 task', () => n('task') >= 1],
  ['task-25', 'Operator', 'Complete 25 tasks', () => n('task') >= 25],
  ['task-100', 'Commander', 'Complete 100 tasks', () => n('task') >= 100],
  ['task-500', 'Unstoppable', 'Complete 500 tasks', () => n('task') >= 500],
  ['first-habit', 'Spark', 'Tick off 1 habit', () => n('habit') >= 1],
  ['habit-50', 'Wired In', '50 habit check-ins', () => n('habit') >= 50],
  ['habit-250', 'Second Nature', '250 habit check-ins', () => n('habit') >= 250],
  ['streak-3', 'Ignition', '3-day streak', () => streaks().daily >= 3],
  ['streak-7', 'One Solid Week', '7-day streak', () => streaks().daily >= 7],
  ['streak-30', 'Iron Month', '30-day streak', () => streaks().daily >= 30],
  ['streak-100', 'Centurion', '100-day streak', () => streaks().daily >= 100],
  ['week-4', 'Consistent', '4 weeks in a row with 4+ active days', () => streaks().weekly >= 4],
  ['ms-1', 'Checkpoint', 'Complete a goal milestone', () => n('milestone') >= 1],
  ['goal-1', 'Objective Secured', 'Achieve 1 goal', () => n('goal') >= 1],
  ['goal-10', 'Architect', 'Achieve 10 goals', () => n('goal') >= 10],
  ['journal-1', 'Log Entry', 'First 30-word journal entry', () => n('journal') >= 1],
  ['journal-30', 'Chronicler', '30 days of journaling', () => n('journal') >= 30],
  ['level-5', 'Online', 'Reach level 5', () => levelInfo().level >= 5],
  ['level-10', 'Upgraded', 'Reach level 10', () => levelInfo().level >= 10],
  ['level-25', 'Mark XXV', 'Reach level 25', () => levelInfo().level >= 25],
];
export async function checkAchievements() {
  const fresh = [];
  for (const [id, name, , test] of ACH)
    if (!S.achievements.some(a => a.id === id) && test()) {
      await save('achievements', { id, day: today() });
      fresh.push(name);
    }
  return fresh;
}
