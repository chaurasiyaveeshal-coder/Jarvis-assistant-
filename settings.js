// Settings, notifications, backup / import / restore points, storage info, reset.
import * as C from './core.js';
import * as DB from './db.js';
import { esc, icon, form, confirmBox, toast, closeModal, $ } from './ui.js';
const changed = () => dispatchEvent(new Event('jarvis:changed'));
const VERSION = 1, MAX_POINTS = 5, MAX_FILE = 25 * 1024 * 1024;
const LABEL = { goals: 'goals', tasks: 'missions', habits: 'habits', events: 'events', notes: 'journal entries', xp: 'XP records', achievements: 'achievements', rewards: 'rewards' };

export const backup = () => ({ app: 'jarvis-life-os', version: VERSION, exported: new Date().toISOString(), data: Object.fromEntries(DB.STORES.map(s => [s, C.S[s]])) });
export const describe = d => Object.keys(LABEL).filter(s => (d[s] || []).length).map(s => `${d[s].length} ${LABEL[s]}`).join(', ') || 'no data';
const records = () => Object.keys(LABEL).reduce((n, s) => n + C.S[s].length, 0);

export function parseBackup(text) {
  let j; try { j = JSON.parse(text); } catch { throw Error('This file is not valid JSON, so it cannot be a JARVIS backup.'); }
  if (!j || j.app !== 'jarvis-life-os' || typeof j.data !== 'object' || !j.data) throw Error('This is not a JARVIS backup file.');
  if (!(j.version <= VERSION)) throw Error('This backup was made by a newer version of JARVIS. Update the app first.');
  const data = {};
  for (const s of DB.STORES) {
    const a = j.data[s] ?? [];
    if (!Array.isArray(a)) throw Error(`Backup is damaged: "${s}" is not a list.`);
    for (const r of a) if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !r.id) throw Error(`Backup is damaged: a record in "${s}" has no id.`);
    data[s] = a;
  }
  return data;
}
const points = async () => (await DB.all('private')).filter(x => x.id.startsWith('restore-')).sort((a, b) => b.id.localeCompare(a.id));
export async function makeRestorePoint(reason) {
  const b = backup();
  await DB.put('private', { id: 'restore-' + Date.now(), created: new Date().toISOString(), reason, summary: describe(b.data), backup: b });
  for (const old of (await points()).slice(MAX_POINTS)) await DB.del('private', old.id);
}
export async function autoSnapshot() {
  if (!records()) return;
  const last = (await points())[0];
  if (!last || Date.now() - Date.parse(last.created) > 20 * 36e5) await makeRestorePoint('automatic daily snapshot');
}
export function backupNag() {
  const last = C.meta('lastBackup', null);
  if (records() >= 5 && (!last || Date.now() - Date.parse(last) > 7 * 864e5))
    setTimeout(() => import('./ui.js').then(u => u.toast('Tip: download a backup in Settings. It protects you if the phone is reset.')), 2500);
}
// Merge only ADDS records whose id is new. Replace swaps everything. Both save a restore point first.
async function applyData(data, mode, reason) {
  await makeRestorePoint(reason);
  let incoming = data;
  if (mode === 'merge') {
    incoming = {};
    for (const s of DB.STORES) { const have = new Set(C.S[s].map(x => x.id)); incoming[s] = (data[s] || []).filter(x => !have.has(x.id)); }
  }
  await DB.bulk(incoming, mode !== 'merge');
  await C.reload();
}
function download() {
  const b = backup(), blob = new Blob([JSON.stringify(b, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `jarvis-backup-${C.today()}.json`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return C.setMeta('lastBackup', b.exported);
}
function chooseImport(data) {
  const r = $('#modal-root');
  r.innerHTML = `<div class="modal"><div class="sheet"><h3>Import backup</h3><div class="dim">The file contains: ${esc(describe(data))}.</div>
    <button class="btn pri" data-m="merge">Merge: keep my current data, add only what is missing</button>
    <button class="btn bad" data-m="replace">Replace: swap everything for this file</button>
    <div class="small dim">A restore point is saved first either way, so you can undo this.</div><button class="btn" data-m="">Cancel</button></div></div>`;
  r.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => {
    const m = b.dataset.m; closeModal(); if (!m) return;
    if (m === 'replace' && !await confirmBox('Replace all data?', `Your current data (${describe(backup().data)}) will be replaced. A restore point is saved first.`, 'Replace', true)) return;
    try { await applyData(data, m, 'before ' + m + ' import'); toast(m === 'merge' ? 'Merged' : 'Backup restored'); changed(); }
    catch (e) { toast('Import failed, nothing was changed: ' + e.message); }
  });
}
export async function settings(el, render) {
  const pts = await points(), last = C.meta('lastBackup', null), theme = C.meta('theme', 'dark');
  const est = await navigator.storage?.estimate?.().catch(() => null), persisted = await navigator.storage?.persisted?.().catch(() => false);
  const perm = window.Notification ? Notification.permission : 'unsupported';
  if (location.hash !== '#settings') return;
  el.innerHTML = `<h1>Settings & backup</h1><div class="grid">
  <div class="card stack"><h2>Profile</h2><div class="row"><span class="grow">Name: ${esc(C.meta('name', '') || 'not set')}</span><button class="btn" id="s-name">Change</button></div>
    <div class="row"><span class="grow">Theme: ${theme}</span><button class="btn" id="s-theme">Switch to ${theme === 'dark' ? 'light' : 'dark'}</button></div></div>
  <div class="card stack"><h2>Reminders</h2><div class="small dim">Status: ${perm === 'granted' ? 'notifications on' : perm === 'denied' ? 'blocked in browser settings' : perm === 'unsupported' ? 'not supported here' : 'off'}. Reminders show while JARVIS is open or recently used. For alarms that must always ring, also set a phone alarm.</div>
    <button class="btn" id="s-notify" ${perm === 'default' ? '' : 'disabled'}>Turn on notifications</button></div>
  <div class="card stack"><h2>Backup & restore</h2><div class="small ${last ? 'dim' : ''}" style="${last ? '' : 'color:var(--warn)'}">${last ? 'Last backup: ' + new Date(last).toLocaleString('en-IN') : 'You have never downloaded a backup.'}</div>
    <button class="btn pri" id="s-export">Download backup (JSON)</button>
    <button class="btn" id="s-import">Import backup file</button><input type="file" id="imp-file" accept=".json,application/json" hidden>
    <div class="small dim">Your data lives only in this browser on this device. If you clear site data or reset the phone it is gone, so keep a backup.</div></div>
  <div class="card stack"><h2>Restore points</h2><div class="small dim">Saved automatically once a day and before every import, restore or reset. The latest ${MAX_POINTS} are kept.</div>
    ${pts.map(p => `<div class="item"><div class="grow" style="padding-left:10px"><div class="small">${new Date(p.created).toLocaleString('en-IN')}</div><div class="small dim">${esc(p.reason)} · ${esc(p.summary)}</div></div><button class="btn" data-rp="${p.id}">Restore</button></div>`).join('') || '<p class="empty">None yet.</p>'}</div>
  <div class="card stack"><h2>Storage</h2><div class="small dim">${est ? `Using ${(est.usage / 1024).toFixed(0)} KB. ` : ''}Persistent storage: ${persisted ? 'granted' : 'not granted (the browser may clear data if the phone runs very low on space)'}.<br>Works offline: ${'serviceWorker' in navigator ? 'yes' : 'no'}.</div></div>
  <div class="card stack"><h2>Danger zone</h2><div class="small dim">Deletes all goals, missions, habits, events, journal, XP and settings. A restore point is saved first.</div><button class="btn bad" id="s-wipe">${icon('trash')}Erase everything</button></div></div>`;
  $('#s-name').onclick = () => form('Your name', [{ n: 'name', label: 'Name', value: C.meta('name', ''), required: true }], async v => { await C.setMeta('name', v.name); render(); });
  $('#s-theme').onclick = async () => { const t = theme === 'dark' ? 'light' : 'dark'; await C.setMeta('theme', t); document.documentElement.dataset.theme = t; render(); };
  $('#s-notify').onclick = async () => { await Notification.requestPermission(); render(); };
  $('#s-export').onclick = async () => { try { await download(); toast('Backup downloaded'); render(); } catch (e) { toast('Backup failed: ' + e.message); } };
  $('#s-import').onclick = () => $('#imp-file').click();
  $('#imp-file').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { if (f.size > MAX_FILE) throw Error('File is too large to be a JARVIS backup.'); chooseImport(parseBackup(await f.text())); }
    catch (err) { toast(err.message); }
  };
  el.querySelectorAll('[data-rp]').forEach(b => b.onclick = async () => {
    const p = pts.find(x => x.id === b.dataset.rp);
    if (!await confirmBox('Restore this point?', `Current data will be replaced by the version from ${new Date(p.created).toLocaleString('en-IN')} (${p.summary}). A new restore point of your current data is saved first.`, 'Restore', true)) return;
    try { await applyData(parseBackup(JSON.stringify(p.backup)), 'replace', 'before restoring an older point'); toast('Restored'); changed(); } catch (e) { toast('Restore failed, nothing was changed: ' + e.message); }
  });
  $('#s-wipe').onclick = () => form('Erase everything?', [{ n: 'c', label: 'Type DELETE to confirm. You can undo this from Restore points.' }], async v => {
    if (v.c !== 'DELETE') throw Error('Type DELETE exactly (capital letters).');
    await applyData({}, 'replace', 'before erasing everything'); toast('All data erased'); changed();
  });
}
