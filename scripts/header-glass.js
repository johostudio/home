// A small displacement texture describes the curved edge of the capsule.
// It only changes with the menu's dimensions. The browser refracts the live
// backdrop, including scrolling content and stickers, without copying the page.
function lensMap(width, height, radius) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const pixels = ctx.createImageData(width, height);
  const flatX = width / 2 - radius;
  const flatY = height / 2 - radius;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = x + .5 - width / 2;
      const v = y + .5 - height / 2;
      const dx = u - Math.max(-flatX, Math.min(flatX, u));
      const dy = v - Math.max(-flatY, Math.min(flatY, v));
      const distance = Math.hypot(dx, dy);
      // Sample inward along the rounded surface normal. Bend the last few
      // pixels steeply to create the reflection around the rim.
      const edge = Math.min(1, distance / radius);
      const pull = (2.3 * edge + 12 * edge ** 5) / (distance || 1);
      const i = (y * width + x) * 4;
      pixels.data[i] = 128 - 7 * (dx * pull + u * .014);
      pixels.data[i + 1] = 128 - 7 * (dy * pull + v * .014);
      pixels.data[i + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas.toDataURL();
}

function optics(header, id) {
  // Non-Chromium engines can parse a URL here without applying it to the
  // backdrop. Keep their native saturation and blur instead.
  if (!window.chrome || !CSS.supports('backdrop-filter', 'url("#jh-bend")')) return;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
  svg.innerHTML = '<defs><filter x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">' +
    '<feImage preserveAspectRatio="none" result="lens"/>' +
    '<feDisplacementMap in="SourceGraphic" in2="lens" scale="36" xChannelSelector="R" yChannelSelector="G"/>' +
    '</filter></defs>';
  svg.querySelector('filter').id = id;
  header.append(svg);
  const image = svg.querySelector('feImage');
  let size = '';
  return (pane, blur) => {
    const { offsetWidth: width, offsetHeight: height } = pane;
    if (!width || !height || size === width + 'x' + height) return;
    size = width + 'x' + height;
    // Percentages resolve against the zero-sized SVG, not the CSS backdrop.
    image.setAttribute('width', width);
    image.setAttribute('height', height);
    const radius = Math.min(width / 2, height / 2, parseFloat(getComputedStyle(pane).borderRadius));
    image.setAttribute('href', lensMap(width, height, radius));
    pane.style.setProperty('--jh-optics', 'url("#' + id + '") saturate(158%) blur(' + blur + 'px)');
  };
}

export function mount(header) {
  const nav = header.querySelector('.jh-nav');
  const menu = header.querySelector('.jh-hamburger');
  const dropdown = header.querySelector('.jh-mobile-dropdown-inner');
  const backdrop = header.querySelector('.jh-glass');
  const lens = nav.querySelector('.jh-lens');
  const active = nav.querySelector('[aria-current]');
  const reduce = matchMedia('(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce)');
  const sizeLens = optics(header, 'jh-bend');
  const sizeDropdown = optics(header, 'jh-dropdown-bend');
  let pane, rect, spot, raf = 0;

  function select(link) {
    if (link) {
      lens.style.width = link.offsetWidth + 'px';
      lens.style.transform = 'translateX(' + link.offsetLeft + 'px)';
    }
    lens.style.opacity = link ? '1' : '0';
  }
  function restore() {
    select(nav.querySelector('a:focus-visible') || active);
  }
  function layout() {
    dim();
    pane = nav.offsetWidth ? nav : menu;
    rect = pane.getBoundingClientRect();
    lens.classList.remove('jh-sliding');
    restore();
    if (pane === nav) {
      backdrop.style.setProperty('--nav-half', rect.width / 2 + 'px');
      backdrop.style.setProperty('--nav-top', rect.top + 'px');
      backdrop.style.setProperty('--nav-bottom', rect.bottom + 'px');
    } else {
      sizeDropdown?.(dropdown, 6);
    }
    sizeLens?.(pane, 1.2);
    requestAnimationFrame(() => lens.classList.add('jh-sliding'));
  }
  layout();
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(layout);
    observer.observe(nav);
    observer.observe(menu);
    observer.observe(dropdown);
  } else {
    window.addEventListener('resize', layout);
  }
  window.addEventListener('resize', () => { rect = pane.getBoundingClientRect(); });
  nav.addEventListener('pointerover', event => {
    const link = event.target.closest('a');
    if (link && !event.buttons && event.pointerType !== 'touch') select(link);
  });
  nav.addEventListener('pointerleave', restore);
  nav.addEventListener('focusin', event => select(event.target));
  nav.addEventListener('focusout', event => select(nav.contains(event.relatedTarget) ? event.relatedTarget : active));

  // A grazing highlight follows the pointer even while another element owns
  // pointer capture. Leave the menu hit area and the drag itself untouched.
  function paint() {
    raf = 0;
    if (!spot) return;
    pane.style.setProperty('--glint-x', spot.x + 'px');
    pane.style.setProperty('--glint-y', spot.y + 'px');
    pane.classList.add('jh-lit');
    pane.classList.toggle('jh-drag-glint', spot.drag);
  }
  function dim() {
    if (!spot) return;
    spot = null;
    pane.classList.remove('jh-lit', 'jh-drag-glint');
  }
  function light(event) {
    const reach = event.buttons ? 94 : 32;
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (reduce.matches || x < -reach || x > rect.width + reach || y < -reach || y > rect.height + reach) {
      dim();
      return;
    }
    spot = { x: Math.max(0, Math.min(rect.width, x)), y: Math.max(0, Math.min(rect.height, y)), drag: !!event.buttons };
    if (!raf) raf = requestAnimationFrame(paint);
  }
  window.addEventListener('pointermove', light, { capture: true, passive: true });
  window.addEventListener('pointerup', dim, { passive: true });
  window.addEventListener('pointercancel', dim, { passive: true });
  window.addEventListener('blur', dim);
  document.documentElement.addEventListener('pointerleave', dim);
  reduce.addEventListener?.('change', dim);
}
