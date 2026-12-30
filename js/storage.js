export const STORAGE_KEYS = {
  history: 'metalChor_history_v1',
  drafts: 'metalChor_drafts_v1',
  notes: 'metalChor_customNotes_v1',
  lyrics: 'metalChor_lyrics_v1',
  songStatuses: 'metalChor_songStatuses_v1',
  customSongs: 'metalChor_customSongs_v1',
  prefs: 'metalChor_prefs_v1',
  githubSync: 'metalChor_githubSync_v1'
};

export function toISODate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayISO() {
  return toISODate(new Date());
}

export function parseISODate(iso) {
  const parts = String(iso || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return new Date();
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

export function shiftISODate(iso, deltaDays) {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + deltaDays);
  return toISODate(d);
}

export function formatDateNumeric(iso) {
  const d = parseISODate(iso);
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).format(d);
}

export function formatDateShort(iso) {
  const today = getTodayISO();
  if (iso === today) {
    return `Heute · ${formatDateNumeric(iso)}`;
  }
  const d = parseISODate(iso);
  const weekday = new Intl.DateTimeFormat('de-DE', { weekday: 'short' })
    .format(d)
    .replace(/\.$/, '');
  return `${weekday}, ${formatDateNumeric(iso)}`;
}

export function formatDateLong(iso) {
  const d = parseISODate(iso);
  return new Intl.DateTimeFormat('de-DE', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  }).format(d);
}

export function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export async function copyTextToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
