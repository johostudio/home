// Dot Grid Background - Vanilla JS (no dependencies)
(function () {
  'use strict';

  var wrapper = document.querySelector('.dot-grid-wrapper');
  if (!wrapper) return;

  var canvas = document.createElement('canvas');
  canvas.className = 'dot-grid-canvas';
  wrapper.appendChild(canvas);

  var ctx = null;
  var dots = [];
  var pointer = { x: -9999, y: -9999, vx: 0, vy: 0, speed: 0, lastTime: 0, lastX: 0, lastY: 0 };
  var lastFrame = 0;
  var targetFrameMs = 1000 / 50;
  var logicalW = 0, logicalH = 0;
  var dpr = 1, circleR = 4, rafId = 0;
  var resizeRaf = 0;
  var scrollRaf = 0;
  var lastImpulseAt = 0;

  // Cached text element rects (viewport-relative, refreshed on resize/scroll)
  var textRects = [];
  var textFadeRadius = 15;  // px radius around each text rect where dots dim
  var textDim = 0.25;       // opacity multiplier for dots right on top of text (0 = invisible, 1 = no change)

  var config = {
    dotSize: 2,
    gap: 10,
    baseColor: '#ffffff',
    activeColor: '#a855f7',
    baseAlpha: 0.045,       // very subtle — grain-like
    activeAlpha: 0.2,
    proximity: 100,
    speedTrigger: 50,
    shockRadius: 130,
    shockStrength: 2,
    maxSpeed: 5000,
    maxDots: 8000,
    overflow: 40,           // dots start this far outside viewport (clipped, gives edge bleed)
    spring: 70,
    damping: 16
  };

  var hardwareThreads = Number(navigator.hardwareConcurrency || 0);
  if (hardwareThreads && hardwareThreads <= 4) {
    config.maxDots = Math.min(config.maxDots, 5600);
  }
  if (window.matchMedia && window.matchMedia('(max-width: 768px)').matches) {
    config.maxDots = Math.min(config.maxDots, 5200);
  }

  var path = window.location.pathname || '';
  var isHeavyContentPage = /gallery\.html$|\/writeups\/|projects\/hobbies|projects\/photography-client|projects\/a-little-dim-sum/i.test(path);
  var isArchivePage = /archives|scrambled|bookshelf|atlas|sticker-book/.test(path);
  var disableTextMask = false;
  if (isArchivePage) {
    config.baseAlpha = 0.085;
    config.activeAlpha = 0.28;
    textDim = 0.35;
  }
  if (isHeavyContentPage) {
    // Lighter mode for image-heavy or long-text pages.
    targetFrameMs = 1000 / 30;
    config.maxDots = Math.min(config.maxDots, 2600);
    config.baseAlpha = Math.min(config.baseAlpha, 0.04);
    config.activeAlpha = Math.min(config.activeAlpha, 0.16);
    config.speedTrigger = 999999;
    disableTextMask = true;
  }

  function hexToRgb(hex) {
    var m = hex.match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
    if (!m) return { r: 0, g: 0, b: 0 };
    return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) };
  }

  var baseRgb = hexToRgb(config.baseColor);
  var activeRgb = hexToRgb(config.activeColor);

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

  /* ---- text element detection ---- */
  function refreshTextRects() {
    if (disableTextMask) {
      textRects = [];
      return;
    }
    // Query actual text-bearing elements inside content areas and password gate
    var selectors = '.z-10 h1, .z-10 h2, .z-10 h3, .z-10 p, .z-10 li, .z-10 a, .z-10 small, .z-10 span, .z-10 div[contenteditable], #password-gate p, #password-gate input';
    var els = document.querySelectorAll(selectors);
    textRects = [];
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      // Use getClientRects for tight per-line boxes; fall back to range for block elements
      var rects = el.getClientRects();
      if (rects.length === 0) {
        var r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        textRects.push({ left: r.left - 4, top: r.top - 2, right: r.right + 4, bottom: r.bottom + 2 });
        continue;
      }
      // For block elements with text, try Range to get tight text bounds
      if (rects.length === 1 && el.childNodes.length > 0 && el.tagName !== 'INPUT') {
        try {
          var range = document.createRange();
          range.selectNodeContents(el);
          var rangeRects = range.getClientRects();
          if (rangeRects.length > 0) {
            for (var j = 0; j < rangeRects.length; j++) {
              var rr = rangeRects[j];
              if (rr.width === 0 || rr.height === 0) continue;
              textRects.push({ left: rr.left - 4, top: rr.top - 2, right: rr.right + 4, bottom: rr.bottom + 2 });
            }
            continue;
          }
        } catch (e) { /* fall through */ }
      }
      // Use individual client rects (tight per-line)
      for (var k = 0; k < rects.length; k++) {
        var cr = rects[k];
        if (cr.width === 0 || cr.height === 0) continue;
        textRects.push({ left: cr.left - 4, top: cr.top - 2, right: cr.right + 4, bottom: cr.bottom + 2 });
      }
    }
    recomputeDotTextFade();
  }

  // Returns 0-1: textDim when inside text, 1 when far from text, smooth fade between
  function textFadeAt(x, y) {
    if (disableTextMask) return 1;
    if (textRects.length === 0) return 1;
    var closest = Infinity;
    for (var i = 0; i < textRects.length; i++) {
      var cr = textRects[i];
      var dx = Math.max(cr.left - x, 0, x - cr.right);
      var dy = Math.max(cr.top - y, 0, y - cr.bottom);
      if (dx === 0 && dy === 0) {
        // inside rect — return textDim immediately
        return textDim;
      }
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < closest) closest = dist;
    }
    if (closest >= textFadeRadius) return 1;
    // smooth fade
    var t = closest / textFadeRadius;
    return textDim + (1 - textDim) * t;
  }

  function recomputeDotTextFade() {
    for (var i = 0, len = dots.length; i < len; i++) {
      var dot = dots[i];
      dot.tFade = textFadeAt(dot.cx, dot.cy);
    }
  }

  /* ---- sizing & grid build ---- */
  function sizeCanvas() {
    var w = wrapper.clientWidth || wrapper.offsetWidth || window.innerWidth;
    var h = wrapper.clientHeight || wrapper.offsetHeight || window.innerHeight;
    if (w === 0 || h === 0) {
      // If still 0, try again shortly (handles race conditions with layout)
      setTimeout(sizeCanvas, 50);
      return;
    }
    if (w === logicalW && h === logicalH && ctx) return;

    dpr = Math.min(2, window.devicePixelRatio || 1);

    // CAPPING: Limit canvas dimensions to avoid GPU memory limits on high-res devices
    // 4096px is a conservative safe limit for most modern and semi-older devices
    var MAX_CANVAS = 4096;
    var rawW = w * dpr;
    var rawH = h * dpr;

    if (rawW > MAX_CANVAS) {
      dpr = MAX_CANVAS / w;
      rawW = MAX_CANVAS;
      rawH = h * dpr;
    }
    if (rawH > MAX_CANVAS) {
      dpr = MAX_CANVAS / h;
      rawH = MAX_CANVAS;
      rawW = w * dpr;
    }

    logicalW = w;
    logicalH = h;
    canvas.width = rawW;
    canvas.height = rawH;

    try {
      ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Failed to get 2D context');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    } catch (err) {
      console.error('Dot Grid Error:', err);
      return;
    }

    var ov = config.overflow;
    var baseCell = config.dotSize + config.gap;
    // Grid extends past viewport on all sides (dots outside get clipped = edge bleed)
    var totalW = w + ov * 2;
    var totalH = h + ov * 2;
    var cols = Math.max(1, Math.floor(totalW / baseCell));
    var rows = Math.max(1, Math.floor(totalH / baseCell));
    var cell = baseCell;

    if (cols * rows > config.maxDots) {
      cell = Math.max(baseCell, Math.sqrt((totalW * totalH) / config.maxDots));
      cols = Math.max(1, Math.floor(totalW / cell));
      rows = Math.max(1, Math.floor(totalH / cell));
    }

    var usedW = cell * cols;
    var usedH = cell * rows;
    // Start grid offset so it's centered but extends past edges
    var startX = -ov + (totalW - usedW) / 2 + cell / 2;
    var startY = -ov + (totalH - usedH) / 2 + cell / 2;
    circleR = config.dotSize / 2;

    dots = [];
    for (var row = 0; row < rows; row++) {
      for (var col = 0; col < cols; col++) {
        dots.push({
          cx: startX + col * cell,
          cy: startY + row * cell,
          x: 0, y: 0, vx: 0, vy: 0,
          drift: Math.random() * Math.PI * 2,
          driftSpeed: 0.2 + Math.random() * 0.4
        });
      }
    }

    refreshTextRects();
  }

  /* ---- render loop ---- */
  function frame(now) {
    rafId = requestAnimationFrame(frame);
    if (!ctx || dots.length === 0) return;

    if (lastFrame && (now - lastFrame) < targetFrameMs) return;
    var dt = Math.min(0.033, (now - (lastFrame || now)) / 1000);
    lastFrame = now;

    ctx.clearRect(0, 0, logicalW, logicalH);

    var proxSq = config.proximity * config.proximity;
    var px = pointer.x;
    var py = pointer.y;
    var k = config.spring;
    var c = config.damping;
    var time = now / 1000;

    for (var i = 0, len = dots.length; i < len; i++) {
      var dot = dots[i];

      // ambient drift (circular movement around center)
      var driftX = Math.cos(time * dot.driftSpeed + dot.drift) * 1.5;
      var driftY = Math.sin(time * dot.driftSpeed + dot.drift) * 1.5;

      // spring physics
      var ax = -k * dot.x - c * dot.vx;
      var ay = -k * dot.y - c * dot.vy;
      dot.vx += ax * dt;
      dot.vy += ay * dt;
      dot.x += dot.vx * dt;
      dot.y += dot.vy * dt;

      if (Math.abs(dot.x) < 0.01 && Math.abs(dot.y) < 0.01 &&
        Math.abs(dot.vx) < 0.01 && Math.abs(dot.vy) < 0.01) {
        dot.x = 0; dot.y = 0; dot.vx = 0; dot.vy = 0;
      }

      var drawX = dot.cx + dot.x + driftX;
      var drawY = dot.cy + dot.y + driftY;

      // skip dots entirely outside canvas (from overflow)
      if (drawX < -circleR || drawX > logicalW + circleR ||
        drawY < -circleR || drawY > logicalH + circleR) continue;

      // proximity glow
      var dx = dot.cx - px;
      var dy = dot.cy - py;
      var dsq = dx * dx + dy * dy;
      var t = dsq <= proxSq ? clamp01(1 - Math.sqrt(dsq) / config.proximity) : 0;

      // text-area fade — small radius around text elements
      var tFade = dot.tFade || 1;

      // Special case: Archives page radial mask (keep center clean for sphere)
      if (window.location.pathname.indexOf('archives') !== -1) {
        var arc_cx = logicalW / 2, arc_cy = logicalH / 2;
        var arc_dx = drawX - arc_cx, arc_dy = drawY - arc_cy;
        var dist = Math.sqrt(arc_dx * arc_dx + arc_dy * arc_dy);
        var maskR = Math.min(logicalW, logicalH) * 0.8; // Expanded to 80%
        if (dist < maskR) {
          tFade *= (dist / maskR); // linear fade out
        }
      }

      var r = (baseRgb.r + (activeRgb.r - baseRgb.r) * t) | 0;
      var g = (baseRgb.g + (activeRgb.g - baseRgb.g) * t) | 0;
      var b = (baseRgb.b + (activeRgb.b - baseRgb.b) * t) | 0;
      var a = (config.baseAlpha + (config.activeAlpha - config.baseAlpha) * t) * tFade;

      if (a < 0.003) continue;

      ctx.fillStyle = 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
      ctx.beginPath();
      ctx.arc(drawX, drawY, circleR, 0, 6.2832);
      ctx.fill();
    }
  }

  /* ---- pointer tracking ---- */
  function onMove(e) {
    var clientX, clientY;
    if (e.touches && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    var now = performance.now();
    var dtMs = pointer.lastTime ? now - pointer.lastTime : 16;
    var dx = clientX - pointer.lastX;
    var dy = clientY - pointer.lastY;
    var vx = (dx / dtMs) * 1000;
    var vy = (dy / dtMs) * 1000;
    // Replace Math.hypot for ES5 compatibility
    var speed = Math.sqrt(vx * vx + vy * vy);

    if (speed > config.maxSpeed) {
      var scale = config.maxSpeed / speed;
      vx *= scale; vy *= scale; speed = config.maxSpeed;
    }

    pointer.lastTime = now;
    pointer.lastX = clientX;
    pointer.lastY = clientY;
    pointer.vx = vx;
    pointer.vy = vy;
    pointer.speed = speed;

    var rect = wrapper.getBoundingClientRect();
    pointer.x = clientX - rect.left;
    pointer.y = clientY - rect.top;

    if (speed < config.speedTrigger) return;
    if ((now - lastImpulseAt) < 32) return;
    lastImpulseAt = now;

    var proxSq = config.proximity * config.proximity;
    var px = pointer.x;
    var py = pointer.y;

    for (var i = 0, len = dots.length; i < len; i++) {
      var dot = dots[i];
      var ddx = dot.cx - px;
      var ddy = dot.cy - py;
      var dsq = ddx * ddx + ddy * ddy;
      if (dsq > proxSq) continue;
      var inv = 1 / Math.max(1, Math.sqrt(dsq));
      var push = (1 - dsq / proxSq) * 35;
      dot.vx += (ddx * inv) * push + vx * 0.002;
      dot.vy += (ddy * inv) * push + vy * 0.002;
    }
  }

  function onClick(e) {
    var clientX, clientY;
    if (e.changedTouches && e.changedTouches.length > 0) {
      clientX = e.changedTouches[0].clientX;
      clientY = e.changedTouches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    var rect = wrapper.getBoundingClientRect();
    var cx = clientX - rect.left;
    var cy = clientY - rect.top;
    var rSq = config.shockRadius * config.shockRadius;

    for (var i = 0, len = dots.length; i < len; i++) {
      var dot = dots[i];
      var dx = dot.cx - cx;
      var dy = dot.cy - cy;
      var dsq = dx * dx + dy * dy;
      if (dsq > rSq) continue;
      var inv = 1 / Math.max(1, Math.sqrt(dsq));
      var falloff = 1 - dsq / rSq;
      var push = config.shockStrength * 80 * falloff;
      dot.vx += (dx * inv) * push;
      dot.vy += (dy * inv) * push;
    }
  }

  /* ---- init ---- */
  sizeCanvas();

  window.addEventListener('resize', function () {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(function () {
      resizeRaf = 0;
      logicalW = 0;
      logicalH = 0;
      sizeCanvas();
    });
  });

  // Refresh text rects on scroll (positions shift)
  if (!disableTextMask) {
    window.addEventListener('scroll', function () {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(function () {
        scrollRaf = 0;
        refreshTextRects();
      });
    }, { passive: true });
  }

  document.addEventListener('mousemove', onMove, { passive: true });
  document.addEventListener('touchmove', onMove, { passive: true });
  document.addEventListener('touchstart', function (e) {
    pointer.lastX = e.touches[0].clientX;
    pointer.lastY = e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener('click', onClick);
  document.addEventListener('touchend', onClick);

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion) {
    // If reduced motion, just render once and stop
    lastFrame = performance.now();
    sizeCanvas(); // ensure dots are built
    frame(lastFrame);
    cancelAnimationFrame(rafId);
  } else {
    rafId = requestAnimationFrame(frame);
  }
})();
