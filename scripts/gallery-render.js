(() => {
  'use strict';

  const grid = document.getElementById('gallery-grid');
  const graph = document.getElementById('gallery-graph');
  const filters = document.getElementById('gallery-filters');
  const search = document.getElementById('gallery-search');
  const views = document.querySelector('.gallery-views');
  const empty = document.getElementById('gallery-empty');
  const categories = new Map(GALLERY_CATEGORIES.map(({ key, label }) => [key, label.replace(/ projects$/, '')]));
  const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
  // Preserve loaded images and one-time scroll entrances while typing a search.
  const cards = new WeakMap();
  let projects, filter, view, network;

  function read(key) {
    try { return sessionStorage.getItem('jh_gallery_' + key); } catch { return null; }
  }

  function remember(key, value) {
    try { sessionStorage.setItem('jh_gallery_' + key, value); } catch {}
  }

  function readState() {
    const params = new URLSearchParams(location.search);
    const referrer = document.referrer && new URL(document.referrer);
    const returning = referrer && referrer.origin === location.origin &&
      /^\/(projects|writeups)\//.test(referrer.pathname);
    const previous = key => returning && read(key);
    const category = params.get('category') || params.get('galleryCategory') || previous('filter');
    filter = categories.has(category) ? category : 'all';
    view = (params.get('view') || previous('view')) === 'graph' && window.createGalleryGraph ? 'graph' : 'grid';
    search.value = params.get('q') ?? (previous('query') || '');
  }

  function storeState() {
    const url = new URL(location.href);
    url.searchParams.delete('galleryCategory');
    for (const [key, value] of [['category', filter === 'all' ? '' : filter],
      ['view', view === 'grid' ? '' : view], ['q', search.value.trim()]]) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.href !== location.href) history.replaceState(history.state, '', url);
    remember('filter', filter);
    remember('view', view);
    remember('query', search.value);
  }

  function href(project) {
    const fallback = 'writeups/' + encodeURIComponent(project.slug) + '.html';
    let url;
    try { url = new URL(project.href || fallback, location.href); } catch {}
    if (!url || !['http:', 'https:'].includes(url.protocol)) return fallback;
    if (url.origin !== location.origin) return url.href;
    if (filter !== 'all') url.searchParams.set('galleryCategory', filter);
    return url.pathname + url.search + url.hash;
  }

  function setProjects(records) {
    const all = new Map(GALLERY_PROJECTS.map(p => [p.slug, p]));
    for (const item of records) {
      if (!item.slug) continue;
      if (item.hidden === true) all.delete(item.slug);
      else all.set(item.slug, { ...all.get(item.slug), ...item });
    }
    const visible = [...all.values()].filter(p => p.category !== 'misc' && p.title)
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    // Most live records duplicate the static seed. Avoid a second entrance animation.
    if (projects && visible.length === projects.length && visible.every((p, i) =>
      ['slug', 'title', 'category', 'date', 'description', 'href', 'thumb', 'related'].every(key => p[key] === projects[i][key]))) return;
    projects = visible;
    render();
  }

  function card(project, index) {
    const existing = cards.get(project);
    if (existing) {
      existing.href = href(project);
      return existing;
    }
    const anchor = document.createElement('a');
    anchor.className = 'project-card';
    anchor.href = href(project);
    anchor.dataset.category = project.category;
    anchor.dataset.slug = project.slug;
    anchor.dataset.noLightbox = '';
    anchor.innerHTML = '<div class="project-thumb"><span class="project-fallback"></span>' +
      '<span class="project-desc"></span></div>' +
      '<div class="project-info"><span class="project-title"></span>' +
      '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16 16 4M5 4h11v11"/></svg></div>' +
      '<div class="project-meta"><span></span><time></time></div>';
    const thumb = anchor.querySelector('.project-thumb');
    const title = project.title;
    anchor.querySelector('.project-title').textContent = title;
    anchor.querySelector('.project-desc').textContent = project.description || '';
    anchor.querySelector('.project-meta span').textContent = categories.get(project.category) || project.category;
    const [year, month] = String(project.date || '').split('-');
    const date = anchor.querySelector('time');
    date.textContent = [months[Number(month) - 1], year].filter(Boolean).join(' ');
    if (year) date.dateTime = project.date;
    const fallback = anchor.querySelector('.project-fallback');
    fallback.setAttribute('aria-hidden', 'true');
    fallback.textContent = title.split(' @ ')[0];
    if (project.slug === 'wind-vane') {
      fallback.innerHTML = '<svg viewBox="0 0 220 120"><circle cx="110" cy="60" r="47"/><circle cx="110" cy="60" r="42" stroke-dasharray="1 7.24"/><path d="M110 6v12m0 84v12M55 60h12m86 0h12"/><g transform="rotate(-31 110 60)"><path d="M36 60h149m-149 0 25-11-4 11 4 11zM151 60l9-13h25l-8 13 8 13h-25z"/><circle cx="110" cy="60" r="5"/></g></svg>';
    }
    if (project.thumb) {
      const image = new Image();
      image.alt = '';
      image.loading = index < 3 ? 'eager' : 'lazy';
      image.decoding = 'async';
      image.addEventListener('error', () => image.remove());
      image.addEventListener('load', () => fallback.remove());
      image.src = project.thumb;
      thumb.prepend(image);
    }
    cards.set(project, anchor);
    return anchor;
  }

  function chooseCategory(category) {
    filter = category;
    render();
  }

  // Keep the whole discipline list available, even before its first project.
  for (const { key, label } of [{ key: 'all', label: 'all' }, ...GALLERY_CATEGORIES]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'filter-pill';
    button.dataset.filter = key;
    button.append(label, document.createElement('sup'));
    filters.append(button);
  }

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const fadeWidth = () => Math.min(80, filters.clientWidth * .16);
  function updateEdges() {
    const left = filters.scrollLeft;
    const right = filters.scrollWidth - filters.clientWidth - left;
    const fade = fadeWidth();
    // Let the mask recede with the last few pixels of hidden content.
    filters.style.setProperty('--fade-left', Math.max(0, Math.min(left, fade)) + 'px');
    filters.style.setProperty('--fade-right', Math.max(0, Math.min(right, fade)) + 'px');
  }

  function revealFilter(button, smooth = true) {
    if (!button) return;
    const row = filters.getBoundingClientRect();
    const box = button.getBoundingClientRect();
    const inset = Math.min(fadeWidth() + 8, (row.width - box.width) / 2);
    const shift = Math.min(0, box.left - row.left - inset) || Math.max(0, box.right - row.right + inset);
    if (shift) filters.scrollBy({ left: shift, behavior: smooth && !reducedMotion.matches ? 'smooth' : 'instant' });
  }

  filters.addEventListener('scroll', updateEdges, { passive: true });
  filters.addEventListener('wheel', event => {
    // Leave horizontal gestures and browser zoom native. At either end the
    // next wheel tick goes straight back to scrolling the page.
    if (event.ctrlKey || event.metaKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    const max = filters.scrollWidth - filters.clientWidth;
    if (event.deltaY < 0 ? filters.scrollLeft <= 0 : filters.scrollLeft >= max - .5) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? filters.clientWidth : 1;
    event.preventDefault();
    filters.scrollLeft += event.deltaY * unit;
  }, { passive: false });
  filters.addEventListener('focusin', event => {
    if (event.target.matches(':focus-visible')) revealFilter(event.target, false);
  });
  filters.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = {
      ArrowLeft: event.target.previousElementSibling,
      ArrowRight: event.target.nextElementSibling,
      Home: filters.firstElementChild,
      End: filters.lastElementChild
    }[event.key];
    if (!next) return;
    event.preventDefault();
    next.focus({ preventScroll: true });
  });
  function resizeFilters() {
    revealFilter(filters.querySelector(':focus') || filters.querySelector('[aria-pressed=true]'), false);
    updateEdges();
  }
  if (window.ResizeObserver) new ResizeObserver(resizeFilters).observe(filters);
  else window.addEventListener('resize', resizeFilters);

  function render() {
    storeState();
    for (const button of views.querySelectorAll('button')) button.setAttribute('aria-pressed', button.dataset.view === view);
    const query = search.value.trim().toLowerCase().split(/\s+/);
    const matches = projects.filter(p => {
      const text = [p.title, p.description, p.category, categories.get(p.category), p.date].join(' ').toLowerCase();
      return query.every(term => text.includes(term));
    });
    // Count search matches before selecting a discipline so every tab stays useful.
    const counts = new Map();
    for (const p of matches) counts.set(p.category, (counts.get(p.category) || 0) + 1);
    const previous = filters.querySelector('[aria-pressed=true]');
    for (const button of filters.children) {
      const key = button.dataset.filter;
      const count = key === 'all' ? matches.length : counts.get(key) || 0;
      button.setAttribute('aria-pressed', key === filter);
      button.lastElementChild.textContent = count;
      button.setAttribute('aria-label', button.firstChild.data + ', ' + count + (count === 1 ? ' project' : ' projects'));
    }
    const active = filters.querySelector('[aria-pressed=true]');
    if (previous !== active) revealFilter(active, !!previous);
    updateEdges();
    const results = filter === 'all' ? matches : matches.filter(p => p.category === filter);
    document.getElementById('gallery-count').textContent = results.length + (results.length === 1 ? ' project' : ' projects');
    empty.hidden = results.length > 0;
    if (!results.length) empty.querySelector('p').textContent = search.value.trim()
      ? 'no projects match this search.' : 'nothing here yet — stay tuned!';
    grid.hidden = !results.length || view !== 'grid';
    graph.hidden = !results.length || view !== 'graph';
    if (!grid.hidden) grid.replaceChildren(...results.map(card));
    if (!graph.hidden) {
      network ||= window.createGalleryGraph(graph, categories, chooseCategory);
      network.show(results, href);
    }
  }

  filters.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button) chooseCategory(button.dataset.filter);
  });
  views.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || view === button.dataset.view) return;
    view = button.dataset.view;
    render();
  });
  search.addEventListener('input', render);
  empty.querySelector('button').addEventListener('click', () => {
    search.value = '';
    chooseCategory('all');
    search.focus({ preventScroll: true });
  });
  if (!window.createGalleryGraph) views.hidden = true;
  window.addEventListener('popstate', () => { readState(); render(); });
  readState();
  setProjects([]);
  if (window.JOHO_CMS) {
    window.JOHO_CMS.list('projects').then(rows => setProjects(window.JOHO_CMS.flatten(rows)))
      .catch(() => { /* The local catalogue is already visible. */ });
  }
})();
