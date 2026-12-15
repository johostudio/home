// Adapted from johostudio/joho. Read release metadata only, on explicit import.
// Keep the host and path fixed. No Spotify credentials or audio URLs are involved.
export default async function spotifyAlbum(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Use GET to look up an album.' });
  }
  const id = req.query?.id;
  if (typeof id !== 'string' || !/^[a-zA-Z0-9]{22}$/.test(id)) {
    return res.status(400).json({ error: 'Enter a valid Spotify album link.' });
  }
  try {
    const page = await fetch('https://open.spotify.com/embed/album/' + id, {
      signal: AbortSignal.timeout(8000), redirect: 'error', headers: { Accept: 'text/html' }
    });
    if (!page.ok) throw Error();
    const html = await page.text();
    const source = html.match(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
    const album = JSON.parse(source)?.props?.pageProps?.state?.data?.entity;
    if (album?.type !== 'album' || album.id !== id) throw Error();
    const cover = (album.visualIdentity?.image || []).find(i => i.maxWidth >= 300) || album.visualIdentity?.image?.[0];
    const tracks = (album.trackList || []).filter(track =>
      track?.isPlayable !== false && /^spotify:track:[a-zA-Z0-9]{22}$/.test(track?.uri)
    ).map(track => ({ id: track.uri.slice(14), title: track.title, artist: track.subtitle }));
    if (!tracks.length) throw Error();
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).json({ id, title: album.name || album.title, artist: album.subtitle,
      cover: cover?.url || '', tracks });
  } catch {
    return res.status(502).json({ error: 'Spotify could not return this album. Try again or add it manually.' });
  }
}
