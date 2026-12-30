// The rows a day is made of. Home, the Calendar overview and the evening reflection share them, so
// ticking something looks and works the same everywhere.
import { t } from '../i18n.js';

export function escapeHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export const checkSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// A row with a checkbox. `title` is plain text; `meta` is trusted HTML built by the caller.
export function checkRowHtml({ cls = '', data = {}, title, meta = '', done = false, disabled = false, just = false }) {
  const attrs = Object.entries(data).map(([k, v]) => `data-${k}="${escapeHtml(v)}"`).join(' ');
  return `
    <button type="button" class="day-row check-row ${cls} ${done ? 'done' : ''}" ${attrs} aria-pressed="${!!done}" ${disabled ? 'disabled' : ''}
      aria-label="${escapeHtml(t(done ? 'markUndoneNamed' : 'markDoneNamed', { name: title }))}">
      <span class="day-lead"><span class="day-check ${just ? 'just' : ''}">${checkSvg}</span></span>
      <span class="day-main"><span class="day-title">${escapeHtml(title)}</span>${meta ? `<span class="day-meta">${meta}</span>` : ''}</span>
    </button>
  `;
}
