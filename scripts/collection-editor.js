import { $, node, art, entry, button, download, draftStore, safe } from './studio-ui.js';
import { definitions } from './studio-fields.js';
import { spotifyId } from './player-library.js';

const titleOf = row => row.data.title || row.slug || 'untitled';
const imageOf = data => data.thumb || data.image || data.cover;
const slugify = value => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').slice(0, 100).replace(/^-+|-+$/g, '');
const reserved = slug => ['homepage', 'record-player'].includes(slug) || slug.startsWith('atlas-');
const links = ['link', 'href', 'url', 'cover', 'image', 'thumb'];
const smallScreen = () => matchMedia('(max-width: 730px)').matches;

export function mountCollection(section, type, { token, status, connect, openPlayer }) {
  const form = $('editor-form'), list = $('entry-list'), search = $('entry-search'), scope = $('scope');
  const fields = $('collection-fields'), slug = $('entry-slug'), published = $('entry-published');
  const store = draftStore(section);
  const drafts = store.read() || {};
  const project = section === 'projects';
  const originals = new Map((project ? GALLERY_PROJECTS : []).map(data => [data.slug, data]));
  let rows = [], current, base, key, editedSlug, generation = 0, disposed = false, busy = false, persisted = true;
  const keyFor = row => row.id || 'site-' + row.slug;
  const field = name => $('field-' + name);
  const active = () => !disposed && !!current && !busy;
  const prefs = 'joho.studio.selection.' + section;
  const withAccess = () => {
    if (token()) return true;
    connect();
    return false;
  };
  const stored = () => { try { return sessionStorage.getItem(prefs); } catch {} };
  const details = data => [data.artist || data.author || data.category?.replaceAll('-', ' ') || data.page || data.location, data.year || data.date].filter(Boolean).join(' · ');
  const allItems = () => {
    const entries = new Map(rows.map(item => [keyFor(item), item]));
    for (const [id, draft] of Object.entries(drafts)) entries.set(id, draft);
    return [...entries];
  };

  function renderList() {
    const query = search.value.toLowerCase().trim();
    const result = allItems().filter(([id, row]) => {
      const visible = row.published && !row.data.hidden;
      const test = { all: true, local: !!drafts[id], published: visible, draft: !visible, favorite: row.data.favorite };
      return test[scope.value] && (!query || [row.slug, ...Object.values(row.data)].join(' ').toLowerCase().includes(query));
    });
    $('entry-count').textContent = result.length + ' ' + (result.length === 1 ? type : type === 'entry' ? 'entries' : type + 's');
    const elements = result.map(([id, row]) => {
      const state = drafts[id] ? 'edited' : row.data.hidden ? 'hidden' : row.published ? 'live' : 'draft';
      const note = [details(row.data), state].filter(Boolean).join(' · ');
      const item = entry(titleOf(row), note, imageOf(row.data), key === id, () => {
        if (key !== id && !busy) edit(row, id);
        if (smallScreen()) form.scrollIntoView({ block: 'start' });
      });
      item.dataset.id = id;
      const dot = node('span', 'status-dot ' + state);
      dot.title = state;
      item.append(dot);
      return item;
    });
    if (!elements.length) elements.push(node('p', 'empty', query || scope.value !== 'all' ? 'no matching entries' : 'no entries yet. add one to get started.'));
    list.replaceChildren(...elements);
  }

  function preview() {
    const d = current.data;
    const box = node('div', 'studio-preview');
    box.dataset.kind = section;
    const copy = node('div');
    const kicker = [d.format, details(d), d.rating != null ? d.rating + '/10' : ''].filter(Boolean).join(' · ');
    copy.append(node('small', '', (d.favorite ? '♥ ' : '') + (kicker || type)),
      node('h3', '', titleOf(current)), node('p', '', d.description || d.note || d.review || d.caption || ''));
    const href = safe(d.href || d.link || d.url);
    if (href) {
      const anchor = node('a', '', 'open link ↗');
      Object.assign(anchor, { href, target: '_blank', rel: 'noopener noreferrer' });
      copy.append(anchor);
    }
    const cover = art(imageOf(d), titleOf(current));
    if (section === 'floating-icons' && cover.lastElementChild) cover.lastElementChild.style.rotate = (Number(d.rotation) || 0) + 'deg';
    box.append(cover, copy);
    $('entry-preview').replaceChildren(box);
    // Don't restart the entrance animation on every keystroke.
    box.style.animation = 'none';
    $('delete-button').hidden = !base?.id;
    $('delete-button').textContent = originals.has(base?.slug) ? 'restore built-in version' : 'delete entry';
    $('duplicate').disabled = !current.data.title;
    $('revert').disabled = !drafts[key];
    $('save-entry').textContent = published.checked ? 'publish changes' : 'save draft';
    $('save-entry').disabled = !!base && !drafts[key];
    $('draft-status').textContent = !persisted ? 'storage full · export before leaving' :
      drafts[key] ? 'edits saved on this device' : base ? (base.data.hidden ? 'hidden in gallery' : base.published ? 'live version' : 'CMS draft') : 'local edits save automatically';
    if (section === 'music') $('to-player').disabled = !spotifyId(d.link, 'album');
  }

  function update() {
    if (!active()) return;
    const data = { ...current.data };
    for (const el of fields.querySelectorAll('[data-field]')) {
      data[el.name] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? null : Number(el.value)) : el.value;
    }
    if (!editedSlug) slug.value = slugify(data.title || '');
    if (project) data.slug = slug.value;
    current = { ...current, slug: slug.value, sortOrder: Number($('entry-order').value), published: published.checked, data };
    drafts[key] = current;
    persisted = store.write(drafts);
    preview();
    renderList();
  }

  function uploader(input) {
    const drop = node('label', 'file-drop', 'drop an image or choose a file · 15 MB max');
    const file = node('input');
    file.type = 'file';
    file.accept = 'image/jpeg,image/png,image/webp,image/gif,image/avif';
    const upload = async image => {
      if (!image || !withAccess()) return;
      if (!file.accept.split(',').includes(image.type) || image.size > 15 * 1024 ** 2)
        return status('choose a JPG, PNG, GIF, AVIF or WebP under 15 MB.', 'error');
      const ticket = generation;
      const oldValue = input.value;
      drop.classList.add('over');
      file.disabled = true;
      try {
        status('uploading image…');
        const result = await JOHO_CMS.upload(section, image, token());
        if (disposed || generation !== ticket || input.value !== oldValue) return;
        if (!safe(result.url)) throw new Error('the upload returned no usable image.');
        input.value = result.url;
        update();
        status('uploaded · save the entry to use the image', 'success');
      } catch (error) { if (!disposed) status(error.message, 'error'); }
      finally { drop.classList.remove('over'); file.disabled = false; file.value = ''; }
    };
    file.onchange = () => upload(file.files[0]);
    drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); if (!file.disabled) upload(e.dataTransfer.files[0]); };
    drop.append(file);
    return drop;
  }

  async function lookup(e) {
    const link = field('link').value.trim();
    if (!link) return status('paste a release URL first.', 'error');
    if (!withAccess()) return;
    const ticket = generation, control = e.currentTarget;
    control.disabled = true;
    try {
      status('looking up artwork and release details…');
      const meta = await JOHO_CMS.lookupMusic(link, token());
      if (disposed || ticket !== generation || field('link').value.trim() !== link) return;
      for (const name of ['title', 'artist', 'year', 'format', 'cover']) {
        if (meta[name] && (!field(name).value || name === 'cover' || (name === 'format' && !current.data.format))) field(name).value = meta[name];
      }
      update();
      status('release details added · check the preview before publishing', 'success');
    } catch (error) { if (!disposed) status(error.message, 'error'); }
    finally { control.disabled = false; }
  }

  function drawFields() {
    const defs = [...definitions[section]];
    if (project) defs.push({ key: 'hidden', label: 'hide from grid and graph', type: 'checkbox', full: true });
    fields.replaceChildren();
    for (const def of defs) {
      const label = node('label', def.full ? 'full' : '', def.label);
      const select = def.type === 'select';
      const input = node(select || def.type === 'textarea' ? def.type : 'input');
      if (input.tagName === 'INPUT') input.type = def.type || 'text';
      input.id = 'field-' + def.key;
      input.name = def.key;
      input.dataset.field = def.key;
      for (const attr of ['step','min','max','placeholder','required']) if (def[attr] != null) input[attr] = def[attr];
      const value = current.data[def.key];
      if (select) {
        const options = new Set(def.options);
        if (value) options.add(value);
        for (const choice of options) input.add(new Option(choice.replaceAll('-', ' ') || 'auto', choice));
      }
      if (def.type === 'checkbox') {
        label.classList.add('checkbox');
        input.checked = !!value;
        label.prepend(input);
      } else {
        if (value != null) input.value = value;
        if (def.key === 'html') input.rows = 15;
        label.append(input);
      }
      fields.append(label);
      if (def.key === 'related') {
        const chooser = node('details','full');
        const toggle = node('summary','editor-note','choose related projects');
        const choices = node('div');
        choices.id = 'related-options';
        const related = () => new Set(input.value.split(',').map(v => v.trim()).filter(Boolean));
        const sync = () => {
          const set = related();
          for (const el of choices.children) el.setAttribute('aria-pressed',String(set.has(el.dataset.slug)));
          toggle.textContent = set.size ? 'choose related projects · ' + set.size + ' selected' : 'choose related projects';
        };
        for (const other of rows) {
          if (other.slug === current.slug || other.data.category === 'misc' || other.data.hidden) continue;
          const item = button(titleOf(other), () => {
            const set = related();
            if (set.has(other.slug)) set.delete(other.slug); else set.add(other.slug);
            input.value = [...set].join(', ');
            sync();
            update();
          });
          item.title = other.slug;
          item.dataset.slug = other.slug;
          choices.append(item);
        }
        input.oninput = sync;
        sync();
        chooser.append(toggle, choices);
        fields.append(chooser);
      }
      if (['image','thumb','cover'].includes(def.key)) {
        const target = uploader(input);
        target.classList.add('full');
        fields.append(target);
      }
      if (section === 'music' && def.key === 'link') {
        const tools = node('div', 'full link-tools');
        const send = button('add to record player →', () => openPlayer(input.value));
        send.id = 'to-player';
        tools.append(button('fetch artwork & details', lookup), send);
        fields.append(tools, node('small','full','Use a Spotify album link to send the track list to the homepage player.'));
      }
    }
    if (project) fields.append(node('small', 'full', 'Choose a destination for new projects without a write-up. Misc entries stay off the main grid.'));
    if (originals.has(current.slug)) fields.append(node('small', 'full', 'This project has a built-in version. To hide it, publish with “hide from grid and graph” checked. Saving as a draft restores the built-in version.'));
  }

  function edit(row, id) {
    generation++;
    key = id;
    base = rows.find(x => keyFor(x) === key);
    current = structuredClone(drafts[id] || row);
    try { sessionStorage.setItem(prefs, key); } catch {}
    editedSlug = !!current.slug;
    $('editor-title').textContent = (base ? 'edit ' : 'new ') + type;
    slug.value = current.slug || '';
    slug.readOnly = !!(base && originals.has(base.slug));
    $('entry-order').value = current.sortOrder;
    $('entry-details').open = false;
    published.checked = !!current.published;
    drawFields();
    preview();
    renderList();
  }

  function create(data = {}, duplicate = false) {
    const row = { data, slug: '', sortOrder: (rows.at(-1)?.sortOrder ?? -1) + 1, published: true };
    edit(row, 'new-' + crypto.randomUUID());
    if (duplicate) update();
  }

  function merge(items) {
    const map = new Map();
    for (const [name, data] of originals) map.set(name, { slug: name, data, published: true, sortOrder: map.size });
    for (const row of items) {
      if (section === 'resume' && reserved(row.slug)) continue;
      map.set(row.slug, { ...row, data: { ...originals.get(row.slug), ...row.data } });
    }
    rows = [...map.values()].sort((a,b) => project ? String(b.data.date || '').localeCompare(a.data.date || '') : a.sortOrder - b.sortOrder);
  }

  async function load() {
    let items = [];
    form.hidden = true;
    list.replaceChildren(node('p','empty','loading…'));
    $('new-button').disabled = $('import-entry').disabled = $('export-all').disabled = true;
    try {
      items = await JOHO_CMS.list(section, { drafts: !!token(), token: token() });
    } catch (error) {
      if (disposed) return;
      if (token()) {
        status('could not load private drafts · reconnect to the CMS', 'error');
        items = await JOHO_CMS.list(section).catch(() => []);
      } else status('offline · your local drafts are still available', 'error');
    }
    if (disposed) return;
    merge(items);
    form.hidden = false;
    $('new-button').disabled = $('import-entry').disabled = $('export-all').disabled = false;
    const entries = allItems();
    const chosen = entries.find(([id]) => stored() === id) || entries.find(([id]) => drafts[id]) || entries[0];
    if (chosen) edit(chosen[1], chosen[0]); else create();
  }

  function lock(value) {
    busy = value;
    form.inert = value;
    $('new-button').disabled = $('import-entry').disabled = value;
    if (value) $('draft-status').textContent = 'checking the latest version…';
  }

  async function checkLatest() {
    const items = await JOHO_CMS.list(section, { drafts: true, token: token(), cache: false });
    const existing = items.find(row => row.id === current.id);
    if (current.id && (!existing || existing.updatedAt !== current.updatedAt))
      throw new Error('the live entry changed. export your edits, then revert and reload to compare.');
    if (items.some(row => row.slug === current.slug && row.id !== current.id))
      throw new Error('that address already exists. edit the original or choose another slug.');
    if (disposed) throw new Error('editor closed');
  }

  form.onsubmit = async e => {
    e.preventDefault();
    if (!active()) return;
    update();
    if (section === 'resume' && reserved(current.slug)) return status('that address belongs to a dedicated editor.', 'error');
    if (project && !originals.has(current.slug) && !current.data.href && !current.id) return status('add a link to your new project first.', 'error');
    if (project && originals.has(current.slug) && current.slug !== base?.slug) return status('edit the original project instead of replacing its address.', 'error');
    for (const name of links) {
      if (field(name)?.value && !safe(field(name).value)) return status('check the URL for ' + name + '.', 'error');
    }
    if (!withAccess()) return;
    if (!published.checked && base?.published && !confirm('Take this entry off the live site and save a private CMS draft?')) return;
    lock(true);
    try {
      await checkLatest();
      const saved = await JOHO_CMS.save(section, current, token());
      if (!saved?.id || saved.slug !== current.slug) throw new Error('the CMS did not confirm this save.');
      if (disposed) return;
      delete drafts[key];
      persisted = store.write(drafts);
      const updated = rows.filter(row => row.id && row.id !== saved.id);
      merge([...updated, saved]);
      edit(saved, saved.id);
      status(saved.published ? 'published to joho.studio' : 'saved to CMS drafts', 'success');
    } catch (error) {
      if (!disposed) { preview(); status(error.message, 'error'); }
    } finally { if (!disposed) lock(false); }
  };
  $('delete-button').onclick = async () => {
    if (!base?.id || !withAccess()) return;
    const restore = originals.has(base.slug);
    if (!confirm(restore ? 'Remove this override and restore the built-in project?' : 'Permanently delete “' + titleOf(base) + '” from the CMS?')) return;
    lock(true);
    try {
      await checkLatest();
      await JOHO_CMS.remove(section, base.id, token());
      if (disposed) return;
      delete drafts[key];
      store.write(drafts);
      merge(rows.filter(row => row.id && row.id !== base.id));
      if (rows.length) edit(rows[0], keyFor(rows[0])); else create();
      status(restore ? 'original project restored' : 'entry deleted', 'success');
    } catch (error) { if (!disposed) { preview(); status(error.message, 'error'); } }
    finally { if (!disposed) lock(false); }
  };
  $('duplicate').onclick = () => {
    const data = { ...current.data, title: current.data.title + ' copy' };
    if (project) delete data.slug;
    create(data, true);
    field('title').focus();
  };
  $('revert').onclick = () => {
    if (!confirm('Discard the local edits for this entry?')) return;
    delete drafts[key];
    persisted = store.write(drafts);
    if (base) edit(base, key); else create();
  };
  $('download').onclick = () => download(current.slug || section + '-draft', { ...current, collection: section });
  $('export-all').onclick = () => download(section, allItems().map(([,row]) => ({ ...row, collection: section })));
  $('import-entry').onclick = () => $('entry-file').click();
  $('entry-file').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (file.size > 150000) throw Error('select the JSON backup of a single entry.');
      const item = JSON.parse(await file.text());
      if (item?.collection !== section || !item.data || typeof item.data.title !== 'string')
        throw Error('choose an individual entry exported from this section.');
      if (disposed) return;
      const data = {};
      for (const { key } of definitions[section]) {
        if (['number','string','boolean'].includes(typeof item.data[key])) data[key] = item.data[key];
      }
      if (typeof data.title !== 'string' || links.some(k => data[k] && !safe(data[k])))
        throw Error('check the title and links in the backup.');
      create(data, true);
      published.checked = false;
      update();
      status('imported as a new local draft · check the address before publishing', 'success');
    } catch (error) { if (!disposed) status(error.message, 'error'); }
  };
  $('new-button').onclick = () => { create(); fields.querySelector('input,textarea')?.focus(); };
  slug.oninput = () => { editedSlug = true; };
  form.oninput = e => { if (e.target.type !== 'file') update(); };
  const revealInvalid = e => { if ($('entry-details').contains(e.target)) $('entry-details').open = true; };
  form.addEventListener('invalid', revealInvalid, true);
  scope.querySelector('[value=favorite]')?.remove();
  if (section === 'music') scope.add(new Option('favorites', 'favorite'));
  scope.value = 'all';
  search.value = '';
  search.placeholder = 'search ' + (section === 'music' ? 'music' : section.replaceAll('-', ' '));
  search.oninput = scope.onchange = renderList;
  const shortcut = e => {
    if ($('auth').open) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (active()) form.requestSubmit();
    }
  };
  document.addEventListener('keydown', shortcut);
  load();
  return () => {
    disposed = true;
    form.inert = false;
    form.removeEventListener('invalid', revealInvalid, true);
    document.removeEventListener('keydown', shortcut);
  };
}
