import { $, node, button, entry, art, draftStore, download, safe } from './studio-ui.js';
import { albums } from './music-albums.js';
import { validatePlayer, spotifyId, playerSlug, defaultPick } from './player-library.js';

const original = { version: 1, albums };
const store = draftStore('record-player');
const count = item => item.tracks.length;
const display = (n, name) => n + ' ' + name + (n === 1 ? '' : 's');

export function mountPlayer(root, { token, status, connect }, suggested) {
  const ui = node('div', 'player-editor');
  ui.innerHTML = `
    <div class="player-intro actions spread">
      <p>Albums on the homepage. The first track of the first album opens the player.</p>
      <div class="actions"><button id="monthly">monthly pick</button><button id="restore-music">import draft</button><input type="file" accept=".json,application/json" id="music-file" hidden>
      <button id="backup-music">export ↓</button></div>
    </div>
    <div class="columns">
      <section class="library panel" aria-label="Albums">
        <div class="search-pane">
          <div class="actions"><input id="album-search" type="search" aria-label="Find an album or track" placeholder="find an album or track"><button id="add-album" class="primary">+ album</button></div>
          <div class="actions spread"><small id="player-count"></small><button id="reset-music" class="plain">reset order &amp; albums</button></div>
        </div>
        <div class="player-albums"></div>
      </section>
      <section class="panel player-detail">
        <header class="editor-head actions spread"><h2>album</h2>
          <div class="actions"><button id="move-first">play first</button><button id="move-up" aria-label="Move album up">↑</button><button id="move-down" aria-label="Move album down">↓</button><button class="danger" id="remove-album">remove</button></div>
        </header>
        <div class="inspector">
          <div id="album-cover" class="studio-preview"></div>
          <details id="album-fields"><summary>edit album details</summary>
            <div class="fields">
              <label>album title<input id="album-title"></label><label>artist<input id="album-artist"></label>
              <label class="full">Spotify album link<input id="album-id"></label>
              <label class="full">cover image URL<input id="album-art" type="url"></label>
            </div>
          </details>
          <div class="actions spread"><h3>tracks</h3><button class="compact" id="add-track">+ track</button></div>
          <div id="listen" hidden></div>
          <div id="track-list"></div>
        </div>
        <footer class="save-row actions spread"><div>
          <div id="music-status" class="save-state" role="status"></div>
          <div class="actions"><button class="plain" id="undo-music">undo</button><button class="plain" id="redo-music">redo</button><button class="plain" id="revert-music">revert</button></div>
        </div><button class="primary" id="publish-music">publish player</button></footer>
      </section>
    </div>
    <dialog id="pick-dialog" aria-label="Monthly pick"><form id="pick-form">
      <div class="actions spread"><h2>monthly pick</h2><button type="button" class="plain" data-close aria-label="Close">✕</button></div>
      <p>This track appears on <a class="text-link" href="/hoshii" target="_blank" rel="noopener">ihsoh ↗</a> when you publish the player.</p>
      <label>choose from the player<select id="pick-options"></select></label>
      <label>or paste a Spotify track link<input required id="pick-url"></label>
      <label>caption<textarea maxlength="480" id="pick-caption"></textarea></label>
      <p id="pick-error" class="error" role="alert"></p>
      <div class="actions spread"><button type="button" id="pick-original">use original pick</button><button class="primary">apply</button></div>
    </form></dialog>
    <dialog id="album-dialog" aria-label="Add an album"><form id="import-album">
      <div class="actions spread"><h2>add an album</h2><button type="button" class="plain" data-close aria-label="Close">✕</button></div>
      <label>Spotify album link<input id="album-url" required placeholder="https://open.spotify.com/album/…"></label>
      <p>Import the artwork and track list, then choose which songs to keep.</p>
      <p class="error" id="import-status" role="status"></p>
      <div class="actions spread"><button type="button" id="manual-album">add manually</button><button id="lookup-album" class="primary">import album</button></div>
    </form></dialog>
    <dialog id="song-dialog" aria-label="Track details"><form id="edit-song">
      <div class="actions spread"><h2>track details</h2><button type="button" class="plain" data-close aria-label="Close">✕</button></div>
      <label>track title<input required id="song-title"></label>
      <label>artist · leave blank to use album artist<input id="song-artist"></label>
      <label>Spotify track link<input required id="song-url" placeholder="https://open.spotify.com/track/…"></label>
      <p id="song-error" class="error" role="alert"></p>
      <div class="actions spread"><button type="button" class="danger" id="remove-song">remove track</button><button class="primary">apply</button></div>
    </form></dialog>`;
  root.append(ui);
  ui.inert = true;
  const records = ui.querySelector('.player-albums'), search = $('album-search');
  const albumDialog = $('album-dialog'), songDialog = $('song-dialog');
  let live = original, data, revision, liveRevision, index = 0, songIndex, disposed = false, editing;
  const history = [], future = [];
  const album = () => data.albums[index];
  const same = () => JSON.stringify(live) === JSON.stringify(data);
  const snapshot = () => ({ data: structuredClone(data), index, revision });
  function closeAudio() {
    $('listen').replaceChildren();
    $('listen').hidden = true;
  }
  function listen(track) {
    const frame = node('iframe');
    frame.title = track.title + ' · Spotify preview';
    frame.setAttribute('credentialless', '');
    frame.allow = "autoplay; encrypted-media 'none'";
    frame.src = 'https://open.spotify.com/embed/track/' + track.id;
    $('listen').replaceChildren(frame, button('close preview', closeAudio, 'plain'));
    $('listen').hidden = false;
    $('listen').scrollIntoView({ block: 'nearest' });
  }

  function sync(save = true) {
    const changed = !same();
    const stored = !save || store.write(changed ? { data, revision, index } : null);
    $('music-status').textContent = !stored ? 'export a backup · storage full' :
      revision !== liveRevision ? 'newer version online · export and revert' :
      changed ? 'draft saved on this device' : 'live version';
    $('undo-music').disabled = !history.length;
    $('redo-music').disabled = !future.length;
    $('revert-music').disabled = !changed;
    $('publish-music').disabled = !changed || revision !== liveRevision;
  }
  function change(action, field) {
    if (!field || field !== editing) {
      history.push(snapshot());
      if (history.length > 45) history.shift();
    }
    editing = field;
    future.length = 0;
    action();
    if (field) { drawList(); drawCover(); } else draw();
    sync();
  }
  function undo(from, to) {
    if (!from.length) return;
    editing = null;
    to.push(snapshot());
    ({ data, index, revision } = from.pop());
    draw();
    sync();
  }
  function reorder(items, from, to) {
    if (from === to || to < 0 || to >= items.length) return;
    change(() => {
      const focus = album();
      items.splice(to, 0, items.splice(from, 1)[0]);
      index = data.albums.indexOf(focus);
    });
  }
  function drag(el, items, i) {
    el.draggable = true;
    el.ondragstart = e => {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData(items === data.albums ? 'application/album' : 'application/song', String(i));
    };
    const type = items === data.albums ? 'application/album' : 'application/song';
    el.ondragover = e => {
      if (!e.dataTransfer.types.includes(type)) return;
      e.preventDefault();
      el.classList.add('over');
    };
    el.ondragleave = () => el.classList.remove('over');
    el.ondrop = e => {
      e.preventDefault();
      el.classList.remove('over');
      const value = e.dataTransfer.getData(type);
      if (/^\d+$/.test(value) && Number(value) < items.length) reorder(items, Number(value), i);
    };
  }

  function drawList() {
    const q = search.value.trim().toLowerCase();
    const results = [];
    data.albums.forEach((a, i) => {
      if (q && ![a.title,a.artist,...a.tracks.flatMap(t => [t.title,t.artist])].join(' ').toLowerCase().includes(q)) return;
      const item = entry(a.title || 'untitled', a.artist || 'add artist', a.cover, i === index, () => {
        index = i;
        draw();
        if (matchMedia('(max-width:730px)').matches) ui.querySelector('.player-detail').scrollIntoView({ block:'start' });
      });
      item.append(node('small','album-number', String(i + 1).padStart(2,'0')));
      drag(item, data.albums, i);
      results.push(item);
    });
    records.replaceChildren(...(results.length ? results : [node('p','empty','no matching albums')]));
    $('player-count').textContent = display(data.albums.length, 'album') + ' · ' + display(data.albums.reduce((n,a) => n + count(a),0),'track');
  }

  function drawCover() {
    const a = album();
    const info = node('div');
    info.append(node('small', '', (index === 0 ? 'opens first · ' : '') + display(count(a),'track')),
      node('h3','',a.title || 'untitled'), node('p','',a.artist || 'add artist'));
    $('album-cover').replaceChildren(art(a.cover,a.title), info);
  }

  function draw() {
    closeAudio();
    editing = null;
    drawList();
    drawCover();
    const a = album();
    $('album-title').value = a.title;
    $('album-artist').value = a.artist;
    $('album-id').value = spotifyId(a.id, 'album') ? 'https://open.spotify.com/album/' + a.id : a.id;
    $('album-art').value = a.cover;
    $('move-first').disabled = $('move-up').disabled = index === 0;
    $('move-down').disabled = index === data.albums.length - 1;
    $('remove-album').disabled = data.albums.length < 2;
    const tracks = a.tracks.map((track, i) => {
      const row = node('div','song');
      const play = button('▶', () => listen(track),'song-play','Preview ' + track.title);
      const edit = button('', () => editSong(i), 'song-edit','Edit ' + track.title);
      edit.append(node('span','',track.title),node('small','',track.artist || a.artist));
      const up = button('↑', () => reorder(a.tracks,i,i-1),'plain','Move ' + track.title + ' up');
      const down = button('↓', () => reorder(a.tracks,i,i+1),'plain','Move ' + track.title + ' down');
      up.disabled = !i;
      down.disabled = i === count(a)-1;
      row.append(node('small','',String(i+1).padStart(2,'0')),play,edit,up,down);
      drag(row,a.tracks,i);
      return row;
    });
    $('track-list').replaceChildren(...(tracks.length ? tracks : [node('p','empty','Add a Spotify track to finish this album.')]));
  }

  function addAlbum(value) {
    const existing = value.id ? data.albums.findIndex(a => a.id === value.id) : -1;
    if (existing >= 0) {
      index = existing;
      draw();
      status('this album is already in the player');
    } else {
      change(() => { data.albums.push(value); index = data.albums.length-1; });
      $('album-fields').open = !value.title || !safe(value.cover);
    }
    albumDialog.close();
    records.querySelector('[aria-current]')?.scrollIntoView({block:'nearest'});
  }
  function requestAlbum(link = '') {
    $('album-url').value = link;
    $('import-status').textContent = '';
    albumDialog.showModal();
  }
  $('add-album').onclick = () => requestAlbum();
  $('manual-album').onclick = () => addAlbum({ id: spotifyId($('album-url').value, 'album'), title:'', artist:'', cover:'', tracks:[] });
  $('import-album').onsubmit = async e => {
    e.preventDefault();
    const id = spotifyId($('album-url').value, 'album');
    if (!id) { $('import-status').textContent = 'Use an open.spotify.com album link.'; return; }
    $('lookup-album').disabled = true;
    $('import-status').textContent = 'checking this album…';
    try {
      const known = albums.find(a => a.id === id);
      let value;
      if (known) value = structuredClone(known);
      else {
        const res = await fetch('/api/spotify-album?id=' + id);
        if (!res.ok) throw Error();
        value = await res.json();
        if (value.id !== id || !value.tracks?.length) throw Error();
      }
      if (disposed || !albumDialog.open || id !== spotifyId($('album-url').value, 'album')) return;
      search.value = '';
      addAlbum(value);
    } catch {
      if (!disposed) $('import-status').textContent = 'Could not import this album. Check the URL or add it manually.';
    } finally { if (!disposed) $('lookup-album').disabled = false; }
  };

  function editSong(i) {
    songIndex = i;
    const track = album().tracks[i];
    $('song-title').value = track?.title || '';
    $('song-artist').value = track?.artist || '';
    $('song-url').value = track ? 'https://open.spotify.com/track/' + track.id : '';
    $('song-error').textContent = '';
    $('remove-song').hidden = !track;
    songDialog.showModal();
  }
  const options = $('pick-options'), pickUrl = $('pick-url'), pickCaption = $('pick-caption');
  function fillPick(pick) {
    pickUrl.value = 'https://open.spotify.com/track/' + pick.id;
    pickCaption.value = pick.caption;
    options.value = pick.id;
    if (!options.value) options.selectedIndex = 0;
  }
  $('monthly').onclick = () => {
    options.replaceChildren(new Option('custom track', ''));
    for (const a of data.albums) {
      const group = node('optgroup');
      group.label = a.title;
      for (const track of a.tracks) group.append(new Option(track.title + ' — ' + (track.artist || a.artist), track.id));
      options.append(group);
    }
    $('pick-error').textContent = '';
    fillPick(data.monthly || defaultPick);
    $('pick-dialog').showModal();
  };
  options.onchange = () => {
    pickUrl.value = options.value ? 'https://open.spotify.com/track/' + options.value : '';
    pickCaption.value = '';
  };
  pickUrl.oninput = () => { options.selectedIndex = 0; };
  $('pick-original').onclick = () => fillPick(defaultPick);
  $('pick-form').onsubmit = e => {
    e.preventDefault();
    const id = spotifyId(pickUrl.value,'track');
    if (!id) { $('pick-error').textContent = 'Enter a Spotify track link.'; return; }
    change(() => { data.monthly = { id, caption: pickCaption.value.trim() }; });
    $('pick-dialog').close();
  };
  $('edit-song').onsubmit = e => {
    e.preventDefault();
    const tracks = album().tracks;
    const id = spotifyId($('song-url').value, 'track');
    const title = $('song-title').value.trim();
    if (!id || !title) { $('song-error').textContent = 'Enter the track title and a Spotify track link.'; return; }
    if (tracks.some((t,i) => i !== songIndex && t.id === id)) { $('song-error').textContent = 'That track is already in this album.'; return; }
    change(() => { tracks[songIndex] = { title, id, artist: $('song-artist').value.trim() }; });
    songDialog.close();
  };
  $('remove-song').onclick = () => { change(() => album().tracks.splice(songIndex,1)); songDialog.close(); };
  $('add-track').onclick = () => editSong(count(album()));
  for (const b of ui.querySelectorAll('[data-close]')) b.onclick = () => b.closest('dialog').close();
  $('move-first').onclick = () => reorder(data.albums,index,0);
  $('move-up').onclick = () => reorder(data.albums,index,index-1);
  $('move-down').onclick = () => reorder(data.albums,index,index+1);
  $('remove-album').onclick = () => {
    if (confirm('Remove this album and its track list from your draft?')) change(() => {
      data.albums.splice(index,1); index = Math.min(index,data.albums.length-1);
    });
  };
  for (const [id,key] of Object.entries({title:'title',artist:'artist',art:'cover',id:'id'})) {
    const el = $('album-' + id);
    el.oninput = () => change(() => {
      album()[key] = id === 'id' ? spotifyId(el.value, 'album') || el.value.trim() : el.value;
    },el);
    el.onblur = () => { editing = null; };
  }
  search.oninput = drawList;
  $('undo-music').onclick = () => undo(history,future);
  $('redo-music').onclick = () => undo(future,history);
  function replace(config, version = liveRevision) {
    search.value = '';
    change(() => { data = structuredClone(config); index = 0; revision = version; });
  }
  $('reset-music').onclick = () => { if (confirm('Replace your draft with the ten original albums?')) replace({ ...original, monthly: data.monthly }); };
  $('revert-music').onclick = () => { if (confirm('Discard your local player edits and restore the live version?')) replace(live); };
  $('backup-music').onclick = () => download('record-player',data);
  $('restore-music').onclick = () => $('music-file').click();
  $('music-file').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (file.size > 200000) throw Error('Select a small record player draft.');
      const imported = validatePlayer(JSON.parse(await file.text()));
      if (!disposed && confirm('Replace this draft with the file? You can undo this.')) replace(imported);
    } catch (error) { status(error.message, 'error'); }
  };

  async function read() {
    const records = await JOHO_CMS.list('resume', { drafts: !!token(), token: token(), cache:false });
    return records.find(row => row.slug === playerSlug);
  }
  $('publish-music').onclick = async () => {
    try {
      validatePlayer(data);
      if (!token()) return connect();
      ui.inert = true;
      status('checking the live player…');
      const latest = await read();
      if (disposed) return;
      if ((latest?.updatedAt || 0) !== revision) throw Error('The player changed online. Export this draft and reload before publishing.');
      const result = await JOHO_CMS.save('resume', { id:latest?.id, slug:playerSlug, sortOrder:2, published:true, data },token());
      if (disposed) return;
      if (!result?.published || !result.updatedAt || result.slug !== playerSlug) throw Error('The CMS did not confirm the player update.');
      revision = liveRevision = result.updatedAt;
      live = structuredClone(data);
      history.length = future.length = 0;
      sync();
      status('homepage record player updated', 'success');
    } catch (error) { if (!disposed) status(error.message,'error'); }
    finally { ui.inert = false; }
  };

  async function load() {
    try {
      const record = await read();
      if (record) live = validatePlayer(record.data);
      liveRevision = record?.updatedAt || 0;
    } catch {
      if (disposed) return;
      liveRevision = 0;
      status('using built-in albums · reconnect to check the live version','error');
    }
    if (disposed) return;
    const draft = store.read();
    data = draft?.data || structuredClone(live);
    revision = draft?.revision ?? liveRevision;
    index = Math.min(draft?.index || 0, data.albums.length-1);
    draw();
    sync(false);
    ui.inert = false;
    if (suggested) requestAlbum(suggested);
  }
  load();
  return () => { disposed = true; ui.remove(); };
}
