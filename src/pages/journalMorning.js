import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { getMorningEntry, saveMorningEntry, priorityDone, todayStr } from '../db.js';
import { navigate } from '../router.js';
import { getDraft, saveDraft, clearDraft } from '../lib/journalDrafts.js';

const IMPORTANCE_LEVELS = ['high', 'medium', 'low'];

let draft = null;
let restored = false;

// A priority was added on Home: put it in any half-written draft too, so saving that draft later
// can't drop it.
export function notePriorityAdded(text) {
  const saved = getDraft('morning');
  if (Array.isArray(saved)) {
    const at = saved.findIndex((p) => !String(p?.text || '').trim());
    if (at !== -1) { saved[at] = { ...saved[at], text }; saveDraft('morning', saved); }
  }
  draft = null;
}

// Ticks belong to the text they were given for: unchanged priorities stay done, new ones start open.
function withDone(priorities) {
  const before = getMorningEntry(todayStr())?.priorities || [];
  return priorities.map((p, i) => {
    const text = p.text.trim();
    const at = before[i]?.text?.trim() === text ? i : before.findIndex((b) => b?.text?.trim() === text);
    return { ...p, done: !!text && at !== -1 && priorityDone(todayStr(), at) === true };
  });
}

function freshPriorities() {
  return [0, 1, 2].map(() => ({ text: '', importance: 'medium', minutes: '' }));
}

export function renderMorning(root) {
  const existing = getMorningEntry(todayStr());
  if (!draft) {
    const saved = getDraft('morning');
    restored = Array.isArray(saved) && saved.length === 3;
    draft = restored ? saved.map((p) => ({ text: String(p.text || ''), importance: IMPORTANCE_LEVELS.includes(p.importance) ? p.importance : 'medium', minutes: p.minutes || '' }))
      : existing ? existing.priorities.map((p) => ({ ...p })) : freshPriorities();
  }
  const keep = () => saveDraft('morning', draft);

  root.innerHTML = `
    <div class="page">
      <button class="back-row" id="backBtn">${icon.back} ${t('back')}</button>
      <div>
        <h2 class="screen-title">${t('morningTitle')}</h2>
        <div class="screen-subtitle">${t('morningSubtitle')}</div>
      </div>
      ${existing ? `<div class="label-sm">${t('alreadyLoggedMorning')}</div>` : ''}
      ${restored ? `<div class="draft-note" role="status">${t('draftRestored')}</div>` : ''}
      <div class="q-text">${t('morningPrompt')}</div>

      <div class="col" id="priorityList">
        ${draft.map((p, i) => priorityCard(p, i)).join('')}
      </div>

      <div style="flex:1"></div>
      <button class="btn primary" id="saveBtn">${existing ? t('updateMorning') : t('startDay')}</button>
    </div>
  `;

  // Leaving keeps the on-device draft, so coming back restores it.
  root.querySelector('#backBtn').addEventListener('click', () => { draft = null; navigate('/journal'); });

  root.querySelectorAll('.priority-text').forEach((input) => {
    input.addEventListener('input', () => { draft[Number(input.dataset.i)].text = input.value; keep(); });
  });
  root.querySelectorAll('.priority-minutes').forEach((input) => {
    input.addEventListener('input', () => { draft[Number(input.dataset.i)].minutes = input.value; keep(); });
  });
  root.querySelectorAll('.importance-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      draft[Number(chip.dataset.i)].importance = chip.dataset.level;
      keep();
      renderMorning(root);
      root.querySelector(`.importance-chip[data-i="${chip.dataset.i}"][data-level="${chip.dataset.level}"]`)?.focus();
    });
  });

  root.querySelector('#saveBtn').addEventListener('click', () => {
    saveMorningEntry(todayStr(), withDone(draft));
    clearDraft('morning');
    draft = null;
    restored = false;
    navigate('/');
  });
}

function priorityCard(p, i) {
  return `
    <div class="card col">
      <div class="row" style="gap:8px;">
        <div class="chip solid" style="min-width:20px; justify-content:center;">${i + 1}</div>
        <input class="field grow priority-text" data-i="${i}" placeholder="${t('priorityPlaceholder', { n: i + 1 })}" aria-label="${t('priorityPlaceholder', { n: i + 1 })}" value="${escapeAttr(p.text)}" />
      </div>
      <div class="priority-opts">
        <div class="row" style="gap:4px;">
          ${IMPORTANCE_LEVELS.map((lvl) => `
            <button class="chip clickable importance-chip ${p.importance === lvl ? 'accent' : ''}" data-i="${i}" data-level="${lvl}" aria-pressed="${p.importance === lvl}">${t('tag' + capitalize(lvl))}</button>
          `).join('')}
        </div>
        <input class="field priority-minutes" data-i="${i}" type="number" min="0" inputmode="numeric" placeholder="${t('minutesPlaceholder')}" aria-label="${t('timeEstimate')}" value="${p.minutes || ''}" />
      </div>
    </div>
  `;
}

function capitalize(s) {
  if (s === 'medium') return 'Med';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function escapeAttr(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
