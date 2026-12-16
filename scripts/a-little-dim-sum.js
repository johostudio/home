(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];
  const media = 'media/a-little-dim-sum/';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const wrap = (index, length) => (index + length) % length;
  $('#year').textContent = new Date().getFullYear();

  function animate(el, frames, duration = 550) {
    if (reduced.matches || !el.animate) return;
    el.animate(frames, { duration, easing: 'cubic-bezier(.2,.72,.17,1)' });
  }

  // The hero and image viewer share button, arrow-key and swipe controls.
  function carousel(root, change, swipeArea = root) {
    $('.prev', root).addEventListener('click', () => change(-1));
    $('.next', root).addEventListener('click', () => change(1));
    root.addEventListener('keydown', event => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        change(event.key === 'ArrowRight' ? 1 : -1);
      }
    });
    let start;
    swipeArea.addEventListener('touchstart', event => {
      start = event.touches.length === 1 && !event.target.closest('button,a,.actual-size') ? event.touches[0] : null;
    }, { passive: true });
    swipeArea.addEventListener('touchend', event => {
      if (!start || event.touches.length) return;
      const x = event.changedTouches[0].clientX - start.clientX;
      const y = event.changedTouches[0].clientY - start.clientY;
      if (Math.abs(x) > 48 && Math.abs(x) > 1.5 * Math.abs(y)) change(x > 0 ? -1 : 1);
      start = null;
    }, { passive: true });
  }
  const scenes = all('.scene');
  const stills = ['The bilingual title over har gow and egg tarts.', 'Steam rising from covered baskets.', 'Custard pouring into pastry shells.', 'Har gow in a bamboo steamer.'];
  let scene = 0;
  carousel($('.scene-switch'), direction => {
    scenes[scene].classList.remove('current');
    scene = wrap(scene + direction, scenes.length);
    scenes[scene].classList.add('current');
    $('#count').textContent = String(scene + 1).padStart(2, '0');
    $('.meter').style.setProperty('--step', scene * 100 + '%');
    $('#scene-caption').textContent = 'Still ' + (scene + 1) + ' of ' + scenes.length + '. ' + stills[scene];
    animate($('#count'), [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }]);
  }, $('.hero'));

  // Keep YouTube off the network until a viewer asks to play the documentary.
  const cinema = $('#cinema');
  const viewer = $('#lightbox');
  for (const dialog of [cinema, viewer]) {
    $('.close', dialog).addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
  }
  $('.watch').addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !cinema.showModal) return;
    event.preventDefault();
    const frame = document.createElement('iframe');
    frame.title = 'A Little Dim Sum — short documentary with Chinese and English subtitles';
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.allowFullscreen = true;
    frame.src = 'https://www.youtube-nocookie.com/embed/sFU2JMeAwDk?autoplay=1&playsinline=1&rel=0&start=0';
    $('#screen').replaceChildren(frame);
    cinema.showModal();
  });
  cinema.addEventListener('close', () => $('#screen').replaceChildren());

  const boards = [
    ['board-1', 'Shots 01–06. Storefront, finished dishes, dough, filling and folding.'],
    ['board-2', 'Shots 07–12. Steaming, rolling pastry, pouring custard and baking.'],
    ['board-3', 'Shots 13–15. Finished dishes, chef interview and table service.']
  ];
  const titles = [
    ['title-table', 'The shared table, viewed from above.', 'Yellow Chinese lettering above the red film title on an overhead view of a shared meal.'],
    ['title-dumplings', 'Har gow in the foreground, egg tarts just beyond.', 'A Little Dim Sum in red and yellow over a bamboo steamer of shrimp dumplings.'],
    ['title-duck', 'A piece of duck crosses the line of type.', 'Chopsticks lift a slice of duck in front of the top line of the bilingual title design.']
  ];
  let collection;
  let selected;
  const sizeButton = $('#actual-size');
  const viewport = $('.visual-canvas', viewer);
  const visual = $('img', viewer);
  function setSize(full, x = .5, y = .5) {
    viewport.classList.toggle('actual-size', full);
    viewport.tabIndex = full ? 0 : -1;
    sizeButton.setAttribute('aria-pressed', String(full));
    sizeButton.textContent = full ? 'Fit' : '100%';
    sizeButton.setAttribute('aria-label', full ? 'Fit image to screen' : 'View image at actual size');
    if (full) {
      viewport.scrollLeft = visual.width * x - viewport.clientWidth / 2;
      viewport.scrollTop = visual.height * y - viewport.clientHeight / 2;
      viewport.focus({ preventScroll: true });
    }
  }
  sizeButton.addEventListener('click', () => setSize(!viewport.classList.contains('actual-size')));
  visual.addEventListener('click', event => {
    if (sizeButton.hidden) return;
    setSize(!viewport.classList.contains('actual-size'), event.offsetX / visual.width, event.offsetY / visual.height);
  });
  function showVisual(change) {
    selected = wrap(selected + change, collection.length);
    const [name, caption, description] = collection[selected];
    setSize(false);
    visual.src = name.endsWith('.webp') ? name : media + name + '.webp';
    visual.alt = description || caption;
    const count = collection.length > 1 ? (selected + 1) + ' / ' + collection.length + '  —  ' : '';
    $('#image-description').textContent = count + caption;
    animate(visual, [{ opacity: .25 }, { opacity: 1 }], 370);
  }
  function enlarge(items, index, heading, zoomable = false) {
    collection = items;
    selected = index;
    sizeButton.hidden = !zoomable;
    viewport.classList.toggle('zoomable', zoomable);
    $('#visual-heading').textContent = heading;
    $('.viewer-bottom > div', viewer).hidden = items.length === 1;
    showVisual(0);
    viewer.showModal();
  }
  carousel(viewer, showVisual);
  viewport.addEventListener('keydown', event => {
    if (viewport.classList.contains('actual-size')) event.stopPropagation();
  });
  $('#boards').addEventListener('click', () => enlarge(boards, 0, 'Storyboards', true));
  let title = 0;
  $('.poster').addEventListener('click', () => enlarge(titles, title, 'Title designs'));

  // Read the current pair at click time because the shot list changes in place.
  all('a.inspect').forEach(link => link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !viewer.showModal) return;
    event.preventDefault();
    const resolve = link.closest('.resolve-shot');
    const links = resolve ? all('.resolve-shot a.inspect') : all('a.inspect', link.closest('.match, figure'));
    const items = links.map(item => {
      const alt = $('img', item).alt;
      return [item.href, resolve ? $('strong', item.closest('figure')).textContent : alt, alt];
    });
    const heading = resolve ? 'DaVinci Resolve Studio' : link.dataset.heading || 'Storyboard and shot list';
    enlarge(items, links.indexOf(link), heading, Boolean(resolve));
  }));

  function choices(container, update) {
    const buttons = all('button', $(container));
    buttons.forEach((button, i) => {
      button.addEventListener('click', () => {
        if (button.getAttribute('aria-pressed') === 'true') return;
        buttons.forEach(b => b.setAttribute('aria-pressed', b === button ? 'true' : 'false'));
        update(i);
      });
      button.addEventListener('keydown', event => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        const next = buttons[wrap(i + (event.key === 'ArrowRight' ? 1 : -1), buttons.length)];
        next.focus();
        next.click();
      });
    });
  }
  choices('.thumbnails', index => {
    title = index;
    const [name, caption, alt] = titles[title];
    const image = $('.poster img');
    image.src = media + name + '.webp';
    image.alt = alt;
    $('.title-controls .title-number').textContent = '0' + (index + 1) + ' / 03';
    $('.title-controls [aria-live]').lastChild.textContent = ' ' + caption;
    animate(image, [{ opacity: .4, transform: 'scale(1.035)' }, { opacity: 1, transform: 'none' }], 700);
  });

  // Keep every storyboard note readable when scripting is unavailable.
  const sequences = all('.sequence');
  sequences.forEach((item, i) => { item.hidden = i !== 0; });
  choices('.story-notes .choice', index => {
    sequences.forEach((item, i) => { item.hidden = i !== index; });
    const active = sequences[index];
    animate(active, [{ opacity: .35 }, { opacity: 1 }], 400);
    all('.filmstrip a', active).forEach((frame, i) => {
      animate(frame, [{ transform: 'translateY(12px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 400 + 125 * i);
    });
  });

  // Numbering, camera direction and audio cues follow the three shooting sheets.
  const shots = [
    {
      name: 'Entrance', file: 'entrance', source: 'Shot-list reference',
      drawing: 'The restaurant façade', photo: 'People passing Neptune Palace’s illuminated sign',
      framing: 'Wide shot, static', sound: 'Natural street ambience',
      caption: 'The board opens on the entrance. In the edit, the sign comes twenty seconds in, after we’ve been inside the restaurant.'
    },
    {
      name: 'Har gow', file: 'basket', source: 'Shot-list frame',
      drawing: 'Dumplings and tarts', photo: 'Har gow in a bamboo steamer at Neptune Palace',
      framing: 'Close-up, slow push-in', sound: 'Soft background restaurant sounds',
      caption: 'We planned to introduce both dishes together. Isolating the steamer brings the translucent folds of the har gow into focus.'
    },
    {
      name: 'Mixing the dough', file: 'pour', source: 'Shot-list frame',
      drawing: 'Hands mixing dough in a bowl', photo: 'Water pouring from a steel jug into a mixer',
      framing: 'Close-up, static', sound: 'Pouring and mixing',
      caption: 'The drawing gives us a bowl and two hands. Looking into the mixer, the thin stream of water stands out against the darker steel.'
    },
    {
      name: 'Kneading', file: 'knead', source: 'Film · 02:05',
      drawing: 'Two hands pressing the dough', photo: 'A chef working dough on a wooden board',
      framing: 'Close-up, static', sound: 'Hands kneading dough',
      caption: 'Keeping the camera at the worktop lets us see how the dough changes shape under the heel of the chef’s hand.'
    },
    {
      name: 'Shrimp filling', file: 'mixer', source: 'Shot-list frame',
      drawing: 'Shrimp filling in a bowl', photo: 'The mixing paddle turning through the shrimp filling',
      framing: 'Close-up, static', sound: 'Chopping and mixing',
      caption: 'The sketch shows a spoon. In the kitchen a paddle churns the filling. That movement gave us a rhythm to cut to, and the steel rim gave me a bright edge to watch in the grade.'
    },
    {
      name: 'Folding', file: 'fold', source: 'Film · 02:25',
      drawing: 'Fingertips pleating a wrapper', photo: 'Dai Hung’s fingers pinching a dumpling closed',
      framing: 'Extreme close-up, slow push-in', sound: 'Soft handling and folding',
      caption: 'At this distance you can follow the pressure of each pinch. The interview gives a sense of how long it takes to learn a gesture that lasts only seconds.'
    },
    {
      name: 'Steaming', file: 'steam', source: 'Shot-list frame',
      drawing: 'Steam rising from uncovered dumplings', photo: 'Steam spilling over stacked, covered baskets',
      framing: 'Medium close-up, slow push-in', sound: 'Steam and kitchen ambience',
      caption: 'The lids hide the dumplings. Steam escaping around the rims tells us what is happening inside before the reveal.'
    },
    {
      name: 'Rolling pastry', file: 'roll', source: 'Film · 03:15',
      drawing: 'A rolling pin flattening pastry', photo: 'A long sheet of pastry stretching across the worktop',
      framing: 'Close-up, static', sound: 'Rolling and handling dough',
      caption: 'The drawing centres the rolling pin. The wide sheet of pastry in the film shows how much dough the chef handles in one pass.'
    },
    {
      name: 'Whisking', file: 'whisk', source: 'Film · 03:05',
      drawing: 'A whisk inside a bowl', photo: 'Eggs being whisked in a steel bowl on the worktop',
      framing: 'Close-up, static', sound: 'Whisking and mixing',
      caption: 'From above, the yolks and whites become one colour as the whisk moves. You can see the custard coming together without an explanation.'
    },
    {
      name: 'Filling the shells', file: 'custard', source: 'Shot-list frame',
      drawing: 'A pitcher above a tray of tart shells', photo: 'Custard pouring into a fluted pastry shell',
      framing: 'Close-up, static', sound: 'Pouring, gentle movement',
      caption: 'The board called for a static close-up. Moving closer still lets the stream of custard lead your eye to a single shell.'
    },
    {
      name: 'Into the oven', file: 'oven', source: 'Shot-list frame',
      drawing: 'Tarts baking on a rack', photo: 'A cook sliding a full tray into the oven',
      framing: 'Medium shot, static', sound: 'Oven hum',
      caption: 'The sketch put the oven at the centre. Framing the cook’s arm as the tray slides in keeps the focus on the person doing the work.'
    },
    {
      name: 'Steam and heat', file: 'baked', source: 'Shot-list frame',
      drawing: 'A steamer and an oven side by side', photo: 'Rows of egg tarts in metal moulds on a baking sheet',
      framing: 'Medium shot to close-up, static', sound: 'Steam and oven hum',
      caption: 'The split drawing puts two ways of cooking side by side. In the shot list each gets its own close-up, with the hiss of steam giving way to the hum of the oven.'
    },
    {
      name: 'Finished dishes', file: 'pastry', source: 'Film · 03:55',
      drawing: 'A lid lifted beside a plate of tarts', photo: 'The browned edges of the finished egg tarts',
      framing: 'Close-up, slow push-in', sound: 'Trays moving',
      caption: 'The close-up separates the soft yellow centre from the browned pastry. Keeping those colours distinct mattered when I reduced the warmth of the kitchen shots.'
    },
    {
      name: 'Chef interview', file: 'interview', source: 'Shot-list reference',
      drawing: 'The chef facing the camera', photo: 'A camera aimed at Dai Hung behind the workbench',
      framing: 'Medium shot, static', sound: 'Interview and soft kitchen ambience',
      caption: 'The shelves and flour locate the interview at the chef’s station. My job was to keep his voice clear with the kitchen still working around him.'
    },
    {
      name: 'Table service', file: 'table', source: 'Shot-list reference',
      drawing: 'Dim sum and tea served at a round table', photo: 'Baskets of dim sum arranged around an open centre',
      framing: 'Close-up to wide shot, slow pan', sound: 'Dishes and voices',
      caption: 'The board suggests pulling back to reveal the table. The overhead reference gave us another option, with a clear space between the baskets for the closing title.'
    }
  ];
  const indexGrid = $('.shot-index');
  const shotNumber = i => String(i + 1).padStart(2, '0');
  const stillPath = (shot, sketch) => media + (sketch ? 'plan-' : '') + shot.file + '.webp';
  let shotIndex = 1;
  const shotButtons = shots.map((shot, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', 'Shot ' + shotNumber(i) + ', ' + shot.name);
    button.dataset.number = shotNumber(i);
    for (const sketch of [false, true]) {
      const image = new Image(160, 90);
      image.alt = '';
      image.loading = 'lazy';
      image.src = stillPath(shot, sketch);
      button.append(image);
    }
    button.addEventListener('click', () => selectShot(i));
    indexGrid.append(button);
    return button;
  });
  function selectShot(index) {
    shotIndex = wrap(index, shots.length);
    const shot = shots[shotIndex];
    shotButtons.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === shotIndex));
      button.tabIndex = i === shotIndex ? 0 : -1;
    });
    $('#shot-number').textContent = shotNumber(shotIndex) + ' / ' + shots.length;
    $('#shot-name').textContent = shot.name;
    all('.shot-study .match a').forEach((link, i) => {
      const image = $('img', link);
      link.href = image.src = stillPath(shot, !i);
      image.alt = i ? shot.photo : 'Storyboard drawing. ' + shot.drawing;
      if (i) $('span', link).textContent = shot.source;
      animate(image, [{ opacity: .2, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], 430 + i * 150);
    });
    $('#shot-framing').textContent = shot.framing;
    $('#shot-sound').textContent = shot.sound;
    $('#shot-caption').textContent = shot.caption;
  }
  selectShot(shotIndex);
  indexGrid.addEventListener('keydown', event => {
    const cols = getComputedStyle(indexGrid).gridTemplateColumns.split(' ').length;
    const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols };
    if (!Object.hasOwn(steps, event.key)) return;
    event.preventDefault();
    selectShot(shotIndex + steps[event.key]);
    shotButtons[shotIndex].focus();
  });
  choices('.shot-study .choice', index => indexGrid.classList.toggle('sketches', index === 1));
  carousel($('.step-shots'), direction => selectShot(shotIndex + direction), $('.shot-study .match'));

  // Plot the real channel levels in the two stills at matching sample sizes.
  let showLuma = false;
  function drawScope(image) {
    const scope = image.nextElementSibling;
    const sample = document.createElement('canvas');
    sample.width = 320;
    sample.height = 180;
    const pixels = sample.getContext('2d');
    pixels.drawImage(image, 0, 0, sample.width, sample.height);
    const { data } = pixels.getImageData(0, 0, sample.width, sample.height);
    const ctx = scope.getContext('2d');
    ctx.clearRect(0, 0, scope.width, scope.height);
    ctx.globalCompositeOperation = 'lighter';
    const colours = showLuma ? ['#e6eef6'] : ['#ff4033', '#44fa8c', '#4387ff'];
    ctx.globalAlpha = .058;
    colours.forEach((colour, channel) => {
      ctx.fillStyle = colour;
      for (let i = channel; i < data.length; i += 4) {
        const x = (Math.floor(i / 4) % sample.width) * 2;
        const value = showLuma ? .2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2] : data[i];
        const y = (1 - value / 255) * (scope.height - 2);
        ctx.fillRect(x, y, 2, 2);
      }
    });
  }
  const scopeImages = all('.grade .grade-pair img');
  scopeImages.forEach(image => {
    if (image.complete && image.naturalWidth) drawScope(image);
    else image.addEventListener('load', () => drawScope(image), { once: true });
  });

  choices('.scope-controls', index => {
    showLuma = index === 1;
    $('#scope-note').textContent = showLuma
      ? 'The higher the trace, the brighter that part of the frame. The final shot has a brighter wrapper and deeper shadows.'
      : 'Each trace plots the red, green and blue levels from left to right across the frame.';
    for (const image of scopeImages) {
      if (!image.naturalWidth) continue;
      drawScope(image);
      animate(image.nextElementSibling, [{ opacity: .15 }, { opacity: 1 }]);
    }
  });

  const art = $('.hero-art');
  const anchors = all('.sections a');
  const chapters = anchors.map(a => $(a.hash));
  let current = -1;
  let scheduled = false;
  function updateScroll() {
    scheduled = false;
    const offset = Math.max(0, window.scrollY);
    const length = document.documentElement.scrollHeight - innerHeight;
    const drift = reduced.matches ? 0 : Math.min(art.offsetHeight, offset) * .05;
    let section = 0;
    chapters.forEach((el, i) => {
      if (el.getBoundingClientRect().top <= innerHeight * .32) section = i;
    });
    art.style.setProperty('--drift', drift + 'px');
    if (offset >= length - 2) section = chapters.length - 1;
    if (section !== current) {
      current = section;
      anchors.forEach((link, i) => {
        link.classList.toggle('jumpbar-active', i === current);
        if (i === current) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    }
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(updateScroll);
  }
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  reduced.addEventListener('change', schedule);
  updateScroll();
  if (!reduced.matches && 'IntersectionObserver' in window) {
    const reveal = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target;
        el.classList.remove('pending');
        reveal.unobserve(el);
        all('.reel-grid a, .sequence:not([hidden]) .filmstrip a, .sequence:not([hidden]) .match a, .shot-study .match a, .shot-index button, .grade canvas, .credits dl>div', el).forEach((child, i) => {
          const frames = child.tagName === 'CANVAS'
            ? [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0)' }]
            : [{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }];
          animate(child, frames, 650 + i * (el.classList.contains('shot-study') ? 32 : 100));
        });
      }
    }, { rootMargin: '0px 0px -4% 0px' });
    all('[data-reveal]').forEach(el => {
      if (el.getBoundingClientRect().top < innerHeight) return;
      el.classList.add('pending');
      reveal.observe(el);
    });
  }
  document.documentElement.classList.add('ready');
})();
