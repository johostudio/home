// The solid branches connect disciplines. Dotted links follow a shared story,
// technique or subject across projects, independent of their publication date.
window.createGalleryGraph = function (root, categories, chooseCategory) {
  'use strict';
  const stage = root.querySelector('#graph-stage');
  const world = root.querySelector('#graph-world');
  const svg = world.querySelector('svg');
  const help = root.querySelector('#graph-help');
  const hint = help.textContent;
  const links = [
    ['instagram-moments-ui', 'instagram-moments-film', 'SparkJam 2026'],
    ['bioboat', 'wind-vane', 'sustainable engineering'],
    ['wind-vane', 'carbon-compass', 'sustainability'],
    ['carbon-compass', 'verdant', 'climate mapping'],
    ['carbon-compass', 'bussin', 'route planning'],
    ['johostudio-site', 'nullspace', 'web development'],
    ['johostudio-site', 'instagram-moments-ui', 'web interfaces'],
    ['memoir-002', 'memoir-003', 'memoir series'],
    ['old-photos', 'a-little-dim-sum', 'stories across generations'],
    ['old-photos', 'photography-client', 'photography'],
    ['newjeans-right-now', 'a-little-dim-sum', 'typography on film'],
    ['photography-client', 'instagram-moments-film', 'camera work']
  ];
  const pointers = new Map();
  const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
  let nodes, edges, width, height, zoom, x, y, homeZoom, gesture, moved, active;

  function addNode(id, category, title, project, href) {
    const el = document.createElement(project ? 'a' : 'button');
    el.innerHTML = '<span class="node-orb" aria-hidden="true"></span><span class="node-label"></span>';
    el.className = 'graph-node' + (project ? '' : ' cluster');
    el.dataset.category = category;
    el.dataset.noLightbox = '';
    el.lastElementChild.textContent = title;
    const name = project ? title + ' · ' + (categories.get(category) || category) : 'Filter by ' + title;
    el.setAttribute('aria-label', name);
    el.title = name;
    if (project) {
      el.href = href(project);
      el.dataset.slug = id;
      el.draggable = false;
      const icon = el.firstElementChild;
      icon.textContent = title.split(/\s+/).slice(0, 2).map(word => word[0]).join('');
      if (project.thumb) {
        const image = new Image();
        image.alt = '';
        image.draggable = false;
        image.addEventListener('error', () => image.remove());
        image.src = project.thumb;
        icon.append(image);
      }
    } else {
      el.type = 'button';
      el.addEventListener('click', () => chooseCategory(category));
    }
    world.append(el);
    const node = { id, el, category, project, title, adjacent: new Set() };
    nodes.set(id, node);
    el.style.setProperty('--delay', Math.min(nodes.size, 16) * 18 + 'ms');
    el.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'touch' && !gesture) highlight(node);
    });
    el.addEventListener('pointerleave', () => { if (!gesture) highlight(null); });
    el.addEventListener('focus', () => {
      if (pointers.size || !el.matches(':focus-visible')) return;
      const box = el.getBoundingClientRect();
      const frame = stage.getBoundingClientRect();
      if (box.left < frame.left || box.right > frame.right || box.top < frame.top || box.bottom > frame.bottom) {
        x = width / 2 - node.x * zoom;
        y = height / 2 - node.y * zoom;
        camera();
      }
      highlight(node);
    });
    el.addEventListener('blur', () => highlight(null));
    return node;
  }

  function connect(from, to, reason) {
    const a = nodes.get(from), b = nodes.get(to);
    if (!a || !b || a === b || a.adjacent.has(b)) return;
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('class', reason ? 'graph-edge bridge' : 'graph-edge');
    svg.append(line);
    edges.push({ a, b, line, reason });
    a.adjacent.add(b);
    b.adjacent.add(a);
  }

  function highlight(node) {
    if (node === active) return;
    active = node;
    const topics = new Set();
    for (const item of nodes.values()) {
      item.el.classList.toggle('is-active', item === node);
      item.el.classList.toggle('is-dim', !!node && item !== node && !node.adjacent.has(item));
    }
    for (const edge of edges) {
      const related = edge.a === node || edge.b === node;
      if (related && edge.reason) {
        topics.add(edge.reason === true ? (node === edge.a ? edge.b : edge.a).title : edge.reason);
      }
      edge.line.classList.toggle('is-connected', related);
      edge.line.classList.toggle('is-dim', !!node && !related);
    }
    help.textContent = node ? [node.title, ...topics].join(' · ') : hint;
  }

  function position(node) {
    node.el.style.left = node.x + 'px';
    node.el.style.top = node.y + 'px';
  }

  function drawEdges() {
    for (const { a, b, line } of edges) {
      line.setAttribute('x1', a.x);
      line.setAttribute('y1', a.y);
      line.setAttribute('x2', b.x);
      line.setAttribute('y2', b.y);
    }
  }

  function camera() {
    world.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + zoom + ')';
  }

  function zoomAt(next, point = { x: width / 2, y: height / 2 }) {
    next = clamp(next, homeZoom * .55, 3.5);
    x = point.x - (point.x - x) * next / zoom;
    y = point.y - (point.y - y) * next / zoom;
    zoom = next;
    camera();
  }

  function layout() {
    if (!nodes || root.hidden) return;
    width = stage.clientWidth;
    height = stage.clientHeight;
    const items = [...nodes.values()];
    const narrow = width < 660;
    const label = Math.max(...items.map(n => n.el.offsetWidth));
    const columns = Math.max(3, Math.floor(width / (label + 10)));
    // Use a taller logical canvas for larger collections, then fit it to screen.
    const w = Math.max(width, columns * (label + 7));
    const h = Math.max(height, Math.ceil(items.length / columns) * (narrow ? 79 : 95));
    const pad = label / 2 + 6;
    const centers = narrow
      ? { engineering: [.33, .13], 'ui-ux': [.63, .43], videography: [.39, .75],
          photography: [.96, .68], 'motion-graphics': [.96, .96] }
      : { engineering: [.20, .27], 'ui-ux': [.33, .74], videography: [.75, .35],
          photography: [.67, .92], 'motion-graphics': [.95, .84] };
    const groups = [...new Set(items.map(n => n.category))];
    const columnsOfGroups = Math.ceil(Math.sqrt(groups.length * w / h));
    // Seed connected projects around their subject and relax colliding labels.
    groups.forEach((category, i) => {
      const children = items.filter(n => n.category === category && n.project);
      const hub = nodes.get('#' + category);
      const theta = i * Math.PI * 2 / groups.length;
      const cx = groups.length <= 2 ? .5 + (groups.length === 1 || narrow ? 0 : .27 * Math.cos(theta))
        : (centers[category]?.[0] ?? ((i % columnsOfGroups) + .5) / columnsOfGroups);
      const cy = groups.length <= 2 ? .5 + (groups.length === 1 || !narrow ? 0 : .27 * Math.cos(theta))
        : (centers[category]?.[1] ?? (Math.floor(i / columnsOfGroups) + .5) / Math.ceil(groups.length / columnsOfGroups));
      const centerX = pad + (w - 2 * pad) * cx, centerY = 28 + (h - 90) * cy;
      if (hub) Object.assign(hub, { x: centerX, y: centerY });
      children.forEach((n, j) => {
        const angle = (j / children.length + (category === 'videography' ? .04 : -.11)) * Math.PI * 2;
        const radius = !hub ? 0 : groups.length === 1 ? .36 : groups.length === 2 ? .21 : .17;
        n.x = centerX + Math.cos(angle) * Math.min(290, Math.max(w * radius, hub ? 106 : 0));
        n.y = centerY + Math.sin(angle) * Math.min(190, Math.max(h * radius, hub ? 103 : 0));
      });
    });
    for (const n of items) {
      n.width = n.el.offsetWidth;
      n.height = n.el.offsetHeight;
    }
    const constrain = n => {
      n.x = clamp(n.x, n.width / 2 + 5, w - n.width / 2 - 5);
      n.y = clamp(n.y, 29, h - n.height + 12);
    };
    // Each iteration moves the pair along the cheaper axis. Keep labels
    // upright and separated without a perpetual physics loop.
    for (let step = 0; step < 70; step++) {
      for (const [i, a] of items.entries()) {
        constrain(a);
        for (let j = 0; j < i; j++) {
          const b = items[j];
          const dx = a.x - b.x, dy = a.y - b.y;
          const dxMin = (a.width + b.width) / 2 + (narrow ? 9 : 20);
          const dyMin = (dy < 0 ? a : b).height + (narrow ? 9 : 18);
          const overlapX = dxMin - Math.abs(dx), overlapY = dyMin - Math.abs(dy);
          if (overlapX <= 0 || overlapY <= 0) continue;
          if (overlapX < overlapY && Math.abs(dx) > 1) {
            const move = (Math.sign(dx) || 1) * overlapX / 2;
            a.x += move; b.x -= move;
          } else {
            const move = (Math.sign(dy) || 1) * overlapY / 2;
            a.y += move; b.y -= move;
          }
        }
      }
    }
    items.forEach(n => { constrain(n); position(n); });
    drawEdges();
    zoom = homeZoom = Math.min(1, width / w, height / h);
    x = (width - w * zoom) / 2;
    y = (height - h * zoom) / 2;
    camera();
  }

  function show(projects, href) {
    nodes = new Map();
    edges = [];
    active = null;
    help.textContent = hint;
    svg.replaceChildren();
    world.replaceChildren(svg);
    const counts = new Map();
    for (const p of projects) counts.set(p.category, (counts.get(p.category) || 0) + 1);
    for (const [category, count] of counts) {
      if (count > 1) addNode('#' + category, category, categories.get(category) || category);
    }
    for (const p of projects) {
      addNode(p.slug, p.category, p.title, p, href);
      connect('#' + p.category, p.slug);
    }
    for (const link of links) connect(...link);
    for (const p of projects) {
      for (const token of String(p.related || '').split(',')) {
        const slug = token.trim().toLowerCase();
        if (nodes.get(slug)?.project) connect(p.slug, slug, true);
      }
    }
    for (const n of nodes.values()) {
      const related = [...n.adjacent].map(item => item.title);
      if (related.length) n.el.setAttribute('aria-description', 'Connected to ' + related.join(', '));
    }
    layout();
  }

  function local(event) {
    const box = stage.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  function pinch() {
    const [a, b] = pointers.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  }

  stage.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointers.size >= 2) return;
    const point = local(event);
    pointers.set(event.pointerId, point);
    const el = event.target.closest('.graph-node');
    (el || stage).setPointerCapture(event.pointerId);
    if (pointers.size === 2) {
      moved = true;
      gesture = { pinch: pinch() };
    } else {
      moved = false;
      const node = el && nodes.get(el.dataset.slug || '#' + el.dataset.category);
      gesture = { point, node, x: node ? node.x : x, y: node ? node.y : y };
    }
  });

  stage.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    const point = local(event);
    pointers.set(event.pointerId, point);
    if (pointers.size === 2) {
      const old = gesture.pinch, next = pinch();
      x += next.x - old.x;
      y += next.y - old.y;
      zoomAt(zoom * next.d / old.d, next);
      gesture.pinch = next;
      return;
    }
    const dx = point.x - gesture.point.x, dy = point.y - gesture.point.y;
    if (!moved && Math.hypot(dx, dy) < 5) return;
    moved = true;
    stage.classList.add('is-dragging');
    const node = gesture.node;
    if (node) {
      highlight(node);
      node.x = gesture.x + dx / zoom;
      node.y = gesture.y + dy / zoom;
      position(node);
      drawEdges();
    } else {
      x = gesture.x + dx;
      y = gesture.y + dy;
      camera();
    }
  });

  function finish(event) {
    if (!pointers.delete(event.pointerId)) return;
    if (pointers.size) {
      gesture = { point: pointers.values().next().value, x, y };
      return;
    }
    gesture = null;
    stage.classList.remove('is-dragging');
    highlight(null);
  }
  stage.addEventListener('pointerup', finish);
  stage.addEventListener('pointercancel', finish);
  stage.addEventListener('lostpointercapture', finish);
  // Block the click before the site's document-level transition handler.
  window.addEventListener('click', event => {
    if (!moved || !event.detail || !stage.contains(event.target)) return;
    moved = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  stage.addEventListener('wheel', event => {
    if (!event.ctrlKey && !event.metaKey && !stage.contains(document.activeElement)) return;
    event.preventDefault();
    zoomAt(zoom * Math.exp(-event.deltaY * .003), local(event));
  }, { passive: false });
  stage.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    switch (event.key) {
      case 'ArrowLeft': x += 45; break;
      case 'ArrowRight': x -= 45; break;
      case 'ArrowUp': y += 45; break;
      case 'ArrowDown': y -= 45; break;
      case '+': case '=': zoomAt(zoom * 1.25); break;
      case '-': zoomAt(zoom / 1.25); break;
      case 'Home': layout(); break;
      default: return;
    }
    camera();
    event.preventDefault();
  });
  root.querySelector('.graph-controls').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.zoom === 'fit') layout();
    else zoomAt(zoom * (button.dataset.zoom === 'in' ? 1.25 : .8));
  });
  new ResizeObserver(() => {
    if (!root.hidden && (stage.clientWidth !== width || stage.clientHeight !== height)) layout();
  }).observe(stage);
  return { show };
};
