// Router, navigation, XP feedback, reminders, service worker registration.
import * as C from './core.js';
import { icon, $, toast, esc } from './ui.js';
import { home } from './home.js';
import { tasks } from './tasks.js';
import { goals } from './goals.js';
import { habits } from './habits.js';
import { stats, rewards } from './stats.js';
import { calendar } from './calendar.js';
import { journal } from './journal.js';
import { ai } from './ai.js';
import { settings, autoSnapshot, backupNag } from './settings.js';

const more = el => {
  el.innerHTML = `<h1>All systems</h1><div class="grid">${[['goals','Life goals'],['cal','Calendar & countdowns','calendar'],['journal','Journal & notes'],['stats','Statistics'],['trophy','Levels & achievements','rewards'],['settings','Settings & backup','settings']]
    .map(([i, t, r]) => `<a class="btn" style="justify-content:flex-start;min-height:58px" href="#${r || i}">${icon(i)}${t}</a>`).join('')}</div>`;
};
const routes = { home, tasks, ai, habits, more, goals, calendar, journal, stats, rewards, settings };
const NAV = [['home','Home'],['tasks','Missions'],['ai','Jarvis'],['habits','Habits'],['more','More']];

export function render() {
  const r = location.hash.slice(1) in routes ? location.hash.slice(1) : 'home';
  const active = NAV.some(n => n[0] === r) ? r : 'more';
  $('#nav').innerHTML = NAV.map(([k, t]) => `<a href="#${k}" class="${k === active ? 'on' : ''}">${icon(k)}${t}</a>`).join('');
  const l = C.levelInfo();
  $('#top-lvl').textContent = `LV ${l.level} · ${l.xp} XP`;
  routes[r]($('#view'), render);
}
export async function after() {
  const fresh = await C.checkAchievements();
  fresh.forEach(a => toast('Achievement unlocked: ' + a));
  const l = C.levelInfo().level, seen = C.meta('levelSeen', 1);
  if (l > seen) {
    await C.setMeta('levelSeen', l);
    const d = document.createElement('div'); d.className = 'levelup';
    const won = C.S.rewards.filter(x => x.level > seen && x.level <= l);
    d.innerHTML = `<div><div class="core" style="margin:auto"><small>LEVEL</small><b>${l}</b></div><p>Level up.</p>${won.map(x => `<p>Reward unlocked: ${esc(x.title)}</p>`).join('')}<small>Tap to continue</small></div>`;
    d.onclick = () => d.remove(); document.body.append(d);
  }
  render();
}
function reminders() {
  const now = new Date(), k = C.today(), hm = now.toTimeString().slice(0, 5);
  const due = [];
  for (const t of C.S.tasks)
    if (t.remind && t.remind <= hm && t.due && C.taskOccurs(t, k) && !C.taskDone(t) && t.reminded !== k)
      due.push(['tasks', t, t.title]);
  for (const e of C.S.events)
    if (C.diff(e.date, k) >= 0 && C.diff(e.date, k) <= 1 && e.reminded !== k)
      due.push(['events', e, `${e.title} is ${e.date === k ? 'today' : 'tomorrow'}`]);
  for (const [s, x, text] of due) {
    C.save(s, { ...x, reminded: k });
    toast('Reminder: ' + text);
    if (window.Notification?.permission === 'granted')
      navigator.serviceWorker?.ready.then(sw => sw.showNotification('JARVIS', { body: text, icon: 'icon-192.png' })).catch(() => {});
  }
}
C.setErrorHandler(e => { console.error(e); toast('Could not save: ' + (e?.message || e)); });
try {
  await C.load();
  document.documentElement.dataset.theme = C.meta('theme', 'dark');
  addEventListener('hashchange', () => { $('#modal-root').innerHTML = ''; render(); scrollTo(0, 0); });
  addEventListener('jarvis:changed', after);
  await after();
  autoSnapshot().catch(console.warn); backupNag();
  reminders(); setInterval(reminders, 30000);
  let day = C.today();
  setInterval(() => { if (day !== C.today()) { day = C.today(); render(); } }, 30000);
  navigator.storage?.persist?.();
} catch (e) {
  console.error(e);
  $('#view').innerHTML = `<div class="card"><h2>Storage unavailable</h2><p>JARVIS could not open its database, so it has not touched your data. Close private/incognito mode and reload.</p><p class="small dim">${esc(e?.message || e)}</p></div>`;
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW:', e));
