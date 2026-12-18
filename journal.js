// Journal and notes: tags, mood, search, filters, autosaved drafts. A 30+ word journal entry earns XP once per day.
import * as C from './core.js';
import { esc, icon, form, confirmBox, toast, $ } from './ui.js';
const changed = () => dispatchEvent(new Event('jarvis:changed'));
const words = s => (s.trim().match(/\S+/g) || []).length;
const MOODS = [['', 'No mood'], ['1', '1 · Low'], ['2', '2 · Down'], ['3', '3 · Okay'], ['4', '4 · Good'], ['5', '5 · Great']];
let editing = null, q = '', type = 'All', tag = '';

// XP is tied to the DAY, not the entry: many entries or edits can never pay twice.
async function syncXP(day) {
  const id = 'journal:' + day, ok = C.S.notes.some(n => n.type === 'Journal' && n.date === day && words(n.body) >= 30);
  if (!ok) await C.revoke(id);
  else if (day === C.today() || C.S.xp.some(x => x.id === id)) await C.grant(id, C.JOURNAL_XP, 'journal', 'Journal entry', day);
}
const tagsOf = s => [...new Set(String(s).split(',').map(x => x.trim().toLowerCase()).filter(Boolean))];

function editor(el, render) {
  const e = editing, key = 'draft:' + (e.id || 'new'), d = C.meta(key, null);
  const v = { type: 'Journal', date: C.today(), title: '', body: '', mood: '', ...e, tags: (e.tags || []).join(', '), ...(d || {}) };
  el.innerHTML = `<h1>${e.id ? 'Edit entry' : 'New entry'}</h1><div class="card stack" id="j-card">
    ${d ? '<div class="small" style="color:var(--warn)">Unsaved draft restored. <button class="btn" id="j-discard" style="min-height:36px">Discard draft</button></div>' : ''}
    <div class="row"><label class="field grow">Type<select id="j-type">${['Journal', 'Note'].map(x => `<option ${x === v.type ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
    <label class="field grow">Date<input id="j-date" type="date" value="${esc(v.date)}" max="${C.today()}"></label></div>
    <label class="field">Title<input id="j-title" value="${esc(v.title)}"></label>
    <label class="field">Mood (optional)<select id="j-mood">${MOODS.map(([a, b]) => `<option value="${a}" ${a === String(v.mood) ? 'selected' : ''}>${b}</option>`).join('')}</select></label>
    <label class="field">Tags, separated by commas<input id="j-tags" value="${esc(v.tags)}"></label>
    <label class="field">Entry<textarea id="j-body" style="min-height:220px">${esc(v.body)}</textarea></label>
    <div class="small dim" id="j-status"></div>
    <div class="small" style="color:var(--bad)" id="j-err" role="alert"></div>
    <button class="btn pri" id="j-save">Save entry</button>
    <div class="row"><button class="btn grow" id="j-cancel">Close (draft is kept)</button>${e.id ? `<button class="btn bad grow" id="j-del">${icon('trash')}Delete</button>` : ''}</div></div>`;
  const collect = () => ({ type: $('#j-type').value, date: $('#j-date').value, title: $('#j-title').value, mood: $('#j-mood').value, tags: $('#j-tags').value, body: $('#j-body').value });
  const status = () => { const x = collect(); $('#j-status').textContent = `${words(x.body)} words${x.type === 'Journal' ? ` · journal entries of 30+ words earn ${C.JOURNAL_XP} XP once a day` : ''}`; };
  let timer; status();
  $('#j-card').oninput = () => {
    status(); clearTimeout(timer);
    timer = setTimeout(async () => { if (!$('#j-type')) return; try { await C.setMeta(key, collect()); $('#j-status').textContent += ' · draft saved'; } catch {} }, 400);
  };
  $('#j-cancel').onclick = () => { clearTimeout(timer); const x = collect(); if (x.body || x.title) C.setMeta(key, x); editing = null; render(); };
  if (d) $('#j-discard').onclick = async () => { clearTimeout(timer); await C.remove('meta', key); render(); };
  if (e.id) $('#j-del').onclick = async () => {
    if (!await confirmBox('Delete entry?', `"${e.title || 'Untitled'}" will be permanently deleted.`)) return;
    clearTimeout(timer); await C.remove('notes', e.id); await C.remove('meta', key); await syncXP(e.date); editing = null; changed();
  };
  $('#j-save').onclick = async () => {
    clearTimeout(timer);
    const x = collect(), err = m => $('#j-err').textContent = m;
    if (!x.body.trim() && !x.title.trim()) return err('Write a title or some text first.');
    if (!x.date) return err('Pick a date.');
    if (x.date > C.today()) return err('Entries cannot be dated in the future.');
    $('#j-save').disabled = true;
    try {
      await C.save('notes', { id: e.id || C.uid(), type: x.type, date: x.date, title: x.title.trim(), body: x.body, mood: x.mood, tags: tagsOf(x.tags), updated: Date.now() });
      await C.remove('meta', key);
      await syncXP(x.date); if (e.date && e.date !== x.date) await syncXP(e.date);
      editing = null; toast('Entry saved'); changed();
    } catch (ex) { err('Could not save: ' + ex.message); $('#j-save').disabled = false; }
  };
}
export function journal(el, render) {
  if (editing) return editor(el, render);
  const alltags = [...new Set(C.S.notes.flatMap(n => n.tags || []))].sort();
  if (tag && !alltags.includes(tag)) tag = '';
  const week = C.S.notes.filter(n => n.mood && n.date >= C.add(C.today(), -6)).map(n => +n.mood);
  el.innerHTML = `<h1>Journal & notes</h1>
    <div class="row" style="margin-bottom:12px"><button class="btn pri grow" id="new-j">${icon('plus')}Journal entry</button><button class="btn grow" id="new-n">${icon('plus')}Note</button></div>
    ${week.length ? `<div class="card small" style="margin-bottom:12px">Average mood, last 7 days: <b>${(week.reduce((a, b) => a + b) / week.length).toFixed(1)} / 5</b> from ${week.length} entr${week.length > 1 ? 'ies' : 'y'}</div>` : ''}
    <input id="j-q" type="search" placeholder="Search title, text or tag" value="${esc(q)}" aria-label="Search">
    <div class="tabs" style="margin-top:10px">${['All', 'Journal', 'Note'].map(x => `<button data-type="${x}" class="${x === type ? 'on' : ''}">${x}</button>`).join('')}</div>
    ${alltags.length ? `<select id="j-tag" aria-label="Filter by tag" style="margin-bottom:12px"><option value="">All tags</option>${alltags.map(t => `<option ${t === tag ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : ''}
    <div class="stack" id="j-list"></div>`;
  const list = () => {
    const s = q.trim().toLowerCase();
    const rows = C.S.notes.filter(n => (type === 'All' || n.type === type) && (!tag || (n.tags || []).includes(tag))
      && (!s || `${n.title} ${n.body} ${(n.tags || []).join(' ')}`.toLowerCase().includes(s))).sort((a, b) => b.date.localeCompare(a.date) || b.updated - a.updated);
    $('#j-list').innerHTML = rows.map(n => `<div class="card" data-open="${n.id}" role="button" tabindex="0" style="cursor:pointer"><div class="row small dim"><span class="grow">${C.fmt(n.date, { day: 'numeric', month: 'short', year: 'numeric' })} · ${n.type}</span>${n.mood ? `<span>Mood ${n.mood}/5</span>` : ''}</div>
      <div>${esc(n.title || 'Untitled')}</div><div class="small dim">${esc(n.body.slice(0, 140))}${n.body.length > 140 ? '…' : ''}</div>
      ${(n.tags || []).length ? `<div class="small" style="margin-top:6px;color:var(--cyan)">${n.tags.map(t => '#' + esc(t)).join(' ')}</div>` : ''}</div>`).join('') || `<p class="empty">${C.S.notes.length ? 'No entries match your search.' : 'No entries yet. Write your first one.'}</p>`;
    el.querySelectorAll('[data-open]').forEach(c => {
      const go = () => { editing = C.S.notes.find(n => n.id === c.dataset.open); render(); };
      c.onclick = go; c.onkeydown = e => { if (e.key === 'Enter') go(); };
    });
  };
  list();
  $('#j-q').oninput = e => { q = e.target.value; list(); };
  $('#new-j').onclick = () => { editing = { type: 'Journal' }; render(); };
  $('#new-n').onclick = () => { editing = { type: 'Note' }; render(); };
  el.querySelectorAll('[data-type]').forEach(b => b.onclick = () => { type = b.dataset.type; render(); });
  const t = $('#j-tag'); if (t) t.onchange = () => { tag = t.value; list(); };
}
