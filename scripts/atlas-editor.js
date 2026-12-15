(function () {
  'use strict';

  const A = window.JOHO_ATLAS;
  const draftKey = 'joho:atlas:drafts:1';
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const wrap = x => ((x % 1) + 1) % 1;
  const blank = () => ({city: '', type: 'visited', note: '', stamp: '', lat: '', lng: '', photos: []});
  const entryLabel = {seed: 'original place', visitor: 'visitor', studio: 'studio'};
  const id = () => 'atlas-place-' + crypto.randomUUID();
  const make = (tag, text, className) => {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (className) el.className = className;
    return el;
  };

  // A small Web Mercator picker. Only the tiles visible inside this panel load.
  // No external script runs in the authenticated editor.
  function picker(el, onMove, onSelect) {
    const tiles = el.querySelector('.ae-tiles');
    const dots = el.querySelector('.ae-dots');
    const pin = el.querySelector('.ae-pin');
    const grid = new Map();
    const canvas = el.querySelector('.ae-surface');
    const controls = el.querySelectorAll('[data-zoom]');
    const error = el.querySelector('.ae-map-failed');
    const radians = Math.PI / 180;
    const project = p => ({
      x: (Number(p.lng) + 180) / 360,
      y: (1 - Math.asinh(Math.tan(clamp(Number(p.lat), -85.0511, 85.0511) * radians)) / Math.PI) / 2
    });
    const coordinates = (x, y) => ({
      lat: +((Math.atan(Math.sinh(Math.PI * (1 - 2 * clamp(y, 0, 1)))) / radians).toFixed(6)),
      lng: +(wrap(x) * 360 - 180).toFixed(6)
    });
    let centre = {x: .5, y: .5}, zoom = 1, gesture, selected, markers = [];
    const tileSize = () => zoom === 1 ? Math.max(1, Math.round(canvas.clientWidth / 2)) : 256;
    let frame;
    function render() {
      frame = 0;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      const count = 2 ** zoom, edge = tileSize(), size = count * edge;
      const left = Math.round(centre.x * size - w / 2);
      const top = Math.round(centre.y * size - h / 2);
      const active = new Set();
      for (let y = Math.max(0, Math.floor(top / edge)); y < Math.min(count, Math.ceil((top + h) / edge)); y++) {
        for (let x = Math.floor(left / edge); x < Math.ceil((left + w) / edge); x++) {
          const key = [zoom, x, y].join('/');
          let img = grid.get(key);
          if (!img) {
            img = make('img');
            img.alt = '';
            img.draggable = false;
            img.onerror = () => { if (img.isConnected) { img.hidden = true; error.hidden = false; } };
            img.onload = () => { if (img.isConnected) error.hidden = !tiles.querySelector('img[hidden]'); };
            img.src = 'https://tile.openstreetmap.org/' + zoom + '/' + ((x % count + count) % count) + '/' + y + '.png';
            grid.set(key, img);
            tiles.append(img);
          }
          img.style.width = img.style.height = edge + 'px';
          img.style.transform = 'translate(' + (x * edge - left) + 'px,' + (y * edge - top) + 'px)';
          active.add(key);
        }
      }
      for (const [key, img] of grid) {
        if (!active.has(key)) { img.remove(); grid.delete(key); }
      }
      function place(node, pos) {
        if (!pos) { node.hidden = true; return; }
        const x = (pos.x + Math.round(centre.x - pos.x)) * size - left;
        const y = pos.y * size - top;
        node.hidden = x < -20 || x > w + 20 || y < -20 || y > h + 45;
        node.style.left = x + 'px';
        node.style.top = y + 'px';
      }
      markers.forEach(item => place(item.node, item.pos));
      place(pin, selected);
      controls[0].disabled = zoom >= 18;
      controls[1].disabled = zoom <= 1;
    }

    function schedule() { if (!frame) frame = requestAnimationFrame(render); }
    function changeZoom(by) { zoom = clamp(zoom + by, 1, 18); schedule(); }
    function locate(point, focus = false) {
      selected = point.lat !== '' && point.lng !== '' && Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180 ? project(point) : null;
      if (focus && selected) { centre = {...selected}; zoom = 6; }
      schedule();
    }
    controls.forEach(button => button.onclick = () => changeZoom(Number(button.dataset.zoom)));
    el.querySelector('.ae-centre').onclick = () => { if (selected) centre = {...selected}; schedule(); };
    el.querySelector('.ae-world').onclick = () => { zoom = 1; centre = {x: .5, y: .5}; schedule(); };

    function move(x, y) { onMove(coordinates(x, y)); }
    canvas.onkeydown = e => {
      if (e.key === '+' || e.key === '=') changeZoom(1);
      else if (e.key === '-') changeZoom(-1);
      else if (e.key === 'Enter') move(centre.x, centre.y);
      else {
        const step = e.shiftKey ? 4 : 48;
        const by = step / (tileSize() * 2 ** zoom);
        if (e.key === 'ArrowLeft') centre.x = wrap(centre.x - by);
        else if (e.key === 'ArrowRight') centre.x = wrap(centre.x + by);
        else if (e.key === 'ArrowUp') centre.y = clamp(centre.y - by, 0, 1);
        else if (e.key === 'ArrowDown') centre.y = clamp(centre.y + by, 0, 1);
        else return;
        schedule();
      }
      e.preventDefault();
    };
    canvas.onpointerdown = e => {
      if (e.button !== 0 || !e.isPrimary || e.target.closest('[data-entry]')) return;
      canvas.setPointerCapture(e.pointerId);
      gesture = {
        x: e.clientX, y: e.clientY, pointer: e.pointerId,
        pin: pin.contains(e.target) && selected, origin: centre,
        scale: tileSize() * 2 ** zoom, moved: false
      };
      canvas.classList.add('ae-grabbing');
    };
    canvas.onpointermove = e => {
      if (gesture?.pointer !== e.pointerId) return;
      const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
      if (!gesture.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      gesture.moved = true;
      if (gesture.pin) move(gesture.pin.x + dx / gesture.scale, gesture.pin.y + dy / gesture.scale);
      else {
        centre = { x: wrap(gesture.origin.x - dx / gesture.scale), y: clamp(gesture.origin.y - dy / gesture.scale, 0, 1) };
        schedule();
      }
    };
    canvas.onpointerup = e => {
      if (gesture?.pointer !== e.pointerId) return;
      if (!gesture.moved && !gesture.pin) {
        const rect = canvas.getBoundingClientRect();
        move(centre.x + (e.clientX - rect.left - rect.width / 2) / gesture.scale,
          centre.y + (e.clientY - rect.top - rect.height / 2) / gesture.scale);
      }
    };
    canvas.onlostpointercapture = () => { gesture = null; canvas.classList.remove('ae-grabbing'); };
    dots.onclick = e => {
      const target = e.target.closest('[data-entry]');
      if (target) onSelect(target.dataset.entry);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(canvas);
    return {
      locate,
      pins(items, key) {
        markers = [];
        const fragment = document.createDocumentFragment();
        for (const entry of items) {
          if (entry.key === key || entry.deleted) continue;
          const point = A.point(entry.point);
          if (!point) continue;
          const node = make('button');
          node.type = 'button';
          node.title = point.city;
          node.tabIndex = -1;
          node.setAttribute('aria-label', point.city);
          node.dataset.entry = entry.key;
          node.style.setProperty('--pin-color', A.types[point.type].color);
          fragment.append(node);
          markers.push({node, pos: project(point)});
        }
        dots.replaceChildren(fragment);
        schedule();
      },
      destroy() { observer.disconnect(); cancelAnimationFrame(frame); }
    };
  }

  function mount(root, {token, status, connect}) {
    const cms = window.JOHO_CMS;
    const controller = new AbortController();
    const { signal } = controller;
    const view = make('div', '', 'ae');
    root.replaceChildren(view);
    view.innerHTML = `
      <div class="ae-toolbar">
        <div class="ae-filters" role="group" aria-label="Atlas view">
          <button data-filter="all" aria-pressed="true">all</button><button data-filter="place">places</button>
          <button data-filter="stamp">stamps</button><button data-filter="draft">local edits</button>
          <button data-filter="trash">trash</button>
        </div>
        <div class="ae-row"><button class="ae-reload">refresh</button><button class="ae-new primary">+ new place</button></div>
      </div>
      <div class="ae-layout">
        <aside class="ae-library">
          <div class="ae-tools">
            <input class="ae-search" type="search" aria-label="Search saved places and notes" placeholder="search places and notes">
            <div class="ae-row"><select class="ae-filter" aria-label="Filter category"><option value="">all categories</option></select><small class="ae-count" aria-live="polite"></small></div>
          </div>
          <div class="ae-list" role="group" aria-label="Atlas entries"></div>
        </aside>
        <div class="ae-workspace">
          <section class="ae-plot" aria-label="Map and preview">
            <form class="ae-locate ae-row" role="search">
              <input type="search" placeholder="city, region or country" aria-label="Look up a city on the map" maxlength="160" required>
              <button>find on map</button>
            </form>
            <div class="ae-results" hidden></div>
            <div class="ae-map">
              <div class="ae-surface" role="group" tabindex="0" aria-label="Map. Use arrows to pan, plus or minus to zoom and Enter to place the pin at the centre.">
                <div class="ae-tiles"></div><div class="ae-dots"></div>
                <div class="ae-pin" title="drag to move this pin" hidden><i></i></div>
                <i class="ae-target"></i>
              </div>
              <div class="ae-map-tools"><button data-zoom="1" aria-label="Zoom in">+</button><button data-zoom="-1" aria-label="Zoom out">−</button></div>
              <div class="ae-map-view"><button class="ae-world">world</button><button class="ae-centre">centre pin</button></div>
              <div class="ae-map-failed" hidden>some map tiles are unavailable</div>
              <a class="ae-credit" target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>
            </div>
            <p class="ae-help">click to place a pin or drag to move it. select a dot to edit that place.</p>
            <div class="ae-preview">
              <div><small>map preview</small><h3></h3><span></span><p></p></div>
              <div class="ae-mini"></div>
            </div>
          </section>
          <form class="ae-form" autocomplete="off">
            <div class="ae-heading"><h2>edit place</h2><small class="ae-origin"></small></div>
            <fieldset class="ae-fields">
              <label>place name<input name="city" placeholder="Vancouver, BC" maxlength="160" required></label>
              <div class="ae-two">
                <label>category<select name="type"></select></label>
                <label>stamp<select name="stamp"><option value="">none</option></select></label>
              </div>
              <div class="ae-two">
                <label>latitude<input name="lat" type="number" min="-90" max="90" step="any" required></label>
                <label>longitude<input name="lng" type="number" min="-180" max="180" step="any" required></label>
              </div>
              <label>note<textarea name="note" maxlength="420" rows="3" placeholder="why this place matters"></textarea></label>
              <div class="ae-photos">
                <div class="ae-heading"><span>photos</span><small class="ae-photo-count"></small></div>
                <div class="ae-strip"></div>
                <div class="ae-row"><input name="photo" type="text" placeholder="paste an image URL" aria-label="Photo URL" maxlength="2048">
                  <button type="button" class="ae-add-url">add</button><button type="button" class="ae-upload">upload</button>
                  <input type="file" name="files" accept="image/jpeg,image/png,image/gif,image/webp,image/avif" multiple hidden></div>
                <small>uploads go to the CMS immediately. publish to show them on the map.</small>
              </div>
            </fieldset>
            <div class="ae-warning" role="status" hidden></div>
            <div class="ae-footer">
              <small class="ae-save-state" role="status"></small>
              <div class="ae-row">
                <button type="button" class="ae-remove">move to trash</button>
                <button type="button" class="ae-discard">discard edit</button>
                <button class="ae-save primary">publish</button>
              </div>
            </div>
          </form>
        </div>
      </div>
      <dialog class="ae-image"><button type="button" aria-label="Close image preview">×</button><img alt="Atlas photo preview"></dialog>
    `;
    const $ = selector => view.querySelector(selector);
    const form = $('.ae-form'), fields = form.elements;
    const list = $('.ae-list'), filter = $('.ae-filter'), query = $('.ae-search');
    const results = $('.ae-results'), placeSearch = $('.ae-locate input');
    const save = $('.ae-save'), discard = $('.ae-discard'), remove = $('.ae-remove');
    const warnings = $('.ae-warning');
    const preview = $('.ae-preview');
    const options = (select, values) => values.forEach(([value, label]) => select.add(new Option(label, value)));
    const types = Object.entries(A.types).map(([key, type]) => [key, type.label]);
    options(fields.type, types); options(filter, types);
    options(fields.stamp, A.stamps.map(stamp => [stamp, stamp]));

    let records = [], selected, mode = 'all', active, busy = false, ready = false, remoteOK = false, serial = 0;
    const drafts = new Map();
    try {
      for (const [key, draft] of Object.entries(JSON.parse(localStorage.getItem(draftKey) || '{}'))) {
        if (/^atlas-(seed|visitor|place)-[a-z0-9-]+$/.test(key) && typeof draft?.point?.city === 'string' && Array.isArray(draft.point.photos)) {
          draft.point.photos = draft.point.photos.filter(url => A.photoURL(url)).slice(0, 10);
          drafts.set(key, draft);
        }
      }
    } catch { /* Storage may be blocked in a private window. */ }
    const warn = message => { warnings.hidden = !message; warnings.textContent = message; };
    const report = (message, kind) => { if (!signal.aborted) { warn(kind === 'error' ? message : ''); status(message, kind); } };
    let stored = true;
    function persist() {
      try { localStorage.setItem(draftKey, JSON.stringify(Object.fromEntries(drafts))); stored = true; }
      catch { stored = false; }
    }
    const isDraft = key => drafts.has(key);
    const live = key => records.find(item => item.key === key);
    function entries() {
      const items = new Map(records.map(row => [row.key, row]));
      for (const [key, draft] of drafts) {
        const previous = items.get(key);
        if (!previous?.deleted) items.set(key, { ...draft, key });
      }
      return Array.from(items.values());
    }
    function matches(row) {
      const p = row.point;
      if (mode === 'trash' ? !row.deleted : row.deleted) return false;
      if (mode === 'stamp' && !p.stamp || mode === 'place' && p.stamp || mode === 'draft' && !isDraft(row.key)) return false;
      if (filter.value && filter.value !== p.type) return false;
      return [p.city, p.note, p.stamp, p.type, row.origin].join(' ').toLowerCase().includes(query.value.trim().toLowerCase());
    }
    function renderList() {
      const rows = entries().filter(matches);
      $('.ae-count').textContent = rows.length + (rows.length === 1 ? ' entry' : ' entries');
      const output = document.createDocumentFragment();
      for (const row of rows) {
        const b = make('button');
        b.dataset.entry = row.key;
        b.setAttribute('aria-pressed', String(row.key === selected?.key));
        const p = row.point;
        const dot = make('i');
        dot.style.setProperty('--pin-color', A.types[p.type]?.color || '#767676');
        const details = make('span');
        details.append(make('strong', p.city || 'untitled place'),
          make('small', [p.stamp || A.types[p.type]?.label, row.origin === 'visitor' ? 'visitor' : '', isDraft(row.key) ? 'edited' : ''].filter(Boolean).join(' · ')));
        b.append(dot, details);
        if (p.photos.length) b.append(make('small', String(p.photos.length), 'ae-badge'));
        output.append(b);
      }
      if (!rows.length) output.append(make('p', mode === 'trash' && !token() ? 'connect to see all removed places.' : 'no matching entries.', 'ae-help'));
      list.replaceChildren(output);
      map.pins(rows, selected?.key);
    }
    function setMode(next, reset = false) {
      mode = next;
      if (reset) { query.value = ''; filter.value = ''; }
      for (const button of view.querySelectorAll('[data-filter]')) button.setAttribute('aria-pressed', String(button.dataset.filter === mode));
      renderList();
    }
    function displayPhoto(url, description) {
      const image = make('img');
      image.alt = description;
      image.referrerPolicy = 'no-referrer';
      image.src = url;
      return image;
    }
    function photos() {
      $('.ae-photo-count').textContent = active.photos.length + ' / 10';
      const strip = $('.ae-strip');
      strip.replaceChildren();
      active.photos.forEach((url, i) => {
        const cell = make('div'), enlarge = make('button');
        enlarge.type = 'button';
        enlarge.setAttribute('aria-label', 'Preview photo ' + (i + 1));
        enlarge.append(displayPhoto(url, 'photo ' + (i + 1)));
        enlarge.onclick = () => { $('.ae-image img').src = url; $('.ae-image').showModal(); };
        const drop = make('button', '×');
        drop.type = 'button';
        drop.setAttribute('aria-label', 'Remove photo ' + (i + 1));
        drop.onclick = () => { active.photos.splice(i, 1); photos(); modified(); };
        cell.append(enlarge, drop);
        strip.append(cell);
      });
      $('.ae-mini').replaceChildren(...active.photos.slice(0, 3).map(url => displayPhoto(url, 'place photo')));
    }

    function update() {
      const original = live(selected.key);
      const dirty = isDraft(selected.key);
      const conflict = dirty && (original ? original.revision !== selected.revision : selected.origin !== 'studio' || selected.revision !== 0);
      const deleted = !!original?.deleted;
      $('.ae-fields').disabled = deleted;
      $('.ae-pin').title = deleted ? 'removed place' : 'drag to move this pin';
      $('.ae-locate input').disabled = $('.ae-locate button').disabled = deleted;
      $('.ae-heading h2').textContent = deleted ? 'removed place' : !original ? 'new place' : active.stamp ? 'edit stamp' : 'edit place';
      $('.ae-origin').textContent = entryLabel[selected.origin];
      $('.ae-save-state').textContent = conflict ? 'the live entry changed. save this draft as a separate place or discard it to reload.'
        : deleted ? 'removed from the map. the original is kept for recovery.'
        : dirty ? (stored ? 'saved on this device' : 'local storage unavailable. edits only last in this tab.')
        : original ? 'published' : 'choose a location to start';
      discard.hidden = deleted || !dirty;
      remove.hidden = !original || deleted;
      save.textContent = deleted ? 'restore to map' : conflict ? 'publish as new' : original ? 'publish changes' : 'publish place';
      save.disabled = !deleted && !dirty;
      const type = A.types[active.type];
      preview.querySelector('h3').textContent = active.city || 'untitled place';
      preview.querySelector('span').textContent = [type?.label, active.stamp].filter(Boolean).join(' · ');
      preview.querySelector('p').textContent = active.note;
      preview.style.setProperty('--pin-color', type?.color || '#767676');
      map.locate(active);
    }
    function modified(moveOnly = false) {
      if (!selected || signal.aborted) return;
      for (const key of ['city','note','type','stamp','lat','lng']) active[key] = fields[key].value;
      const original = live(selected.key);
      if (original && JSON.stringify(A.point(active)) === JSON.stringify(original.point) &&
          active.city === original.point.city && active.note === original.point.note) drafts.delete(selected.key);
      else drafts.set(selected.key, { origin: selected.origin, revision: selected.revision, point: active });
      persist();
      update();
      if (!moveOnly) renderList();
    }
    function select(key, centre = true) {
      const entry = entries().find(row => row.key === key);
      selected = entry || { key: id(), origin: 'studio', point: blank(), revision: 0 };
      serial++;
      results.hidden = true;
      placeSearch.value = '';
      fields.photo.value = '';
      active = { ...selected.point, photos: [...selected.point.photos] };
      for (const name of ['city','note','type','stamp','lat','lng']) fields[name].value = active[name];
      warn('');
      photos();
      update();
      renderList();
      map.locate(active, centre);
    }
    function putPin(point, city) {
      if (busy || !selected || live(selected.key)?.deleted) return;
      fields.lat.value = point.lat;
      fields.lng.value = point.lng;
      if (city) fields.city.value = city;
      modified(!city && isDraft(selected.key));
    }
    const map = picker($('.ae-map'), putPin, key => select(key, false));
    list.onclick = e => {
      const button = e.target.closest('button[data-entry]');
      if (button) {
        select(button.dataset.entry);
        if (view.clientWidth < 660) $('.ae-workspace').scrollIntoView({block: 'start'});
      }
    };
    query.oninput = filter.onchange = renderList;
    $('.ae-filters').onclick = e => {
      if (!e.target.dataset.filter) return;
      setMode(e.target.dataset.filter);
      const first = entries().find(matches);
      if (first && !matches(selected)) select(first.key);
    };
    $('.ae-image button').onclick = () => $('.ae-image').close();
    $('.ae-image').onclick = e => { if (e.target.matches('dialog')) e.target.close(); };
    $('.ae-new').onclick = () => { setMode('all', true); select(null); fields.city.focus(); };
    form.oninput = e => {
      if (['city','note','type','stamp','lat','lng'].includes(e.target.name)) {
        modified();
        if (['lat','lng'].includes(e.target.name)) map.locate(active, true);
      }
    };
    discard.onclick = () => {
      if (!confirm('Discard these local edits? The published map will stay as it is.')) return;
      drafts.delete(selected.key);
      persist();
      select(live(selected.key)?.key || records.find(row => !row.deleted)?.key);
    };
    const cache = new Map();
    $('.ae-locate').onsubmit = async event => {
      event.preventDefault();
      const text = placeSearch.value.trim();
      if (!text) return;
      const request = ++serial;
      results.hidden = false;
      results.textContent = 'searching…';
      try {
        if (!cache.has(text)) {
          const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
          url.search = new URLSearchParams({ name: text, count: 6, language: 'en' });
          const response = await fetch(url, { signal });
          if (!response.ok) throw new Error();
          const body = await response.json();
          cache.set(text, body.results || []);
        }
        if (request !== serial || signal.aborted) return;
        results.replaceChildren();
        for (const hit of cache.get(text)) {
          const city = [...new Set([hit.name, hit.admin1, hit.country].filter(Boolean))].join(', ').slice(0,160);
          const button = make('button', city);
          button.onclick = () => {
            putPin({lat: hit.latitude, lng: hit.longitude}, city);
            map.locate(active, true);
            results.hidden = true;
          };
          results.append(button);
        }
        if (!results.childElementCount) results.textContent = 'no matches. try the city name alone.';
        const attribution = make('a', 'GeoNames via Open-Meteo ↗');
        attribution.href = 'https://open-meteo.com/en/docs/geocoding-api';
        attribution.target = '_blank'; attribution.rel = 'noopener';
        results.append(attribution);
      } catch {
        if (request === serial && !signal.aborted) results.textContent = 'search is offline. use the map or coordinates.';
      }
    };
    view.addEventListener('click', event => {
      if (!event.target.closest('.ae-results,.ae-locate')) { results.hidden = true; serial++; }
    });
    view.addEventListener('keydown', event => {
      if (event.key === 'Escape') { results.hidden = true; serial++; }
    });

    function lock(value) {
      busy = value;
      view.inert = value;
      view.setAttribute('aria-busy', String(value));
    }
    function signedIn() {
      if (token()) return true;
      connect?.();
      report('connect to the CMS to upload or publish. your edits stay on this device.', 'error');
      return false;
    }
    function addURL() {
      const url = A.photoURL(fields.photo.value);
      if (!url || active.photos.length >= 10) {
        warn(!url ? 'use a valid http or https image URL.' : 'remove a photo before adding another.');
        return false;
      }
      if (!active.photos.includes(url)) active.photos.push(url);
      fields.photo.value = '';
      warn('');
      photos();
      modified();
      return true;
    }
    $('.ae-add-url').onclick = addURL;
    fields.photo.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addURL(); } };
    $('.ae-upload').onclick = () => { if (signedIn()) fields.files.click(); };
    fields.files.onchange = async () => {
      const files = [...fields.files.files];
      fields.files.value = '';
      if (!files.length || !signedIn()) return;
      if (files.length + active.photos.length > 10) return warn('choose up to ten photos per place.');
      if (files.some(file => !/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type) || file.size > 15 * 1024 * 1024)) {
        return warn('choose JPG, PNG, WebP, GIF or AVIF files up to 15 MB each.');
      }
      lock(true);
      try {
        for (const file of files) {
          status('uploading ' + file.name + '…');
          const asset = await cms.upload(A.collection, file, token());
          if (signal.aborted) return;
          const url = A.photoURL(asset?.url);
          if (!url) throw new Error('no image URL was returned.');
          active.photos.push(url);
          photos();
          modified();
        }
        report('photos uploaded. publish to add them to the map.', 'success');
      } catch (error) { report(error.message, 'error'); }
      finally { lock(false); }
    };

    const listRecords = () => cms.list(A.collection, { drafts: !!token(), token: token(), cache: false });
    async function refresh(key, sent) {
      lock(true);
      try {
        const [content, visitors] = await Promise.allSettled([listRecords(), A.visitors(signal)]);
        if (signal.aborted) return;
        remoteOK = content.status === 'fulfilled';
        const visitorOK = visitors.status === 'fulfilled';
        if (sent && !remoteOK) throw new Error('save sent. refresh the atlas to verify it.');
        if (ready && (!remoteOK || !visitorOK)) throw new Error('could not refresh the full atlas. try again before publishing.');
        records = A.entries(content.value || [], visitors.value || [], !!token());
        if (sent) {
          const saved = live(sent.key);
          if (!saved || saved.deleted !== sent.deleted || JSON.stringify(saved.point) !== JSON.stringify(sent.point)) {
            throw new Error('the CMS did not confirm this change. refresh and review your entry.');
          }
          drafts.delete(sent.previousKey);
          persist();
          setMode(sent.deleted ? 'trash' : 'all', true);
        }
        ready = true;
        const choices = entries();
        const first = choices.find(row => row.key === key) || choices.find(row => isDraft(row.key)) || choices.find(row => !row.deleted);
        if (first?.deleted) setMode('trash');
        select(first?.key, !!key);
        if (!remoteOK || !visitorOK) report('showing available places only. refresh to retrieve the rest of the atlas.', 'error');
        else if (sent) report(sent.deleted ? 'moved to trash. restore it at any time.' : 'published to the atlas.', 'success');
        else status('');
      } catch (error) { report(error.message, 'error'); }
      finally { lock(false); }
    }
    async function publish(deleting) {
      if (!signedIn() || busy) return;
      if (!remoteOK) return warn('refresh the atlas before publishing.');
      const original = live(selected.key);
      if (deleting && (!original || !confirm('Remove ' + original.point.city + ' from the public map? You can restore it from trash. Local changes to this entry will be discarded.'))) return;
      const conflict = !deleting && !original?.deleted && (original ? original.revision !== selected.revision : selected.origin !== 'studio' || selected.revision !== 0);
      if (conflict && !confirm('Publish this draft as a new place and keep the existing entry?')) return;
      const key = conflict ? id() : selected.key;
      const point = deleting || original?.deleted ? original.point : A.point(active);
      if (!point) return warn('check the place name, latitude and longitude.');
      const auth = token();
      lock(true);
      status(deleting ? 'moving to trash…' : 'publishing atlas…');
      try {
        const current = (await listRecords()).find(item => item.slug === key);
        if (signal.aborted) return;
        if ((current?.updatedAt || 0) !== (conflict ? 0 : original?.revision || 0)) {
          throw new Error('this entry changed elsewhere. refresh to review your local edit.');
        }
        const row = { id: current?.id, slug: key, data: {version: 1, point}, sortOrder: 20, published: !deleting };
        if (deleting && original.origin !== 'studio') {
          // Preserve a private snapshot and publish only a tombstone. This is
          // one D1 batch, so both changes succeed or both roll back.
          await cms.batch(A.collection, [
            { ...row, slug: A.archive(key) },
            { slug: key, data: { version: 1, removed: true }, sortOrder: 20, published: true }
          ], auth);
        } else await cms.save(A.collection, row, auth);
        if (!signal.aborted) await refresh(key, {key, point, deleted: deleting, previousKey: selected.key});
      } catch (error) { report(error.message, 'error'); }
      finally { lock(false); }
    }
    form.onsubmit = event => {
      event.preventDefault();
      if (fields.photo.value.trim() && !addURL()) return;
      publish(false);
    };
    remove.onclick = () => publish(true);
    $('.ae-reload').onclick = () => refresh(selected?.key);
    list.textContent = 'loading places…';
    refresh();
    return () => {
      controller.abort();
      map.destroy();
      view.remove();
    };
  }
  window.JohoAtlasEditor = { mount };
})();
