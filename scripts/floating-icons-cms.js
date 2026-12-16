(function () {
  'use strict';

  function numberOr(value, fallback) {
    var parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function renderIcon(layer, row, options) {
    var item = row.data;
    var button = document.createElement('button');
    var x = numberOr(item.x, 0);
    var y = numberOr(item.y, 0);
    var size = numberOr(item.size, options.defaultSize || 120);
    var rotation = numberOr(item.rotation, 0);
    var label = String(item.alt || item.title || 'floating icon').trim();

    button.className = 'sticker';
    button.type = 'button';
    button.setAttribute('data-sticker', '');
    button.setAttribute('data-size', size);
    button.setAttribute('data-x', x);
    button.setAttribute('data-y', y);
    button.setAttribute('data-rotation', rotation);
    button.setAttribute('data-cms-slug', row.slug);
    button.setAttribute('aria-label', label);
    if (options.page === 'home' && row.slug === 'home-snoopy') {
      button.classList.add('home-snoopy-sticker');
    }
    if (item.fixed === true) {
      button.setAttribute('data-fixed-position', '');
    }
    if (item.spawnBias) button.setAttribute('data-spawn-bias', item.spawnBias);

    var image = document.createElement('img');
    image.src = item.image.trim();
    image.alt = label;
    image.draggable = false;
    image.loading = 'lazy';
    button.appendChild(image);

    if (item.caption) {
      var caption = document.createElement('span');
      caption.className = options.captionClass || 'sticker-desc-label';
      caption.textContent = item.caption;
      button.appendChild(caption);
    }

    layer.appendChild(button);
  }

  function load(options) {
    var settings = options || {};
    var layer = document.querySelector(settings.layer || '[data-sticker-layer]');
    var catalog = window.JOHO_STICKERS;
    if (!layer || !catalog) return Promise.resolve(false);

    return catalog.load().then(function (records) {
      var fragment = document.createDocumentFragment();
      records.forEach(function (row) {
        if (catalog.visibleOn(row, settings.page)) renderIcon(fragment, row, settings);
      });
      // Keep the buttons measurable, but reveal them only after drag is wired.
      layer.style.visibility = 'hidden';
      layer.replaceChildren(fragment);
      return layer.childElementCount > 0;
    });
  }

  function loadStickerEngine(ready, path) {
    return Promise.resolve(ready).catch(function () { return false; }).then(function () {
      if (window.JOHO_STICKERS_LOADED) return true;
      return new Promise(function (resolve, reject) {
        var script = document.createElement('script');
        script.src = path || 'scripts/stickers.js';
        script.onload = function () {
          window.JOHO_STICKERS_LOADED = true;
          resolve(true);
        };
        script.onerror = reject;
        document.body.appendChild(script);
      });
    });
  }

  window.JOHO_FLOATING_ICONS = {
    load: load,
    loadStickerEngine: loadStickerEngine
  };
})();
