; (function () {
  var path = window.location.pathname;
  var inSub = path.indexOf('/projects/') !== -1 || path.indexOf('/writeups/') !== -1;
  var base = inSub ? '../' : '';
  var isArchivePage = /\/(archives|atlas|bookshelf|scrambled|cat-shelter|sticker-book)(?:\.html)?\/?$/.test(path);
  var isLightPage = path.indexOf('work') !== -1 || path.indexOf('autumn') !== -1;
  
  var isHome = (path === '/' || path.endsWith('/index.html') || path.endsWith('/index') || path === '' || path.indexOf('index') !== -1);

  var cur = '';
  if (path.indexOf('links') !== -1) cur = 'links';
  else if (path.indexOf('work') !== -1) cur = 'work';
  else if (path.indexOf('autumn') !== -1) cur = 'autumn';
  else if ((document.body && document.body.dataset.nav === 'gallery') || path.indexOf('gallery') !== -1 || path.indexOf('writeups') !== -1) cur = 'gallery';
  else if (path.indexOf('about') !== -1) cur = 'about';
  else if (path.indexOf('vancouver') !== -1 || path.indexOf('project') !== -1) cur = 'vancouver';
  else if (path.indexOf('hoshii') !== -1 || path.indexOf('music-library') !== -1) cur = 'hoshii';
  else if (path.indexOf('resume') !== -1) cur = 'resume';
  else if (isArchivePage) cur = 'archives';
  var galleryFilterStorageKey = 'jh_gallery_filter';

  function normalizeGalleryFilter(raw) {
    var value = String(raw || '').trim().toLowerCase();
    if (!value) return 'all';
    return /^[a-z0-9_-]+$/.test(value) ? value : 'all';
  }

  function readGalleryFilterFromUrl(urlLike) {
    var url;
    try {
      url = new URL(urlLike || window.location.href, window.location.href);
    } catch (err) {
      return 'all';
    }
    return normalizeGalleryFilter(url.searchParams.get('category') || url.searchParams.get('galleryCategory'));
  }

  function readStoredGalleryFilter() {
    try {
      return normalizeGalleryFilter(window.sessionStorage.getItem(galleryFilterStorageKey));
    } catch (err) {
      return 'all';
    }
  }

  function storeGalleryFilter(filter) {
    try {
      window.sessionStorage.setItem(galleryFilterStorageKey, normalizeGalleryFilter(filter));
    } catch (err) {
    }
  }

  function resolveGalleryReturnFilter() {
    var fromCurrent = readGalleryFilterFromUrl(window.location.href);
    if (fromCurrent !== 'all') return fromCurrent;

    var fromReferrer = 'all';
    try {
      if (document.referrer) {
        fromReferrer = readGalleryFilterFromUrl(document.referrer);
      }
    } catch (err) {
    }
    if (fromReferrer !== 'all') return fromReferrer;

    return readStoredGalleryFilter();
  }

  function applyGalleryBackLinkState() {
    var filter = resolveGalleryReturnFilter();
    if (filter !== 'all') {
      storeGalleryFilter(filter);
    }

    var backLinks = document.querySelectorAll('a[href]');
    for (var i = 0; i < backLinks.length; i++) {
      var link = backLinks[i];
      var text = String(link.textContent || '').toLowerCase();
      var cls = String(link.className || '');
      if (text.indexOf('back to gallery') === -1 && cls.indexOf('writeup-back') === -1) continue;

      var href = link.getAttribute('href') || '';
      if (href.indexOf('gallery') === -1) continue;
      var targetUrl;
      try {
        targetUrl = new URL(href, window.location.href);
      } catch (err) {
        continue;
      }
      targetUrl.searchParams.delete('galleryCategory');
      if (filter === 'all') {
        targetUrl.searchParams.delete('category');
      } else {
        targetUrl.searchParams.set('category', filter);
      }
      link.setAttribute('href', targetUrl.pathname + targetUrl.search + targetUrl.hash);
    }
  }

  if (path.indexOf('gallery') !== -1 || path.indexOf('writeups') !== -1 || path.indexOf('/projects/') !== -1) {
    var pageFilter = readGalleryFilterFromUrl(window.location.href);
    if (pageFilter !== 'all') {
      storeGalleryFilter(pageFilter);
    }
  }

  var style = document.createElement('style');
  style.id = 'jh-header-styles';
  style.textContent = [
    '* { font-family: "Helvetica Neue", Helvetica, Arial, sans-serif !important; }',
    '.jh-header {',
    '  position: fixed;',
    '  top: 0; left: 0; right: 0;',
    '  z-index: 9999;',
    '  display: flex;',
    '  flex-direction: column;',
    '  align-items: center;',
    '  padding-top: 26px;',
    '  padding-bottom: 1.75rem;',
    '  pointer-events: none;',
    '  --jh-tint: 7, 16, 33;',
    '  --jh-depth: 0;',
    '  overflow: visible;',
    '}',
    '',
    '.jh-header-top {',
    '  position: relative;',
    '  display: flex;',
    '  align-items: center;',
    '  justify-content: center;',
    '  width: 100%;',
    '  padding: 0 1rem;',
    '}',
    '',
    // Each layer samples the page independently. The wrapper itself must
    // remain transparent and unfiltered or it becomes a new backdrop root.
    `
    :root { --jh-glass-height: 196px; }
    #writeup-body > :is(h1, h2, h3) { scroll-margin-top: var(--jh-glass-height); }
    .jh-glass {
      position: absolute;
      z-index: -1;
      inset: 0 0 auto;
      height: var(--jh-glass-height);
      pointer-events: none;
    }
    .jh-glass > span, .jh-glass::after {
      position: absolute;
      inset: 0;
      opacity: var(--jh-depth);
      transition: opacity 180ms ease-out;
    }
    .jh-glass::after {
      content: "";
      background: linear-gradient(to bottom,
        rgba(var(--jh-tint), .98), rgba(var(--jh-tint), .94) 43%,
        rgba(var(--jh-tint), .78) 60%, rgba(var(--jh-tint), .18) 86%, transparent);
    }
    @supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) and
              ((mask-image: linear-gradient(black, transparent)) or (-webkit-mask-image: linear-gradient(black, transparent))) {
      .jh-glass > span {
        -webkit-backdrop-filter: blur(var(--radius));
        backdrop-filter: blur(var(--radius));
        -webkit-mask-image: var(--falloff);
        mask-image: var(--falloff);
      }
      .jh-glass > span:nth-child(1) {
        --radius: 3px;
        --falloff: linear-gradient(black 56%, rgba(0,0,0,.55) 78%, transparent);
      }
      .jh-glass > span:nth-child(2) {
        --radius: 8px;
        --falloff: linear-gradient(black 40%, transparent 85%);
      }
      .jh-glass > span:nth-child(3) {
        --radius: 17px;
        --falloff: linear-gradient(black 18%, transparent 68%);
      }
      .jh-glass::after {
        background: linear-gradient(to bottom,
          rgba(var(--jh-tint), .80), rgba(var(--jh-tint), .63) 40%,
          rgba(var(--jh-tint), .43) 60%, rgba(var(--jh-tint), .08) 86%, transparent);
      }
    }
    /* Let the menu see the moving page through the existing progressive
       blur. Both edges of this opening terminate inside the glass rim. */
    @media (min-width: 769px) {
      @supports (mask-composite: intersect) {
        .jh-glass {
          --left: calc(50% - var(--nav-half, 0px));
          --right: calc(50% + var(--nav-half, 0px));
          --cut-x: linear-gradient(to right, black var(--left), transparent calc(var(--left) + 18px),
            transparent calc(var(--right) - 18px), black var(--right));
          --cut-y: linear-gradient(to bottom, black var(--nav-top, 0px), transparent calc(var(--nav-top, 0px) + 4px),
            transparent calc(var(--nav-bottom, 0px) - 4px), black var(--nav-bottom, 0px));
        }
        .jh-glass > span {
          mask-image: var(--falloff), var(--cut-x), var(--cut-y);
          mask-composite: intersect, add;
        }
        .jh-glass::after {
          mask-image: var(--cut-x), var(--cut-y);
          mask-composite: add;
        }
      }
    }
    @media (max-width: 768px) {
      :root { --jh-glass-height: 128px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .jh-header .jh-glass > span, .jh-header .jh-glass::after,
      .jh-header .jh-mobile-dropdown { transition: none; }
    }
    @media (prefers-reduced-transparency: reduce) {
      .jh-glass > span { display: none; }
      .jh-glass::after { mask-image: none; background: linear-gradient(rgb(var(--jh-tint)) 65%, transparent); }
    }
    `,
    '.jh-home-header .jh-logo { color: #000 !important; }',
    '.jh-home-header { --jh-tint: 255, 255, 255; }',
    '.jh-archives-header { --jh-tint: 0, 0, 0; }',
    '.home-dark-clocks .clock-container { color: rgba(0, 0, 0, 0.5) !important; }',
    '.home-dark-clocks .clock-label { color: rgba(0, 0, 0, 0.4) !important; }',
    '.home-dark-clocks .clock-time { color: rgba(0, 0, 0, 0.6) !important; }',
    '.home-dark-clocks .clock-date { color: rgba(0, 0, 0, 0.4) !important; }',
    '',
    '.jh-logo {',
    '  pointer-events: auto;',
    '  text-decoration: none;',
    '  display: inline-flex;',
    '  align-items: center;',
    '  gap: 0.45rem;',
    '  font-size: 1.65rem;',
    '  font-weight: normal;',
    '  letter-spacing: -0.09em;',
    '  text-transform: lowercase;',
    '  color: #e6eef6;',
    '  line-height: 1;',
    '}',
    '',
    '.jh-logo img {',
    '  height: 1.4em;',
    '  width: auto;',
    '  display: inline-block;',
    '  image-rendering: auto;',
    '}',
    '',
    `
    /* Keep the text and focus ring above the glass. The lens samples the
       page on a separate layer so the links themselves are never distorted. */
    .jh-header {
      --jh-ink: 245, 248, 255;
      --jh-pane: 12, 23, 42;
      --jh-strength: .52;
      --jh-gloss: .16;
      --jh-outline: rgba(2, 7, 16, .38);
      --jh-shadow: rgba(0, 3, 12, .22);
      --jh-tab: rgba(237, 245, 255, .13);
    }
    .jh-archives-header { --jh-pane: 18, 18, 20; }
    .jh-home-header {
      --jh-ink: 7, 12, 22;
      --jh-pane: 239, 243, 248;
      --jh-strength: .53;
      --jh-gloss: .52;
      --jh-outline: rgba(18, 30, 56, .12);
      --jh-shadow: rgba(12, 21, 42, .13);
      --jh-tab: rgba(255,255,255,.53);
    }
    .jh-pane {
      z-index: 1;
      border-radius: 999px;
      pointer-events: auto;
      color: rgb(var(--jh-ink));
      box-shadow: 0 0 0 .7px var(--jh-outline), 0 3px 8px -3px var(--jh-shadow),
                  0 10px 32px -8px var(--jh-shadow);
    }
    .jh-pane::before, .jh-pane::after {
      content: "";
      position: absolute;
      inset: 0;
      border-radius: inherit;
      pointer-events: none;
      transition: transform .42s cubic-bezier(.25,1.55,.44,1);
    }
    .jh-pane::before {
      z-index: -1;
      background:
        linear-gradient(167deg, rgba(255,255,255,var(--jh-gloss)), transparent 32% 74%, rgba(219,232,255,.08)),
        rgba(var(--jh-pane), var(--jh-strength));
      -webkit-backdrop-filter: saturate(155%) blur(5px);
      backdrop-filter: var(--jh-optics, saturate(155%) blur(5px));
      box-shadow: inset 0 0 0 1px rgba(255,255,255,var(--jh-gloss)),
        inset 1px 1.4px 1px -.6px rgba(255,255,255,.54),
        inset -1px -1.5px 1px -1px rgba(255,255,255,.43),
        inset 0 -4px 9px -6px rgba(166,202,255,.35);
    }
    .jh-pane::after {
      opacity: 0;
      background: radial-gradient(ellipse 90px 34px at var(--glint-x, 50%) var(--glint-y, 0%),
          rgba(255,255,255,.21), transparent),
        radial-gradient(ellipse 75px 2px at var(--glint-x, 50%) 1px, rgba(255,255,255,.9), transparent),
        radial-gradient(ellipse 60px 3px at var(--glint-x, 50%) 100%, rgba(210,234,255,.64), transparent);
      transition: opacity .32s ease-out, transform .42s cubic-bezier(.25,1.55,.44,1);
    }
    .jh-pane.jh-lit::after, .jh-hamburger:hover::after { opacity: 1; }
    .jh-drag-glint::before, .jh-drag-glint::after { transform: scale(1.008, 1.07); }
    .jh-drag-glint::after {
      box-shadow: inset 0 .8px 1px rgba(255,255,255,.44), inset 0 -1px 1px rgba(210,234,255,.36);
    }
    .jh-nav {
      position: relative;
      display: flex;
      align-items: center;
      padding: 5px;
      margin-top: .6rem;
    }
    .jh-nav a, .jh-mobile-dropdown-inner a {
      position: relative;
      z-index: 2;
      font-size: .84rem;
      font-weight: 400;
      letter-spacing: -.015em;
      text-transform: lowercase;
      color: rgba(var(--jh-ink),.82);
      text-shadow: 0 1px 3px rgba(var(--jh-pane),.8);
      text-decoration: none;
      transition: color .18s;
      border-radius: 999px;
      -webkit-tap-highlight-color: transparent;
    }
    .jh-nav a { padding: 0 14px; line-height: 34px; }
    .jh-pane a:is(:hover, :focus-visible, .jh-cur) { color: rgb(var(--jh-ink)); }
    .jh-pane a:focus-visible, .jh-hamburger:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: 1px;
    }
    .jh-lens {
      position: absolute;
      z-index: 1;
      left: 0;
      top: 5px;
      bottom: 5px;
      border-radius: inherit;
      pointer-events: none;
      opacity: 0;
      background: var(--jh-tab);
      box-shadow: inset 0 .9px .7px rgba(255,255,255,.37), inset 0 -.7px 1px rgba(255,255,255,.24),
                  0 1px 5px var(--jh-shadow);
    }
    .jh-lens.jh-sliding {
      transition: transform .46s cubic-bezier(.2,.86,.25,1.12), width .36s cubic-bezier(.2,.82,.28,1.14), opacity .2s;
    }
    .jh-nav:active .jh-lens { scale: .96 .91; }
    .jh-hamburger {
      display: none;
      background: none;
      border: none;
      position: absolute;
      top: 50%;
      right: 14px;
      transform: translateY(-50%);
      width: 42px;
      height: 42px;
      padding: 0;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
    }
    .jh-hamburger span {
      position: absolute;
      left: 13px; top: 20px;
      width: 16px; height: 1.5px;
      border-radius: 2px;
      background: currentColor;
      transition: transform .32s cubic-bezier(.22,.8,.3,1.18);
    }
    .jh-hamburger span:first-child { transform: translateY(-3px); }
    .jh-hamburger span:last-child { transform: translateY(3px); }
    .jh-hamburger[aria-expanded=true] span:first-child { transform: rotate(45deg); }
    .jh-hamburger[aria-expanded=true] span:last-child { transform: rotate(-45deg); }
    .jh-mobile-dropdown { display: none; }
    @media (max-width: 768px) {
      .jh-header { padding: 20px 0 1rem; }
      .jh-nav { display: none; }
      .jh-hamburger { display: block; }
      .jh-mobile-dropdown {
        display: block;
        position: absolute;
        top: calc(100% - 1rem);
        right: 14px;
        width: min(240px, calc(100vw - 28px));
        margin-top: 12px;
        visibility: hidden;
        opacity: 0;
        transform-origin: calc(100% - 21px) top;
        transform: translateY(-8px) scale(.88,.73);
        transition: transform .32s cubic-bezier(.2,.85,.18,1.07), opacity .18s, visibility 0s .32s;
      }
      .jh-mobile-dropdown.jh-open {
        visibility: visible;
        opacity: 1;
        transform: none;
        transition-delay: 0s;
      }
      .jh-mobile-dropdown-inner {
        position: relative;
        display: flex;
        flex-direction: column;
        border-radius: 26px;
        --jh-strength: .72;
        --jh-optics: saturate(155%) blur(14px);
        padding: 7px;
      }
      .jh-mobile-dropdown-inner a {
        font-size: 15px;
        line-height: 44px;
        padding: 0 17px;
      }
      .jh-mobile-dropdown-inner a:is(.jh-cur, :hover, :focus-visible) {
        background: var(--jh-tab);
      }
    }
    @media (max-width: 768px) and (max-height: 418px) {
      .jh-mobile-dropdown { width: min(380px, calc(100vw - 28px)); }
      .jh-mobile-dropdown-inner { display: grid; grid-template-columns: 1fr 1fr; }
    }
    @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
      .jh-pane::before { background: rgba(var(--jh-pane),.95); }
    }
    @media (prefers-reduced-motion: reduce) {
      .jh-pane, .jh-pane *, .jh-pane::before, .jh-pane::after, .jh-mobile-dropdown { transition: none !important; }
      .jh-mobile-dropdown, .jh-nav:active .jh-lens { scale: none; }
    }
    @media (prefers-reduced-transparency: reduce) {
      .jh-pane::before {
        -webkit-backdrop-filter: none;
        backdrop-filter: none;
        background: rgb(var(--jh-pane));
      }
      .jh-pane::after { display: none; }
    }
    `,
    'main h1, section h1, .writeup-header h1, .gallery-header h1, .archives-title h1, .photo-header h1 {',
    '  font-family: "Helvetica Neue", Helvetica, Arial, sans-serif !important;',
    '  font-weight: 400 !important;',
    '  text-transform: lowercase !important;',
    '  letter-spacing: -0.09em !important;',
    '  font-size: clamp(2.45rem, 5.1vw, 3.85rem) !important;',
    '  line-height: 0.94 !important;',
    '}',
    'main h2, section h2, .writeup-header h2, .gallery-header h2 {',
    '  font-family: "Helvetica Neue", Helvetica, Arial, sans-serif !important;',
    '  font-weight: 400 !important;',
    '  text-transform: lowercase !important;',
    '  letter-spacing: -0.06em !important;',
    '}',
    'main h3, section h3 {',
    '  font-family: "Helvetica Neue", Helvetica, Arial, sans-serif !important;',
    '  font-weight: 400 !important;',
    '  text-transform: lowercase !important;',
    '  letter-spacing: -0.05em !important;',
    '}',
    '',
  ].join('\n');

  document.head.appendChild(style);

  var items = [
    { key: 'work', label: 'work', href: base + 'work' },
    { key: 'autumn', label: 'autumn', href: base + 'autumn' },
    { key: 'gallery', label: 'gallery', href: base + 'gallery' },
    { key: 'archives', label: 'archives', href: base + 'archives' },
    { key: 'hoshii', label: 'ihsoh', href: base + 'hoshii' },
    { key: 'resume', label: 'resume', href: base + 'resume' },
    { key: 'about', label: 'about', href: base + 'about' }
  ];

  var navLinks = items.map(function (item) {
    var cls = item.key === cur ? ' class="jh-cur" aria-current="page"' : '';
    return '<a href="' + item.href + '"' + cls + '>' + item.label + '</a>';
  }).join('');

  var header = document.createElement('header');
  header.className = 'jh-header';
  if (isHome || isLightPage) {
    header.className += ' jh-home-header';
  }
  if (isArchivePage && !isHome) {
    header.className += ' jh-archives-header';
  }
  header.innerHTML =
    '<div class="jh-glass" aria-hidden="true"><span></span><span></span><span></span></div>' +
    '<div class="jh-header-top">' +
    '<a class="jh-logo" href="' + base + '.">' +
    '<img src="' + base + 'favicon-32x32.png" alt="" ' +
    'onerror="this.style.display=\'none\'">' +
    'johostudio' +
    '</a>' +
    '<button type="button" class="jh-hamburger jh-pane" aria-label="Menu" aria-expanded="false" aria-controls="jh-pages"><span></span><span></span></button>' +
    '</div>' +
    '<nav class="jh-nav jh-pane" aria-label="Main navigation"><span class="jh-lens" aria-hidden="true"></span>' + navLinks + '</nav>' +
    '<div class="jh-mobile-dropdown" id="jh-pages" inert>' +
    '<nav class="jh-mobile-dropdown-inner jh-pane" aria-label="Main navigation">' + navLinks + '</nav>' +
    '</div>';

  var hamburger = header.querySelector('.jh-hamburger');
  var dropdown = header.querySelector('.jh-mobile-dropdown');
  function menu(open) {
    dropdown.classList.toggle('jh-open', open);
    dropdown.toggleAttribute('inert', !open);
    hamburger.setAttribute('aria-expanded', String(open));
  }
  hamburger.addEventListener('click', function () {
    menu(!dropdown.classList.contains('jh-open'));
  });
  document.addEventListener('click', function (event) {
    if (dropdown.classList.contains('jh-open') && !hamburger.contains(event.target)) menu(false);
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && dropdown.classList.contains('jh-open')) {
      menu(false);
      hamburger.focus({ preventScroll: true });
    }
  });
  header.addEventListener('focusout', function (event) {
    if (event.relatedTarget && !header.contains(event.relatedTarget)) menu(false);
  });
  matchMedia('(max-width: 768px)').addEventListener?.('change', function () { menu(false); });

  if (!window.__jhImageLightboxInit) {
    window.__jhImageLightboxInit = true;

    var imageLightbox = null;
    var imageLightboxImg = null;

    function ensureImageLightbox() {
      if (imageLightbox) return;

      if (!document.getElementById('jh-image-lightbox-style')) {
        var lightboxStyle = document.createElement('style');
        lightboxStyle.id = 'jh-image-lightbox-style';
        lightboxStyle.textContent = [
          'body.jh-image-lightbox-open { overflow: hidden !important; touch-action: none; }',
          '#jh-image-lightbox {',
          '  position: fixed;',
          '  inset: 0;',
          '  z-index: 20000;',
          '  display: flex;',
          '  align-items: center;',
          '  justify-content: center;',
          '  padding: clamp(14px, 4vw, 34px);',
          '  background: rgba(3, 7, 12, 0.92);',
          '  backdrop-filter: blur(8px);',
          '  -webkit-backdrop-filter: blur(8px);',
          '  opacity: 0;',
          '  pointer-events: none;',
          '  transition: opacity 0.2s ease;',
          '}',
          '#jh-image-lightbox.open { opacity: 1; pointer-events: auto; }',
          '#jh-image-lightbox img {',
          '  max-width: min(96vw, 1800px);',
          '  max-height: 90vh;',
          '  width: auto;',
          '  height: auto;',
          '  border-radius: 10px;',
          '  box-shadow: 0 28px 54px rgba(0, 0, 0, 0.5);',
          '  cursor: zoom-out;',
          '}',
          '#jh-image-lightbox .jh-image-lightbox-close {',
          '  position: absolute;',
          '  right: clamp(10px, 2vw, 22px);',
          '  top: clamp(10px, 2vw, 22px);',
          '  border: 1px solid rgba(255, 255, 255, 0.2);',
          '  background: rgba(8, 13, 20, 0.78);',
          '  color: rgba(230, 238, 246, 0.95);',
          '  border-radius: 999px;',
          '  padding: 8px 12px;',
          '  font-size: 12px;',
          '  letter-spacing: 0.06em;',
          '  text-transform: uppercase;',
          '  cursor: pointer;',
          '}',
          '.jh-logo img { cursor: default !important; }',
          'img:not([data-no-lightbox]) { cursor: zoom-in; }',
          '#jh-image-lightbox img { cursor: zoom-out !important; }'
        ].join('\n');
        document.head.appendChild(lightboxStyle);
      }

      imageLightbox = document.createElement('div');
      imageLightbox.id = 'jh-image-lightbox';
      imageLightbox.setAttribute('role', 'dialog');
      imageLightbox.setAttribute('aria-modal', 'true');
      imageLightbox.setAttribute('aria-label', 'Expanded image view');
      imageLightbox.innerHTML =
        '<button class="jh-image-lightbox-close" type="button" aria-label="Close image">close</button>' +
        '<img src="" alt="Expanded image" loading="eager">';

      if (document.body) {
        document.body.appendChild(imageLightbox);
      } else {
        document.addEventListener('DOMContentLoaded', function () {
          document.body.appendChild(imageLightbox);
        });
      }

      imageLightboxImg = imageLightbox.querySelector('img');

      imageLightbox.addEventListener('click', function (event) {
        if (!imageLightbox.classList.contains('open')) return;
        if (event.target === imageLightbox || event.target === imageLightboxImg || event.target.closest('.jh-image-lightbox-close')) {
          closeImageLightbox();
        }
      });
    }

    function openImageLightbox(src, alt) {
      if (!src) return;
      ensureImageLightbox();
      imageLightboxImg.src = src;
      imageLightboxImg.alt = alt || 'Expanded image';
      imageLightbox.classList.add('open');
      document.body.classList.add('jh-image-lightbox-open');
    }

    function closeImageLightbox() {
      if (!imageLightbox || !imageLightbox.classList.contains('open')) return;
      imageLightbox.classList.remove('open');
      document.body.classList.remove('jh-image-lightbox-open');
      setTimeout(function () {
        if (imageLightbox && !imageLightbox.classList.contains('open') && imageLightboxImg) {
          imageLightboxImg.removeAttribute('src');
        }
      }, 220);
    }

    document.addEventListener('click', function (event) {
      var target = event.target;
      if (!target || !target.closest) return;

      var img = target.closest('img');
      if (!img) return;
      if (img.closest('#jh-image-lightbox')) return;
      if (img.closest('.jh-logo')) return;
      if (img.closest('#lb') || img.closest('#gallery-modal')) return;
      if (img.closest('button, [role="button"], label, input, textarea, select')) return;
      if (img.closest('[data-no-lightbox]')) return;
      if (img.getAttribute('data-no-lightbox') === 'true') return;

      var src = img.currentSrc || img.getAttribute('src') || '';
      if (!src) return;

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      openImageLightbox(src, img.getAttribute('alt') || 'Expanded image');
    }, true);

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        closeImageLightbox();
      }
    });

    ensureImageLightbox();
  }

  var homeOverlay;
  var previousDepth = -1;
  var headerScrollTick = false;
  function updateScroll() {
    headerScrollTick = false;
    var y = Math.max(window.scrollY || 0, homeOverlay ? homeOverlay.scrollTop : 0);
    var depth = Math.min(1, y / 72);
    if (depth === previousDepth) return;
    previousDepth = depth;
    header.style.setProperty('--jh-depth', depth.toFixed(3));
    header.classList.toggle('jh-scrolled', y > 0);
  }
  function scheduleHeaderScroll() {
    if (headerScrollTick) return;
    headerScrollTick = true;
    requestAnimationFrame(updateScroll);
  }
  window.addEventListener('scroll', scheduleHeaderScroll, { passive: true });
  window.addEventListener('pageshow', scheduleHeaderScroll);
  if (isHome) {
    document.addEventListener('DOMContentLoaded', function () {
      homeOverlay = document.getElementById('home-overlay');
      if (homeOverlay) homeOverlay.addEventListener('scroll', scheduleHeaderScroll, { passive: true });
      updateScroll();
    });
  }
  updateScroll();

  if (document.body) {
    document.body.insertBefore(header, document.body.firstChild);
  } else {
    document.addEventListener('DOMContentLoaded', function () {
      document.body.insertBefore(header, document.body.firstChild);
    });
  }

  // The links and static glass stay usable if the optical enhancement cannot load.
  import('./header-glass.js').then(function (glass) { glass.mount(header); })
    .catch(function () { /* The CSS backdrop and native links remain available. */ });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyGalleryBackLinkState);
  } else {
    applyGalleryBackLinkState();
  }
})();
