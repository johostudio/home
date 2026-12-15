// Page transitions and one-time entrances for public portfolio content.
(function () {
  const DURATION = 340; // should match --page-transition
  const root = document.documentElement;
  const body = document.body;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const query = new URLSearchParams(location.search);
  const editing = query.get('editor') === '1' || (self !== top && query.has('home-preview'));
  if (motion.matches || editing) {
    root.classList.add('page-transition-ready');
    return;
  }

  function watchEntrances() {
    if (!window.IntersectionObserver || !Element.prototype.animate ||
        /-(admin|editor)(?:\.html)?\/?$/.test(location.pathname)) return;

    // Target content, never whole page wrappers. In particular, maps, sticky
    // navigation, draggable stickers, the film and graph have their own motion.
    const selector = [
      '.home-socials, .home-tagline, .home-bio-list > li, .home-credit',
      '.work-link, .autumn-preview-bar, .autumn-item, .gallery-header, .gallery-tools, .project-card',
      'main > section > h1, main > section > p, main > section > .project-title-link',
      'main > div > h1, main > div > h1 + p, main > section > div > article',
      '#about-content > p, .about-socials > a, .links-icon, #contact > h2',
      '.archives-title, .archives-link, .atlas-controls, .cat-card, .cat-controls',
      '.books-controls, .book-card, .library-header, .library-controls, .release',
      '.song-catalogue > h3, .song-rec-form, .song-rec-item, .hsoh-subtitle, .hsoh-link, #playerWrap, #monthly-caption',
      '.resume-section > :is(h1, .meta, .section-title, .bio-text, .entry, .contact-row, .skills-list)',
      '.photo-header, .photo-card, .writeup-back, .writeup-header, .writeup-cover',
      '.writeup-body > :is(h1,h2,h3,h4,p,ul,ol,blockquote,figure,pre,img)',
      'body > footer, main > footer, main > section > footer'
    ].join(',');
    const lists = '#home-overlay, #gallery-grid, #autumn-grid, #library-grid, #books-grid, #photo-grid, #song-rec-list, #resume-content, #writeup-body';
    const seen = new WeakSet();
    const pending = new Set();
    const playing = new Map();

    // Content stays visible without JS, while waiting for the observer, and
    // whenever a keyboard user focuses it. Individual translate leaves each
    // card's existing tilt and hover transform intact.
    const viewport = new IntersectionObserver(entries => {
      const arrivals = entries.filter(({ target: el, isIntersecting }) => {
        if (!isIntersecting) return false;
        viewport.unobserve(el);
        pending.delete(el);
        if (!el.isConnected || seen.has(el) || motion.matches) return false;
        seen.add(el);
        return !el.matches(':focus-within, :target') && !/^(fixed|sticky)$/.test(getComputedStyle(el).position);
      });
      arrivals.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top ||
        a.boundingClientRect.left - b.boundingClientRect.left);
      arrivals.forEach(({ target: el }, i) => {
        const card = el.matches('.project-card, .book-card, .release, .photo-card, .autumn-item');
        const animation = el.animate(card ? [
          { opacity: 0, translate: '0 23px', scale: '.965' },
          { translate: '0 0', scale: '1' }
        ] : [{ opacity: 0, translate: '0 15px' }, { translate: '0 0' }], {
          id: 'jh-enter', duration: 580, delay: Math.min(i * 48, 210),
          easing: 'cubic-bezier(.2,.75,.2,1)', fill: 'backwards'
        });
        playing.set(el, animation);
        animation.onfinish = animation.oncancel = () => playing.delete(el);
      });
    }, { rootMargin: '0px 0px 10px' });

    function observe(el) {
      if (seen.has(el) || pending.has(el) || el.closest('[data-no-motion], [data-reveal], [data-sticker-layer], dialog')) return;
      pending.add(el);
      viewport.observe(el);
    }

    // Only watch collections that get replaced after a CMS fetch or a filter
    // change. Map tiles, clocks, canvases and playback never need a rescan.
    const updates = new MutationObserver(records => {
      for (const el of pending) {
        if (!el.isConnected) {
          viewport.unobserve(el);
          pending.delete(el);
        }
      }
      for (const record of records) {
        for (const el of record.addedNodes) {
          if (el.nodeType !== 1 || !el.isConnected) continue;
          if (el.matches(selector)) observe(el);
          else el.querySelectorAll(selector).forEach(observe);
        }
      }
    });
    document.querySelectorAll(selector).forEach(observe);
    document.querySelectorAll(lists).forEach(list => updates.observe(list, { childList: true, subtree: true }));

    function showFocused(event) {
      for (let el = event.target; el; el = el.parentElement) playing.get(el)?.cancel();
    }
    document.addEventListener('focusin', showFocused);
    motion.addEventListener?.('change', () => {
      viewport.disconnect();
      updates.disconnect();
      pending.clear();
      playing.forEach(animation => animation.cancel());
      document.removeEventListener('focusin', showFocused);
    }, { once: true });
  }

  // Prepare enter animation
  function playEnter() {
    body.classList.add('page-enter');
    // next frame, add active so CSS transition runs
    requestAnimationFrame(() => {
      body.classList.add('page-enter-active');
    });
    // cleanup after animation
    setTimeout(() => {
      body.classList.remove('page-enter', 'page-enter-active');
    }, DURATION + 60);
  }

  // Play exit animation then navigate
  function navigateWithExit(href) {
    // don't double-trigger
    if (body.classList.contains('page-exit')) return;
    body.classList.add('page-exit');
    requestAnimationFrame(() => body.classList.add('page-exit-active'));
    setTimeout(() => {
      window.location.href = href;
    }, DURATION);
  }

  // Intercept clicks on same-origin internal links
  function onDocumentClick(e) {
    if (e.defaultPrevented || motion.matches) return;
    const a = e.target.closest('a');
    if (!a || a.hasAttribute('download')) return;
    const href = a.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;

    // external or target="_blank" or download or hash-only → allow default
    try {
      const url = new URL(href, location.href);
      if (a.target === '_blank' || url.origin !== location.origin) return;
      if (url.hash && url.pathname === location.pathname) return; // in-page anchor
    } catch (err) {
      return; // malformed URL → do nothing
    }

    // allow modifier-clicks (open in new tab)
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

    e.preventDefault();
    navigateWithExit(href);
  }

  // init
  document.addEventListener('DOMContentLoaded', () => {
    // mark ready (opt-in if needed)
    root.classList.add('page-transition-ready');
    playEnter();
    watchEntrances();
    // Native Enter already dispatches a click. Let local handlers consume
    // jump links, gallery controls and preview taps before starting a fade.
    document.addEventListener('click', onDocumentClick);
  });

  window.addEventListener('pageshow', event => {
    if (event.persisted) body.classList.remove('page-exit', 'page-exit-active');
  });
})();
