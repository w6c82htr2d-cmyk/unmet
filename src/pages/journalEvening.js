import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { getMorningEntry, getEveningEntry, saveEveningEntry, priorityDone, setPriorityDone, todayStr } from '../db.js';
import { navigate } from '../router.js';
import { getDraft, saveDraft, clearDraft } from '../lib/journalDrafts.js';
import { checkRowHtml } from '../lib/dayRows.js';
import { micButtonHtml, wireMicButton, stopActiveDictation } from '../lib/speechToText.js';

let draft = null;
let restored = false;

// A priority was ticked on Home: the half-written reflection follows it.
export function notePriorityTicked(i, done) {
  const saved = getDraft('evening');
  if (Array.isArray(saved?.completion)) { saved.completion[i] = done; saveDraft('evening', saved); }
  draft = null;
}

const MOOD_KEYS = ['moodVeryHard', 'moodHard', 'moodOkay', 'moodGood', 'moodGreat'];

export function renderEvening(root) {
  stopActiveDictation();
  const morning = getMorningEntry(todayStr());
  const existing = getEveningEntry(todayStr());

  // Reflecting works without a morning intention: the priorities part is simply left out.
  const priorities = morning?.priorities || [];
  const listed = priorities.map((p, i) => ({ text: p.text?.trim(), i })).filter((p) => p.text);

  if (!draft) {
    const saved = getDraft('evening');
    restored = !!saved && Array.isArray(saved.completion) && saved.completion.length === priorities.length;
    draft = restored
      ? { completion: saved.completion.map(Boolean), obstacle: String(saved.obstacle || ''), mood: [1, 2, 3, 4, 5].includes(saved.mood) ? saved.mood : 3 }
      : existing
        ? { completion: priorities.map((_, i) => priorityDone(todayStr(), i) === true), obstacle: existing.obstacle || '', mood: existing.mood || 3 }
        : { completion: priorities.map((_, i) => priorityDone(todayStr(), i) === true), obstacle: '', mood: 3 };
  }
  const keep = () => saveDraft('evening', draft);

  root.innerHTML = `
    <div class="page">
      <button class="back-row" id="backBtn">${icon.back} ${t('back')}</button>
      <div>
        <h2 class="screen-title">${t('eveningTitle')}</h2>
        <div class="screen-subtitle">${t('eveningSubtitle')}</div>
      </div>
      ${existing ? `<div class="label-sm">${t('alreadyLoggedEvening')}</div>` : ''}
      ${restored ? `<div class="draft-note" role="status">${t('draftRestored')}</div>` : ''}

      ${listed.length ? `
        <div class="q-text">${t('eveningPrompt')}</div>
        <div class="day-list" id="completionList">
          ${listed.map((p) => checkRowHtml({ cls: 'completion-toggle', data: { i: p.i }, title: p.text, done: draft.completion[p.i] })).join('')}
        </div>
      ` : ''}

      <div>
        <label for="obstacleInput" style="display:block; font-size:14px; font-weight:600; margin-bottom:8px;">${t('obstaclePrompt')}</label>
        <div class="textarea-wrap">
          <textarea class="field" id="obstacleInput" rows="3" placeholder="${t('obstaclePlaceholder')}">${escapeHtml(draft.obstacle)}</textarea>
          ${micButtonHtml('eveningMic')}
        </div>
      </div>

      <div>
        <div id="moodLabel" style="font-size:14px; font-weight:600; margin-bottom:8px;">${t('feelingPrompt')}</div>
        <div class="scale-dots" role="radiogroup" aria-labelledby="moodLabel">
          ${[1, 2, 3, 4, 5].map((n) => `<button class="scale-dot ${draft.mood === n ? 'on' : ''}" data-n="${n}" role="radio" aria-checked="${draft.mood === n}" aria-label="${t(MOOD_KEYS[n - 1])}"></button>`).join('')}
        </div>
        <div class="scale-ends" aria-hidden="true"><span>${t(MOOD_KEYS[0])}</span><span>${t(MOOD_KEYS[4])}</span></div>
        <div class="scale-current" aria-hidden="true">${t(MOOD_KEYS[draft.mood - 1])}</div>
      </div>

      <div style="flex:1"></div>
      <button class="btn primary" id="saveBtn">${t('logDay')}</button>
    </div>
  `;

  root.querySelector('#backBtn').addEventListener('click', () => { draft = null; navigate('/journal'); });

  root.querySelectorAll('.completion-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const i = Number(btn.dataset.i);
      draft.completion[i] = !draft.completion[i];
      keep();
      renderEvening(root);
      root.querySelector(`.completion-toggle[data-i="${i}"]`)?.focus();
    });
  });

  const obstacle = root.querySelector('#obstacleInput');
  obstacle.addEventListener('input', (e) => { draft.obstacle = e.target.value; keep(); });
  wireMicButton(root, 'eveningMic', obstacle);

  root.querySelectorAll('.scale-dot').forEach((dot) => {
    dot.addEventListener('click', () => {
      draft.obstacle = obstacle.value;
      draft.mood = Number(dot.dataset.n);
      keep();
      renderEvening(root);
      root.querySelector(`.scale-dot[data-n="${draft.mood}"]`)?.focus();
    });
  });

  root.querySelector('#saveBtn').addEventListener('click', () => {
    draft.obstacle = obstacle.value;
    saveEveningEntry(todayStr(), draft);
    listed.forEach((p) => setPriorityDone(todayStr(), p.i, draft.completion[p.i]));
    clearDraft('evening');
    draft = null;
    restored = false;
    navigate('/');
  });
}

function escapeHtml(s) {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}
