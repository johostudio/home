import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

function catalog(list) {
  const window = list ? { JOHO_CMS: { list } } : {};
  runInNewContext(readFileSync(new URL('../scripts/sticker-catalog.js', import.meta.url), 'utf8'), { window, URL });
  return window.JOHO_STICKERS;
}

test('legacy stickers keep their original page and join the book', () => {
  const { seeds, visibleOn } = catalog();
  assert.equal(new Set(seeds.map(row => row.slug)).size, 20);
  for (const [page, count] of Object.entries({ home: 1, about: 13, ihsoh: 6, book: 20 })) {
    assert.equal(seeds.filter(row => visibleOn(row, page)).length, count, page);
  }
});

test('CMS overrides keep their identity and order, including deliberately empty placements', async () => {
  const c = catalog(async collection => {
    assert.equal(collection, 'floating-icons');
    return [
      { slug: 'home-snoopy', data: { pages: [] } },
      { id: 'camera', slug: 'about-camera', data: { pages: ['ihsoh', 'home', 'home', 'unknown'] } },
      { slug: 'new', data: { title: 'New', image: '/new.png', pages: ['book'] } }
    ];
  });
  const rows = await c.load();
  assert.deepEqual(Array.from(rows, row => row.slug), [...c.seeds.map(row => row.slug), 'new']);
  assert.deepEqual([...c.pages(rows[0].data)], []);
  const camera = rows.find(row => row.id === 'camera');
  assert.equal(camera.data.image, 'gif/stickers/xt4.png');
  assert.deepEqual([...c.pages(camera.data)], ['home', 'ihsoh']);
  assert.equal(c.visibleOn(camera, 'book'), false);
  assert.equal(c.visibleOn(rows.at(-1), 'book'), true);
});

test('archiving keeps assignments for Studio and hides the sticker everywhere', () => {
  const { merge, visibleOn, pages } = catalog();
  const [row] = merge([{ slug: 'home-snoopy', data: { hidden: true } }]);
  assert.deepEqual([...pages(row.data)], ['home', 'book']);
  assert.equal(visibleOn(row, 'home'), false);
  assert.equal(visibleOn(row, 'book'), false);
  assert.equal(visibleOn({ ...merge([])[0], published: false }, 'book'), false);
  assert.equal(visibleOn(merge([])[0], 'home'), true);
});

test('stickers use local or HTTP images and reject unsafe sources', () => {
  const { imageURL, visibleOn } = catalog();
  for (const src of ['gif/stickers/xt4.png', '/file.webp', 'https://example.org/image?a=1']) {
    assert.equal(imageURL(src), src);
  }
  for (const src of ['', '//example.org/image', 'javascript:void(0)', 'data:text/html,hi', 'https://a:b@example.org/x']) {
    assert.equal(imageURL(src), '');
    assert.equal(visibleOn({ data: { page: 'home', image: src } }, 'home'), false);
  }
});

test('a missing or unreachable CMS falls back to the same collection', async () => {
  const offline = catalog(async () => { throw new Error('offline'); });
  assert.deepEqual(Array.from(await offline.load(), row => row.slug),
    Array.from(await catalog().load(), row => row.slug));
});
