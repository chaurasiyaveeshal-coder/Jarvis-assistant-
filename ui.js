// Small DOM helpers: icons, escaping, modal forms, confirm dialog, toasts.
import { S } from './core.js';
const P = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', tasks: 'M9 6h12M9 12h12M9 18h12M3 6l1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2',
  ai: 'M12 3a9 9 0 109 9M12 8a4 4 0 104 4M12 12h.01M17 3v4M15 5h4', habits: 'M4 12a8 8 0 0113.700-5.600L20 9M20 4v5h-5M20 12a8 8 0 01-13.700 5.600L4 15M4 20v-5h5',
  more: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', goals: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7a5 5 0 100 10 5 5 0 000-10zM12 12h.01',
  cal: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4', journal: 'M6 3h13v18H6zM6 7H4M6 12H4M6 17H4M10 8h5M10 12h5',
  stats: 'M4 20V10M10 20V4M16 20v-7M22 20H2', trophy: 'M8 4h8v6a4 4 0 01-8 0zM8 6H4c0 3 2 5 4 5M16 6h4c0 3-2 5-4 5M12 14v4M8 21h8',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6', plus: 'M12 5v14M5 12h14', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6',
  box: 'M3 4h18v5H3zM5 9v11h14V9M10 13h4', mic: 'M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3', send: 'M3 11l18-8-8 18-2-8z',
};
export const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (s, el = document) => el.querySelector(s);
export const bar = p => `<div class="bar"><b style="width:${Math.max(0, Math.min(100, p))}%"></b></div>`;
export function toast(msg) {
  const e = document.createElement('div'); e.className = 'toast'; e.textContent = msg;
  $('#toasts').append(e); setTimeout(() => e.remove(), 3200);
}
export function closeModal() { $('#modal-root').innerHTML = ''; }
export function confirmBox(title, text, ok = 'Delete', danger = true) {
  return new Promise(res => {
    const r = $('#modal-root');
    r.innerHTML = `<div class="modal"><div class="sheet" role="alertdialog"><h3>${esc(title)}</h3><div class="dim">${esc(text)}</div>
      <div class="row"><button class="btn grow" data-r="0">Cancel</button><button class="btn grow ${danger ? 'bad' : 'pri'}" data-r="1">${esc(ok)}</button></div></div></div>`;
    r.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { closeModal(); res(b.dataset.r === '1'); });
  });
}
// fields: [{n, label, type, value, options, required}] ; onSave(values) may throw to show an error
export function form(title, fields, onSave) {
  const r = $('#modal-root');
  const f = x => {
    const v = x.value ?? '';
    if (x.type === 'select') return `<select name="${x.n}">${x.options.map(o => { const [a, b] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(a)}" ${a === v ? 'selected' : ''}>${esc(b)}</option>`; }).join('')}</select>`;
    if (x.type === 'textarea') return `<textarea name="${x.n}">${esc(v)}</textarea>`;
    if (x.type === 'days') return `<div class="days">${['S','M','T','W','T','F','S'].map((d, i) => `<label><input type="checkbox" name="${x.n}" value="${i}" ${(v || []).includes(i) ? 'checked' : ''}><span>${d}</span></label>`).join('')}</div>`;
    return `<input name="${x.n}" type="${x.type || 'text'}" value="${esc(v)}" ${x.min != null ? `min="${x.min}"` : ''} ${x.max != null ? `max="${x.max}"` : ''}>`;
  };
  r.innerHTML = `<div class="modal"><form class="sheet" novalidate><h3>${esc(title)}</h3>
    ${fields.map(x => `<${x.type === 'days' ? 'div' : 'label'} class="field">${esc(x.label)}${f(x)}</${x.type === 'days' ? 'div' : 'label'}>`).join('')}
    <div class="small" style="color:var(--bad)" id="form-err" role="alert"></div>
    <div class="row"><button type="button" class="btn grow" id="form-cancel">Cancel</button><button class="btn pri grow">Save</button></div></form></div>`;
  $('#form-cancel').onclick = closeModal;
  const el = $('form', r); let busy = false;
  el.onsubmit = async e => {
    e.preventDefault(); if (busy) return;
    const fd = new FormData(el), v = {};
    for (const x of fields) v[x.n] = x.type === 'days' ? fd.getAll(x.n).map(Number) : String(fd.get(x.n) ?? '').trim();
    const bad = fields.find(x => x.required && !v[x.n].length);
    if (bad) { $('#form-err').textContent = `Please fill in: ${bad.label}`; return; }
    busy = true;
    try { await onSave(v); closeModal(); } catch (err) { $('#form-err').textContent = err.message; busy = false; }
  };
}
