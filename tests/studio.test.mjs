// Run with node --test tests/studio.test.mjs. No network or CMS credentials needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { albums } from '../scripts/music-albums.js';
import { defaultPick, spotifyId, validatePlayer } from '../scripts/player-library.js';
import lookup from '../api/spotify-album.mjs';

const window = {};
runInNewContext(readFileSync(new URL('../scripts/atlas-data.js', import.meta.url), 'utf8'), {
  window, URL, location: { origin: 'https://joho.studio' }
});
const atlas = window.JOHO_ATLAS;

test('Spotify imports recognise album and track links without mixing them up', () => {
  const { id } = albums[0];
  assert.equal(spotifyId('https://open.spotify.com/intl-fr/album/' + id + '?si=123', 'album'), id);
  assert.equal(spotifyId('spotify:track:' + defaultPick.id, 'track'), defaultPick.id);
  assert.equal(spotifyId('spotify:track:' + defaultPick.id, 'album'), '');
  assert.equal(spotifyId('https://example.org/album/' + id, 'album'), '');
});

test('the public player and editor agree on valid, complete, ordered records', () => {
  const config = { version: 1, albums, monthly: defaultPick };
  assert.equal(validatePlayer(config), config);
  const first = albums[0];
  const check = changes => validatePlayer({ ...config, albums: [{ ...first, ...changes }] });
  assert.throws(() => check({ tracks: [] }), /Add a track/);
  assert.throws(() => check({ tracks: [first.tracks[0], first.tracks[0]] }), /Duplicate track/);
  assert.throws(() => validatePlayer({ ...config, albums: [first, first] }), /Duplicate album/);
  assert.throws(() => validatePlayer({ ...config, monthly: { id: 'bad' } }), /monthly pick/);
});

test('album lookup rejects invalid requests and returns metadata without playback URLs', async t => {
  const { id, tracks } = albums[0];
  const entity = { type: 'album', id, name: 'sample', subtitle: 'artist',
    trackList: [{ uri: 'spotify:track:' + tracks[0].id, title: 'first', audioPreview: { url: 'private' } },
      { uri: 'spotify:track:' + tracks[1].id, isPlayable: false }] };
  const fetch = t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    text: async () => '<script id="__NEXT_DATA__">' +
      JSON.stringify({ props: { pageProps: { state: { data: { entity } } } } }) + '</script>'
  }));
  const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
  await lookup({ method: 'POST', query: { id } }, res);
  assert.equal(res.code, 405);
  await lookup({ method: 'GET', query: { id: '../' } }, res);
  assert.equal(res.code, 400);
  assert.equal(fetch.mock.callCount(), 0);
  await lookup({ method: 'GET', query: { id } }, res);
  assert.equal(res.code, 200);
  assert.equal(fetch.mock.calls[0].arguments[0], 'https://open.spotify.com/embed/album/' + id);
  assert.deepEqual(res.body.tracks, [{ id: tracks[0].id, title: 'first', artist: undefined }]);
});

test('Atlas ignores invalid positions, private drafts, and unsafe photo sources', () => {
  const place = { city: 'Home', lat: 0, lng: 0, photos: ['/photos/test.jpg', 'javascript:void(0)', '//example.com'] };
  assert.equal(atlas.point({ ...place, lat: 91 }), null);
  assert.equal(atlas.point({ ...place, lng: '' }), null);
  assert.deepEqual([...atlas.point(place).photos], ['/photos/test.jpg']);
  const draft = { slug: 'atlas-place-home', published: false, data: { version: 1, point: place } };
  assert.equal(atlas.entries([draft], []).some(e => e.key === draft.slug), false);
});

test('hiding a visitor pin retains the last edited version for recovery', () => {
  const visitors = [{ id: 'abc', city: 'Original', lat: 45, lng: 12 }];
  const key = 'atlas-visitor-abc';
  const row = { slug: key, published: true, data: { version: 1, point: { ...visitors[0], city: 'Edited' } } };
  const hidden = [{ ...row, data: { version: 1, removed: true } },
    { ...row, slug: atlas.archive(key), published: false }];
  const pin = (rows, admin) => atlas.entries(rows, visitors, admin).find(e => e.key === key);
  assert.equal(pin([row]).point.city, 'Edited');
  assert.equal(pin(hidden), undefined);
  assert.equal(pin(hidden, true).deleted, true);
  assert.equal(pin(hidden, true).point.city, 'Edited');
  assert.equal(pin([]).point.city, 'Original');
});
