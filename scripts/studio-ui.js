export const $ = id => document.getElementById(id);
export const node = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};

export function button(text, action, cls = 'compact', label = '') {
  const b = node('button', cls, text);
  b.type = 'button';
  if (label) {
    b.title = label;
    b.setAttribute('aria-label', label);
  }
  b.onclick = action;
  return b;
}

export function safe(value) {
  if (!value || /^\/\//.test(value) || /[\x00-\x1f\\]/.test(value)) return '';
  try {
    const url = new URL(value, location.href);
    if (['https:', 'http:'].includes(url.protocol)) return url.href;
  } catch {}
  return '';
}

export function art(url, name) {
  const box = node('span', 'art', (name?.trim()?.[0] || '·').toUpperCase());
  box.setAttribute('aria-hidden', 'true');
  if (safe(url)) {
    const img = new Image();
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = safe(url);
    img.onerror = () => img.remove();
    box.append(img);
  }
  return box;
}

export function entry(title, note, image, active, handler) {
  const item = button('', handler, 'entry-button');
  const text = node('span', 'entry-text');
  text.append(node('b', '', title), node('small', '', note));
  if (active) item.setAttribute('aria-current', 'true');
  item.append(art(image, title), text);
  return item;
}

export function download(name, data) {
  const a = node('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = 'joho-' + name + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

// Keep the CMS token out of all persistent drafts and downloads.
export function draftStore(name) {
  const key = 'joho.studio.v2.' + name;
  return {
    read() {
      try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
    },
    write(data) {
      try {
        if (data) localStorage.setItem(key, JSON.stringify(data));
        else localStorage.removeItem(key);
        return true;
      } catch { return false; }
    }
  };
}

const glyphs = {
  home:'M3 10 12 3l9 7v10H3z M9 20v-7h6v7',
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  atlas:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15',
  books:'M4 4h4v16H4z M11 4v16 M14 5l4-1 3 15-4 1z',
  photo:'M3 4h18v16H3z M3 15l5-5 5 5 3-3 5 5 M15 8h.5',
  icons:'M9 2c0 5-2 8-7 8 5 0 7 3 7 8 0-5 2-8 7-8-5 0-7-3-7-8Z M18 13v8 M14 17h8',
  page:'M5 3h9l5 5v13H5z M14 3v6h5 M9 13h6 M9 17h4',
  record:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0 M6 12a6 6 0 0 1 6-6',
  music:'M9 17V6l11-3v12 M9 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M20 15a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  code:'M8 6l-6 6 6 6 M16 6l6 6-6 6 M14 4l-4 16',
  nodes:'M7 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0 M22 9a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0 M13 19a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0 M7 6l10 2 M6 9l4 7 M17 11l-5 6',
  camera:'M3 7h5l2-3h4l2 3h5v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0'
};

export function decorate() {
  for (const link of document.querySelectorAll('#studio-nav a')) {
    link.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyphs[link.dataset.icon]}"/></svg>`);
  }
}
