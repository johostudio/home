import { $, node, button, download, draftStore } from './studio-ui.js';

const collection = 'floating-icons';
const destinations = { home: 'homepage', about: 'about', ihsoh: 'music · ihsoh', book: 'sticker book' };
const fields = ['title', 'caption', 'size', 'rotation', 'alt', 'x', 'y', 'spawnBias'];
const storage = draftStore(collection);
const selectionKey = 'joho.studio.selection.' + collection;
const temporaryFiles = new Map();
let temporaryDrafts;

// Files live separately from the JSON drafts so a handful of big images can't
// exhaust localStorage, and reconnecting to the CMS doesn't lose an import.
async function fileStore(mode, key, file) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('joho-sticker-files', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('files', mode === 'get' ? 'readonly' : 'readwrite');
      const files = tx.objectStore('files');
      const request = mode === 'put' ? files.put(file, key) : files[mode](key);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

function uniqueSlug(name, exists) {
  const stem = name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').slice(0, 85).replace(/^-+|-+$/g, '') || 'sticker';
  let slug = stem, index = 1;
  while (exists(slug)) slug = stem + '-' + (++index);
  return slug;
}

function imageName(source) {
  const last = source.split(/[?#]/)[0].split('/').pop();
  let name = last;
  try { name = decodeURIComponent(last); } catch {}
  return name.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[-_]+/g, ' ').trim().slice(0, 120) || 'new sticker';
}

export function mountStickers(root, { token, connect, status }) {
  const catalog = window.JOHO_STICKERS;
  root.append($('sticker-workspace').content.cloneNode(true));
  const ui = root.firstElementChild;
  const field = name => $('se-' + name);
  const search = field('search'), filter = field('filter'), grid = field('grid'), files = field('files');
  const detail = ui.querySelector('.se-detail'), preview = field('image'), state = field('state');
  const base = new Map(), drafts = new Map(), assets = new Map(), cards = new Map();
  let selected, busy = true, disposed = false, persisted = !temporaryDrafts, replacing = false;
  const get = slug => drafts.get(slug) || base.get(slug);
  const items = () => {
    const added = [...drafts.values()].filter(row => !base.has(row.slug));
    return added.concat([...base.keys()].map(get));
  };
  const name = row => row.data.title?.trim() || row.slug || 'sticker';
  const source = row => row.fileKey ? assets.get(row.fileKey)?.url : catalog.imageURL(row.data.image);
  const group = () => selected.importId ? [...drafts.values()].filter(row => row.importId === selected.importId) : [];
  const pageList = () => [...field('pages').querySelectorAll(':checked')].map(box => box.value);

  // Import old single-page editor drafts, which used IDs as keys.
  for (const row of Object.values(temporaryDrafts || storage.read() || {})) {
    if (!row?.data) continue;
    if (!row.slug) row.slug = uniqueSlug(name(row), slug => drafts.has(slug));
    drafts.set(row.slug, row);
  }
  function persist() {
    const snapshot = Object.fromEntries(drafts);
    persisted = storage.write(drafts.size ? snapshot : null);
    // Connecting remounts the editor. Keep edits across that remount even
    // when localStorage is blocked or has run out of space.
    temporaryDrafts = persisted ? null : snapshot;
    if (!persisted) status('storage full · export your changes before leaving this tab', 'error');
  }
  function lock(value, message = '') {
    busy = ui.inert = $('new-button').disabled = value;
    if (message) state.textContent = message;
  }
  function setBase(rows) {
    base.clear();
    catalog.merge(rows).forEach((row, index) => base.set(row.slug, { published: true, sortOrder: index, ...row }));
  }
  function dropFile(key) {
    if (!key) return;
    const asset = assets.get(key);
    if (asset) URL.revokeObjectURL(asset.url);
    assets.delete(key);
    temporaryFiles.delete(key);
    fileStore('delete', key).catch(() => {});
  }
  async function attach(row, file) {
    const key = crypto.randomUUID();
    temporaryFiles.set(key, file);
    try {
      await fileStore('put', key, file);
      temporaryFiles.delete(key);
    } catch { /* Keep the file in memory across a CMS reconnect. */ }
    if (disposed) { dropFile(key); return; }
    dropFile(row.fileKey);
    row.fileKey = key;
    row.data.image = '';
    assets.set(key, { file, url: URL.createObjectURL(file) });
  }

  function match(row) {
    const query = search.value.toLowerCase().trim();
    if (query && ![row.slug, row.data.title, row.data.caption, row.data.alt].join(' ').toLowerCase().includes(query)) return false;
    if (filter.value === 'local') return drafts.has(row.slug);
    if (filter.value === 'hidden') return !!row.data.hidden;
    return filter.value === 'all' || (!row.data.hidden && catalog.pages(row.data).includes(filter.value));
  }
  function updateCard(row) {
    const card = cards.get(row.slug);
    if (!card) return;
    const img = card.querySelector('img'), src = source(row);
    if (src && img.getAttribute('src') !== src) { img.hidden = false; img.src = src; }
    if (!src) img.hidden = true;
    img.style.rotate = (Number(row.data.rotation) || 0) + 'deg';
    card.querySelector('span').textContent = name(row);
    const placement = row.data.hidden ? 'archived' : catalog.pages(row.data).map(key => destinations[key]).join(', ');
    card.title = name(row) + ' · ' + placement;
    card.setAttribute('aria-label', card.title);
    card.classList.toggle('edited', drafts.has(row.slug));
    card.classList.toggle('archived', !!row.data.hidden);
    if (row.slug === selected.slug) card.setAttribute('aria-current', 'true');
    else card.removeAttribute('aria-current');
  }
  function drawGrid() {
    const scrollTop = grid.scrollTop;
    const rows = items().filter(match);
    cards.clear();
    grid.replaceChildren();
    for (const row of rows) {
      const card = button('', () => select(row.slug, true, true), 'se-tile');
      const img = new Image();
      img.alt = '';
      img.loading = 'lazy';
      img.onerror = () => { img.hidden = true; };
      card.append(img, node('span'));
      cards.set(row.slug, card);
      grid.append(card);
      updateCard(row);
    }
    field('count').textContent = rows.length + (rows.length === 1 ? ' sticker' : ' stickers') +
      (drafts.size ? ' · ' + drafts.size + ' edited' : '');
    if (!rows.length) grid.append(node('p', 'empty full', 'no stickers match this filter.'));
    grid.scrollTop = scrollTop;
  }
  function refresh() {
    const { data, slug, fileKey } = selected;
    const src = source(selected), edited = drafts.has(slug);
    const size = Number(data.size) || 128, rotation = Number(data.rotation) || 0;
    field('heading').textContent = name(selected);
    field('placeholder').textContent = fileKey && !src ? 'reselect this file before publishing' : 'image unavailable';
    field('placeholder').hidden = !!src;
    if (!src) preview.hidden = true;
    else if (preview.getAttribute('src') !== src) {
      preview.hidden = false;
      preview.src = src;
    } else field('placeholder').hidden = !preview.hidden;
    preview.alt = data.alt || name(selected);
    preview.style.rotate = rotation + 'deg';
    preview.style.width = preview.style.height = (size * 0.55) + 'px';
    field('size-value').value = size + ' px';
    field('rotation-value').value = rotation + '°';
    field('caption-preview').textContent = data.caption || '';
    field('revert').hidden = !edited;
    field('archive').hidden = !base.has(slug);
    field('archive').textContent = data.hidden ? 'restore' : 'archive';
    field('all').disabled = pageList().length === Object.keys(destinations).length;
    field('apply').hidden = group().length < 2;
    field('apply').textContent = 'use these pages for all ' + group().length + ' imports';
    field('batch').hidden = drafts.size < 2;
    field('batch').textContent = 'publish all ' + drafts.size;
    field('publish').disabled = !edited && selected.published;
    field('publish').textContent = data.hidden ? 'publish to hide' : 'publish';
    const isTemporary = !persisted || temporaryFiles.has(fileKey);
    state.textContent = edited ? (isTemporary ? 'unsaved · keep this tab open' : 'saved on this device')
      : data.hidden ? 'archived' : !selected.published ? 'CMS draft' : 'live';
    if (edited && data.hidden) state.textContent += ' · will be archived';
    if (edited && !data.hidden && !pageList().length) state.textContent = 'select a page or archive this sticker';
    updateCard(selected);
  }
  function toggleURL(open) {
    field('url-field').hidden = !open;
    field('url-toggle').setAttribute('aria-expanded', String(open));
    if (open) field('url').focus();
  }
  function fixedPosition(enabled) {
    field('fixed').checked = enabled;
    field('x').disabled = field('y').disabled = !enabled;
    field('spawnBias').disabled = enabled;
  }
  function select(slug, scroll = false, fromTile = false) {
    const row = get(slug);
    selected = { ...row, data: { ...row.data } };
    try { sessionStorage.setItem(selectionKey, slug); } catch {}
    for (const key of fields) field(key).value = row.data[key] ?? (key === 'size' ? 128 : key === 'rotation' ? 0 : '');
    field('url').value = row.data.image || '';
    field('order').value = row.sortOrder ?? 0;
    fixedPosition(row.data.fixed === true);
    for (const box of field('pages').querySelectorAll('input')) box.checked = catalog.pages(row.data).includes(box.value);
    detail.hidden = false;
    field('more').open = false;
    toggleURL(false);
    if (fromTile) {
      for (const card of cards.values()) card.removeAttribute('aria-current');
    } else drawGrid();
    refresh();
    if (scroll && matchMedia('(max-width: 730px)').matches) detail.scrollIntoView({ block: 'start' });
  }
  function change() {
    const isNew = !drafts.has(selected.slug);
    drafts.set(selected.slug, selected);
    persist();
    if (isNew || cards.has(selected.slug) !== match(selected)) drawGrid();
    refresh();
  }
  function assign() {
    const pages = pageList();
    selected.data.pages = pages;
    selected.data.page = pages[0] || '';
    change();
  }
  for (const [key, title] of Object.entries(destinations)) {
    filter.add(new Option(title, key));
    const label = node('label', 'checkbox'), box = node('input');
    box.type = 'checkbox';
    box.value = key;
    box.onchange = assign;
    label.append(box, title);
    field('pages').append(label);
  }
  field('all').onclick = () => {
    for (const box of field('pages').querySelectorAll('input')) box.checked = true;
    assign();
  };
  field('apply').onclick = () => {
    const pages = pageList();
    if (!pages.length) return status('choose at least one page first.', 'error');
    for (const row of group()) {
      row.data.pages = [...pages];
      row.data.page = pages[0];
    }
    persist();
    drawGrid();
    status('page choices copied to ' + group().length + ' stickers', 'success');
  };
  for (const key of fields) {
    const input = field(key);
    input.oninput = () => {
      if (input.type === 'number' && input.value === '') delete selected.data[key];
      else selected.data[key] = ['range', 'number'].includes(input.type) ? Number(input.value) : input.value;
      change();
    };
  }
  field('order').oninput = () => { selected.sortOrder = Number(field('order').value); change(); };
  field('fixed').onchange = () => {
    selected.data.fixed = field('fixed').checked;
    fixedPosition(selected.data.fixed);
    change();
  };
  field('archive').onclick = () => { selected.data.hidden = !selected.data.hidden; change(); };
  field('revert').onclick = () => {
    if (!confirm('Discard local changes to “' + name(selected) + '”?')) return;
    dropFile(selected.fileKey);
    drafts.delete(selected.slug);
    persist();
    select(base.has(selected.slug) ? selected.slug : items()[0].slug);
  };
  preview.onerror = () => {
    if (disposed) return;
    preview.hidden = true;
    field('placeholder').hidden = false;
  };
  field('url-toggle').onclick = () => toggleURL(field('url-field').hidden);
  field('url').onchange = () => {
    const url = catalog.imageURL(field('url').value);
    if (!url) {
      field('url').value = selected.data.image || '';
      return status('enter a valid image URL or a path on this site.', 'error');
    }
    dropFile(selected.fileKey);
    delete selected.fileKey;
    selected.data.image = url;
    change();
  };
  search.oninput = filter.onchange = drawGrid;
  async function add(images, replace = false) {
    if (busy || !images.length) return;
    const invalid = images.filter(file => typeof file !== 'string' &&
      (!files.accept.split(',').includes(file.type) || file.size > 15 * 1024 ** 2));
    if (invalid.length) return status('choose PNG, WebP, JPG, GIF or AVIF images up to 15 MB each.', 'error');
    const importId = crypto.randomUUID(), added = [];
    const activePage = Object.hasOwn(destinations, filter.value) ? filter.value : 'book';
    const pages = [...new Set([activePage, 'book'])];
    let order = Math.max(0, ...items().map(row => Number(row.sortOrder) || 0));
    lock(true, 'preparing images…');
    try {
      for (const image of images) {
        const title = imageName(typeof image === 'string' ? image : image.name);
        const row = replace ? selected : {
          slug: uniqueSlug(title, get), importId, sortOrder: ++order, published: true,
          data: { title, pages, page: pages[0], size: 128, rotation: 0, caption: '', alt: '' }
        };
        if (typeof image === 'string') row.data.image = image;
        else await attach(row, image);
        if (disposed) return;
        drafts.set(row.slug, row);
        added.push(row.slug);
        persist();
      }
      search.value = '';
      filter.value = 'all';
      select(added[0], true);
      const card = cards.get(added[0]);
      if (card) grid.scrollTop += card.getBoundingClientRect().top - grid.getBoundingClientRect().top - 8;
      if (!replace) status(added.length === 1 ? 'sticker added · choose where to show it' : added.length + ' stickers added · choose pages for the group', 'success');
    } catch (error) {
      if (!disposed) status(error.message, 'error');
    } finally { if (!disposed) lock(false); }
  }
  function choose(replace) {
    replacing = replace;
    files.multiple = !replace;
    files.click();
  }
  field('choose').onclick = () => choose(false);
  $('new-button').hidden = false;
  $('new-button').textContent = '+ add stickers';
  $('new-button').onclick = field('choose').onclick;
  field('replace').onclick = () => choose(true);
  files.onchange = () => { add([...files.files], replacing); files.value = ''; };
  field('link').onclick = () => {
    const form = field('from-url');
    form.hidden = !form.hidden;
    field('link').setAttribute('aria-expanded', String(!form.hidden));
    if (!form.hidden) field('new-url').focus();
  };
  field('from-url').onsubmit = event => {
    event.preventDefault();
    const url = catalog.imageURL(field('new-url').value);
    if (!url) return status('please enter an image URL or site path.', 'error');
    field('new-url').value = '';
    field('link').click();
    add([url]);
  };
  const listeners = new AbortController();
  function listen(event, fn) { document.addEventListener(event, fn, { signal: listeners.signal }); }
  listen('paste', event => {
    if ($('auth').open || !event.clipboardData?.files.length) return;
    event.preventDefault();
    add([...event.clipboardData.files]);
  });
  listen('dragover', event => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    if (!busy && !$('auth').open) ui.classList.add('se-drag');
  });
  listen('dragleave', event => { if (!event.relatedTarget) ui.classList.remove('se-drag'); });
  listen('drop', event => {
    ui.classList.remove('se-drag');
    if (!event.dataTransfer.files.length) return;
    event.preventDefault();
    if (!$('auth').open) add([...event.dataTransfer.files]);
  });

  function record(row) {
    const pages = catalog.pages(row.data);
    return {
      id: row.id, collection, slug: row.slug, sortOrder: row.sortOrder, published: true,
      data: { ...row.data, pages, page: pages[0] || '' }
    };
  }
  field('export').onclick = async () => {
    const rows = [];
    for (const row of items()) {
      const backup = { ...record(row), published: row.published };
      const asset = assets.get(row.fileKey);
      if (asset) {
        const reader = new FileReader();
        await new Promise(resolve => {
          reader.onloadend = resolve;
          reader.readAsDataURL(asset.file);
        });
        if (!reader.result) return status('could not export the local image for ' + name(row), 'error');
        backup.localImage = { name: asset.file.name, dataURL: reader.result };
      }
      rows.push(backup);
    }
    download('stickers', rows);
  };

  const readCMS = () => JOHO_CMS.list(collection, { drafts: !!token(), token: token(), cache: false });
  function validate(row) {
    if (!row.data.title?.trim()) return 'give this sticker a name.';
    if (!row.data.hidden && !catalog.pages(row.data).length) return 'choose at least one page.';
    if (!source(row)) return 'add or reselect its image.';
  }
  async function publish(rows) {
    if (busy) return;
    for (const row of rows) {
      const message = validate(row);
      if (message) {
        select(row.slug, true);
        return status(name(row) + ' · ' + message, 'error');
      }
    }
    if (!token()) return connect();
    if (rows.length > 250) return status('publish up to 250 edited stickers at once.', 'error');
    if (rows.length > 1 && !confirm('Publish all ' + rows.length + ' edits, including any archived stickers?\n\n' +
      rows.map(row => name(row) + (row.data.hidden ? ' (hide)' : '')).join(', '))) return;
    lock(true, 'checking live stickers…');
    try {
      const live = await readCMS();
      if (disposed) return;
      for (const row of rows) {
        const latest = live.find(item => item.slug === row.slug);
        if (latest?.id !== row.id || latest?.updatedAt !== row.updatedAt) {
          setBase(live);
          select(row.slug);
          throw new Error(name(row) + ' changed online. export your edits, then discard them to see the latest version.');
        }
      }
      for (const row of rows) {
        if (!row.fileKey) continue;
        state.textContent = 'uploading ' + name(row) + '…';
        const result = await JOHO_CMS.upload(collection, assets.get(row.fileKey).file, token());
        if (disposed) return;
        const url = catalog.imageURL(result?.url);
        if (!url) throw new Error('the upload returned no usable image.');
        // Keep uploaded URLs even if a later file or the final save fails.
        row.data.image = url;
        dropFile(row.fileKey);
        delete row.fileKey;
        drafts.set(row.slug, row);
        persist();
      }
      state.textContent = 'publishing…';
      const records = rows.map(record);
      if (records.length === 1) {
        const saved = await JOHO_CMS.save(collection, records[0], token());
        if (disposed) return;
        if (!saved?.id || saved.slug !== records[0].slug) throw new Error('the CMS did not confirm this save.');
        base.set(saved.slug, saved);
      } else {
        const result = await JOHO_CMS.batch(collection, records, token());
        if (disposed) return;
        if (!result?.ok || result.count !== records.length) throw new Error('the CMS did not confirm the batch.');
        const latest = await readCMS();
        if (disposed) return;
        setBase(latest);
      }
      for (const row of rows) drafts.delete(row.slug);
      persist();
      status(rows.length === 1 ? 'sticker published' : rows.length + ' stickers published', 'success');
    } catch (error) {
      if (!disposed) status(error.message, 'error');
    } finally {
      if (!disposed) {
        lock(false);
        select(get(selected.slug) ? selected.slug : items()[0].slug);
      }
    }
  }
  field('publish').onclick = () => publish([selected]);
  field('batch').onclick = () => publish([...drafts.values()]);

  async function load() {
    lock(true);
    let rows = [];
    try { rows = await readCMS(); }
    catch {
      if (disposed) return;
      status(token() ? 'cannot read private drafts · reconnect to the CMS' : 'offline · showing cached stickers and local edits', 'error');
      rows = await JOHO_CMS.list(collection).catch(() => []);
    }
    if (disposed) return;
    setBase(rows);
    for (const { fileKey } of drafts.values()) {
      if (!fileKey) continue;
      const file = temporaryFiles.get(fileKey) || await fileStore('get', fileKey).catch(() => null);
      if (disposed) return;
      if (file) assets.set(fileKey, { file, url: URL.createObjectURL(file) });
    }
    let last;
    try { last = sessionStorage.getItem(selectionKey); } catch {}
    select(get(last) ? last : items()[0].slug);
    lock(false);
  }
  load();
  return () => {
    disposed = true;
    $('new-button').onclick = null;
    listeners.abort();
    for (const asset of assets.values()) URL.revokeObjectURL(asset.url);
  };
}
