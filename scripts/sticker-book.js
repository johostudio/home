(async function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const tray = $('tray'), board = $('board'), book = document.querySelector('.book');
  const narrow = matchMedia('(max-width: 768px)');
  const storeKey = 'joho.sticker-book.v1';
  const limit = 48;
  const paper = { cream: '#fffdf5', lilac: '#e5dcff', sky: '#d8eaff', mint: '#d6efde', rose: '#ffdce2' };
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const tilts = [-9, 8, -7, 10, -6, 8, -12, 10, -8];
  const history = [], future = [];
  let selected = -1, sheet = 0, drag, saving = false;
  let saved = true;

  const binding = document.querySelector('.binding');
  for (let i = 0; i < 12; i++) binding.append(document.createElement('i'));

  const catalogue = window.JOHO_STICKERS;
  const rows = (await catalogue.load()).filter(row => catalogue.visibleOn(row, 'book'));
  rows.sort((a, b) => (a.sortOrder ?? rows.length) - (b.sortOrder ?? rows.length));
  const stickers = new Map(rows.map(row => [row.slug, row.data]));
  const title = data => data.title || data.alt || 'sticker';
  const name = slug => title(stickers.get(slug));
  const starter = [
    ['about-n3ds', .31, .27, .47, -14],
    ['about-yakult', .77, .26, .48, 18],
    ['about-typhoon', .7, .71, .53, 12],
    ['about-camera', .25, .75, .39, -11],
    ['about-piplup', .51, .49, .31, 9]
  ].filter(([slug]) => stickers.has(slug)).map(([slug,x,y,s,r]) => ({slug,x,y,s,r}));
  let page = { colour: 'cream', pieces: starter };

  // Only the layout and catalogue IDs are local. Never restore an old image URL
  // or a sticker the owner has since taken out of the collection.
  try {
    const prior = JSON.parse(localStorage.getItem(storeKey));
    if (prior && Object.hasOwn(paper, prior.colour) && Array.isArray(prior.pieces)) {
      page = { colour: prior.colour, pieces: prior.pieces.slice(0, limit)
        .filter(p => p && stickers.has(p.slug) && [p.x,p.y,p.s,p.r].every(Number.isFinite))
        .map(p => ({ slug: p.slug, x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1), s: clamp(p.s, .12, .95), r: p.r % 360 })) };
    }
  } catch { saved = false; }

  function status(message) {
    $('status').textContent = message || (saved ? 'your page stays in this browser.' : 'browser storage unavailable. save a png to keep your page.');
  }

  function stickerButton(slug, kind) {
    const data = stickers.get(slug);
    const button = document.createElement('button');
    button.className = kind;
    button.setAttribute('aria-label', (kind === 'pick' ? 'Add ' : 'Select ') + title(data));
    button.title = data.caption || title(data);
    const image = new Image();
    image.draggable = false;
    image.dataset.noLightbox = 'true';
    image.alt = data.alt || title(data);
    image.src = catalogue.imageURL(data.image);
    image.onerror = () => {
      button.disabled = true;
      button.title = title(data) + ' is unavailable';
    };
    button.append(image);
    return button;
  }

  const capacity = () => narrow.matches ? 4 : 9;
  const sheetCount = () => Math.max(1, Math.ceil(rows.length / capacity()));
  const number = n => String(n).padStart(2, '0');
  function turn(step = 0) {
    const count = sheetCount(), size = capacity();
    sheet = (sheet + step + count) % count;
    $('count').textContent = rows.length;
    $('position').textContent = number(sheet + 1) + ' / ' + number(count);
    $('prev').disabled = $('next').disabled = count < 2;
    $('note').textContent = rows.length ? 'hover over a sticker for a note.' : '';
    tray.style.setProperty('--step', step < 0 ? '-14px' : '14px');
    tray.replaceChildren();
    rows.slice(sheet * size, (sheet + 1) * size).forEach(({slug, data}, index) => {
      const button = stickerButton(slug, 'pick');
      button.style.setProperty('--angle', tilts[index] + 'deg');
      button.style.animationDelay = (index * 23) + 'ms';
      button.onpointerenter = button.onfocus = () => { $('note').textContent = data.caption || title(data); };
      button.onpointerdown = e => start(e, slug);
      button.onclick = () => add(slug);
      tray.append(button);
    });
    tray.setAttribute('aria-busy', 'false');
  }

  $('prev').onclick = () => turn(-1);
  $('next').onclick = () => turn(1);
  narrow.addEventListener('change', () => {
    const first = sheet * (narrow.matches ? 9 : 4);
    sheet = Math.floor(first / capacity());
    turn();
  });

  function controls() {
    $('undo').disabled = !history.length;
    $('redo').disabled = !future.length;
    $('clear').disabled = !page.pieces.length;
    $('shuffle').disabled = !rows.length;
    $('save').disabled = saving || !page.pieces.length;
    $('edit').hidden = selected < 0;
    $('swatches').hidden = selected >= 0;
    book.style.setProperty('--paper', paper[page.colour]);
    for (const b of $('swatches').children) b.setAttribute('aria-pressed', b.dataset.colour === page.colour);
    for (const [index, piece] of [...board.children].entries()) piece.setAttribute('aria-pressed', index === selected);
  }

  function position(el, p) {
    const img = el.firstElementChild;
    const ratio = img.naturalWidth / img.naturalHeight || 1;
    el.style.width = 100 * p.s * Math.min(1, ratio) + '%';
    el.style.height = 100 * p.s * Math.min(1, 1 / ratio) + '%';
    el.style.left = p.x * 100 + '%';
    el.style.top = p.y * 100 + '%';
    el.style.setProperty('--angle', p.r + 'deg');
  }

  function select(index) {
    selected = index;
    controls();
    const item = page.pieces[index];
    status(item && (stickers.get(item.slug).caption || name(item.slug)));
  }

  function render(arrive = false) {
    board.replaceChildren();
    page.pieces.forEach((p, index) => {
      const el = stickerButton(p.slug, 'piece');
      el.firstElementChild.onload = () => position(el, p);
      position(el, p);
      if (arrive && index === selected) el.classList.add('arrived');
      el.onpointerdown = e => start(e, p.slug, index);
      el.onclick = () => select(selected === index ? -1 : index);
      board.append(el);
    });
    select(selected);
  }

  function commit(next, index = -1, arrive = false, track = true) {
    const restoreFocus = board.contains(document.activeElement);
    if (track) {
      history.push(page);
      if (history.length > 80) history.shift();
      future.length = 0;
    }
    page = next;
    selected = index;
    try {
      localStorage.setItem(storeKey, JSON.stringify(page));
      saved = true;
    } catch { saved = false; }
    render(arrive);
    if (restoreFocus) board.children[index]?.focus({ preventScroll: true });
  }

  function travel(from, to) {
    if (!from.length) return;
    to.push(page);
    commit(from.pop(), -1, false, false);
  }

  // Normalized coordinates keep the digital sheet identical across devices
  // and make the downloaded image independent of the displayed size.
  function add(slug, x, y, source) {
    const count = page.pieces.length;
    if (count >= limit) return status('your page holds 48 stickers. remove one to add another.');
    const offset = .06 * (count % 5 - 2);
    const p = { slug, s: .33, r: tilts[count % tilts.length], ...source,
      x: clamp(x ?? .5 + offset, .04, .96), y: clamp(y ?? .5 + offset, .04, .96) };
    commit({ ...page, pieces: [...page.pieces, p] }, count, true);
  }

  function updatePiece(index, changes, front = false) {
    const pieces = page.pieces.slice();
    const p = { ...pieces[index], ...changes };
    pieces.splice(index, 1);
    if (front) index = pieces.length;
    pieces.splice(index, 0, p);
    commit({ ...page, pieces }, index);
  }

  function edit(action) {
    const p = page.pieces[selected];
    if (!p) return;
    switch (action) {
      case 'bigger':
      case 'smaller': return updatePiece(selected, { s: clamp(p.s + (action === 'bigger' ? .055 : -.055), .12, .95) });
      case 'rotate': return updatePiece(selected, { r: (p.r + 15) % 360 });
      case 'copy': return add(p.slug, p.x + (p.x > .76 ? -.09 : .09), p.y + (p.y > .76 ? -.09 : .09), p);
      case 'remove': return commit({ ...page, pieces: page.pieces.filter((_, i) => selected !== i) });
      case 'done': return select(-1);
    }
  }

  for (const [colour, hex] of Object.entries(paper)) {
    const swatch = document.createElement('button');
    swatch.dataset.colour = colour;
    swatch.style.setProperty('--colour', hex);
    swatch.setAttribute('aria-label', colour + ' paper');
    swatch.title = colour + ' paper';
    swatch.onclick = () => { if (colour !== page.colour) commit({ ...page, colour }); };
    $('swatches').append(swatch);
  }
  $('edit').onclick = event => edit(event.target.closest('button')?.dataset.do);
  $('undo').onclick = () => travel(history, future);
  $('redo').onclick = () => travel(future, history);
  $('clear').onclick = () => commit({ ...page, pieces: [] });
  $('shuffle').onclick = () => {
    const sample = rows.slice();
    const pieces = [];
    for (const { x,y,s } of [
      { x:.26, y:.26, s:.43 }, { x:.71, y:.25, s:.41 }, { x:.74, y:.74, s:.43 },
      { x:.25, y:.73, s:.37 }, { x:.5, y:.51, s:.32 }
    ]) {
      if (!sample.length) break;
      const [row] = sample.splice(Math.floor(Math.random() * sample.length), 1);
      pieces.push({ slug: row.slug, x, y, s, r: Math.round(Math.random() * 46 - 23) });
    }
    commit({ ...page, pieces });
  };

  function start(e, slug, index) {
    if (drag || e.button !== 0 || !e.isPrimary) return;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    drag = { el, slug, index, id: e.pointerId, x: e.clientX, y: e.clientY };
  }

  function move(e) {
    const d = drag;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    d.moved = true;
    const rect = board.getBoundingClientRect();
    if (d.index === undefined) {
      if (!d.ghost) {
        d.ghost = document.createElement('div');
        d.ghost.className = 'ghost';
        d.ghost.append(d.el.firstElementChild.cloneNode());
        document.body.append(d.ghost);
      }
      d.ghost.style.width = rect.width * .33 + 'px';
      d.ghost.style.left = e.clientX + 'px';
      d.ghost.style.top = e.clientY + 'px';
      d.xPos = (e.clientX - rect.left) / rect.width;
      d.yPos = (e.clientY - rect.top) / rect.height;
      d.over = d.xPos >= 0 && d.xPos <= 1 && d.yPos >= 0 && d.yPos <= 1;
      board.classList.toggle('over', d.over);
    } else {
      const p = page.pieces[d.index];
      d.xPos = clamp(p.x + dx / rect.width, .025, .975);
      d.yPos = clamp(p.y + dy / rect.height, .025, .975);
      d.el.style.zIndex = 1;
      d.el.classList.add('dragging');
      position(d.el, { ...p, x:d.xPos, y:d.yPos });
    }
  }

  function finish(e) {
    const d = drag;
    if (!d || e.pointerId !== d.id) return;
    drag = null;
    if (!d.moved) return;
    d.ghost?.remove();
    board.classList.remove('over');
    if (e.type === 'pointerup') {
      // Ignore only the click synthesized immediately after this drag.
      const stop = event => event.stopImmediatePropagation();
      d.el.addEventListener('click', stop, { capture: true, once: true });
      setTimeout(() => d.el.removeEventListener('click', stop, true), 0);
      if (d.index !== undefined) return updatePiece(d.index, { x:d.xPos, y:d.yPos }, true);
      if (d.over) add(d.slug, d.xPos, d.yPos);
    } else if (d.index !== undefined) render();
  }

  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', finish);
  document.addEventListener('pointercancel', finish);
  document.addEventListener('lostpointercapture', finish);
  board.addEventListener('click', e => { if (e.target === board) select(-1); });
  document.addEventListener('keydown', event => {
    if (drag || event.altKey || event.target.closest('input, textarea, select, [contenteditable]')) return;
    if (event.metaKey || event.ctrlKey) {
      if (event.key.toLowerCase() !== 'z') return;
      event.preventDefault();
      return event.shiftKey ? travel(future, history) : travel(history, future);
    }
    const p = page.pieces[selected];
    if (!p) return;
    const step = event.shiftKey ? .05 : .01;
    const arrows = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const actions = { '+':'bigger', '=':'bigger', '-':'smaller', r:'rotate', R:'rotate', Delete:'remove', Backspace:'remove', Escape:'done' };
    if (arrows[event.key]) {
      event.preventDefault();
      const [dx, dy] = arrows[event.key];
      updatePiece(selected, { x:clamp(p.x + dx, .025, .975), y:clamp(p.y + dy, .025, .975) }, true);
    } else if (actions[event.key]) {
      event.preventDefault();
      edit(actions[event.key]);
    }
  });

  // Load each distinct image once for export. The print option remains usable
  // for URLs that allow display but block cross-origin canvas reads.
  async function download(layout) {
    const canvas = document.createElement('canvas');
    const size = canvas.width = canvas.height = 1600;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = paper[layout.colour];
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#3f37572e';
    for (let x = 40; x < size; x += 80) {
      for (let y = 40; y < size; y += 80) {
        ctx.beginPath();
        ctx.arc(x, y, 3.5, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
    const images = new Map();
    await Promise.all([...new Set(layout.pieces.map(p => p.slug))].map(async slug => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const url = new URL(catalogue.imageURL(stickers.get(slug).image), location.href);
      // R2 permits display but does not supply CORS headers for canvas reads.
      // Only the site's own uploaded sticker files have a same-origin route.
      const upload = url.origin === 'https://pub-7c46495052a84263bb7c0bf405fecef3.r2.dev' &&
        url.pathname.match(/^\/cms\/floating-icons\/([a-z0-9-]+\.(?:jpe?g|png|webp|gif|avif))$/i);
      img.src = upload ? '/sticker-images/' + upload[1] : url.href;
      await img.decode();
      images.set(slug, img);
    }));
    const die = document.createElement('canvas');
    const mask = die.getContext('2d');
    for (const {slug, x, y, s, r} of layout.pieces) {
      const img = images.get(slug);
      const scale = s * size / Math.max(img.naturalWidth, img.naturalHeight);
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      die.width = w + 24;
      die.height = h + 24;
      mask.drawImage(img, 12, 12, w, h);
      mask.globalCompositeOperation = 'source-in';
      mask.fillStyle = 'white';
      mask.fillRect(0, 0, die.width, die.height);
      mask.globalCompositeOperation = 'source-over';
      // Expand the silhouette, then put the original artwork back on top.
      for (let i = 0; i < 4; i++) {
        const offset = i < 2 ? 5 : -5;
        mask.drawImage(die, i % 2 ? offset : 0, i % 2 ? 0 : offset);
      }
      mask.drawImage(img, 12, 12, w, h);
      ctx.save();
      ctx.translate(x * size, y * size);
      ctx.rotate(r * Math.PI / 180);
      ctx.shadowColor = '#31202a40';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 8;
      ctx.drawImage(die, -die.width / 2, -die.height / 2);
      ctx.restore();
    }
    const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!png) throw new Error('Cannot encode PNG');
    const a = document.createElement('a');
    a.download = 'my-sticker-page.png';
    a.href = URL.createObjectURL(png);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }

  $('save').onclick = async () => {
    saving = true;
    controls();
    status('making your png…');
    try {
      await download(page);
      status('your png is ready.');
    } catch {
      status('one of these images cannot be exported. try saving your page as a pdf.');
      const print = document.createElement('button');
      print.textContent = 'print page';
      print.onclick = () => window.print();
      $('status').append(print);
    } finally {
      saving = false;
      controls();
    }
  };
  turn();
  render();
})();
