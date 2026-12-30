import {
  STORAGE_KEYS,
  getTodayISO,
  shiftISODate,
  formatDateNumeric,
  formatDateShort,
  formatDateLong,
  loadJSON,
  saveJSON,
  copyTextToClipboard,
  downloadFile
} from './storage.js';
import {
  loadSyncConfig,
  saveSyncConfig,
  fetchRemoteHistory,
  pushRemoteHistory,
  fetchRemoteRepertoire,
  pushRemoteRepertoire,
  pushRemoteNotes,
  testGitHubConnection
} from './github-sync.js';

const VALID_SONG_STATUSES = new Set(['aktiv', 'inaktiv', 'gelöscht']);

let repertoire = [];
let staticNotesById = new Map();
let staticLyricsById = new Map();
let songById = new Map();

const savedPrefs = loadJSON(STORAGE_KEYS.prefs, {});
const initialTodayISO = getTodayISO();
const rawSavedCustomSongs = loadJSON(STORAGE_KEYS.customSongs, []);

const state = {
  activeTab: 'repertoire',
  activeDate: initialTodayISO,
  activeType: savedPrefs.lastType === 'konzert' ? 'konzert' : 'probe',
  search: '',
  filter: 'all',
  sort: savedPrefs.sort || 'nr',
  activeGroupOpen: true,
  archivedGroupOpen: false,
  showPreview: false,
  historyFilter: 'all',
  historySort: 'desc',
  historyYear: initialTodayISO.slice(0, 4),
  historyMonth: initialTodayISO.slice(5, 7),
  statsOpen: false,
  statsFilter: 'all',
  statsSort: 'desc',
  statsShowAll: false,
  syncOpen: false,
  syncBusy: false,
  syncFeedback: null,
  syncConfig: loadSyncConfig(),
  openHistoryDates: new Set(),
  expandedSongIds: new Set(),
  drawerTabs: new Map(),
  editingSongId: null,
  dayNoteSongId: null,
  dayNoteDate: null,
  lyricsSongId: null,
  lyricsMode: 'read',
  lyricsFontSize: Math.min(24, Math.max(13, Number(savedPrefs.lyricsFontSize) || 16)),
  history: loadJSON(STORAGE_KEYS.history, {}),
  drafts: loadJSON(STORAGE_KEYS.drafts, {}),
  customNotes: loadJSON(STORAGE_KEYS.notes, {}),
  lyrics: loadJSON(STORAGE_KEYS.lyrics, {}),
  songStatuses: loadJSON(STORAGE_KEYS.songStatuses, {}),
  customSongs: Array.isArray(rawSavedCustomSongs) ? rawSavedCustomSongs : []
};

const els = {
  headerSetlistBtn: document.getElementById('header-setlist-btn'),
  headerSelectedCount: document.getElementById('header-selected-count'),
  sessionBar: document.querySelector('.session-bar'),
  datePrevBtn: document.getElementById('date-prev-btn'),
  dateNextBtn: document.getElementById('date-next-btn'),
  datePickerWrap: document.querySelector('.date-picker-wrap'),
  dateInput: document.getElementById('session-date-input'),
  dateLabel: document.getElementById('session-date-label'),
  dateOffsetBanner: document.getElementById('date-offset-banner'),
  dateOffsetKind: document.getElementById('date-offset-kind'),
  dateOffsetDetail: document.getElementById('date-offset-detail'),
  dateTodayBtn: document.getElementById('date-today-btn'),
  typeProbeBtn: document.getElementById('type-probe-btn'),
  typeKonzertBtn: document.getElementById('type-konzert-btn'),

  searchInput: document.getElementById('repertoire-search'),
  searchClearBtn: document.getElementById('search-clear-btn'),
  filterChips: Array.from(document.querySelectorAll('[data-filter]')),
  countAll: document.getElementById('count-all'),
  countSelected: document.getElementById('count-selected'),
  countNoted: document.getElementById('count-noted'),
  countLyrics: document.getElementById('count-lyrics'),
  sortSelect: document.getElementById('repertoire-sort'),
  sortOptionNr: document.getElementById('sort-option-nr'),
  addSongBtn: document.getElementById('add-song-btn'),
  repertoireGroups: document.getElementById('repertoire-groups'),
  repertoireActiveSection: document.getElementById('repertoire-active-section'),
  repertoireActiveToggle: document.getElementById('repertoire-active-toggle'),
  repertoireActiveCount: document.getElementById('repertoire-active-count'),
  repertoireActiveBody: document.getElementById('repertoire-active-body'),
  repertoireList: document.getElementById('repertoire-list'),
  repertoireActiveEmpty: document.getElementById('repertoire-active-empty'),
  repertoireArchivedSection: document.getElementById('repertoire-archived-section'),
  repertoireArchivedToggle: document.getElementById('repertoire-archived-toggle'),
  repertoireArchivedCount: document.getElementById('repertoire-archived-count'),
  repertoireArchivedBody: document.getElementById('repertoire-archived-body'),
  repertoireArchivedList: document.getElementById('repertoire-archived-list'),
  repertoireArchivedEmpty: document.getElementById('repertoire-archived-empty'),
  repertoireEmpty: document.getElementById('repertoire-empty'),
  resetFiltersBtn: document.getElementById('reset-filters-btn'),

  setlistTypeBadge: document.getElementById('setlist-type-badge'),
  setlistSaveStatus: document.getElementById('setlist-save-status'),
  setlistCountLabel: document.getElementById('setlist-count-label'),
  setlistDateHeading: document.getElementById('setlist-date-heading'),
  sessionTitleInput: document.getElementById('session-title-input'),
  sessionDayNoteInput: document.getElementById('session-day-note-input'),
  saveHistoryBtn: document.getElementById('save-history-btn'),
  saveHistoryBtnLabel: document.getElementById('save-history-btn-label'),
  copySetlistBtn: document.getElementById('copy-setlist-btn'),
  downloadTxtBtn: document.getElementById('download-txt-btn'),
  setlistList: document.getElementById('setlist-list'),
  setlistEmpty: document.getElementById('setlist-empty'),
  gotoRepertoireBtn: document.getElementById('goto-repertoire-btn'),
  setlistFooter: document.getElementById('setlist-footer'),
  togglePreviewBtn: document.getElementById('toggle-preview-btn'),
  clearDayBtn: document.getElementById('clear-day-btn'),
  exportPreview: document.getElementById('export-preview'),

  statDays: document.getElementById('stat-days'),
  statPlays: document.getElementById('stat-plays'),
  historyFilterChips: Array.from(document.querySelectorAll('[data-history-filter]')),
  historySortSelect: document.getElementById('history-sort'),
  historyYearFilter: document.getElementById('history-year-filter'),
  historyMonthFilter: document.getElementById('history-month-filter'),
  historyResetFiltersBtn: document.getElementById('history-reset-filters-btn'),
  historyList: document.getElementById('history-list'),
  historyEmpty: document.getElementById('history-empty'),
  historyEmptyTitle: document.getElementById('history-empty-title'),
  historyEmptyDesc: document.getElementById('history-empty-desc'),
  historyEmptyResetBtn: document.getElementById('history-empty-reset-btn'),
  statsSection: document.getElementById('stats-section'),
  statsToggleBtn: document.getElementById('stats-toggle-btn'),
  statsSectionBody: document.getElementById('stats-section-body'),
  statsMetaLabel: document.getElementById('stats-meta-label'),
  statsFilterChips: Array.from(document.querySelectorAll('[data-stats-filter]')),
  statsSortSelect: document.getElementById('stats-sort'),
  statsList: document.getElementById('stats-list'),
  statsEmpty: document.getElementById('stats-empty'),
  statsToggleAllBtn: document.getElementById('stats-toggle-all-btn'),
  syncSection: document.getElementById('sync-section'),
  syncToggleBtn: document.getElementById('sync-toggle-btn'),
  syncSectionBody: document.getElementById('sync-section-body'),
  syncStatusSub: document.getElementById('sync-status-sub'),
  syncMessage: document.getElementById('sync-message'),
  syncPullBtn: document.getElementById('sync-pull-btn'),
  syncPushBtn: document.getElementById('sync-push-btn'),
  syncTokenInput: document.getElementById('sync-token-input'),
  syncSaveTokenBtn: document.getElementById('sync-save-token-btn'),
  syncClearTokenBtn: document.getElementById('sync-clear-token-btn'),
  exportNotesJsonBtn: document.getElementById('export-notes-json-btn'),
  exportLyricsJsonBtn: document.getElementById('export-lyrics-json-btn'),
  exportJsonBtn: document.getElementById('export-json-btn'),
  importJsonBtn: document.getElementById('import-json-btn'),
  importJsonInput: document.getElementById('import-json-input'),

  navTabs: Array.from(document.querySelectorAll('[data-tab]')),
  panels: {
    repertoire: document.getElementById('panel-repertoire'),
    setlist: document.getElementById('panel-setlist'),
    history: document.getElementById('panel-history')
  },
  navSetlistBadge: document.getElementById('nav-setlist-badge'),
  navHistoryBadge: document.getElementById('nav-history-badge'),

  sheetBackdrop: document.getElementById('note-sheet-backdrop'),
  sheetSongNr: document.getElementById('sheet-song-nr'),
  sheetStatusBadge: document.getElementById('sheet-status-badge'),
  sheetSongTitle: document.getElementById('sheet-song-title'),
  sheetSongArtist: document.getElementById('sheet-song-artist'),
  sheetNoteBadge: document.getElementById('sheet-note-badge'),
  sheetNoteTextarea: document.getElementById('sheet-note-textarea'),
  sheetStaticRef: document.getElementById('sheet-static-ref'),
  sheetStaticRefText: document.getElementById('sheet-static-ref-text'),
  sheetResetBtn: document.getElementById('sheet-reset-btn'),
  sheetSaveBtn: document.getElementById('sheet-save-btn'),
  sheetCloseBtn: document.getElementById('sheet-close-btn'),
  sheetArchiveBtn: document.getElementById('sheet-archive-btn'),
  sheetArchivedActions: document.getElementById('sheet-archived-actions'),
  sheetReactivateBtn: document.getElementById('sheet-reactivate-btn'),
  sheetDeleteBtn: document.getElementById('sheet-delete-btn'),

  lyricsBackdrop: document.getElementById('lyrics-sheet-backdrop'),
  lyricsSongNr: document.getElementById('lyrics-song-nr'),
  lyricsSongTitle: document.getElementById('lyrics-song-title'),
  lyricsSongArtist: document.getElementById('lyrics-song-artist'),
  lyricsCloseBtn: document.getElementById('lyrics-close-btn'),
  lyricsReaderToolbar: document.getElementById('lyrics-reader-toolbar'),
  lyricsZoomOutBtn: document.getElementById('lyrics-zoom-out-btn'),
  lyricsZoomInBtn: document.getElementById('lyrics-zoom-in-btn'),
  lyricsSwitchEditBtn: document.getElementById('lyrics-switch-edit-btn'),
  lyricsReaderBody: document.getElementById('lyrics-reader-body'),
  lyricsReaderText: document.getElementById('lyrics-reader-text'),
  lyricsEditorBody: document.getElementById('lyrics-editor-body'),
  lyricsTextarea: document.getElementById('lyrics-textarea'),
  lyricsLocalHint: document.getElementById('lyrics-local-hint'),
  lyricsEditorActions: document.getElementById('lyrics-editor-actions'),
  lyricsDeleteBtn: document.getElementById('lyrics-delete-btn'),
  lyricsSaveBtn: document.getElementById('lyrics-save-btn'),

  dayNoteBackdrop: document.getElementById('day-note-sheet-backdrop'),
  dayNoteDateLabel: document.getElementById('day-note-date-label'),
  dayNoteSongTitle: document.getElementById('day-note-song-title'),
  dayNoteSongArtist: document.getElementById('day-note-song-artist'),
  dayNoteTextarea: document.getElementById('day-note-textarea'),
  dayNoteClearBtn: document.getElementById('day-note-clear-btn'),
  dayNoteSaveBtn: document.getElementById('day-note-save-btn'),
  dayNoteCloseBtn: document.getElementById('day-note-close-btn'),

  addSongBackdrop: document.getElementById('add-song-sheet-backdrop'),
  addSongNrPreview: document.getElementById('add-song-nr-preview'),
  addSongCloseBtn: document.getElementById('add-song-close-btn'),
  addSongForm: document.getElementById('add-song-form'),
  addSongTitleInput: document.getElementById('add-song-title-input'),
  addSongTitleError: document.getElementById('add-song-title-error'),
  addSongArtistInput: document.getElementById('add-song-artist-input'),
  addSongArtistError: document.getElementById('add-song-artist-error'),
  addSongNoteInput: document.getElementById('add-song-note-input'),
  addSongFormError: document.getElementById('add-song-form-error'),
  addSongSyncHint: document.getElementById('add-song-sync-hint'),
  addSongCancelBtn: document.getElementById('add-song-cancel-btn'),
  addSongSubmitBtn: document.getElementById('add-song-submit-btn'),

  toast: document.getElementById('toast')
};

/* ---------- Formatting & Safety Helpers ---------- */
function padNr(n) {
  return String(n).padStart(2, '0');
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

let toastTimer = null;
function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.remove('is-visible');
  }, 2300);
}

function persistStorage(key, value) {
  if (!saveJSON(key, value)) {
    showToast('Lokaler Speicher ist nicht verfügbar.');
  }
}

/* ---------- Notes Helpers ---------- */
function getStaticNote(songId) {
  return staticNotesById.get(songId) || '';
}

function getEffectiveNote(songId) {
  if (Object.prototype.hasOwnProperty.call(state.customNotes, songId)) {
    return state.customNotes[songId];
  }
  return getStaticNote(songId);
}

function isCustomNote(songId) {
  return Object.prototype.hasOwnProperty.call(state.customNotes, songId);
}

function getStaticLyrics(songId) {
  return staticLyricsById.get(songId) || '';
}

function getLyrics(songId) {
  if (Object.prototype.hasOwnProperty.call(state.lyrics, songId)) {
    return typeof state.lyrics[songId] === 'string' ? state.lyrics[songId] : '';
  }
  return getStaticLyrics(songId);
}

function isCustomLyrics(songId) {
  return Object.prototype.hasOwnProperty.call(state.lyrics, songId);
}

/* ---------- Song Status Helpers (aktiv / inaktiv / gelöscht) ---------- */
function normalizeSongStatus(status) {
  return VALID_SONG_STATUSES.has(status) ? status : 'aktiv';
}

function getSongStatus(songId) {
  if (state.songStatuses && VALID_SONG_STATUSES.has(state.songStatuses[songId])) {
    return state.songStatuses[songId];
  }
  const song = songById.get(songId);
  return normalizeSongStatus(song && song.status);
}

function buildEffectiveRepertoirePayload() {
  return repertoire.map((song) => ({
    nr: song.nr,
    id: song.id,
    title: song.title,
    artist: song.artist,
    status: getSongStatus(song.id)
  }));
}

function buildEffectiveSongStatusesMap() {
  const map = {};
  repertoire.forEach((song) => {
    map[song.id] = getSongStatus(song.id);
  });
  return map;
}

function updateSongStatus(songId, nextStatus) {
  const normalized = normalizeSongStatus(nextStatus);
  const song = songById.get(songId);
  if (!song) return false;

  const currentStatus = getSongStatus(songId);
  if (currentStatus === normalized) return false;

  if (normalized === 'gelöscht') {
    const confirmed = window.confirm(
      `„${song.title}“ aus der Oberfläche löschen?\n\nDas Lied wird auf den Status „gelöscht“ gesetzt (Soft Delete) und bleibt nur im Datenbestand erhalten.`
    );
    if (!confirmed) return false;
  }

  state.songStatuses[songId] = normalized;
  persistStorage(STORAGE_KEYS.songStatuses, state.songStatuses);
  state.expandedSongIds.delete(songId);

  // Wenn ein Lied archiviert oder gelöscht wird und für heute nur ein ungespeicherter Entwurf existiert,
  // aus der aktuellen ungespeicherten Tagesauswahl entfernen (gespeicherte Historie bleibt unangetastet).
  if (normalized !== 'aktiv' && !getSavedHistorySession(state.activeDate)) {
    const draft = state.drafts[state.activeDate];
    if (draft && Array.isArray(draft.songIds) && draft.songIds.includes(songId)) {
      updateWorkingDraft((s) => {
        s.songIds = s.songIds.filter((id) => id !== songId);
        if (s.songNotes) delete s.songNotes[songId];
      });
    }
  }

  if (state.editingSongId === songId) {
    closeNoteSheet();
  }

  renderAll();

  if (normalized === 'inaktiv') {
    showToast(`„${song.title}“ archiviert.`);
  } else if (normalized === 'aktiv') {
    showToast(`„${song.title}“ reaktiviert.`);
  } else {
    showToast(`„${song.title}“ gelöscht.`);
  }

  if (state.syncConfig.token) {
    const verb = normalized === 'inaktiv'
      ? 'Archive'
      : normalized === 'aktiv'
        ? 'Reactivate'
        : 'Soft-delete';
    syncPushRepertoireToGitHub(`${verb} song: ${song.title}`);
  }

  return true;
}

function normalizeSongEntry(raw, fallbackNr = 1) {
  if (!raw || typeof raw !== 'object') return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const artist = typeof raw.artist === 'string' ? raw.artist.trim() : '';
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!title || !artist || !id) return null;
  const parsedNr = Number(raw.nr);
  const nr = Number.isInteger(parsedNr) && parsedNr > 0 ? parsedNr : fallbackNr;
  return {
    nr,
    id,
    title,
    artist,
    status: normalizeSongStatus(raw.status)
  };
}

function getNextSongNumber() {
  return repertoire.reduce((max, s) => Math.max(max, Number(s.nr) || 0), 0) + 1;
}

function slugifySongId(title) {
  const base = String(title || '')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'song';

  let candidate = base;
  let suffix = 2;
  while (songById.has(candidate)) {
    candidate = `${base}-${suffix}`;
    suffix++;
  }
  return candidate;
}

function rebuildRepertoireFromBase(baseList, extraList = []) {
  const merged = [];
  const seenIds = new Set();
  let maxNr = 0;

  (Array.isArray(baseList) ? baseList : []).forEach((raw) => {
    const entry = normalizeSongEntry(raw, maxNr + 1);
    if (!entry || seenIds.has(entry.id)) return;
    seenIds.add(entry.id);
    maxNr = Math.max(maxNr, entry.nr);
    merged.push(entry);
  });

  (Array.isArray(extraList) ? extraList : []).forEach((raw) => {
    const entry = normalizeSongEntry(raw, maxNr + 1);
    if (!entry || seenIds.has(entry.id)) return;
    // Falls zwei Geräte offline dieselbe Nummer vergeben haben, fortlaufende Nummer sichern
    if (merged.some((existing) => existing.nr === entry.nr)) {
      entry.nr = maxNr + 1;
    }
    seenIds.add(entry.id);
    maxNr = Math.max(maxNr, entry.nr);
    merged.push(entry);
  });

  merged.sort((a, b) => a.nr - b.nr);
  repertoire = merged;
  songById = new Map(repertoire.map((s) => [s.id, s]));
}

function clearAddSongValidation() {
  els.addSongTitleInput.classList.remove('is-invalid');
  els.addSongArtistInput.classList.remove('is-invalid');
  els.addSongTitleError.hidden = true;
  els.addSongTitleError.textContent = '';
  els.addSongArtistError.hidden = true;
  els.addSongArtistError.textContent = '';
  els.addSongFormError.hidden = true;
  els.addSongFormError.textContent = '';
}

function openAddSongSheet() {
  clearAddSongValidation();
  els.addSongNrPreview.textContent = `#${padNr(getNextSongNumber())}`;
  els.addSongTitleInput.value = '';
  els.addSongArtistInput.value = '';
  els.addSongNoteInput.value = '';
  els.addSongSyncHint.textContent = state.syncConfig.token
    ? `Standardstatus: Aktiv · Wird automatisch mit GitHub (${state.syncConfig.owner}/${state.syncConfig.repo}) synchronisiert.`
    : 'Standardstatus: Aktiv · Wird lokal gespeichert. Für zentrale GitHub-Synchronisierung Token unter Historie → GitHub-Sync hinterlegen.';

  els.addSongBackdrop.classList.add('is-open');
  els.addSongBackdrop.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  setTimeout(() => els.addSongTitleInput.focus(), 60);
}

function closeAddSongSheet() {
  els.addSongBackdrop.classList.remove('is-open');
  els.addSongBackdrop.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

function handleAddSongSubmit(e) {
  e.preventDefault();
  clearAddSongValidation();

  const title = els.addSongTitleInput.value.replace(/\s+/g, ' ').trim();
  const artist = els.addSongArtistInput.value.replace(/\s+/g, ' ').trim();
  const note = els.addSongNoteInput.value.replace(/\r\n/g, '\n').trim();

  let hasError = false;
  if (!title) {
    els.addSongTitleInput.classList.add('is-invalid');
    els.addSongTitleError.textContent = 'Bitte einen Liedtitel eingeben.';
    els.addSongTitleError.hidden = false;
    hasError = true;
  } else if (title.length > 100) {
    els.addSongTitleInput.classList.add('is-invalid');
    els.addSongTitleError.textContent = 'Der Titel darf maximal 100 Zeichen lang sein.';
    els.addSongTitleError.hidden = false;
    hasError = true;
  }

  if (!artist) {
    els.addSongArtistInput.classList.add('is-invalid');
    els.addSongArtistError.textContent = 'Bitte eine Band bzw. einen Interpreten eingeben.';
    els.addSongArtistError.hidden = false;
    hasError = true;
  } else if (artist.length > 100) {
    els.addSongArtistInput.classList.add('is-invalid');
    els.addSongArtistError.textContent = 'Band / Interpret darf maximal 100 Zeichen lang sein.';
    els.addSongArtistError.hidden = false;
    hasError = true;
  }

  if (hasError) {
    if (!title) {
      els.addSongTitleInput.focus();
    } else {
      els.addSongArtistInput.focus();
    }
    return;
  }

  // Duplikat-Prüfung gegen aktive und archivierte Lieder
  const duplicate = repertoire.find((song) => {
    if (getSongStatus(song.id) === 'gelöscht') return false;
    return song.title.trim().toLowerCase() === title.toLowerCase()
      && song.artist.trim().toLowerCase() === artist.toLowerCase();
  });

  if (duplicate) {
    const statusLabel = getSongStatus(duplicate.id) === 'inaktiv' ? 'Archiviert' : 'Aktiv';
    els.addSongFormError.textContent = `„${duplicate.title}“ von ${duplicate.artist} ist bereits im Repertoire vorhanden (Status: ${statusLabel}).`;
    els.addSongFormError.hidden = false;
    return;
  }

  const newSong = {
    nr: getNextSongNumber(),
    id: slugifySongId(title),
    title,
    artist,
    status: 'aktiv'
  };

  repertoire.push(newSong);
  songById.set(newSong.id, newSong);

  state.customSongs.push({ ...newSong });
  persistStorage(STORAGE_KEYS.customSongs, state.customSongs);

  if (note) {
    state.customNotes[newSong.id] = note;
    persistStorage(STORAGE_KEYS.notes, state.customNotes);
  }

  state.activeGroupOpen = true;
  closeAddSongSheet();
  renderAll();
  showToast(`„${newSong.title}“ zum Repertoire hinzugefügt.`);

  if (state.syncConfig.token) {
    syncPushRepertoireToGitHub(`Add song: ${newSong.title} - ${newSong.artist}`, {
      successToast: `„${newSong.title}“ mit GitHub synchronisiert.`
    });
    if (note) {
      syncPushNotesToGitHub(`Add note for song: ${newSong.title}`);
    }
  }
}

/* ---------- Session & History Helpers ---------- */
function sanitizeSongNotes(rawNotes, allowedIdsSet) {
  const clean = {};
  if (!rawNotes || typeof rawNotes !== 'object' || Array.isArray(rawNotes)) return clean;
  Object.entries(rawNotes).forEach(([id, val]) => {
    if (typeof val !== 'string') return;
    if (allowedIdsSet && !allowedIdsSet.has(id)) return;
    if (!songById.has(id)) return;
    const trimmed = val.replace(/\r\n/g, '\n').trim();
    if (trimmed) {
      clean[id] = trimmed;
    }
  });
  return clean;
}

function sanitizeSession(dateIso, raw, fallbackType) {
  const songIds = raw && Array.isArray(raw.songIds)
    ? raw.songIds.filter((id) => songById.has(id))
    : [];
  const songIdSet = new Set(songIds);
  return {
    date: dateIso,
    type: raw && raw.type === 'konzert'
      ? 'konzert'
      : raw && raw.type === 'probe'
        ? 'probe'
        : fallbackType,
    label: raw && typeof raw.label === 'string' ? raw.label : '',
    dayNote: raw && typeof raw.dayNote === 'string' ? raw.dayNote : '',
    songIds,
    songNotes: sanitizeSongNotes(raw && raw.songNotes, songIdSet),
    savedAt: raw && raw.savedAt ? raw.savedAt : null,
    updatedAt: raw && raw.updatedAt ? raw.updatedAt : null
  };
}

function getSavedHistorySession(dateIso) {
  const saved = state.history[dateIso];
  if (!saved || !Array.isArray(saved.songIds) || saved.songIds.length === 0) {
    return null;
  }
  return sanitizeSession(dateIso, saved, 'probe');
}

function getWorkingSession(dateIso) {
  if (Object.prototype.hasOwnProperty.call(state.drafts, dateIso)) {
    return sanitizeSession(dateIso, state.drafts[dateIso], state.activeType);
  }
  const saved = getSavedHistorySession(dateIso);
  if (saved) {
    return sanitizeSession(dateIso, saved, saved.type);
  }
  return sanitizeSession(dateIso, null, state.activeType);
}

function sessionsEqual(a, b) {
  if (!a || !b) return false;
  if (a.type !== b.type) return false;
  if ((a.label || '').trim() !== (b.label || '').trim()) return false;
  if ((a.dayNote || '').trim() !== (b.dayNote || '').trim()) return false;
  if (a.songIds.length !== b.songIds.length) return false;
  for (let i = 0; i < a.songIds.length; i++) {
    const id = a.songIds[i];
    if (id !== b.songIds[i]) return false;
    const noteA = (a.songNotes && a.songNotes[id] ? a.songNotes[id] : '').trim();
    const noteB = (b.songNotes && b.songNotes[id] ? b.songNotes[id] : '').trim();
    if (noteA !== noteB) return false;
  }
  return true;
}

function isSessionSavedAndSynced(dateIso) {
  const saved = getSavedHistorySession(dateIso);
  if (!saved) return false;
  const working = getWorkingSession(dateIso);
  return sessionsEqual(saved, working);
}

function updateWorkingDraft(mutator) {
  const current = getWorkingSession(state.activeDate);
  mutator(current);
  const idSet = new Set(current.songIds);
  current.songNotes = sanitizeSongNotes(current.songNotes, idSet);
  current.updatedAt = new Date().toISOString();

  const saved = getSavedHistorySession(state.activeDate);
  if (saved && sessionsEqual(saved, current)) {
    delete state.drafts[state.activeDate];
  } else if (!saved && current.songIds.length === 0 && !current.label.trim() && !current.dayNote.trim()) {
    delete state.drafts[state.activeDate];
  } else {
    state.drafts[state.activeDate] = current;
  }
  persistStorage(STORAGE_KEYS.drafts, state.drafts);
}

function sanitizeHistoryMap(rawHistory) {
  const clean = {};
  if (!rawHistory || typeof rawHistory !== 'object' || Array.isArray(rawHistory)) return clean;
  Object.entries(rawHistory).forEach(([dateKey, sess]) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey) && sess && Array.isArray(sess.songIds)) {
      const normalized = sanitizeSession(dateKey, sess, 'probe');
      if (normalized.songIds.length > 0) {
        clean[dateKey] = {
          date: dateKey,
          type: normalized.type,
          label: normalized.label.trim(),
          dayNote: normalized.dayNote.replace(/\r\n/g, '\n').trim(),
          songIds: normalized.songIds,
          songNotes: normalized.songNotes,
          savedAt: normalized.savedAt || normalized.updatedAt || new Date().toISOString()
        };
      }
    }
  });
  return clean;
}

function saveCurrentSetlistToHistory() {
  const working = getWorkingSession(state.activeDate);
  if (working.songIds.length === 0) return;

  const dateIso = state.activeDate;
  const songIds = working.songIds.slice();
  const songNotes = sanitizeSongNotes(working.songNotes, new Set(songIds));

  state.history[dateIso] = {
    date: dateIso,
    type: working.type,
    label: working.label.trim(),
    dayNote: working.dayNote.replace(/\r\n/g, '\n').trim(),
    songIds,
    songNotes,
    savedAt: new Date().toISOString()
  };

  delete state.drafts[dateIso];
  persistStorage(STORAGE_KEYS.history, state.history);
  persistStorage(STORAGE_KEYS.drafts, state.drafts);

  renderAll();
  showToast(`Setlist vom ${formatDateNumeric(dateIso)} in Historie gespeichert.`);

  if (state.syncConfig.token) {
    syncPushToGitHub(`Update history ${dateIso}`);
  }
}

function persistPrefs() {
  persistStorage(STORAGE_KEYS.prefs, {
    lastType: state.activeType,
    sort: state.sort,
    lyricsFontSize: state.lyricsFontSize
  });
}

/* ---------- Export Formatting ---------- */
function buildStructuredListText(session) {
  const typeLabel = session.type === 'konzert' ? 'Konzert' : 'Probe';
  const headerLine = `METAL CHOR — ${typeLabel.toUpperCase()} (${formatDateNumeric(session.date)})`;
  const lines = [headerLine];

  if (session.label && session.label.trim()) {
    lines.push(session.label.trim());
  }

  if (session.dayNote && session.dayNote.trim()) {
    lines.push(`Tagesnotiz: ${session.dayNote.trim()}`);
  }

  lines.push('─'.repeat(Math.min(headerLine.length, 38)));

  session.songIds.forEach((id, idx) => {
    const song = songById.get(id);
    if (!song) return;
    lines.push(`${idx + 1}. ${song.title} – ${song.artist}`);
    const daySongNote = session.songNotes && session.songNotes[id] ? session.songNotes[id].trim() : '';
    if (daySongNote) {
      lines.push(`   ↳ ${daySongNote}`);
    }
  });

  lines.push('');
  lines.push(`Gesamt: ${session.songIds.length} ${session.songIds.length === 1 ? 'Lied' : 'Lieder'}`);
  return lines.join('\n');
}

function buildNotesJsonPayload() {
  return {
    description: 'Statische Anmerkungen und Hinweise zu jedem Lied im Metal Chor Repertoire. Änderungen hier gelten automatisch als Standard für alle Nutzer.',
    songs: repertoire.map((song) => ({
      nr: song.nr,
      id: song.id,
      title: song.title,
      note: getEffectiveNote(song.id).trim()
    }))
  };
}

function buildLyricsJsonPayload() {
  return {
    app: 'Metal Chor Liedtexte',
    schemaVersion: 1,
    description: 'Private Liedtext-Sammlung zum lokalen Import/Export im Chor (nicht für öffentliche Repositories bestimmt).',
    exportedAt: new Date().toISOString(),
    songs: repertoire.map((song) => ({
      nr: song.nr,
      id: song.id,
      title: song.title,
      artist: song.artist,
      lyrics: getLyrics(song.id).trim()
    }))
  };
}

/* ---------- Rendering ---------- */
function renderHeaderAndNav() {
  const session = getWorkingSession(state.activeDate);
  const count = session.songIds.length;
  const savedDaysCount = Object.values(state.history).filter((s) => s && Array.isArray(s.songIds) && s.songIds.length > 0).length;
  const today = getTodayISO();
  const isHistoryTab = state.activeTab === 'history';

  els.sessionBar.hidden = isHistoryTab;
  els.dateInput.value = state.activeDate;
  els.dateLabel.textContent = formatDateShort(state.activeDate);

  if (isHistoryTab || state.activeDate === today) {
    els.dateOffsetBanner.hidden = true;
  } else {
    els.dateOffsetBanner.hidden = false;
    els.dateOffsetKind.textContent = state.activeDate < today
      ? 'Rückwirkendes Datum'
      : 'Zukünftiges Datum';
    els.dateOffsetDetail.textContent = `· ${formatDateNumeric(state.activeDate)}`;
  }

  els.typeProbeBtn.setAttribute('aria-pressed', String(state.activeType === 'probe'));
  els.typeKonzertBtn.setAttribute('aria-pressed', String(state.activeType === 'konzert'));

  els.headerSelectedCount.textContent = String(count);
  els.headerSetlistBtn.classList.toggle('has-items', count > 0);

  els.navSetlistBadge.textContent = String(count);
  els.navSetlistBadge.hidden = count === 0;

  els.navHistoryBadge.textContent = String(savedDaysCount);
  els.navHistoryBadge.hidden = savedDaysCount === 0;

  els.navTabs.forEach((btn) => {
    const isCurrent = btn.dataset.tab === state.activeTab;
    btn.setAttribute('aria-selected', String(isCurrent));
  });

  Object.entries(els.panels).forEach(([key, panel]) => {
    panel.classList.toggle('active', key === state.activeTab);
  });
}

function renderSongCardMarkup(song, { isArchived, selectedSet }) {
  const isSelected = !isArchived && selectedSet.has(song.id);
  const isExpanded = state.expandedSongIds.has(song.id);
  const note = getEffectiveNote(song.id).trim();
  const lyrics = getLyrics(song.id).trim();
  const hasNote = note.length > 0;
  const hasLyrics = lyrics.length > 0;
  const hasAnyDetail = hasNote || hasLyrics;
  const noteSource = isCustomNote(song.id) ? 'Lokal angepasst' : 'Aus notes.json';
  const lyricsSource = isCustomLyrics(song.id) ? 'Lokal angepasst' : 'Aus lyrics.json';
  const activeDrawerTab = state.drawerTabs.get(song.id) || 'notes';

  let drawerBodyMarkup = '';
  if (isExpanded) {
    const tabContent = activeDrawerTab === 'lyrics'
      ? (hasLyrics
        ? `
            <pre class="song-lyrics-preview">${escapeHtml(lyrics)}</pre>
            <div class="song-note-drawer-footer">
              <span class="song-note-source">${lyricsSource}</span>
              <div class="song-drawer-actions">
                <button type="button" class="song-note-edit-link is-primary" data-action="open-lyrics-read" data-song-id="${song.id}">Lesemodus</button>
                <button type="button" class="song-note-edit-link" data-action="open-lyrics-edit" data-song-id="${song.id}">Bearbeiten</button>
              </div>
            </div>
          `
        : `
            <p class="song-note-drawer-empty">Noch kein Liedtext hinterlegt (wird nur lokal gespeichert).</p>
            <div class="song-note-drawer-footer">
              <span class="song-note-source">Lokal im Browser</span>
              <button type="button" class="song-note-edit-link" data-action="open-lyrics-edit" data-song-id="${song.id}">Liedtext hinzufügen</button>
            </div>
          `)
      : `
          ${hasNote
            ? `<p class="song-note-drawer-text">${escapeHtml(note)}</p>`
            : '<p class="song-note-drawer-empty">Noch keine Anmerkung hinterlegt.</p>'}
          <div class="song-note-drawer-footer">
            <span class="song-note-source">${hasNote ? noteSource : 'Kein Hinweis'}</span>
            <button type="button" class="song-note-edit-link" data-action="open-note" data-song-id="${song.id}">
              ${hasNote ? 'Bearbeiten' : 'Anmerkung hinzufügen'}
            </button>
          </div>
        `;

    const archivedTopActions = isArchived
      ? `
          <div class="song-drawer-status-bar song-drawer-status-bar--archived">
            <button type="button" class="song-note-edit-link is-primary" data-action="reactivate-song" data-song-id="${song.id}">Reaktivieren</button>
            <button type="button" class="song-note-edit-link is-danger" data-action="delete-song" data-song-id="${song.id}">Löschen</button>
          </div>
        `
      : '';

    const activeBottomActions = !isArchived
      ? `
          <div class="song-drawer-status-bar">
            <button type="button" class="song-note-edit-link is-muted" data-action="archive-song" data-song-id="${song.id}">Archivieren</button>
          </div>
        `
      : '';

    drawerBodyMarkup = `
      <div class="song-note-drawer">
        ${archivedTopActions}
        <div class="drawer-tabs" role="tablist" aria-label="Details zu ${escapeHtml(song.title)}">
          <button
            type="button"
            class="drawer-tab-btn"
            role="tab"
            aria-selected="${activeDrawerTab === 'notes'}"
            data-action="switch-drawer-tab"
            data-song-id="${song.id}"
            data-drawer-tab="notes"
          >
            Anmerkungen${hasNote ? '<span class="drawer-tab-dot" aria-hidden="true"></span>' : ''}
          </button>
          <button
            type="button"
            class="drawer-tab-btn"
            role="tab"
            aria-selected="${activeDrawerTab === 'lyrics'}"
            data-action="switch-drawer-tab"
            data-song-id="${song.id}"
            data-drawer-tab="lyrics"
          >
            Liedtext${hasLyrics ? '<span class="drawer-tab-dot" aria-hidden="true"></span>' : ''}
          </button>
        </div>
        ${tabContent}
        ${activeBottomActions}
      </div>
    `;
  }

  const checkBtnMarkup = isArchived
    ? ''
    : `
        <button
          type="button"
          class="song-check-btn"
          data-action="toggle-song"
          data-song-id="${song.id}"
          aria-pressed="${isSelected}"
          aria-label="${escapeHtml(song.title)} ${isSelected ? 'abwählen' : 'für Tagesliste auswählen'}"
        >
          <span class="check-box" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
          </span>
        </button>
      `;

  return `
    <li class="song-card ${isArchived ? 'song-card--archived' : ''} ${isSelected ? 'is-selected' : ''} ${isExpanded ? 'is-expanded' : ''}" data-song-id="${song.id}">
      <div class="song-card-main">
        ${checkBtnMarkup}

        <button
          type="button"
          class="song-info-btn"
          data-action="toggle-note-panel"
          data-song-id="${song.id}"
          aria-expanded="${isExpanded}"
          aria-label="${isArchived ? `Optionen für archiviertes Lied ${escapeHtml(song.title)}` : `Anmerkungen und Liedtext zu ${escapeHtml(song.title)}`} ${isExpanded ? 'ausblenden' : 'anzeigen'}"
        >
          <span class="song-meta">
            <span class="song-title-line">
              <span class="song-nr">${padNr(song.nr)}</span>
              <span class="song-title">${escapeHtml(song.title)}</span>
              ${isArchived ? '<span class="song-archived-pill">Archiviert</span>' : ''}
            </span>
            <span class="song-artist">${escapeHtml(song.artist)}</span>
          </span>
        </button>

        <button
          type="button"
          class="song-note-btn ${hasAnyDetail ? 'has-note' : ''}"
          data-action="open-note"
          data-song-id="${song.id}"
          aria-label="Details und Status zu ${escapeHtml(song.title)} öffnen"
          title="${isArchived ? 'Reaktivieren, löschen oder Anmerkung bearbeiten' : (hasNote ? 'Anmerkung bearbeiten / Archivieren' : 'Anmerkung hinzufügen / Archivieren')}"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
            <polyline points="14 2 14 8 20 8"></polyline>
            <line x1="16" y1="13" x2="8" y2="13"></line>
            <line x1="16" y1="17" x2="8" y2="17"></line>
          </svg>
          ${hasAnyDetail ? '<span class="note-dot" aria-hidden="true"></span>' : ''}
        </button>
      </div>

      ${drawerBodyMarkup}
    </li>
  `;
}

function renderRepertoire() {
  const session = getWorkingSession(state.activeDate);
  const selectedSet = new Set(session.songIds);
  const query = state.search.trim().toLowerCase();
  const hasFilter = Boolean(query) || state.filter !== 'all';

  els.searchClearBtn.hidden = !state.search;
  els.sortSelect.value = state.sort;
  if (els.sortOptionNr) {
    const maxNr = Math.max(1, getNextSongNumber() - 1);
    els.sortOptionNr.textContent = `Nr. 1–${maxNr}`;
  }

  const visibleSongs = repertoire.filter((s) => getSongStatus(s.id) !== 'gelöscht');
  const allActiveSongs = visibleSongs.filter((s) => getSongStatus(s.id) === 'aktiv');
  const allArchivedSongs = visibleSongs.filter((s) => getSongStatus(s.id) === 'inaktiv');

  const notedCount = visibleSongs.filter((s) => getEffectiveNote(s.id).trim().length > 0).length;
  const lyricsCount = visibleSongs.filter((s) => getLyrics(s.id).trim().length > 0).length;
  els.countAll.textContent = String(visibleSongs.length);
  els.countSelected.textContent = String(selectedSet.size);
  els.countNoted.textContent = String(notedCount);
  els.countLyrics.textContent = String(lyricsCount);

  els.filterChips.forEach((chip) => {
    chip.setAttribute('aria-pressed', String(chip.dataset.filter === state.filter));
  });

  const matchesFilterAndQuery = (song) => {
    const note = getEffectiveNote(song.id).trim();
    const lyrics = getLyrics(song.id).trim();
    if (state.filter === 'selected' && !selectedSet.has(song.id)) return false;
    if (state.filter === 'noted' && !note) return false;
    if (state.filter === 'lyrics' && !lyrics) return false;
    if (query) {
      const haystack = `${song.nr} ${song.title} ${song.artist} ${note} ${lyrics}`.toLowerCase();
      return haystack.includes(query);
    }
    return true;
  };

  const sortSongs = (list) => list.slice().sort((a, b) => {
    if (state.sort === 'title') return a.title.localeCompare(b.title, 'de');
    if (state.sort === 'artist') {
      const cmp = a.artist.localeCompare(b.artist, 'de');
      return cmp !== 0 ? cmp : a.title.localeCompare(b.title, 'de');
    }
    return a.nr - b.nr;
  });

  const activeSongs = sortSongs(allActiveSongs.filter(matchesFilterAndQuery));
  const archivedSongs = sortSongs(allArchivedSongs.filter(matchesFilterAndQuery));

  if (hasFilter && activeSongs.length === 0 && archivedSongs.length === 0) {
    els.repertoireGroups.hidden = true;
    els.repertoireEmpty.hidden = false;
    return;
  }

  els.repertoireGroups.hidden = false;
  els.repertoireEmpty.hidden = true;

  // Aktive Gruppe (auf- und zuklappbar)
  els.repertoireActiveSection.classList.toggle('is-open', state.activeGroupOpen);
  els.repertoireActiveToggle.setAttribute('aria-expanded', String(state.activeGroupOpen));
  els.repertoireActiveBody.hidden = !state.activeGroupOpen;
  els.repertoireActiveCount.textContent = hasFilter && activeSongs.length !== allActiveSongs.length
    ? `${activeSongs.length} / ${allActiveSongs.length}`
    : `${allActiveSongs.length} ${allActiveSongs.length === 1 ? 'Lied' : 'Lieder'}`;

  if (activeSongs.length === 0) {
    els.repertoireList.innerHTML = '';
    els.repertoireActiveEmpty.hidden = false;
    els.repertoireActiveEmpty.textContent = allActiveSongs.length === 0
      ? 'Alle Lieder sind archiviert oder entfernt.'
      : 'Keine passenden aktiven Lieder.';
  } else {
    els.repertoireActiveEmpty.hidden = true;
    els.repertoireList.innerHTML = activeSongs
      .map((song) => renderSongCardMarkup(song, { isArchived: false, selectedSet }))
      .join('');
  }

  // Archivierte Gruppe (auf- und zuklappbar)
  els.repertoireArchivedSection.classList.toggle('is-open', state.archivedGroupOpen);
  els.repertoireArchivedToggle.setAttribute('aria-expanded', String(state.archivedGroupOpen));
  els.repertoireArchivedBody.hidden = !state.archivedGroupOpen;
  els.repertoireArchivedCount.textContent = hasFilter && archivedSongs.length !== allArchivedSongs.length
    ? `${archivedSongs.length} / ${allArchivedSongs.length}`
    : `${allArchivedSongs.length} ${allArchivedSongs.length === 1 ? 'Lied' : 'Lieder'}`;

  if (archivedSongs.length === 0) {
    els.repertoireArchivedList.innerHTML = '';
    els.repertoireArchivedEmpty.hidden = false;
    els.repertoireArchivedEmpty.textContent = allArchivedSongs.length === 0
      ? 'Keine archivierten Lieder.'
      : 'Keine passenden archivierten Lieder.';
  } else {
    els.repertoireArchivedEmpty.hidden = true;
    els.repertoireArchivedList.innerHTML = archivedSongs
      .map((song) => renderSongCardMarkup(song, { isArchived: true, selectedSet }))
      .join('');
  }
}

function renderSetlist() {
  const session = getWorkingSession(state.activeDate);
  const saved = getSavedHistorySession(state.activeDate);
  const isSynced = isSessionSavedAndSynced(state.activeDate);
  const count = session.songIds.length;
  const typeLabel = session.type === 'konzert' ? 'Konzert' : 'Probe';

  els.setlistTypeBadge.textContent = typeLabel;
  els.setlistTypeBadge.classList.toggle('inverted', session.type === 'konzert');
  els.setlistCountLabel.textContent = `${count} ${count === 1 ? 'Lied' : 'Lieder'}`;
  els.setlistDateHeading.textContent = formatDateLong(state.activeDate);

  if (document.activeElement !== els.sessionTitleInput) {
    els.sessionTitleInput.value = session.label || '';
  }

  if (document.activeElement !== els.sessionDayNoteInput) {
    els.sessionDayNoteInput.value = session.dayNote || '';
  }

  els.copySetlistBtn.disabled = count === 0;
  els.downloadTxtBtn.disabled = count === 0;

  if (count === 0) {
    els.setlistSaveStatus.hidden = true;
    els.saveHistoryBtn.disabled = true;
    els.saveHistoryBtn.className = 'btn btn-primary btn-full';
    els.saveHistoryBtnLabel.textContent = 'In Historie speichern';
    els.copySetlistBtn.className = 'btn btn-secondary';
  } else if (isSynced) {
    els.setlistSaveStatus.hidden = false;
    els.setlistSaveStatus.className = 'save-status-pill is-saved';
    els.setlistSaveStatus.textContent = 'In Historie gespeichert';
    els.saveHistoryBtn.disabled = true;
    els.saveHistoryBtn.className = 'btn btn-secondary btn-full';
    els.saveHistoryBtnLabel.textContent = 'In Historie gespeichert ✓';
    els.copySetlistBtn.className = 'btn btn-primary';
  } else if (saved) {
    els.setlistSaveStatus.hidden = false;
    els.setlistSaveStatus.className = 'save-status-pill';
    els.setlistSaveStatus.textContent = 'Ungespeicherte Änderungen';
    els.saveHistoryBtn.disabled = false;
    els.saveHistoryBtn.className = 'btn btn-primary btn-full';
    els.saveHistoryBtnLabel.textContent = 'Änderungen speichern';
    els.copySetlistBtn.className = 'btn btn-secondary';
  } else {
    els.setlistSaveStatus.hidden = false;
    els.setlistSaveStatus.className = 'save-status-pill';
    els.setlistSaveStatus.textContent = 'Noch nicht in Historie';
    els.saveHistoryBtn.disabled = false;
    els.saveHistoryBtn.className = 'btn btn-primary btn-full';
    els.saveHistoryBtnLabel.textContent = 'In Historie speichern';
    els.copySetlistBtn.className = 'btn btn-secondary';
  }

  if (count === 0) {
    els.setlistList.innerHTML = '';
    els.setlistEmpty.hidden = false;
    els.setlistFooter.hidden = true;
    return;
  }

  els.setlistEmpty.hidden = true;
  els.setlistFooter.hidden = false;

  // Tagesliste kompakt (allgemeine Repertoire-Notizen bleiben ausgeblendet; nur tagesbezogene Anmerkungen)
  els.setlistList.innerHTML = session.songIds.map((id, index) => {
    const song = songById.get(id);
    if (!song) return '';
    const isFirst = index === 0;
    const isLast = index === count - 1;
    const daySongNote = session.songNotes && session.songNotes[id] ? session.songNotes[id].trim() : '';
    const hasDayNote = daySongNote.length > 0;
    return `
      <li class="setlist-item">
        <div class="setlist-item-main">
          <span class="setlist-pos">${padNr(index + 1)}</span>
          <div class="setlist-info">
            <div class="setlist-title">${escapeHtml(song.title)}</div>
            <div class="setlist-artist">${escapeHtml(song.artist)}</div>
          </div>
          <div class="setlist-controls">
            <button
              type="button"
              class="icon-btn ${hasDayNote ? 'has-note' : ''}"
              data-action="edit-day-song-note"
              data-song-id="${song.id}"
              aria-label="Tages-Anmerkung zu ${escapeHtml(song.title)} ${hasDayNote ? 'bearbeiten' : 'hinzufügen'}"
              title="${hasDayNote ? 'Tages-Anmerkung bearbeiten' : 'Tages-Anmerkung hinzufügen'}"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 20h9"></path>
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
              </svg>
              ${hasDayNote ? '<span class="icon-btn-dot" aria-hidden="true"></span>' : ''}
            </button>
            <button
              type="button"
              class="icon-btn"
              data-action="move-up"
              data-index="${index}"
              ${isFirst ? 'disabled' : ''}
              aria-label="${escapeHtml(song.title)} nach oben verschieben"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="18 15 12 9 6 15"></polyline>
              </svg>
            </button>
            <button
              type="button"
              class="icon-btn"
              data-action="move-down"
              data-index="${index}"
              ${isLast ? 'disabled' : ''}
              aria-label="${escapeHtml(song.title)} nach unten verschieben"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
            </button>
            <button
              type="button"
              class="icon-btn"
              data-action="remove-from-setlist"
              data-song-id="${song.id}"
              aria-label="${escapeHtml(song.title)} aus Tagesliste entfernen"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>
        </div>
        ${hasDayNote ? `<button type="button" class="setlist-day-note" data-action="edit-day-song-note" data-song-id="${song.id}"><span class="setlist-day-note-prefix">Notiz</span><span class="setlist-day-note-body">${escapeHtml(daySongNote)}</span></button>` : ''}
      </li>
    `;
  }).join('');

  els.togglePreviewBtn.textContent = state.showPreview
    ? 'Export-Vorschau ausblenden'
    : 'Export-Vorschau anzeigen';
  els.exportPreview.hidden = !state.showPreview;
  if (state.showPreview) {
    els.exportPreview.textContent = buildStructuredListText(session);
  }
}

function formatMonthYearHeading(yearMonth) {
  const [y, m] = yearMonth.split('-').map(Number);
  if (!y || !m) return yearMonth;
  return new Intl.DateTimeFormat('de-DE', {
    month: 'long',
    year: 'numeric'
  }).format(new Date(y, m - 1, 1));
}

function renderHistoryStats(allSaved) {
  const today = getTodayISO();

  els.statsSection.classList.toggle('is-open', state.statsOpen);
  els.statsToggleBtn.setAttribute('aria-expanded', String(state.statsOpen));
  els.statsSectionBody.hidden = !state.statsOpen;

  els.statsFilterChips.forEach((chip) => {
    chip.setAttribute('aria-pressed', String(chip.dataset.statsFilter === state.statsFilter));
  });
  els.statsSortSelect.value = state.statsSort;

  // Statistik wertet immer ALLE vergangenen Einträge (inkl. heute) über alle Jahre/Monate hinweg aus
  const pastSessions = allSaved.filter((s) => s.date <= today);
  const matchingSessions = pastSessions.filter((s) => {
    if (state.statsFilter === 'all') return true;
    return (s.type || 'probe') === state.statsFilter;
  });

  const dayCount = matchingSessions.length;
  els.statsMetaLabel.textContent = `Gesamt · ${dayCount} ${dayCount === 1 ? 'Tag' : 'Tage'} ausgewertet`;

  if (dayCount === 0) {
    els.statsList.innerHTML = '';
    els.statsToggleAllBtn.hidden = true;
    els.statsEmpty.hidden = false;
    if (state.statsFilter === 'probe') {
      els.statsEmpty.textContent = 'Noch keine vergangenen Proben in der Historie gespeichert.';
    } else if (state.statsFilter === 'konzert') {
      els.statsEmpty.textContent = 'Noch keine vergangenen Konzerte in der Historie gespeichert.';
    } else {
      els.statsEmpty.textContent = 'Noch keine vergangenen Einträge in der Historie gespeichert.';
    }
    return;
  }

  els.statsEmpty.hidden = true;

  const counts = new Map();
  const lastSung = new Map();

  matchingSessions.forEach((session) => {
    session.songIds.forEach((id) => {
      counts.set(id, (counts.get(id) || 0) + 1);
      const prev = lastSung.get(id);
      if (!prev || session.date > prev) {
        lastSung.set(id, session.date);
      }
    });
  });

  const rows = repertoire
    .filter((song) => getSongStatus(song.id) !== 'gelöscht')
    .map((song) => ({
      song,
      count: counts.get(song.id) || 0,
      lastDate: lastSung.get(song.id) || null
    }));

  rows.sort((a, b) => {
    if (state.statsSort === 'asc') {
      if (a.count !== b.count) return a.count - b.count;
      if (a.lastDate !== b.lastDate) {
        if (!a.lastDate) return -1;
        if (!b.lastDate) return 1;
        return a.lastDate.localeCompare(b.lastDate);
      }
      return a.song.nr - b.song.nr;
    }
    if (b.count !== a.count) return b.count - a.count;
    if (b.lastDate !== a.lastDate) {
      return (b.lastDate || '').localeCompare(a.lastDate || '');
    }
    return a.song.nr - b.song.nr;
  });

  const maxCount = Math.max(1, ...rows.map((r) => r.count));
  const sungRows = rows.filter((r) => r.count > 0);
  const hasUnsung = sungRows.length < rows.length;

  let visibleRows = rows;
  if (state.statsSort === 'desc' && !state.statsShowAll) {
    visibleRows = sungRows;
  }

  if (state.statsSort === 'desc' && hasUnsung) {
    els.statsToggleAllBtn.hidden = false;
    els.statsToggleAllBtn.textContent = state.statsShowAll
      ? `Nur gesungene Lieder anzeigen (${sungRows.length})`
      : `Alle ${rows.length} Lieder anzeigen (inkl. 0×)`;
  } else {
    els.statsToggleAllBtn.hidden = true;
  }

  els.statsList.innerHTML = visibleRows.map(({ song, count, lastDate }) => {
    const pct = count > 0 ? Math.max(6, Math.round((count / maxCount) * 100)) : 0;
    const subText = lastDate
      ? `${escapeHtml(song.artist)} · Zuletzt ${formatDateNumeric(lastDate)}`
      : `${escapeHtml(song.artist)} · Noch nie gesungen`;

    return `
      <li class="stats-row ${count === 0 ? 'is-zero' : ''}">
        <div class="stats-row-top">
          <div class="stats-song-info">
            <div class="stats-song-title">${escapeHtml(song.title)}</div>
            <div class="stats-song-sub">${subText}</div>
          </div>
          <span class="stats-count">${count}×</span>
        </div>
        <div class="stats-bar-track" aria-hidden="true">
          <div class="stats-bar-fill" style="width: ${pct}%"></div>
        </div>
      </li>
    `;
  }).join('');
}

function renderHistoryCardMarkup(session) {
  const isOpen = state.openHistoryDates.has(session.date);
  const typeLabel = session.type === 'konzert' ? 'Konzert' : 'Probe';
  const songNotesMap = session.songNotes && typeof session.songNotes === 'object' ? session.songNotes : {};
  let songNoteCount = 0;

  const songsMarkup = session.songIds.map((id) => {
    const song = songById.get(id);
    if (!song) return '';
    const songDayNote = typeof songNotesMap[id] === 'string' ? songNotesMap[id].trim() : '';
    const hasSongDayNote = songDayNote.length > 0;
    if (hasSongDayNote) songNoteCount++;
    return `
      <li>
        <div class="history-song-row">
          <span class="history-song-label"><strong>${escapeHtml(song.title)}</strong> – ${escapeHtml(song.artist)}</span>
          <button
            type="button"
            class="history-song-edit-btn ${hasSongDayNote ? 'has-note' : ''}"
            data-action="edit-history-song-note"
            data-date="${session.date}"
            data-song-id="${song.id}"
            aria-label="Tages-Anmerkung zu ${escapeHtml(song.title)} am ${formatDateNumeric(session.date)} ${hasSongDayNote ? 'bearbeiten' : 'hinzufügen'}"
            title="${hasSongDayNote ? 'Tages-Anmerkung bearbeiten' : 'Tages-Anmerkung hinzufügen'}"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 20h9"></path>
              <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
            </svg>
          </button>
        </div>
        ${hasSongDayNote ? `<div class="history-song-note"><span class="history-song-note-label">Notiz</span><span class="history-song-note-text">${escapeHtml(songDayNote)}</span></div>` : ''}
      </li>
    `;
  }).join('');

  const dayNoteText = typeof session.dayNote === 'string' ? session.dayNote.trim() : '';
  const totalNotesCount = songNoteCount + (dayNoteText ? 1 : 0);
  const dayNoteMarkup = dayNoteText
    ? `<div class="history-day-note"><span class="history-day-note-label">Tages-Anmerkung</span>${escapeHtml(dayNoteText)}</div>`
    : '';

  return `
    <article class="history-card ${isOpen ? 'is-open' : ''}">
      <button
        type="button"
        class="history-card-head"
        data-action="toggle-history"
        data-date="${session.date}"
        aria-expanded="${isOpen}"
      >
        <div>
          <div class="history-date">${escapeHtml(formatDateLong(session.date))}</div>
          <div class="history-sub">
            <span class="badge ${session.type === 'konzert' ? 'inverted' : ''}">${typeLabel}</span>
            <span>${session.songIds.length} ${session.songIds.length === 1 ? 'Lied' : 'Lieder'}</span>
            ${totalNotesCount > 0 ? `<span>· ${totalNotesCount} ${totalNotesCount === 1 ? 'Notiz' : 'Notizen'}</span>` : ''}
            ${session.label ? `<span>· ${escapeHtml(session.label)}</span>` : ''}
          </div>
        </div>
        <svg class="history-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9"></polyline>
        </svg>
      </button>
      <div class="history-card-body">
        ${dayNoteMarkup}
        <ol class="history-songs">${songsMarkup}</ol>
        <div class="history-actions">
          <button type="button" class="btn btn-ghost" data-action="copy-history" data-date="${session.date}">Kopieren</button>
          <button type="button" class="btn btn-ghost" data-action="load-history" data-date="${session.date}">Bearbeiten</button>
          <button type="button" class="btn btn-ghost" data-action="delete-history" data-date="${session.date}">Löschen</button>
        </div>
      </div>
    </article>
  `;
}

function renderHistory() {
  const allSaved = Object.values(state.history)
    .filter((s) => s && Array.isArray(s.songIds) && s.songIds.length > 0)
    .sort((a, b) => b.date.localeCompare(a.date));

  const totalPlays = allSaved.reduce((sum, s) => sum + s.songIds.length, 0);
  els.statDays.textContent = String(allSaved.length);
  els.statPlays.textContent = String(totalPlays);

  // Jahre-Dropdown dynamisch aus allen gespeicherten Tagen + aktuellem Jahr füllen
  const currentYear = getTodayISO().slice(0, 4);
  const availableYears = Array.from(new Set([currentYear, ...allSaved.map((s) => s.date.slice(0, 4))]))
    .filter((y) => /^\d{4}$/.test(y))
    .sort((a, b) => b.localeCompare(a));

  if (state.historyYear !== 'all' && !availableYears.includes(state.historyYear)) {
    state.historyYear = 'all';
  }

  els.historyYearFilter.innerHTML = [
    '<option value="all">Alle Jahre</option>',
    ...availableYears.map((y) => `<option value="${y}">${y}</option>`)
  ].join('');
  els.historyYearFilter.value = state.historyYear;
  els.historyMonthFilter.value = state.historyMonth;
  els.historySortSelect.value = state.historySort;

  const hasActiveFilter = state.historyFilter !== 'all'
    || state.historyYear !== 'all'
    || state.historyMonth !== 'all';
  els.historyResetFiltersBtn.hidden = !hasActiveFilter;

  els.historyFilterChips.forEach((chip) => {
    chip.setAttribute('aria-pressed', String(chip.dataset.historyFilter === state.historyFilter));
  });

  const filtered = allSaved.filter((s) => {
    if (state.historyFilter !== 'all' && (s.type || 'probe') !== state.historyFilter) return false;
    if (state.historyYear !== 'all' && s.date.slice(0, 4) !== state.historyYear) return false;
    if (state.historyMonth !== 'all' && s.date.slice(5, 7) !== state.historyMonth) return false;
    return true;
  });

  filtered.sort((a, b) => {
    if (state.historySort === 'asc') return a.date.localeCompare(b.date);
    if (state.historySort === 'songs-desc') {
      const diff = b.songIds.length - a.songIds.length;
      return diff !== 0 ? diff : b.date.localeCompare(a.date);
    }
    return b.date.localeCompare(a.date);
  });

  if (filtered.length === 0) {
    els.historyList.innerHTML = '';
    els.historyEmpty.hidden = false;
    if (allSaved.length === 0) {
      els.historyEmptyTitle.textContent = 'Noch keine Historie';
      els.historyEmptyDesc.textContent = 'Speichere eine fertige Setlist unter „Tagesliste“, um sie hier dauerhaft in der Historie festzuhalten.';
      els.historyEmptyResetBtn.hidden = true;
    } else {
      els.historyEmptyTitle.textContent = 'Keine Treffer im Zeitraum';
      els.historyEmptyDesc.textContent = 'Für den gewählten Filter (Jahr, Monat oder Anlass) wurden keine gespeicherten Tage gefunden.';
      els.historyEmptyResetBtn.hidden = false;
    }
  } else {
    els.historyEmpty.hidden = true;

    if (state.historySort === 'songs-desc') {
      els.historyList.innerHTML = filtered.map(renderHistoryCardMarkup).join('');
    } else {
      // Chronologisch nach Monat gruppieren für bessere Übersicht
      const monthCounts = new Map();
      filtered.forEach((s) => {
        const key = s.date.slice(0, 7);
        monthCounts.set(key, (monthCounts.get(key) || 0) + 1);
      });

      let lastMonthKey = null;
      const chunks = [];
      filtered.forEach((session) => {
        const monthKey = session.date.slice(0, 7);
        if (monthKey !== lastMonthKey) {
          lastMonthKey = monthKey;
          const cnt = monthCounts.get(monthKey) || 0;
          chunks.push(`
            <div class="history-month-heading">
              <span>${escapeHtml(formatMonthYearHeading(monthKey))}</span>
              <span class="history-month-count">${cnt} ${cnt === 1 ? 'Tag' : 'Tage'}</span>
            </div>
          `);
        }
        chunks.push(renderHistoryCardMarkup(session));
      });
      els.historyList.innerHTML = chunks.join('');
    }
  }

  // Statistik immer über die gesamte Historie auswerten (unabhängig vom Jahr/Monat-Filter)
  renderHistoryStats(allSaved);
  renderSyncCard();
}

/* ---------- GitHub Sync UI & Operations ---------- */
function formatSyncTimestamp(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = getTodayISO();
  const datePart = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const timeStr = new Intl.DateTimeFormat('de-DE', {
    hour: '2-digit',
    minute: '2-digit'
  }).format(d);
  if (datePart === today) return `Heute ${timeStr}`;
  return `${formatDateNumeric(datePart)} ${timeStr}`;
}

function renderSyncCard() {
  const cfg = state.syncConfig;
  const hasToken = Boolean(cfg.token);

  els.syncSection.classList.toggle('is-open', state.syncOpen);
  els.syncToggleBtn.setAttribute('aria-expanded', String(state.syncOpen));
  els.syncSectionBody.hidden = !state.syncOpen;

  if (state.syncBusy) {
    els.syncStatusSub.textContent = 'Synchronisiere mit GitHub…';
  } else if (hasToken) {
    if (cfg.pendingSync) {
      els.syncStatusSub.textContent = 'Ausstehend · Lokale Änderungen noch nicht gepusht';
    } else if (cfg.lastSyncAt) {
      els.syncStatusSub.textContent = `Verbunden · Synchron (${formatSyncTimestamp(cfg.lastSyncAt)})`;
    } else {
      els.syncStatusSub.textContent = `Verbunden · ${cfg.owner}/${cfg.repo}`;
    }
  } else {
    els.syncStatusSub.textContent = 'Lesemodus · Token für Auto-Sync einrichten';
  }

  if (state.syncFeedback && state.syncFeedback.text) {
    els.syncMessage.hidden = false;
    els.syncMessage.textContent = state.syncFeedback.text;
    els.syncMessage.classList.toggle('is-error', Boolean(state.syncFeedback.isError));
  } else {
    els.syncMessage.hidden = true;
  }

  els.syncPullBtn.disabled = state.syncBusy;
  els.syncPushBtn.disabled = !hasToken || state.syncBusy;
  els.syncSaveTokenBtn.disabled = state.syncBusy;
  els.syncClearTokenBtn.disabled = state.syncBusy;
  els.syncClearTokenBtn.hidden = !hasToken;

  els.syncTokenInput.placeholder = hasToken
    ? 'Token gespeichert (neu eingeben zum Ändern)'
    : 'github_pat_…';
}

let gitHubPushChain = Promise.resolve();

function enqueueGitHubPush(taskFn) {
  const next = gitHubPushChain.then(taskFn, taskFn);
  gitHubPushChain = next.catch(() => {});
  return next;
}

function updatePendingFlags({ history, repertoire: rep } = {}) {
  if (typeof history === 'boolean') {
    state.syncConfig.pendingHistorySync = history;
  }
  if (typeof rep === 'boolean') {
    state.syncConfig.pendingRepertoireSync = rep;
  }
  state.syncConfig.pendingSync = Boolean(
    state.syncConfig.pendingHistorySync || state.syncConfig.pendingRepertoireSync
  );
  saveSyncConfig(state.syncConfig);
}

async function syncPullFromGitHub({ silent = false } = {}) {
  if (!silent) {
    state.syncBusy = true;
    state.syncFeedback = null;
    renderSyncCard();
  }

  const [res, repRes] = await Promise.all([
    fetchRemoteHistory(state.syncConfig),
    fetchRemoteRepertoire(state.syncConfig)
  ]);

  if (!silent) {
    state.syncBusy = false;
  }

  if (repRes && repRes.ok && Array.isArray(repRes.repertoire) && repRes.repertoire.length > 0) {
    const remoteIds = new Set(repRes.repertoire.map((s) => s && s.id).filter(Boolean));
    const localExtraSongs = state.syncConfig.pendingRepertoireSync || repRes.source !== 'github-api'
      ? state.customSongs.filter((s) => s && s.id && !remoteIds.has(s.id))
      : [];

    rebuildRepertoireFromBase(repRes.repertoire, localExtraSongs);

    // Bereits zentral angekommene eigene Lieder und Status-Overrides bereinigen
    if (!state.syncConfig.pendingRepertoireSync && repRes.source === 'github-api') {
      state.songStatuses = {};
      state.customSongs = [];
      persistStorage(STORAGE_KEYS.songStatuses, state.songStatuses);
      persistStorage(STORAGE_KEYS.customSongs, state.customSongs);
    } else if (state.customSongs.length !== localExtraSongs.length) {
      state.customSongs = localExtraSongs;
      persistStorage(STORAGE_KEYS.customSongs, state.customSongs);
    }
  }

  if (res.ok) {
    const remoteMap = sanitizeHistoryMap(res.history);
    const hasRemoteData = Object.keys(remoteMap).length > 0 || Boolean(res.updatedAt);

    if (hasRemoteData) {
      if (state.syncConfig.pendingHistorySync) {
        state.history = { ...remoteMap, ...state.history };
      } else {
        state.history = remoteMap;
      }
      persistStorage(STORAGE_KEYS.history, state.history);
    }

    if (res.updatedAt && !state.syncConfig.pendingSync) {
      state.syncConfig.lastSyncAt = res.updatedAt;
      saveSyncConfig(state.syncConfig);
    }

    if (!silent) {
      const dayCount = Object.keys(state.history).length;
      const visibleSongCount = repertoire.filter((s) => getSongStatus(s.id) !== 'gelöscht').length;
      const archivedCount = repertoire.filter((s) => getSongStatus(s.id) === 'inaktiv').length;
      const summary = archivedCount > 0
        ? `${dayCount} ${dayCount === 1 ? 'Tag' : 'Tage'} · ${visibleSongCount} Lieder (${archivedCount} archiviert)`
        : `${dayCount} ${dayCount === 1 ? 'Tag' : 'Tage'} · ${visibleSongCount} Lieder`;
      state.syncFeedback = {
        text: `Aktueller Stand geladen (${summary}).`,
        isError: false
      };
      showToast('Historie & Repertoire von GitHub abgerufen.');
    }
    renderAll();
    return { ok: true, remoteMap };
  }

  if (!silent) {
    state.syncFeedback = {
      text: res.error || (repRes && repRes.error) || 'Abrufen von GitHub fehlgeschlagen.',
      isError: true
    };
    renderSyncCard();
    showToast(res.error || 'Abrufen fehlgeschlagen.');
  }
  return { ok: false, error: res.error };
}

function syncPushToGitHub(commitMessage = 'Update Metal Chor history', { silent = false } = {}) {
  if (!state.syncConfig.token) return Promise.resolve({ ok: false });

  return enqueueGitHubPush(async () => {
    if (!state.syncConfig.token) return { ok: false };

    state.syncBusy = true;
    renderSyncCard();

    const res = await pushRemoteHistory(state.syncConfig, state.history, commitMessage);
    state.syncBusy = false;

    if (res.ok) {
      state.syncConfig.lastSyncAt = res.updatedAt;
      updatePendingFlags({ history: false });
      state.syncFeedback = {
        text: `Historie erfolgreich in ${state.syncConfig.owner}/${state.syncConfig.repo} gespeichert.`,
        isError: false
      };
      renderSyncCard();
      if (!silent) {
        showToast('Historie mit GitHub synchronisiert.');
      }
      return { ok: true };
    }

    updatePendingFlags({ history: true });
    state.syncFeedback = {
      text: res.error || 'GitHub-Sync fehlgeschlagen (lokal gespeichert).',
      isError: true
    };
    renderSyncCard();
    if (!silent) {
      showToast(res.error || 'Offline – lokal gespeichert.');
    }
    return { ok: false, error: res.error };
  });
}

function syncPushRepertoireToGitHub(commitMessage = 'Update Metal Chor repertoire', { silent = false, successToast = 'Repertoire mit GitHub synchronisiert.' } = {}) {
  if (!state.syncConfig.token) return Promise.resolve({ ok: false });

  return enqueueGitHubPush(async () => {
    if (!state.syncConfig.token) return { ok: false };

    state.syncBusy = true;
    renderSyncCard();

    const payload = buildEffectiveRepertoirePayload();
    const pushedStatuses = {};
    const pushedIds = new Set();
    payload.forEach((song) => {
      pushedStatuses[song.id] = song.status;
      pushedIds.add(song.id);
    });

    const res = await pushRemoteRepertoire(state.syncConfig, payload, commitMessage);
    state.syncBusy = false;

    if (res.ok) {
      repertoire.forEach((song) => {
        if (pushedStatuses[song.id]) {
          song.status = pushedStatuses[song.id];
        }
      });
      // Lokale Overrides und lokale Neuanlagen nur für die tatsächlich gepushten Lieder bereinigen (Race-Condition-sicher)
      Object.entries(pushedStatuses).forEach(([id, st]) => {
        if (state.songStatuses[id] === st) {
          delete state.songStatuses[id];
        }
      });
      state.customSongs = state.customSongs.filter((s) => s && s.id && !pushedIds.has(s.id));
      persistStorage(STORAGE_KEYS.songStatuses, state.songStatuses);
      persistStorage(STORAGE_KEYS.customSongs, state.customSongs);

      state.syncConfig.lastSyncAt = res.updatedAt;
      updatePendingFlags({
        repertoire: Object.keys(state.songStatuses).length > 0 || state.customSongs.length > 0
      });
      state.syncFeedback = {
        text: `Repertoire erfolgreich in ${state.syncConfig.owner}/${state.syncConfig.repo} gespeichert.`,
        isError: false
      };
      renderSyncCard();
      if (!silent) {
        showToast(successToast);
      }
      return { ok: true };
    }

    updatePendingFlags({ repertoire: true });
    state.syncFeedback = {
      text: res.error || 'Repertoire-Sync fehlgeschlagen (lokal gespeichert).',
      isError: true
    };
    renderSyncCard();
    if (!silent) {
      showToast(res.error || 'Offline – Repertoire lokal gespeichert.');
    }
    return { ok: false, error: res.error };
  });
}

function syncPushNotesToGitHub(commitMessage = 'Update Metal Chor notes') {
  if (!state.syncConfig.token) return Promise.resolve({ ok: false });

  return enqueueGitHubPush(async () => {
    if (!state.syncConfig.token) return { ok: false };
    const payload = buildNotesJsonPayload();
    const res = await pushRemoteNotes(state.syncConfig, payload, commitMessage);
    if (res.ok) {
      payload.songs.forEach((entry) => {
        staticNotesById.set(entry.id, entry.note);
      });
    }
    return res;
  });
}

async function syncPushAllToGitHub(commitPrefix = 'Manual sync Metal Chor') {
  if (!state.syncConfig.token) return { ok: false };

  const historyRes = await syncPushToGitHub(`${commitPrefix} history`, { silent: true });
  if (!historyRes.ok) {
    showToast(historyRes.error || 'Offline – lokal gespeichert.');
    return historyRes;
  }

  const repRes = await syncPushRepertoireToGitHub(`${commitPrefix} repertoire`, { silent: true });
  if (!repRes.ok) {
    showToast(repRes.error || 'Historie synchronisiert, Repertoire-Sync fehlgeschlagen.');
    return repRes;
  }

  state.syncFeedback = {
    text: `Historie & Repertoire erfolgreich in ${state.syncConfig.owner}/${state.syncConfig.repo} gespeichert.`,
    isError: false
  };
  renderSyncCard();
  showToast('Historie & Repertoire mit GitHub synchronisiert.');
  return { ok: true };
}

async function handleSaveGitHubToken() {
  const tokenValue = els.syncTokenInput.value.trim();
  if (!tokenValue) {
    state.syncFeedback = {
      text: 'Bitte einen GitHub Personal Access Token eingeben.',
      isError: true
    };
    renderSyncCard();
    els.syncTokenInput.focus();
    return;
  }

  const candidate = { ...state.syncConfig, token: tokenValue };
  state.syncBusy = true;
  state.syncFeedback = { text: 'Prüfe Verbindung zu GitHub…', isError: false };
  renderSyncCard();

  const check = await testGitHubConnection(candidate);
  if (!check.ok) {
    state.syncBusy = false;
    state.syncFeedback = { text: check.error, isError: true };
    renderSyncCard();
    showToast(check.error);
    return;
  }

  // Token ist gültig -> lokal sichern und Eingabefeld leeren
  state.syncConfig.token = tokenValue;
  saveSyncConfig(state.syncConfig);
  els.syncTokenInput.value = '';

  // Erst zentralen Stand (Historie & Repertoire) holen und mit lokalen Daten zusammenführen
  const localHistoryBefore = sanitizeHistoryMap(state.history);
  const localStatusesBefore = { ...state.songStatuses };
  const localCustomSongsBefore = state.customSongs.slice();
  const [pullHistoryRes, pullRepRes] = await Promise.all([
    fetchRemoteHistory(state.syncConfig),
    fetchRemoteRepertoire(state.syncConfig)
  ]);

  const remoteHistoryMap = pullHistoryRes.ok ? sanitizeHistoryMap(pullHistoryRes.history) : {};
  const mergedHistory = { ...remoteHistoryMap, ...localHistoryBefore };
  const mergedHistoryKeys = Object.keys(mergedHistory);
  const remoteHistoryKeys = Object.keys(remoteHistoryMap);
  const hasLocalHistoryAdditions = mergedHistoryKeys.some((k) => !remoteHistoryMap[k])
    || JSON.stringify(mergedHistory) !== JSON.stringify(remoteHistoryMap);

  state.history = mergedHistory;
  persistStorage(STORAGE_KEYS.history, state.history);

  let hasLocalRepertoireAdditions = false;
  if (pullRepRes && pullRepRes.ok && Array.isArray(pullRepRes.repertoire) && pullRepRes.repertoire.length > 0) {
    const remoteIds = new Set(pullRepRes.repertoire.map((s) => s && s.id).filter(Boolean));
    const newLocalSongs = localCustomSongsBefore.filter((s) => s && s.id && !remoteIds.has(s.id));
    if (newLocalSongs.length > 0) {
      hasLocalRepertoireAdditions = true;
    }

    rebuildRepertoireFromBase(pullRepRes.repertoire, newLocalSongs);

    repertoire.forEach((song) => {
      const localSt = VALID_SONG_STATUSES.has(localStatusesBefore[song.id]) ? localStatusesBefore[song.id] : null;
      if (localSt && localSt !== song.status) {
        hasLocalRepertoireAdditions = true;
      } else if (localSt && localSt === song.status) {
        delete state.songStatuses[song.id];
      }
    });
    state.customSongs = newLocalSongs;
    persistStorage(STORAGE_KEYS.songStatuses, state.songStatuses);
    persistStorage(STORAGE_KEYS.customSongs, state.customSongs);
  } else {
    hasLocalRepertoireAdditions = Object.keys(localStatusesBefore).length > 0 || localCustomSongsBefore.length > 0;
  }

  let historyFailedError = null;
  let repertoireFailedError = null;
  let latestUpdatedAt = pullHistoryRes.updatedAt || new Date().toISOString();

  if (mergedHistoryKeys.length > 0 && hasLocalHistoryAdditions) {
    const pushHistRes = await pushRemoteHistory(state.syncConfig, state.history, 'Sync local Metal Chor history');
    if (pushHistRes.ok) {
      latestUpdatedAt = pushHistRes.updatedAt;
      state.syncConfig.pendingHistorySync = false;
    } else {
      historyFailedError = pushHistRes.error;
      state.syncConfig.pendingHistorySync = true;
    }
  } else {
    state.syncConfig.pendingHistorySync = false;
  }

  if (hasLocalRepertoireAdditions) {
    const payload = buildEffectiveRepertoirePayload();
    const pushRepRes = await pushRemoteRepertoire(state.syncConfig, payload, 'Sync local Metal Chor repertoire');
    if (pushRepRes.ok) {
      latestUpdatedAt = pushRepRes.updatedAt;
      repertoire.forEach((song) => {
        song.status = getSongStatus(song.id);
      });
      state.songStatuses = {};
      state.customSongs = [];
      persistStorage(STORAGE_KEYS.songStatuses, state.songStatuses);
      persistStorage(STORAGE_KEYS.customSongs, state.customSongs);
      state.syncConfig.pendingRepertoireSync = false;
    } else {
      repertoireFailedError = pushRepRes.error;
      state.syncConfig.pendingRepertoireSync = true;
    }
  } else {
    state.syncConfig.pendingRepertoireSync = false;
  }

  state.syncBusy = false;
  state.syncConfig.lastSyncAt = latestUpdatedAt;
  updatePendingFlags();

  if (historyFailedError || repertoireFailedError) {
    const errText = historyFailedError || repertoireFailedError;
    state.syncFeedback = {
      text: `Verbunden mit ${check.repoFullName}, aber Upload fehlgeschlagen: ${errText}`,
      isError: true
    };
    renderAll();
    return;
  }

  if (hasLocalHistoryAdditions || hasLocalRepertoireAdditions) {
    state.syncFeedback = {
      text: `Verbunden mit ${check.repoFullName} – Historie & Repertoire synchronisiert.`,
      isError: false
    };
    renderAll();
    showToast('Mit GitHub verbunden & synchronisiert.');
    return;
  }

  state.syncFeedback = {
    text: `Verbunden mit ${check.repoFullName} (${remoteHistoryKeys.length} ${remoteHistoryKeys.length === 1 ? 'Tag' : 'Tage'} geladen). Auto-Sync für Historie & Repertoire ist aktiv.`,
    isError: false
  };
  renderAll();
  showToast('GitHub-Sync aktiviert.');
}

function handleClearGitHubToken() {
  if (!window.confirm('GitHub-Token von diesem Gerät entfernen? Deine lokalen Daten bleiben erhalten.')) return;
  state.syncConfig.token = '';
  updatePendingFlags({ history: false, repertoire: false });
  els.syncTokenInput.value = '';
  state.syncFeedback = {
    text: 'Token entfernt. Die App arbeitet auf diesem Gerät im Lesemodus.',
    isError: false
  };
  renderSyncCard();
  showToast('GitHub-Token entfernt.');
}

function renderAll() {
  renderHeaderAndNav();
  renderRepertoire();
  renderSetlist();
  renderHistory();
}

/* ---------- Note Sheet Modal (Repertoire) ---------- */
function openNoteSheet(songId) {
  const song = songById.get(songId);
  if (!song) return;

  state.editingSongId = songId;
  const custom = isCustomNote(songId);
  const staticNote = getStaticNote(songId);
  const effectiveNote = getEffectiveNote(songId);
  const isArchived = getSongStatus(songId) === 'inaktiv';

  els.sheetSongNr.textContent = `#${padNr(song.nr)}`;
  els.sheetStatusBadge.hidden = !isArchived;
  els.sheetSongTitle.textContent = song.title;
  els.sheetSongArtist.textContent = song.artist;
  els.sheetNoteTextarea.value = effectiveNote;

  els.sheetArchiveBtn.hidden = isArchived;
  els.sheetArchivedActions.hidden = !isArchived;

  if (custom) {
    els.sheetNoteBadge.textContent = 'Lokal angepasst';
    els.sheetNoteBadge.classList.add('inverted');
    els.sheetResetBtn.hidden = false;
  } else {
    els.sheetNoteBadge.textContent = staticNote ? 'Aus notes.json' : 'Noch leer';
    els.sheetNoteBadge.classList.remove('inverted');
    els.sheetResetBtn.hidden = true;
  }

  if (custom && staticNote) {
    els.sheetStaticRefText.textContent = staticNote;
    els.sheetStaticRef.hidden = false;
  } else {
    els.sheetStaticRef.hidden = true;
  }

  els.sheetBackdrop.classList.add('is-open');
  els.sheetBackdrop.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function closeNoteSheet() {
  state.editingSongId = null;
  els.sheetBackdrop.classList.remove('is-open');
  els.sheetBackdrop.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

function saveNoteFromSheet() {
  if (!state.editingSongId) return;
  const song = songById.get(state.editingSongId);
  if (!song) return;

  const nextValue = els.sheetNoteTextarea.value.trim();
  const staticNote = getStaticNote(song.id).trim();

  if (nextValue === staticNote) {
    delete state.customNotes[song.id];
  } else {
    state.customNotes[song.id] = nextValue;
  }

  persistStorage(STORAGE_KEYS.notes, state.customNotes);
  closeNoteSheet();
  renderAll();
  showToast('Anmerkung gespeichert.');
}

function resetNoteFromSheet() {
  if (!state.editingSongId) return;
  delete state.customNotes[state.editingSongId];
  persistStorage(STORAGE_KEYS.notes, state.customNotes);
  closeNoteSheet();
  renderAll();
  showToast('Auf Standard aus notes.json zurückgesetzt.');
}

/* ---------- Lyrics Reader & Editor Sheet (Repertoire) ---------- */
function renderLyricsSheet() {
  if (!state.lyricsSongId) return;
  const song = songById.get(state.lyricsSongId);
  if (!song) return;

  const text = getLyrics(song.id).trim();
  const isEdit = state.lyricsMode === 'edit';

  els.lyricsSongNr.textContent = `#${padNr(song.nr)}`;
  els.lyricsSongTitle.textContent = song.title;
  els.lyricsSongArtist.textContent = song.artist;

  els.lyricsReaderText.style.setProperty('--lyrics-font-size', `${state.lyricsFontSize}px`);
  els.lyricsZoomOutBtn.disabled = state.lyricsFontSize <= 13;
  els.lyricsZoomInBtn.disabled = state.lyricsFontSize >= 24;

  els.lyricsReaderToolbar.hidden = isEdit;
  els.lyricsReaderBody.hidden = isEdit;
  els.lyricsEditorBody.hidden = !isEdit;
  els.lyricsLocalHint.hidden = !isEdit;
  els.lyricsEditorActions.hidden = !isEdit;

  if (isEdit) {
    const custom = isCustomLyrics(song.id);
    const hasStatic = getStaticLyrics(song.id).trim().length > 0;
    els.lyricsTextarea.value = text;
    if (custom && hasStatic) {
      els.lyricsDeleteBtn.textContent = 'Standard';
      els.lyricsDeleteBtn.hidden = false;
    } else if (!hasStatic && text) {
      els.lyricsDeleteBtn.textContent = 'Löschen';
      els.lyricsDeleteBtn.hidden = false;
    } else {
      els.lyricsDeleteBtn.hidden = true;
    }
  } else {
    els.lyricsReaderText.textContent = text;
    els.lyricsReaderBody.scrollTop = 0;
  }
}

function openLyricsSheet(songId, mode = 'read') {
  const song = songById.get(songId);
  if (!song) return;

  const hasLyrics = getLyrics(songId).trim().length > 0;
  state.lyricsSongId = songId;
  state.lyricsMode = mode === 'read' && hasLyrics ? 'read' : 'edit';

  renderLyricsSheet();
  els.lyricsBackdrop.classList.add('is-open');
  els.lyricsBackdrop.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';

  if (state.lyricsMode === 'edit') {
    setTimeout(() => els.lyricsTextarea.focus(), 60);
  }
}

function closeLyricsSheet() {
  state.lyricsSongId = null;
  els.lyricsBackdrop.classList.remove('is-open');
  els.lyricsBackdrop.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

function saveLyricsFromSheet() {
  if (!state.lyricsSongId) return;
  const songId = state.lyricsSongId;
  const nextText = els.lyricsTextarea.value.replace(/\r\n/g, '\n').trim();
  const staticText = getStaticLyrics(songId).replace(/\r\n/g, '\n').trim();

  if (nextText === staticText) {
    delete state.lyrics[songId];
  } else {
    state.lyrics[songId] = nextText;
  }

  persistStorage(STORAGE_KEYS.lyrics, state.lyrics);
  state.expandedSongIds.add(songId);
  state.drawerTabs.set(songId, 'lyrics');

  if (nextText) {
    state.lyricsMode = 'read';
    renderLyricsSheet();
    renderAll();
    showToast('Liedtext lokal gespeichert.');
  } else {
    closeLyricsSheet();
    renderAll();
    showToast('Liedtext entfernt.');
  }
}

function deleteLyricsFromSheet() {
  if (!state.lyricsSongId) return;
  const song = songById.get(state.lyricsSongId);
  if (!song) return;

  const hasStatic = getStaticLyrics(song.id).trim().length > 0;
  if (hasStatic) {
    delete state.lyrics[song.id];
    persistStorage(STORAGE_KEYS.lyrics, state.lyrics);
    state.lyricsMode = 'read';
    renderLyricsSheet();
    renderAll();
    showToast('Auf Standard aus data/lyrics.json zurückgesetzt.');
    return;
  }

  if (!window.confirm(`Gespeicherten Liedtext für „${song.title}“ wirklich löschen?`)) return;

  delete state.lyrics[song.id];
  persistStorage(STORAGE_KEYS.lyrics, state.lyrics);
  closeLyricsSheet();
  renderAll();
  showToast('Liedtext gelöscht.');
}

function adjustLyricsFontSize(delta) {
  const next = Math.min(24, Math.max(13, state.lyricsFontSize + delta));
  if (next === state.lyricsFontSize) return;
  state.lyricsFontSize = next;
  persistPrefs();
  renderLyricsSheet();
}

/* ---------- Day Song Note Sheet (Tagesliste & Historie) ---------- */
function openDaySongNoteSheet(songId, targetDate = state.activeDate) {
  const song = songById.get(songId);
  if (!song || !targetDate) return;

  const isHistoryDirect = targetDate !== state.activeDate || state.activeTab === 'history';
  const session = isHistoryDirect
    ? (getSavedHistorySession(targetDate) || getWorkingSession(targetDate))
    : getWorkingSession(targetDate);
  const existing = session.songNotes && session.songNotes[songId] ? session.songNotes[songId] : '';

  state.dayNoteSongId = songId;
  state.dayNoteDate = targetDate;
  els.dayNoteDateLabel.textContent = `Tages-Anmerkung · ${formatDateNumeric(targetDate)}`;
  els.dayNoteSongTitle.textContent = song.title;
  els.dayNoteSongArtist.textContent = song.artist;
  els.dayNoteTextarea.value = existing;
  els.dayNoteClearBtn.hidden = !existing.trim();

  els.dayNoteBackdrop.classList.add('is-open');
  els.dayNoteBackdrop.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  setTimeout(() => els.dayNoteTextarea.focus(), 50);
}

function closeDaySongNoteSheet() {
  state.dayNoteSongId = null;
  state.dayNoteDate = null;
  els.dayNoteBackdrop.classList.remove('is-open');
  els.dayNoteBackdrop.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

function applyDaySongNote(targetDate, songId, nextValue) {
  let updatedHistory = false;
  const saved = getSavedHistorySession(targetDate);

  if (saved && saved.songIds.includes(songId)) {
    const nextNotes = { ...(saved.songNotes || {}) };
    if (nextValue) {
      nextNotes[songId] = nextValue;
    } else {
      delete nextNotes[songId];
    }
    state.history[targetDate] = {
      ...saved,
      songNotes: sanitizeSongNotes(nextNotes, new Set(saved.songIds)),
      savedAt: saved.savedAt || new Date().toISOString()
    };
    persistStorage(STORAGE_KEYS.history, state.history);
    updatedHistory = true;
  }

  if (Object.prototype.hasOwnProperty.call(state.drafts, targetDate) || !updatedHistory) {
    const current = getWorkingSession(targetDate);
    if (!current.songNotes) current.songNotes = {};
    if (nextValue) {
      current.songNotes[songId] = nextValue;
    } else {
      delete current.songNotes[songId];
    }
    current.songNotes = sanitizeSongNotes(current.songNotes, new Set(current.songIds));
    current.updatedAt = new Date().toISOString();

    const refreshedSaved = getSavedHistorySession(targetDate);
    if (refreshedSaved && sessionsEqual(refreshedSaved, current)) {
      delete state.drafts[targetDate];
    } else {
      state.drafts[targetDate] = current;
    }
    persistStorage(STORAGE_KEYS.drafts, state.drafts);
  }

  return updatedHistory;
}

function saveDaySongNoteFromSheet() {
  if (!state.dayNoteSongId) return;
  const songId = state.dayNoteSongId;
  const targetDate = state.dayNoteDate || state.activeDate;
  const nextValue = els.dayNoteTextarea.value.replace(/\r\n/g, '\n').trim();

  const updatedHistory = applyDaySongNote(targetDate, songId, nextValue);
  closeDaySongNoteSheet();
  renderAll();

  if (nextValue) {
    showToast(updatedHistory
      ? 'Tages-Anmerkung direkt in Historie gespeichert.'
      : 'Tages-Anmerkung gespeichert (noch „In Historie speichern“ drücken).');
  } else {
    showToast('Tages-Anmerkung entfernt.');
  }

  if (updatedHistory && state.syncConfig.token) {
    syncPushToGitHub(`Update song note ${targetDate}`);
  }
}

function clearDaySongNoteFromSheet() {
  if (!state.dayNoteSongId) return;
  const songId = state.dayNoteSongId;
  const targetDate = state.dayNoteDate || state.activeDate;

  const updatedHistory = applyDaySongNote(targetDate, songId, '');
  closeDaySongNoteSheet();
  renderAll();
  showToast('Tages-Anmerkung entfernt.');

  if (updatedHistory && state.syncConfig.token) {
    syncPushToGitHub(`Clear song note ${targetDate}`);
  }
}

/* ---------- Navigation & Session Actions ---------- */
function switchTab(tabName) {
  if (!els.panels[tabName]) return;
  state.activeTab = tabName;
  renderHeaderAndNav();
  if (tabName === 'setlist') renderSetlist();
  if (tabName === 'history') renderHistory();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function toggleSongSelection(songId) {
  let added = false;
  updateWorkingDraft((session) => {
    session.type = state.activeType;
    const idx = session.songIds.indexOf(songId);
    if (idx === -1) {
      session.songIds.push(songId);
      added = true;
    } else {
      session.songIds.splice(idx, 1);
      if (session.songNotes) {
        delete session.songNotes[songId];
      }
    }
  });
  renderAll();
  const song = songById.get(songId);
  if (song) {
    showToast(added ? `+ ${song.title}` : `− ${song.title}`);
  }
}

function switchDate(newDate) {
  if (!newDate || !/^\d{4}-\d{2}-\d{2}$/.test(newDate)) return;
  state.activeDate = newDate;
  const working = getWorkingSession(newDate);
  if (working.songIds.length > 0 || working.label || working.dayNote) {
    state.activeType = working.type;
  }
  renderAll();
}

function switchEventType(nextType) {
  if (nextType !== 'probe' && nextType !== 'konzert') return;
  state.activeType = nextType;
  persistPrefs();
  const working = getWorkingSession(state.activeDate);
  if (working.songIds.length > 0 || working.label || working.dayNote || getSavedHistorySession(state.activeDate)) {
    updateWorkingDraft((session) => {
      session.type = nextType;
    });
  }
  renderAll();
}

/* ---------- Event Listeners ---------- */
function bindEvents() {
  els.navTabs.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  els.headerSetlistBtn.addEventListener('click', () => switchTab('setlist'));
  els.gotoRepertoireBtn.addEventListener('click', () => switchTab('repertoire'));

  els.datePrevBtn.addEventListener('click', () => switchDate(shiftISODate(state.activeDate, -1)));
  els.dateNextBtn.addEventListener('click', () => switchDate(shiftISODate(state.activeDate, 1)));
  els.dateTodayBtn.addEventListener('click', () => switchDate(getTodayISO()));
  els.dateInput.addEventListener('change', (e) => switchDate(e.target.value));
  els.datePickerWrap.addEventListener('click', () => {
    if (typeof els.dateInput.showPicker === 'function') {
      try {
        els.dateInput.showPicker();
      } catch {
        // Native click handles mobile browsers without showPicker
      }
    }
  });

  els.typeProbeBtn.addEventListener('click', () => switchEventType('probe'));
  els.typeKonzertBtn.addEventListener('click', () => switchEventType('konzert'));

  els.searchInput.addEventListener('input', (e) => {
    state.search = e.target.value;
    renderRepertoire();
  });

  els.searchClearBtn.addEventListener('click', () => {
    state.search = '';
    els.searchInput.value = '';
    els.searchInput.focus();
    renderRepertoire();
  });

  els.filterChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      state.filter = chip.dataset.filter;
      renderRepertoire();
    });
  });

  els.sortSelect.addEventListener('change', (e) => {
    state.sort = e.target.value;
    persistPrefs();
    renderRepertoire();
  });

  els.resetFiltersBtn.addEventListener('click', () => {
    state.search = '';
    state.filter = 'all';
    els.searchInput.value = '';
    renderRepertoire();
  });

  els.repertoireActiveToggle.addEventListener('click', () => {
    state.activeGroupOpen = !state.activeGroupOpen;
    renderRepertoire();
  });

  els.repertoireArchivedToggle.addEventListener('click', () => {
    state.archivedGroupOpen = !state.archivedGroupOpen;
    renderRepertoire();
  });

  const handleRepertoireListClick = (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const { action, songId, drawerTab } = btn.dataset;
    if (action === 'toggle-song') {
      toggleSongSelection(songId);
    } else if (action === 'toggle-note-panel') {
      if (state.expandedSongIds.has(songId)) {
        state.expandedSongIds.delete(songId);
      } else {
        state.expandedSongIds.add(songId);
      }
      renderRepertoire();
    } else if (action === 'switch-drawer-tab') {
      state.drawerTabs.set(songId, drawerTab === 'lyrics' ? 'lyrics' : 'notes');
      renderRepertoire();
    } else if (action === 'open-note') {
      openNoteSheet(songId);
    } else if (action === 'open-lyrics-read') {
      openLyricsSheet(songId, 'read');
    } else if (action === 'open-lyrics-edit') {
      openLyricsSheet(songId, 'edit');
    } else if (action === 'archive-song') {
      updateSongStatus(songId, 'inaktiv');
    } else if (action === 'reactivate-song') {
      updateSongStatus(songId, 'aktiv');
    } else if (action === 'delete-song') {
      updateSongStatus(songId, 'gelöscht');
    }
  };

  els.repertoireList.addEventListener('click', handleRepertoireListClick);
  els.repertoireArchivedList.addEventListener('click', handleRepertoireListClick);

  els.sessionTitleInput.addEventListener('input', (e) => {
    const val = e.target.value;
    updateWorkingDraft((session) => {
      session.type = state.activeType;
      session.label = val;
    });
    renderSetlist();
  });

  els.sessionDayNoteInput.addEventListener('input', (e) => {
    const val = e.target.value;
    updateWorkingDraft((session) => {
      session.type = state.activeType;
      session.dayNote = val;
    });
    renderSetlist();
  });

  els.saveHistoryBtn.addEventListener('click', saveCurrentSetlistToHistory);

  els.copySetlistBtn.addEventListener('click', async () => {
    const session = getWorkingSession(state.activeDate);
    if (session.songIds.length === 0) return;
    const text = buildStructuredListText(session);
    const ok = await copyTextToClipboard(text);
    showToast(ok ? 'Tagesliste in Zwischenablage kopiert.' : 'Kopieren fehlgeschlagen.');
  });

  els.downloadTxtBtn.addEventListener('click', () => {
    const session = getWorkingSession(state.activeDate);
    if (session.songIds.length === 0) return;
    const text = buildStructuredListText(session);
    const filename = `metal-chor-${session.type}-${session.date}.txt`;
    downloadFile(filename, text, 'text/plain;charset=utf-8');
    showToast(`Exportiert: ${filename}`);
  });

  els.togglePreviewBtn.addEventListener('click', () => {
    state.showPreview = !state.showPreview;
    renderSetlist();
  });

  els.clearDayBtn.addEventListener('click', () => {
    const session = getWorkingSession(state.activeDate);
    if (session.songIds.length === 0) return;
    if (!window.confirm('Alle ausgewählten Lieder aus der aktuellen Tagesliste entfernen? (Bereits gespeicherte Einträge in der Historie bleiben erhalten.)')) return;
    updateWorkingDraft((s) => {
      s.songIds = [];
      s.songNotes = {};
    });
    renderAll();
    showToast('Tagesauswahl geleert.');
  });

  els.setlistList.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;

    if (action === 'edit-day-song-note') {
      openDaySongNoteSheet(btn.dataset.songId);
      return;
    }

    if (action === 'remove-from-setlist') {
      toggleSongSelection(btn.dataset.songId);
      return;
    }

    const idx = Number(btn.dataset.index);
    if (Number.isNaN(idx)) return;

    updateWorkingDraft((session) => {
      if (action === 'move-up' && idx > 0) {
        [session.songIds[idx - 1], session.songIds[idx]] = [session.songIds[idx], session.songIds[idx - 1]];
      } else if (action === 'move-down' && idx < session.songIds.length - 1) {
        [session.songIds[idx], session.songIds[idx + 1]] = [session.songIds[idx + 1], session.songIds[idx]];
      }
    });
    renderAll();
  });

  els.historyFilterChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      state.historyFilter = chip.dataset.historyFilter;
      renderHistory();
    });
  });

  els.historySortSelect.addEventListener('change', (e) => {
    state.historySort = e.target.value;
    renderHistory();
  });

  els.historyYearFilter.addEventListener('change', (e) => {
    state.historyYear = e.target.value || 'all';
    renderHistory();
  });

  els.historyMonthFilter.addEventListener('change', (e) => {
    state.historyMonth = e.target.value || 'all';
    renderHistory();
  });

  const resetHistoryFilters = () => {
    state.historyFilter = 'all';
    state.historyYear = 'all';
    state.historyMonth = 'all';
    renderHistory();
  };

  els.historyResetFiltersBtn.addEventListener('click', resetHistoryFilters);
  els.historyEmptyResetBtn.addEventListener('click', resetHistoryFilters);

  els.statsToggleBtn.addEventListener('click', () => {
    state.statsOpen = !state.statsOpen;
    renderHistory();
  });

  els.statsFilterChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      state.statsFilter = chip.dataset.statsFilter;
      renderHistory();
    });
  });

  els.statsSortSelect.addEventListener('change', (e) => {
    state.statsSort = e.target.value === 'asc' ? 'asc' : 'desc';
    renderHistory();
  });

  els.statsToggleAllBtn.addEventListener('click', () => {
    state.statsShowAll = !state.statsShowAll;
    renderHistory();
  });

  els.historyList.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const { action, date, songId } = btn.dataset;
    if (!date) return;

    if (action === 'edit-history-song-note' && songId) {
      openDaySongNoteSheet(songId, date);
    } else if (action === 'toggle-history') {
      if (state.openHistoryDates.has(date)) {
        state.openHistoryDates.delete(date);
      } else {
        state.openHistoryDates.add(date);
      }
      renderHistory();
    } else if (action === 'copy-history') {
      const session = getSavedHistorySession(date);
      if (!session) return;
      const text = buildStructuredListText(session);
      const ok = await copyTextToClipboard(text);
      showToast(ok ? `Liste vom ${formatDateNumeric(date)} kopiert.` : 'Kopieren fehlgeschlagen.');
    } else if (action === 'load-history') {
      delete state.drafts[date];
      persistStorage(STORAGE_KEYS.drafts, state.drafts);
      switchDate(date);
      switchTab('setlist');
      showToast(`${formatDateNumeric(date)} zum Bearbeiten geladen.`);
    } else if (action === 'delete-history') {
      if (!window.confirm(`Eintrag vom ${formatDateNumeric(date)} aus der Historie löschen?`)) return;
      delete state.history[date];
      state.openHistoryDates.delete(date);
      persistStorage(STORAGE_KEYS.history, state.history);
      renderAll();
      showToast('Eintrag aus Historie gelöscht.');
      if (state.syncConfig.token) {
        syncPushToGitHub(`Delete history ${date}`);
      }
    }
  });

  // GitHub Sync controls
  els.syncToggleBtn.addEventListener('click', () => {
    state.syncOpen = !state.syncOpen;
    renderSyncCard();
  });

  els.syncPullBtn.addEventListener('click', () => {
    syncPullFromGitHub({ silent: false });
  });

  els.syncPushBtn.addEventListener('click', () => {
    syncPushAllToGitHub('Manual sync Metal Chor');
  });

  els.syncSaveTokenBtn.addEventListener('click', handleSaveGitHubToken);
  els.syncClearTokenBtn.addEventListener('click', handleClearGitHubToken);
  els.syncTokenInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSaveGitHubToken();
    }
  });

  // Dedicated notes.json export (matches data/notes.json schema directly)
  els.exportNotesJsonBtn.addEventListener('click', () => {
    const payload = buildNotesJsonPayload();
    downloadFile('notes.json', JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
    showToast('notes.json exportiert (direkt für data/notes.json nutzbar).');
  });

  // Dedicated private lyrics.json export (for local sharing within the choir)
  els.exportLyricsJsonBtn.addEventListener('click', () => {
    const payload = buildLyricsJsonPayload();
    downloadFile('lyrics.json', JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
    showToast('lyrics.json exportiert (zum privaten Teilen & Importieren).');
  });

  // Full backup JSON export
  els.exportJsonBtn.addEventListener('click', () => {
    const payload = {
      app: 'Metal Chor Repertoire',
      schemaVersion: 5,
      exportedAt: new Date().toISOString(),
      repertoire: buildEffectiveRepertoirePayload(),
      songs: buildNotesJsonPayload().songs,
      songStatuses: buildEffectiveSongStatusesMap(),
      customNotes: state.customNotes,
      lyrics: state.lyrics,
      history: state.history
    };
    const filename = `metal-chor-backup-${getTodayISO()}.json`;
    downloadFile(filename, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
    showToast(`Backup exportiert: ${filename}`);
  });

  els.importJsonBtn.addEventListener('click', () => {
    els.importJsonInput.value = '';
    els.importJsonInput.click();
  });

  els.importJsonInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        let importedCount = 0;
        let importedRepertoireCount = 0;

        // Zuerst ggf. neue Lieder aus Backup/Repertoire-Export importieren, damit Notizen/Historie sie auflösen können
        const incomingRepertoire = Array.isArray(parsed.repertoire)
          ? parsed.repertoire
          : (Array.isArray(parsed) ? parsed : []);
        if (incomingRepertoire.length > 0) {
          incomingRepertoire.forEach((entry) => {
            const normalized = normalizeSongEntry(entry, getNextSongNumber());
            if (!normalized) return;
            if (!songById.has(normalized.id)) {
              if (repertoire.some((existing) => existing.nr === normalized.nr)) {
                normalized.nr = getNextSongNumber();
              }
              repertoire.push(normalized);
              songById.set(normalized.id, normalized);
              state.customSongs.push({ ...normalized });
              importedCount++;
              importedRepertoireCount++;
            } else if (VALID_SONG_STATUSES.has(entry.status) && getSongStatus(normalized.id) !== entry.status) {
              state.songStatuses[normalized.id] = entry.status;
              importedCount++;
              importedRepertoireCount++;
            }
          });
          if (importedRepertoireCount > 0) {
            repertoire.sort((a, b) => a.nr - b.nr);
            persistStorage(STORAGE_KEYS.customSongs, state.customSongs);
            persistStorage(STORAGE_KEYS.songStatuses, state.songStatuses);
          }
        }

        if (parsed.customNotes && typeof parsed.customNotes === 'object') {
          Object.entries(parsed.customNotes).forEach(([id, note]) => {
            if (songById.has(id) && typeof note === 'string') {
              state.customNotes[id] = note;
              importedCount++;
            }
          });
          persistStorage(STORAGE_KEYS.notes, state.customNotes);
        } else if (Array.isArray(parsed.songs) || Array.isArray(parsed.repertoireNotes)) {
          const list = Array.isArray(parsed.songs) ? parsed.songs : parsed.repertoireNotes;
          let touchedNotes = false;
          list.forEach((entry) => {
            if (entry && songById.has(entry.id) && typeof entry.note === 'string') {
              const staticNote = getStaticNote(entry.id).trim();
              const incoming = entry.note.trim();
              if (incoming === staticNote) {
                delete state.customNotes[entry.id];
              } else {
                state.customNotes[entry.id] = incoming;
              }
              touchedNotes = true;
              importedCount++;
            }
          });
          if (touchedNotes) {
            persistStorage(STORAGE_KEYS.notes, state.customNotes);
          }
        }

        if (parsed.lyrics && typeof parsed.lyrics === 'object' && !Array.isArray(parsed.lyrics)) {
          let touchedLyrics = false;
          Object.entries(parsed.lyrics).forEach(([id, text]) => {
            if (songById.has(id) && typeof text === 'string') {
              const trimmed = text.replace(/\r\n/g, '\n').trim();
              if (trimmed) {
                state.lyrics[id] = trimmed;
                touchedLyrics = true;
                importedCount++;
              }
            }
          });
          if (touchedLyrics) {
            persistStorage(STORAGE_KEYS.lyrics, state.lyrics);
          }
        } else if (Array.isArray(parsed.songs)) {
          let touchedLyrics = false;
          parsed.songs.forEach((entry) => {
            if (entry && songById.has(entry.id) && typeof entry.lyrics === 'string') {
              const trimmed = entry.lyrics.replace(/\r\n/g, '\n').trim();
              if (trimmed) {
                state.lyrics[entry.id] = trimmed;
                touchedLyrics = true;
                importedCount++;
              }
            }
          });
          if (touchedLyrics) {
            persistStorage(STORAGE_KEYS.lyrics, state.lyrics);
          }
        }

        if (parsed.songStatuses && typeof parsed.songStatuses === 'object' && !Array.isArray(parsed.songStatuses)) {
          let touchedStatuses = false;
          Object.entries(parsed.songStatuses).forEach(([id, st]) => {
            if (songById.has(id) && VALID_SONG_STATUSES.has(st)) {
              state.songStatuses[id] = st;
              importedCount++;
              importedRepertoireCount++;
              touchedStatuses = true;
            }
          });
          if (touchedStatuses) {
            persistStorage(STORAGE_KEYS.songStatuses, state.songStatuses);
          }
        }

        const importedHistory = parsed.history || parsed.sessions;
        let importedHistoryCount = 0;
        if (importedHistory && typeof importedHistory === 'object') {
          Object.entries(importedHistory).forEach(([dateKey, sess]) => {
            if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey) && sess && Array.isArray(sess.songIds)) {
              const validIds = sess.songIds.filter((id) => songById.has(id));
              if (validIds.length > 0) {
                state.history[dateKey] = {
                  date: dateKey,
                  type: sess.type === 'konzert' ? 'konzert' : 'probe',
                  label: typeof sess.label === 'string' ? sess.label : '',
                  dayNote: typeof sess.dayNote === 'string' ? sess.dayNote.replace(/\r\n/g, '\n').trim() : '',
                  songIds: validIds,
                  songNotes: sanitizeSongNotes(sess.songNotes, new Set(validIds)),
                  savedAt: sess.savedAt || sess.updatedAt || new Date().toISOString()
                };
                importedCount++;
                importedHistoryCount++;
              }
            }
          });
          persistStorage(STORAGE_KEYS.history, state.history);
        }

        renderAll();
        showToast(importedCount > 0 ? 'JSON-Daten erfolgreich eingelesen.' : 'Keine neuen Daten gefunden.');

        if (importedHistoryCount > 0 && state.syncConfig.token) {
          syncPushToGitHub('Import Metal Chor history');
        }
        if (importedRepertoireCount > 0 && state.syncConfig.token) {
          syncPushRepertoireToGitHub('Import Metal Chor repertoire', { silent: true });
        }
      } catch {
        showToast('Ungültige JSON-Datei.');
      }
    };
    reader.readAsText(file, 'utf-8');
  });

  // Add Song Sheet controls
  els.addSongBtn.addEventListener('click', openAddSongSheet);
  els.addSongCloseBtn.addEventListener('click', closeAddSongSheet);
  els.addSongCancelBtn.addEventListener('click', closeAddSongSheet);
  els.addSongForm.addEventListener('submit', handleAddSongSubmit);
  els.addSongTitleInput.addEventListener('input', () => {
    els.addSongTitleInput.classList.remove('is-invalid');
    els.addSongTitleError.hidden = true;
    els.addSongFormError.hidden = true;
  });
  els.addSongArtistInput.addEventListener('input', () => {
    els.addSongArtistInput.classList.remove('is-invalid');
    els.addSongArtistError.hidden = true;
    els.addSongFormError.hidden = true;
  });
  els.addSongBackdrop.addEventListener('click', (e) => {
    if (e.target === els.addSongBackdrop) closeAddSongSheet();
  });

  els.sheetCloseBtn.addEventListener('click', closeNoteSheet);
  els.sheetSaveBtn.addEventListener('click', saveNoteFromSheet);
  els.sheetResetBtn.addEventListener('click', resetNoteFromSheet);
  els.sheetArchiveBtn.addEventListener('click', () => {
    if (state.editingSongId) updateSongStatus(state.editingSongId, 'inaktiv');
  });
  els.sheetReactivateBtn.addEventListener('click', () => {
    if (state.editingSongId) updateSongStatus(state.editingSongId, 'aktiv');
  });
  els.sheetDeleteBtn.addEventListener('click', () => {
    if (state.editingSongId) updateSongStatus(state.editingSongId, 'gelöscht');
  });
  els.sheetBackdrop.addEventListener('click', (e) => {
    if (e.target === els.sheetBackdrop) closeNoteSheet();
  });

  els.lyricsCloseBtn.addEventListener('click', closeLyricsSheet);
  els.lyricsZoomOutBtn.addEventListener('click', () => adjustLyricsFontSize(-2));
  els.lyricsZoomInBtn.addEventListener('click', () => adjustLyricsFontSize(2));
  els.lyricsSwitchEditBtn.addEventListener('click', () => {
    state.lyricsMode = 'edit';
    renderLyricsSheet();
    setTimeout(() => els.lyricsTextarea.focus(), 40);
  });
  els.lyricsSaveBtn.addEventListener('click', saveLyricsFromSheet);
  els.lyricsDeleteBtn.addEventListener('click', deleteLyricsFromSheet);
  els.lyricsBackdrop.addEventListener('click', (e) => {
    if (e.target === els.lyricsBackdrop) closeLyricsSheet();
  });

  els.dayNoteCloseBtn.addEventListener('click', closeDaySongNoteSheet);
  els.dayNoteSaveBtn.addEventListener('click', saveDaySongNoteFromSheet);
  els.dayNoteClearBtn.addEventListener('click', clearDaySongNoteFromSheet);
  els.dayNoteBackdrop.addEventListener('click', (e) => {
    if (e.target === els.dayNoteBackdrop) closeDaySongNoteSheet();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (els.addSongBackdrop.classList.contains('is-open')) {
        closeAddSongSheet();
      } else if (els.dayNoteBackdrop.classList.contains('is-open')) {
        closeDaySongNoteSheet();
      } else if (els.lyricsBackdrop.classList.contains('is-open')) {
        closeLyricsSheet();
      } else if (els.sheetBackdrop.classList.contains('is-open')) {
        closeNoteSheet();
      }
    }
  });
}

/* ---------- Bootstrap Data Loading ---------- */
function parseNotesPayload(notesData) {
  const map = new Map();
  if (!notesData) return map;

  if (Array.isArray(notesData.songs)) {
    notesData.songs.forEach((entry) => {
      if (entry && entry.id && typeof entry.note === 'string') {
        map.set(entry.id, entry.note);
      }
    });
  } else if (typeof notesData === 'object') {
    Object.entries(notesData).forEach(([id, note]) => {
      if (typeof note === 'string') {
        map.set(id, note);
      }
    });
  }
  return map;
}

function parseLyricsPayload(lyricsData) {
  const map = new Map();
  if (!lyricsData) return map;

  if (Array.isArray(lyricsData.songs)) {
    lyricsData.songs.forEach((entry) => {
      if (entry && entry.id && typeof entry.lyrics === 'string') {
        map.set(entry.id, entry.lyrics);
      }
    });
  } else if (typeof lyricsData === 'object') {
    Object.entries(lyricsData).forEach(([id, text]) => {
      if (typeof text === 'string') {
        map.set(id, text);
      }
    });
  }
  return map;
}

async function init() {
  bindEvents();

  try {
    const [repRes, notesRes, lyricsRes] = await Promise.all([
      fetch('./data/repertoire.json', { cache: 'no-cache' }),
      fetch('./data/notes.json', { cache: 'no-cache' }),
      fetch('./data/lyrics.json', { cache: 'no-cache' })
    ]);

    if (!repRes.ok) {
      throw new Error(`Repertoire konnte nicht geladen werden (HTTP ${repRes.status})`);
    }

    const repData = await repRes.json();
    const notesData = notesRes.ok ? await notesRes.json() : null;
    const lyricsData = lyricsRes.ok ? await lyricsRes.json() : null;

    rebuildRepertoireFromBase(repData, state.customSongs);
    staticNotesById = parseNotesPayload(notesData);
    staticLyricsById = parseLyricsPayload(lyricsData);

    const initialToday = getWorkingSession(state.activeDate);
    if (initialToday.songIds.length > 0 || initialToday.label) {
      state.activeType = initialToday.type;
    }

    renderAll();

    // Zentrale Historie & Repertoire aus GitHub im Hintergrund abrufen
    syncPullFromGitHub({ silent: true });
  } catch (err) {
    console.error('Initialisierung fehlgeschlagen:', err);
    els.repertoireList.innerHTML = `
      <li class="empty-state">
        <h2 class="empty-title">Daten konnten nicht geladen werden</h2>
        <p class="empty-desc">
          Bitte öffne die App über GitHub Pages oder einen lokalen Webserver, damit <code>data/repertoire.json</code>, <code>data/notes.json</code> und <code>data/lyrics.json</code> geladen werden können.
        </p>
      </li>
    `;
  }
}

init();
