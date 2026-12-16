(function () {
  'use strict';

  // Use the published slugs as stable keys so existing placements can be edited
  // or retired in Studio without changing this offline copy.
  var seeds = [
    { slug: "home-snoopy", sortOrder: 19, data: {"title": "snoopy", "page": "home", "image": "gif/stickers/snoopy.png", "alt": "Snoopy sticker", "caption": "", "x": 30, "y": 78, "size": 162, "rotation": -8, "spawnBias": "", "fixed": true} },
    { slug: "about-snoopy", data: {"title": "snoopy", "page": "about", "image": "https://upload.wikimedia.org/wikipedia/en/5/53/Snoopy_Peanuts.png", "alt": "Snoopy sticker", "caption": "snoopy: my spirit mascot", "x": 18, "y": 18, "size": 148, "rotation": -8, "spawnBias": ""} },
    { slug: "about-piplup", data: {"title": "piplup", "page": "about", "image": "gif/stickers/piplup1.webp", "alt": "Piplup sticker", "caption": "piplup: the best starter, no doubt", "x": 248, "y": 214, "size": 112, "rotation": 6, "spawnBias": ""} },
    { slug: "about-smiski", data: {"title": "smiski", "page": "about", "image": "gif/stickers/smiski1.png", "alt": "Smiski sticker", "caption": "smiskis: i've collected far too many of these", "x": 1092, "y": 24, "size": 332, "rotation": -6, "spawnBias": "left-bottom"} },
    { slug: "about-camera", data: {"title": "fuji xt4", "page": "about", "image": "gif/stickers/xt4.png", "alt": "XT4 sticker", "caption": "fuji xt4: i bring it everywhere", "x": 820, "y": 304, "size": 196, "rotation": 5, "spawnBias": ""} },
    { slug: "about-shaymin", data: {"title": "shaymin card", "page": "about", "image": "gif/stickers/1600.jpg", "alt": "Photo sticker", "caption": "pkmn cards: shaymin no. 1", "x": 96, "y": 606, "size": 126, "rotation": -7, "spawnBias": ""} },
    { slug: "about-typhoon", data: {"title": "typhoon", "page": "about", "image": "gif/stickers/typhoon.png", "alt": "Typhoon sticker", "caption": "luke chiang: my fav artist atm", "x": 700, "y": 438, "size": 206, "rotation": 7, "spawnBias": ""} },
    { slug: "about-rotring", data: {"title": "rotring 600", "page": "about", "image": "gif/stickers/rotring.png", "alt": "Rotring sticker", "caption": "mech pencil: i really want a rotring 600...", "x": 1460, "y": 42, "size": 138, "rotation": -7, "spawnBias": "left-top"} },
    { slug: "about-pepero", data: {"title": "pepero", "page": "about", "image": "gif/stickers/pepero.png", "alt": "Pepero sticker", "caption": "pepero: i eat these way too often lol", "x": 1584, "y": 250, "size": 118, "rotation": 6, "spawnBias": ""} },
    { slug: "about-crt-tv", data: {"title": "crt tv", "page": "about", "image": "gif/stickers/crttv.png", "alt": "CRT TV sticker", "caption": "crt tv: i have one hooked up to my pc", "x": 1740, "y": 26, "size": 156, "rotation": -6, "spawnBias": "right-top"} },
    { slug: "about-n3ds", data: {"title": "n3ds", "page": "about", "image": "gif/stickers/n3ds.png", "alt": "N3DS sticker", "caption": "n3ds: my entire childhood", "x": 1460, "y": 560, "size": 130, "rotation": 7, "spawnBias": ""} },
    { slug: "about-hockey", data: {"title": "hockey stick", "page": "about", "image": "gif/stickers/stick.png", "alt": "Stick sticker", "caption": "hockey: avs fan in vancouver lol, 2026 champs soon", "x": 322, "y": 520, "size": 320, "rotation": -5, "spawnBias": ""} },
    { slug: "about-disc", data: {"title": "ultimate disc", "page": "about", "image": "gif/stickers/disc.png", "alt": "Disc sticker", "caption": "ultimate frisbee: i carry a disc w/ me quite often", "x": 1040, "y": 614, "size": 134, "rotation": 6, "spawnBias": "right-bottom"} },
    { slug: "about-yakult", data: {"title": "yakult", "page": "about", "image": "gif/stickers/yakult.png", "alt": "Yakult sticker", "caption": "yakult: this is my substitute to soju (i don't drink)", "x": 1714, "y": 430, "size": 128, "rotation": -6, "spawnBias": ""} },
    { slug: "ihsoh-typhoon", data: {"title": "TYPHOON", "page": "ihsoh", "image": "https://i.scdn.co/image/ab67616d0000b27316b953cc2756638d5b6682fc", "alt": "Luke Chiang - TYPHOON", "caption": "Luke Chiang - TYPHOON", "x": 1180, "y": 72, "size": 196, "rotation": 7, "spawnBias": ""} },
    { slug: "ihsoh-back-to-reality", data: {"title": "BACK TO REALITY", "page": "ihsoh", "image": "https://i.scdn.co/image/ab67616d0000b2730cf774b4dce7036b18cab3ee", "alt": "PRYVT - BACK TO REALITY", "caption": "PRYVT - BACK TO REALITY", "x": 380, "y": 92, "size": 186, "rotation": -6, "spawnBias": ""} },
    { slug: "ihsoh-scene", data: {"title": "&SCENE", "page": "ihsoh", "image": "https://i.scdn.co/image/ab67616d0000b2734240232d28b16aaaf96b41e2", "alt": "PRYVT - &SCENE", "caption": "PRYVT - &SCENE", "x": 580, "y": 350, "size": 184, "rotation": 6, "spawnBias": ""} },
    { slug: "ihsoh-hyukoh-24", data: {"title": "24: How to find true love and happiness", "page": "ihsoh", "image": "https://i.scdn.co/image/ab67616d0000b273a97f3ecf6ac03bb13b218e8c", "alt": "HYUKOH - 24: How to find true love and happiness", "caption": "HYUKOH - 24: How to find true love and happiness", "x": 1460, "y": 324, "size": 188, "rotation": -7, "spawnBias": ""} },
    { slug: "ihsoh-k-flip", data: {"title": "K-FLIP+", "page": "ihsoh", "image": "https://i.scdn.co/image/ab67616d0000b27373353f72d6760d107a955847", "alt": "Sik-K & Lil Moshpit - K-FLIP+", "caption": "Sik-K & Lil Moshpit - K-FLIP+", "x": 920, "y": 416, "size": 178, "rotation": 5, "spawnBias": ""} },
    { slug: "ihsoh-kyougen", data: {"title": "Kyougen", "page": "ihsoh", "image": "https://i.scdn.co/image/ab67616d0000b27364381fb5ba549f149ae74560", "alt": "Ado - Kyougen", "caption": "Ado - Kyougen", "x": 1580, "y": 132, "size": 182, "rotation": -6, "spawnBias": ""} }
  ];

  // Preserve the order of the original About and music collections when offline.
  seeds.forEach(function (row, index) {
    if (row.sortOrder == null) row.sortOrder = index - 1;
  });
  var pageKeys = ['home', 'about', 'ihsoh', 'book'];

  function pages(data) {
    if (Array.isArray(data.pages)) {
      return pageKeys.filter(function (key) { return data.pages.includes(key); });
    }
    // Legacy entries appeared on one page. Include them in the book unless
    // Studio has explicitly saved a set of placements (including none).
    return pageKeys.filter(function (key) { return key === data.page || key === 'book'; });
  }

  function imageURL(value) {
    if (typeof value !== 'string') return '';
    var src = value.trim();
    if (!src || /[\\\x00-\x1f]/.test(src) || /^(?:\/\/|[#?])/.test(src)) return '';
    try {
      var url = new URL(src, 'https://joho.studio/');
      if (url.username || url.password || !/^https?:$/.test(url.protocol)) return '';
      return src;
    } catch (_error) {
      return '';
    }
  }

  function visibleOn(row, page) {
    return !!(row && row.data && row.published !== false && !row.data.hidden &&
      pages(row.data).includes(page) && imageURL(row.data.image));
  }

  function merge(rows) {
    var bySlug = new Map();
    seeds.concat(Array.isArray(rows) ? rows : []).forEach(function (row) {
      if (!row || !row.slug || !row.data || typeof row.data !== 'object') return;
      var previous = bySlug.get(row.slug);
      var data = Object.assign({}, previous && previous.data, row.data);
      bySlug.set(row.slug, Object.assign({}, row, { data: data }));
    });
    return Array.from(bySlug.values());
  }

  async function load() {
    try {
      if (window.JOHO_CMS) return merge(await window.JOHO_CMS.list('floating-icons'));
    } catch (_error) {
      // The CMS client already tried its last successful cached response.
    }
    return merge([]);
  }

  window.JOHO_STICKERS = {
    seeds: seeds, pages: pages, imageURL: imageURL, visibleOn: visibleOn, merge: merge, load: load
  };
})();
