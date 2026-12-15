// Public playback and the editor use the same validated, ordered catalogue.
export const playerSlug = 'record-player';
export const defaultPick = { id: '2wuDmnNqQeFKBHg7H4rY9f', caption: 'halo !!! album of the summer' };

export function spotifyId(value, kind) {
  const text = String(value || '').trim();
  if (/^[A-Za-z0-9]{22}$/.test(text)) return text;
  if (text.startsWith('spotify:' + kind + ':')) {
    const id = text.split(':').slice(2).join(':');
    return /^[A-Za-z0-9]{22}$/.test(id) ? id : '';
  }
  try {
    const url = new URL(text);
    if (url.origin !== 'https://open.spotify.com') return '';
    const match = url.pathname.match(/^\/(?:intl-[\w-]+\/)?(track|album)\/([a-zA-Z0-9]{22})\/?$/);
    if (match?.[1] === kind) return match[2];
  } catch {}
  return '';
}

export function validatePlayer(config) {
  if (config?.version !== 1 || !Array.isArray(config.albums) || !config.albums.length)
    throw Error('Keep at least one album in the player.');
  const seen = new Set();
  const name = value => typeof value === 'string' && value.trim();
  const id = value => typeof value === 'string' && /^[a-zA-Z0-9]{22}$/.test(value);
  if (config.monthly && (!id(config.monthly.id) || typeof config.monthly.caption !== 'string' || config.monthly.caption.length > 480))
    throw Error('Check the monthly pick and its caption.');
  for (const album of config.albums) {
    if (!id(album.id) || !name(album.title) || !name(album.artist))
      throw Error('Check the title, artist and Spotify link for each album.');
    if (seen.has(album.id)) throw Error('Duplicate album · ' + album.title);
    seen.add(album.id);
    if (!name(album.cover) || !/^https:\/\//.test(album.cover)) throw Error('Enter an HTTPS cover URL for ' + album.title);
    if (!Array.isArray(album.tracks) || !album.tracks.length) throw Error('Add a track to ' + album.title);
    const tracks = new Set();
    for (const track of album.tracks) {
      if (!name(track.title) || !id(track.id) || (track.artist != null && typeof track.artist !== 'string'))
        throw Error('Check each track title and Spotify track link in ' + album.title);
      if (tracks.has(track.id)) throw Error('Duplicate track · ' + track.title);
      tracks.add(track.id);
    }
  }
  if (JSON.stringify(config).length > 50000) throw Error('This collection exceeds the CMS limit. Remove a few tracks.');
  return config;
}
