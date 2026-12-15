(function () {
  'use strict';

  // Stable keys come from the original seed names or the worker's visitor IDs.
  // Edits never mutate these source records or the visitor submission endpoint.
  const types = {
    lived: { label: 'lived', color: 'rgba(125, 211, 252, 0.68)' },
    visited: { label: 'visited', color: 'rgba(251, 191, 36, 0.62)' },
    friends: { label: 'friends+family', color: 'rgba(244, 114, 182, 0.64)' },
    inspiration: { label: 'inspiration', color: 'rgba(52, 211, 153, 0.62)' },
    user: { label: 'user-added city', color: 'rgba(192, 132, 252, 0.64)' }
  };

  const seeds = [
    { city: 'Vancouver, BC', type: 'lived', lat: 49.2827, lng: -123.1207, note: 'current home, hope to stay here for a while', photos: [] },
    { city: 'Nanchang, Jiangxi', type: 'lived', lat: 28.6829, lng: 115.8582, note: 'my birthplace (it was some village lol)', photos: [] },
    { city: 'Miri, Malaysia', type: 'friends', lat: 4.3973, lng: 113.9945, note: 'mother', photos: [] },
    { city: 'Singapore, Singapore', type: 'friends', lat: 1.3521, lng: 103.8198, note: 'lots of family + friends, hopefully home no.2', photos: [] },
    { city: 'Kuala Belait, Brunei', type: 'friends', lat: 4.5747, lng: 114.2277, note: 'father', photos: [] },
    { city: 'Espoo, Finland', type: 'friends', lat: 60.2055, lng: 24.6559, note: 'cool people + i wanna visit sometime', photos: [] },
    { city: 'Kuala Lumpur, Malaysia', type: 'friends', lat: 3.1390, lng: 101.6869, note: 'more friends + visit soon maybe?', photos: [] },
    { city: 'Waterloo, Ontario', type: 'friends', lat: 43.4643, lng: -80.5204, note: 'some smart people here @uwaterloo', photos: [] },
    { city: 'Kingston, Ontario', type: 'friends', lat: 44.2248, lng: -76.4857, note: 'and some here too @queens', photos: [] },
    { city: 'Toronto, Ontario', type: 'friends', lat: 43.651070, lng: -79.381054, note: 'and some good friends here as well @tmu @york @uoft', photos: [] },
    { city: 'Boston, Massachusetts', type: 'friends', lat: 42.3601, lng: -71.0589, note: 'some here too @harvard', photos: [] },
    { city: 'Los Angeles, California', type: 'friends', lat: 34.0522, lng: -118.2437, note: 'and around here too @uc', photos: [] },
    { city: 'Manchester, UK', type: 'friends', lat: 53.4808, lng: -2.2426, note: 'and around here too @umanc', photos: [] },
    { city: 'Juneau, Alaska', type: 'visited', lat: 58.3019, lng: -134.4197, note: 'aug 2025', photos: [] },
    { city: 'Ketchikan, Alaska', type: 'visited', lat: 55.3429, lng: -131.6084, note: 'aug 2025', photos: [] },
    { city: 'Victoria, BC', type: 'visited', lat: 48.4284, lng: -123.3656, note: 'aug 2024', photos: [] },
    { city: 'Ashikaga, Japan', type: 'inspiration', lat: 36.3282, lng: 139.7042, note: 'all about lily chou chou (2001)', photos: ['https://www.filmlinc.org/cdn-cgi/image/width=1600%2Cformat=auto%2Cquality=85/https://wp.filmlinc.org/wp-content/uploads/2016/06/allaboutlily.jpg'] },
    { city: 'Hong Kong, China', type: 'inspiration', lat: 22.3193, lng: 114.1694, note: 'chungking express (1994), fallen angels (1995)', photos: ['https://film-grab.com/wp-content/uploads/photo-gallery/23%20(244).jpg?bwg=1547204684', 'https://film-grab.com/wp-content/uploads/photo-gallery/58%20(330).jpg?bwg=1547215973'] },
    { city: 'Suzhou, China', type: 'inspiration', lat: 31.3193, lng: 120.6194, note: 'suzhou river (2000)', photos: ['https://film-grab.com/wp-content/uploads/2024/05/Suzhou-River-61-1536x864.jpg'] },
    { city: 'New York, USA', type: 'inspiration', lat: 40.7128, lng: -74.0060, note: '@coltkirwan, @cocoxu, @lifeofriza', photos: [] }
  ];

  const stamps = ['postmark', 'star', 'camera', 'pin', 'wave', 'flower', 'journey'];
  const aliases = { '📮': 'postmark', '⭐': 'star', '📸': 'camera', '📍': 'pin', '🌊': 'wave', '🌸': 'flower', '🛤️': 'journey', '🛤': 'journey' };
  const collection = 'resume';
  const archive = key => key.replace(/^atlas-/, 'atlas-archive-');

  function stampLabel(input) {
    const key = String(input || '').trim().toLowerCase();
    return stamps.includes(key) ? key : Object.hasOwn(aliases, key) ? aliases[key] : '';
  }

  function photoURL(value, local = false) {
    if (typeof value !== 'string') return '';
    const url = value.trim();
    if (local && /^data:image\/(?:png|jpe?g|gif|webp|avif);base64,/i.test(url)) return url;
    if (!url || url.length > 2048 || /[\x00-\x1f\\]/.test(url) || !/^(https?:\/\/|\/(?!\/))/i.test(url)) return '';
    try {
      const parsed = new URL(url, location.origin);
      return parsed.hostname && !parsed.username && !parsed.password ? url : '';
    } catch { return ''; }
  }

  function point(raw, local = false) {
    if (!raw || typeof raw.city !== 'string' || !raw.city.trim()) return null;
    const lat = Number(raw.lat), lng = Number(raw.lng);
    if (![raw.lat, raw.lng].every(n => typeof n === 'number' || (typeof n === 'string' && n.trim())) ||
        !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return {
      city: raw.city.trim().slice(0, 160),
      type: Object.hasOwn(types, raw.type) ? raw.type : 'user',
      lat, lng,
      note: String(raw.note || '').trim().slice(0, 420),
      stamp: stampLabel(raw.stamp),
      photos: Array.isArray(raw.photos) ? raw.photos.map(url => photoURL(url, local)).filter(Boolean).slice(0, 10) : []
    };
  }

  function entries(rows, visitors, admin = false) {
    const records = new Map(rows.filter(row => row?.data?.version === 1 && (admin || row.published !== false))
      .map(row => [row.slug, row]));
    const out = [];
    function add(key, origin, source, visitorId) {
      const row = records.get(key);
      const deleted = row?.data.removed === true || (origin === 'studio' && row?.published === false);
      if (deleted && !admin) return;
      const override = deleted && origin !== 'studio' ? records.get(archive(key)) : row;
      const data = point(override?.data.point) || point(source);
      if (!data) return;
      out.push({ key, origin, visitorId, point: data, deleted, revision: row?.updatedAt || 0 });
    }
    for (const seed of seeds) add('atlas-seed-' + seed.city.toLowerCase().replace(/[^a-z0-9]+/g, '-'), 'seed', seed);
    for (const raw of visitors) {
      if (!raw || !/^[a-z0-9-]{1,60}$/i.test(raw.id || '')) continue;
      add('atlas-visitor-' + raw.id.toLowerCase(), 'visitor', raw, raw.id);
    }
    for (const key of records.keys()) {
      if (/^atlas-place-[a-z0-9-]+$/.test(key)) add(key, 'studio');
    }
    return out;
  }

  async function visitors(signal) {
    const base = String(window.CLOUDFLARE_WORKER_URL || '').trim().replace(/\/$/, '');
    if (!base) return [];
    const response = await fetch(base + '/atlas-points', { signal, cache: 'no-store' });
    if (!response.ok) throw new Error('could not load visitor entries.');
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error('unexpected visitor data.');
    return data;
  }

  window.JOHO_ATLAS = { types, stamps, stampLabel, photoURL, point, entries, visitors, collection, archive };
})();
