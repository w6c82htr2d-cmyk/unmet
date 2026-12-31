import { t, getLang, setLang } from '../i18n.js';
import { getReminderSettings, saveReminderSettings, requestReminderPermission, permissionState, isAppleMobile, isMobileBrowser, LEADS } from '../lib/reminders.js';
import { getTheme, setTheme } from '../theme.js';
import { localDateStr } from '../lib/dates.js';
import { getProfile, saveProfile, exportAll, resetAll } from '../db.js';
import { parseImportText, summarize, saveBackup, getBackup, applyImport, restoreBackup, downloadJson } from '../lib/backup.js';
import { icon } from '../icons.js';
import { navigate } from '../router.js';
import { iosApp } from '../lib/platform.js';
import { sendTest } from '../native/reminders.js';
import { clearMirror } from '../native/mirror.js';
import { authAvailable, getCurrentUser, signOut, deleteAccount } from '../lib/auth.js';
import { generateCode, getSavedCode, saveCodeLocally, forgetCodeLocally, pushToCode, pullFromCode, deleteRemoteCopy, normalizeCode, formatCode, getSyncMeta } from '../lib/sync.js';

let syncStatus = '';
let syncBusy = false;
let importPreview = null; // { name, data } — a validated file waiting for the user's confirmation
let dataMessage = ''; // result/error line shown in the "Your data" card
let accountMessage = '';
let accountBusy = false;

const GOAL_TRACKS = [
  { id: 'gpa', label: 'goalGPA', icon: 'bookGoal' },
  { id: 'fitness', label: 'goalFitness', icon: 'dumbbell' },
  { id: 'language', label: 'goalLanguage', icon: 'language' },
  { id: 'wellness', label: 'goalWellness', icon: 'wellness' },
];

export function renderSettings(root) {
  const profile = getProfile() || { firstName: '', goalTracks: [] };
  const lang = getLang();
  const theme = getTheme();

  root.innerHTML = `
    <div class="page">
      <button class="back-row" id="backBtn">${icon.back} ${t('back')}</button>
      <h2 class="screen-title">${t('settingsTitle')}</h2>

      ${accountSectionHtml()}

      ${iosApp ? `<div class="card row between"><div class="grow"><strong>${t('plusTitle')}</strong><div class="form-note">${t('plusCardBody')}</div></div><button class="btn secondary sm" id="plusBtn">${t('plusOpen')}</button></div>` : ''}

      <div class="card col">
        <label class="label-sm" for="nameInput">${t('yourName')}</label>
        <input class="field" id="nameInput" value="${escapeAttr(profile.firstName)}" />
      </div>

      <div class="card col">
        <label class="label-sm">${t('theme')}</label>
        <div class="toggle-pill" id="themeToggle">
          <button data-val="light" class="${theme === 'light' ? 'active' : ''}" aria-pressed="${theme === 'light'}">${icon.sun} ${t('modeLight')}</button>
          <button data-val="dark" class="${theme === 'dark' ? 'active' : ''}" aria-pressed="${theme === 'dark'}">${icon.moon} ${t('modeDark')}</button>
        </div>
      </div>

      <div class="card col">
        <label class="label-sm">${t('language')}</label>
        <div class="toggle-pill" id="langToggle">
          <button data-val="en" class="${lang === 'en' ? 'active' : ''}" aria-pressed="${lang === 'en'}">${t('english')}</button>
          <button data-val="ar" class="${lang === 'ar' ? 'active' : ''}" aria-pressed="${lang === 'ar'}">${t('arabic')}</button>
        </div>
      </div>

      <div class="card col">
        <label class="label-sm">${t('goalTracksLabel')}</label>
        <div class="goal-track-grid" id="goalGrid">
          ${GOAL_TRACKS.map((g) => `
            <button class="goal-track-card ${profile.goalTracks?.includes(g.id) ? 'selected' : ''}" data-id="${g.id}">
              <div class="icon-circle">${icon[g.icon]}</div>
              <div class="name">${t(g.label)}</div>
            </button>
          `).join('')}
        </div>
      </div>

      <div class="card col">
        <label class="label-sm">${t('dataLabel')}</label>
        <button class="btn secondary" id="exportBtn">${t('exportData')}</button>
        <button class="btn secondary" id="importBtn">${t('importData')}</button>
        <input type="file" id="importFile" accept="application/json,.json" style="display:none" />
        ${importPreview ? importPreviewHtml() : ''}
        ${dataMessage ? `<div class="label-sm" role="status">${escapeHtml(dataMessage)}</div>` : ''}
        ${backupHtml()}
        <button class="btn secondary" id="resetBtn" style="color:var(--danger);">${t('resetData')}</button>
      </div>

      ${remindersSectionHtml()}

      ${iosApp ? '' : syncSectionHtml()}

      <button class="btn secondary" id="helpLink">${icon.help} ${t('openHelp')}</button>

      <div class="label-sm center-text">${t('localOnlyNotice')}</div>
    </div>
  `;

  root.querySelector('#backBtn').addEventListener('click', () => navigate('/'));
  root.querySelector('#plusBtn')?.addEventListener('click', () => navigate('/plus'));
  root.querySelector('#helpLink').addEventListener('click', () => navigate('/help'));

  root.querySelector('#nameInput').addEventListener('change', (e) => {
    const p = getProfile();
    p.firstName = e.target.value.trim();
    saveProfile(p);
  });

  root.querySelector('#themeToggle').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    setTheme(btn.dataset.val);
    renderSettings(root);
  });

  root.querySelector('#langToggle').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    setLang(btn.dataset.val);
    location.reload();
  });

  root.querySelectorAll('.goal-track-card').forEach((card) => {
    card.addEventListener('click', () => {
      const p = getProfile();
      const id = card.dataset.id;
      p.goalTracks = (p.goalTracks || []).includes(id)
        ? p.goalTracks.filter((g) => g !== id)
        : [...(p.goalTracks || []), id];
      saveProfile(p);
      renderSettings(root);
    });
  });

  root.querySelector('#exportBtn').addEventListener('click', () => {
    downloadJson(exportAll(), `unmet-export-${localDateStr()}.json`);
  });

  root.querySelector('#importBtn').addEventListener('click', () => root.querySelector('#importFile').click());
  root.querySelector('#importFile').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    // Validate fully before anything is written; a bad file changes nothing.
    const result = file.size > 5 * 1024 * 1024 ? { ok: false, section: 'size' } : parseImportText(await file.text());
    importPreview = result.ok ? { name: file.name, data: result.data } : null;
    dataMessage = result.ok ? '' : t(result.section === 'size' ? 'importErrorSize' : 'dataImportError');
    renderSettings(root);
  });

  const confirmImportBtn = root.querySelector('#confirmImportBtn');
  if (confirmImportBtn) {
    confirmImportBtn.addEventListener('click', () => {
      if (!saveBackup('import')) {
        // Storage refused the backup: hand the user a downloaded copy before changing anything.
        downloadJson(exportAll(), `unmet-backup-${localDateStr()}.json`);
        alert(t('backupFailedDownloaded'));
      }
      applyImport(importPreview.data);
      importPreview = null;
      location.reload();
    });
    root.querySelector('#cancelImportBtn').addEventListener('click', () => {
      importPreview = null;
      renderSettings(root);
    });
  }

  const restoreBtn = root.querySelector('#restoreBackupBtn');
  if (restoreBtn) {
    restoreBtn.addEventListener('click', () => {
      if (!confirm(t('restoreConfirm'))) return;
      if (restoreBackup()) location.reload();
    });
    root.querySelector('#downloadBackupBtn').addEventListener('click', () => {
      const b = getBackup();
      if (b) downloadJson(b.data, `unmet-backup-${localDateStr(new Date(b.createdAt))}.json`);
    });
  }

  root.querySelector('#resetBtn').addEventListener('click', async () => {
    if (confirm(t('resetConfirm'))) {
      if (getCurrentUser()) await signOut().catch(() => {});
      resetAll();
      if (iosApp) await clearMirror();
      location.reload();
    }
  });

  if (!iosApp) wireSyncSection(root);
  wireRemindersSection(root);
  wireAccountSection(root);
}

// Account: hidden entirely when accounts aren't configured for this build (e.g. production for now).
function accountSectionHtml() {
  if (!authAvailable()) return '';
  const user = getCurrentUser();
  const msg = accountMessage ? `<div class="label-sm" role="status">${escapeHtml(accountMessage)}</div>` : '';
  if (!user) {
    return `
      <div class="card col" aria-labelledby="accountHeading">
        <div class="label-sm" id="accountHeading">${t('accountHeading')}</div>
        <div class="account-line">${t('accountGuestBody')}</div>
        <button class="btn primary" id="accountSignInBtn">${t('accountSignInBtn')}</button>
        ${msg}
      </div>
    `;
  }
  return `
    <div class="card col" aria-labelledby="accountHeading">
      <div class="label-sm" id="accountHeading">${t('accountHeading')}</div>
      <div class="account-line">${t('accountSignedInAs')} <bdi dir="ltr" class="account-email">${escapeHtml(user.email || '')}</bdi></div>
      <div class="label-sm">${t('accountLocalNote')}</div>
      <div class="row" style="gap:8px;">
        <button class="btn secondary grow" id="signOutBtn" ${accountBusy ? 'disabled' : ''}>${t('signOutBtn')}</button>
        <button class="btn secondary grow" id="signOutAllBtn" ${accountBusy ? 'disabled' : ''}>${t('signOutAllBtn')}</button>
      </div>
      ${iosApp ? `<button class="btn ghost" id="deleteAccountBtn" style="color:var(--danger);" ${accountBusy ? 'disabled' : ''}>${t('deleteAccountBtn')}</button>` : ''}
      ${msg}
    </div>
  `;
}

function wireAccountSection(root) {
  root.querySelector('#accountSignInBtn')?.addEventListener('click', () => {
    accountMessage = '';
    navigate('/account');
  });
  const doSignOut = async (everywhere) => {
    accountBusy = true;
    accountMessage = '';
    renderSettings(root);
    try {
      await signOut({ everywhere });
      if (iosApp) {
        // A clear signed-out screen, also after the app is closed and opened (main.js).
        localStorage.setItem('unmet_signed_out', '1');
        accountBusy = false;
        location.reload();
        return;
      }
      accountMessage = t('signedOutNotice');
    } catch {
      accountMessage = t('signOutAllFailed');
    }
    accountBusy = false;
    renderSettings(root);
  };
  root.querySelector('#signOutBtn')?.addEventListener('click', () => doSignOut(false));
  root.querySelector('#signOutAllBtn')?.addEventListener('click', () => doSignOut(true));
  root.querySelector('#deleteAccountBtn')?.addEventListener('click', async () => {
    if (!confirm(t('deleteAccountConfirm'))) return;
    accountBusy = true;
    accountMessage = '';
    renderSettings(root);
    try {
      await deleteAccount();
      accountMessage = t('deleteAccountDone');
    } catch {
      accountMessage = t('deleteAccountFailed');
    }
    accountBusy = false;
    renderSettings(root);
  });
}

function summaryLineHtml(data) {
  return escapeHtml(t('summaryLine', summarize(data)));
}

function importPreviewHtml() {
  return `
    <div class="import-preview" role="region" aria-label="${escapeAttr(t('importData'))}">
      <div class="ip-title">${t('importPreviewTitle', { name: escapeHtml(importPreview.name) })}</div>
      <div class="label-sm">${t('importFileHas')}</div>
      <div class="ip-line">${summaryLineHtml(importPreview.data)}</div>
      <div class="label-sm">${t('importCurrentHas')}</div>
      <div class="ip-line">${summaryLineHtml(exportAll())}</div>
      <div class="ip-note">${t('importWillReplace')} ${t('importBackupNote')}</div>
      <div class="row" style="gap:8px;">
        <button class="btn secondary grow" id="cancelImportBtn">${t('cancel')}</button>
        <button class="btn primary grow" id="confirmImportBtn">${t('importConfirmBtn')}</button>
      </div>
    </div>
  `;
}

const BACKUP_REASON_KEYS = { import: 'backupReasonImport', 'sync-pull': 'backupReasonSync', restore: 'backupReasonRestore' };

function backupHtml() {
  const b = getBackup();
  if (!b) return '';
  const when = new Date(b.createdAt).toLocaleString(getLang() === 'ar' ? 'ar' : 'en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return `
    <div class="backup-box">
      <div class="label-sm">${t('backupHeading')}</div>
      <div class="ip-line">${escapeHtml(t('backupFrom', { when, reason: t(BACKUP_REASON_KEYS[b.reason] || 'backupReasonImport') }))}</div>
      <div class="ip-line">${summaryLineHtml(b.data)}</div>
      <div class="row" style="gap:8px;">
        <button class="btn secondary grow" id="downloadBackupBtn">${t('downloadBackupBtn')}</button>
        <button class="btn secondary grow" id="restoreBackupBtn">${t('restoreBackupBtn')}</button>
      </div>
    </div>
  `;
}

function syncMetaHtml() {
  const meta = getSyncMeta();
  const fmt = (iso, withTime) => new Date(iso).toLocaleString(getLang() === 'ar' ? 'ar' : 'en-US', withTime
    ? { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }
    : { year: 'numeric', month: 'short', day: 'numeric' });
  const lines = [];
  if (meta.lastPush) lines.push(t('syncLastUpload', { when: fmt(meta.lastPush, true) }));
  if (meta.expiresAt) lines.push(t('syncKeptUntil', { date: fmt(meta.expiresAt, false) }));
  return lines.length ? `<div class="label-sm">${escapeHtml(lines.join(' · '))}</div>` : '';
}

// Server error codes → friendly messages.
function syncErrorText(err) {
  return t({ conflict: 'syncConflict', rate_limited: 'syncRateLimited', not_found: 'syncNotFound', unavailable: 'syncUnavailable', code_too_short: 'syncCodeExpired' }[err?.code] || 'syncError');
}

// ---------- Reminders (optional; browser notifications while Unmet is open) ----------
let reminderMsg = '';

function remindersSectionHtml() {
  const st = permissionState();
  const s = getReminderSettings();
  const on = s.enabled && st === 'granted';
  const apple = isAppleMobile();
  return `
    <section class="card col reminders-card" aria-labelledby="remindersHeading">
      <h3 class="label-sm" id="remindersHeading">${t('remindersTitle')}</h3>
      <p class="form-note">${t('remindersIntro')}</p>
      ${st === 'unsupported' ? `<p class="form-note strong-note">${t(apple ? 'remindersApple' : isMobileBrowser() ? 'remindersMobile' : 'remindersUnsupported')}</p>` : `
        <label class="remind-row"><input type="checkbox" id="remindersToggle" ${on ? 'checked' : ''} ${st === 'denied' ? 'disabled' : ''} /> ${t('remindersToggle')}</label>
        ${st === 'denied' ? `<p class="form-note strong-note">${t('remindersDenied')}</p>` : ''}
        ${on ? `
          <div class="label-sm" id="leadLabel">${t('remindersLeadLabel')}</div>
          <div class="choice-row" role="radiogroup" aria-labelledby="leadLabel">
            ${LEADS.map((n) => `<button type="button" class="choice ${s.lead === n ? 'on' : ''}" role="radio" aria-checked="${s.lead === n}" data-lead="${n}">${n ? t('remindersLeadN', { n }) : t('remindersLeadAtTime')}</button>`).join('')}
          </div>
          <button type="button" class="btn secondary sm" id="testReminderBtn">${t('remindersTest')}</button>
        ` : ''}
      `}
      <ul class="form-note reminders-limits">
        <li>${t('remindersLimitOpen')}</li>
        <li>${t('remindersLimitPerHabit')}</li>
        <li>${t('remindersLimitPrivate')}</li>
      </ul>
      ${reminderMsg ? `<div class="label-sm" role="status">${escapeHtml(reminderMsg)}</div>` : ''}
    </section>
  `;
}

function wireRemindersSection(root) {
  const toggle = root.querySelector('#remindersToggle');
  toggle?.addEventListener('change', async () => {
    const s = getReminderSettings();
    if (toggle.checked) {
      const result = await requestReminderPermission();
      s.enabled = result === 'granted';
      reminderMsg = result === 'granted' ? t('remindersOnMsg') : result === 'denied' ? t('remindersDenied') : t('remindersNotAllowed');
    } else {
      s.enabled = false;
      reminderMsg = t('remindersOffMsg');
    }
    saveReminderSettings(s);
    renderSettings(root);
  });
  root.querySelectorAll('[data-lead]').forEach((b) => b.addEventListener('click', () => {
    const s = getReminderSettings();
    s.lead = Number(b.dataset.lead);
    saveReminderSettings(s);
    reminderMsg = '';
    renderSettings(root);
    root.querySelector(`[data-lead="${s.lead}"]`)?.focus();
  }));
  root.querySelector('#testReminderBtn')?.addEventListener('click', async () => {
    try {
      if (iosApp) await sendTest();
      else new Notification(t('remindersTestTitle'), { body: t('remindersTestBody'), icon: '/favicon.svg' });
      reminderMsg = t('remindersTestSent');
    } catch {
      reminderMsg = t('remindersTestFailed');
    }
    renderSettings(root);
  });
}

function syncSectionHtml() {
  const code = getSavedCode();
  return `
    <div class="card col">
      <label class="label-sm">${icon.sync} ${t('syncHeading')}</label>
      <div style="font-size:11.5px; color:var(--text-muted);">${t('syncIntro')}</div>

      ${code ? `
        <div class="row between" style="background:var(--card-strong); border-radius:10px; padding:10px 12px;">
          <div>
            <div class="label-sm">${t('yourSyncCode')}</div>
            <div style="font-family:monospace; font-size:16px; font-weight:700; letter-spacing:2px;" dir="ltr">${escapeHtml(formatCode(code))}</div>
          </div>
          <button class="chip clickable" id="copyCodeBtn">${icon.copy} ${t('copyCode')}</button>
        </div>
        <button class="btn secondary" id="pushBtn" ${syncBusy ? 'disabled' : ''}>${t('pushNowBtn')}</button>
        <button class="btn secondary" id="pullBtn" ${syncBusy ? 'disabled' : ''}>${t('pullLatestBtn')}</button>
        ${syncMetaHtml()}
        <button class="btn ghost" id="stopSyncBtn">${t('stopSyncBtn')}</button>
        <button class="btn ghost" id="deleteSyncedBtn" style="color:var(--danger);">${t('deleteSyncedBtn')}</button>
      ` : `
        <button class="btn secondary" id="getCodeBtn" ${syncBusy ? 'disabled' : ''}>${t('getCodeBtn')}</button>
        <label class="label-sm" style="margin-top:6px;">${t('haveCodeLabel')}</label>
        <div class="row" style="gap:8px;">
          <input class="field grow" id="enterCodeInput" placeholder="${t('haveCodePlaceholder')}" aria-label="${t('haveCodePlaceholder')}" style="text-transform:uppercase;" />
          <button class="btn secondary sm" id="loadCodeBtn" ${syncBusy ? 'disabled' : ''}>${t('loadCodeBtn')}</button>
        </div>
      `}

      ${syncStatus ? `<div class="label-sm" role="status">${escapeHtml(syncStatus)}</div>` : ''}
      <div class="label-sm">${t('syncNotAutomaticNote')}</div>
      <div class="label-sm">${t('syncExpiryNote')}</div>
    </div>
  `;
}

function wireSyncSection(root) {
  const getCodeBtn = root.querySelector('#getCodeBtn');
  if (getCodeBtn) {
    getCodeBtn.addEventListener('click', async () => {
      const code = generateCode();
      syncBusy = true;
      syncStatus = '';
      renderSettings(root);
      try {
        await pushToCode(code);
        saveCodeLocally(code);
        syncStatus = t('syncPushSuccess');
      } catch (err) {
        syncStatus = syncErrorText(err);
      }
      syncBusy = false;
      renderSettings(root);
    });
  }

  const loadCodeBtn = root.querySelector('#loadCodeBtn');
  if (loadCodeBtn) {
    loadCodeBtn.addEventListener('click', async () => {
      const input = root.querySelector('#enterCodeInput');
      const code = normalizeCode(input.value);
      if (!code) return;
      if (!confirm(t('syncPullConfirm'))) return;
      syncBusy = true;
      syncStatus = '';
      renderSettings(root);
      try {
        await pullFromCode(code);
        saveCodeLocally(code);
        syncStatus = t('syncPullSuccess');
        renderSettings(root);
        location.reload();
        return;
      } catch (err) {
        syncStatus = syncErrorText(err);
      }
      syncBusy = false;
      renderSettings(root);
    });
  }

  const pushBtn = root.querySelector('#pushBtn');
  if (pushBtn) {
    pushBtn.addEventListener('click', async () => {
      const code = getSavedCode();
      syncBusy = true;
      syncStatus = '';
      renderSettings(root);
      try {
        await pushToCode(code);
        syncStatus = t('syncPushSuccess');
      } catch (err) {
        syncStatus = syncErrorText(err);
      }
      syncBusy = false;
      renderSettings(root);
    });
  }

  const pullBtn = root.querySelector('#pullBtn');
  if (pullBtn) {
    pullBtn.addEventListener('click', async () => {
      if (!confirm(t('syncPullConfirm'))) return;
      const code = getSavedCode();
      syncBusy = true;
      syncStatus = '';
      renderSettings(root);
      try {
        await pullFromCode(code);
        syncStatus = t('syncPullSuccess');
        renderSettings(root);
        location.reload();
        return;
      } catch (err) {
        syncStatus = syncErrorText(err);
      }
      syncBusy = false;
      renderSettings(root);
    });
  }

  const stopSyncBtn = root.querySelector('#stopSyncBtn');
  if (stopSyncBtn) {
    stopSyncBtn.addEventListener('click', () => {
      if (!confirm(t('syncStopConfirm'))) return;
      forgetCodeLocally();
      syncStatus = '';
      renderSettings(root);
    });
  }

  const deleteSyncedBtn = root.querySelector('#deleteSyncedBtn');
  if (deleteSyncedBtn) {
    deleteSyncedBtn.addEventListener('click', async () => {
      if (!confirm(t('deleteSyncedConfirm'))) return;
      syncBusy = true;
      syncStatus = '';
      renderSettings(root);
      try {
        await deleteRemoteCopy(getSavedCode());
        syncStatus = t('syncDeleted');
      } catch (err) {
        syncStatus = syncErrorText(err);
      }
      syncBusy = false;
      renderSettings(root);
    });
  }

  const copyCodeBtn = root.querySelector('#copyCodeBtn');
  if (copyCodeBtn) {
    copyCodeBtn.addEventListener('click', async () => {
      const code = getSavedCode();
      try {
        await navigator.clipboard.writeText(code);
        syncStatus = t('codeCopied');
        renderSettings(root);
      } catch {
        // clipboard API unavailable -- silently ignore, code is already visible on screen
      }
    });
  }
}

function escapeAttr(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function escapeHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
