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
      start = event.touches.length === 1 && !event.target.closest('button,a') ? event.touches[0] : null;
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
  const stills = ['Steam rising from covered baskets.', 'Custard pouring into pastry shells.', 'Har gow in a bamboo steamer.'];
  let scene = 0;
  carousel($('.scene-switch'), direction => {
    scenes[scene].classList.remove('current');
    scene = wrap(scene + direction, scenes.length);
    scenes[scene].classList.add('current');
    $('#count').textContent = String(scene + 1).padStart(2, '0');
    $('.meter').style.setProperty('--step', scene * 100 + '%');
    $('#scene-caption').textContent = 'Still ' + (scene + 1) + ' of 3. ' + stills[scene];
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
  function showVisual(change) {
    selected = wrap(selected + change, collection.length);
    const [name, caption, description] = collection[selected];
    const image = $('img', viewer);
    image.src = media + name + '.webp';
    image.alt = description || caption;
    $('#image-description').textContent = (selected + 1) + ' / ' + collection.length + '  —  ' + caption;
    animate(image, [{ opacity: .25 }, { opacity: 1 }], 370);
  }
  function enlarge(items, index) {
    collection = items;
    selected = index;
    $('#visual-heading').textContent = items === boards ? 'Storyboards' : 'Title designs';
    showVisual(0);
    viewer.showModal();
  }
  carousel(viewer, showVisual);
  $('#boards').addEventListener('click', () => enlarge(boards, 0));
  let title = 0;
  $('.poster').addEventListener('click', () => enlarge(titles, title));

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

  const shots = [
    ['02', 'basket', 'Dumplings and tarts', 'Har gow in a bamboo steamer at Neptune Palace',
      'Close-up, slow push-in', 'Soft background restaurant sounds',
      'We planned to introduce both dishes together. Isolating the steamer brings the translucent folds of the har gow into focus.'],
    ['10', 'custard', 'A pitcher above a tray of tart shells', 'Custard pouring into a fluted pastry shell',
      'Close-up, static', 'Pouring, gentle movement',
      'The board called for a static close-up. Moving closer still lets the stream of custard lead your eye to a single shell.'],
    ['11', 'oven', 'Tarts baking on a rack', 'A cook sliding a full tray into the oven',
      'Medium shot, static', 'Oven hum',
      'The sketch put the oven at the centre. Framing the cook’s arm as the tray slides in keeps the focus on the person doing the work.']
  ];
  choices('.shot-study .choice', index => {
    const [number, name, drawing, photo, framing, sound, caption] = shots[index];
    $('#shot-number').textContent = 'Shot ' + number;
    all('.match img').forEach((image, i) => {
      image.src = media + (i ? '' : 'plan-') + name + '.webp';
      image.alt = (i ? photo : 'Storyboard drawing. ' + drawing);
      animate(image, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], 450 + i * 220);
    });
    $('#shot-framing').textContent = framing;
    $('#shot-sound').textContent = sound;
    $('#shot-caption').textContent = caption;
  });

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
  all('.grade-pair img').forEach(image => {
    if (image.complete && image.naturalWidth) drawScope(image);
    else image.addEventListener('load', () => drawScope(image), { once: true });
  });

  choices('.scope-controls', index => {
    showLuma = index === 1;
    $('#scope-note').textContent = showLuma
      ? 'The higher the trace, the brighter that part of the frame. The final shot has a brighter wrapper and deeper shadows.'
      : 'Each trace plots the red, green and blue levels from left to right across the frame.';
    for (const image of all('.grade-pair img')) {
      if (!image.naturalWidth) continue;
      drawScope(image);
      animate(image.nextElementSibling, [{ opacity: .15 }, { opacity: 1 }]);
    }
  });

  const hero = $('.hero');
  const art = $('.hero-art');
  const anchors = all('.sections a');
  const chapters = anchors.map(a => $(a.hash));
  let current = -1;
  let scheduled = false;
  function updateScroll() {
    scheduled = false;
    const offset = Math.max(0, window.scrollY);
    const length = document.documentElement.scrollHeight - innerHeight;
    const drift = reduced.matches ? 0 : Math.min(hero.offsetHeight, offset) * .05;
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
        all('.reel-grid a, .sequence:not([hidden]) .filmstrip a, .match>div, .grade canvas, .credits dl>div', el).forEach((child, i) => {
          const frames = child.tagName === 'CANVAS'
            ? [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0)' }]
            : [{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }];
          animate(child, frames, 750 + i * 130);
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
