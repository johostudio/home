export const definitions = {
  autumn: [
    { key: 'title', label: 'title', required: true },
    { key: 'date', label: 'date', type: 'date' },
    { key: 'image', label: 'image url or path', required: true, full: true },
    { key: 'alt', label: 'image alt text', full: true },
    { key: 'location', label: 'location' },
    { key: 'href', label: 'optional link' },
    { key: 'caption', label: 'caption', type: 'textarea', full: true }
  ],
  projects: [
    { key: 'title', label: 'project title', required: true },
    { key: 'category', label: 'category', type: 'select', required: true, options: ['engineering', 'graphic-design', 'brand-design', 'ui-ux', 'videography', 'photography', 'production', 'motion-graphics', 'illustration', 'urban-architecture', 'diy-projects', 'misc'] },
    { key: 'date', label: 'month', type: 'month', placeholder: '2026-09' },
    { key: 'thumb', label: 'thumbnail url or path' },
    { key: 'href', label: 'custom page or external link', full: true },
    { key: 'related', label: 'related projects · graph links', placeholder: 'choose a project below or enter slugs separated by commas', full: true },
    { key: 'description', label: 'description', type: 'textarea', full: true }
  ],
  bookshelf: [
    { key: 'title', label: 'book title', required: true },
    { key: 'author', label: 'author', required: true },
    { key: 'rating', label: 'rating / 10', type: 'number', min: 0, max: 10, step: '0.1' },
    { key: 'status', label: 'status', type: 'select', options: ['reading', 'finished', 'want-to-read'] },
    { key: 'year', label: 'publication year', type: 'number' },
    { key: 'cover', label: 'cover image override' },
    { key: 'url', label: 'book page override', full: true },
    { key: 'review', label: 'review', type: 'textarea', full: true }
  ],
  music: [
    { key: 'link', label: 'Spotify or Last.fm release URL', full: true },
    { key: 'title', label: 'release title', required: true },
    { key: 'artist', label: 'artist', required: true },
    { key: 'album', label: 'album' },
    { key: 'year', label: 'year', type: 'number' },
    { key: 'format', label: 'format', type: 'select', options: ['album', 'ep', 'single', 'mixtape', 'playlist'] },
    { key: 'favorite', label: 'favorite', type: 'checkbox' },
    { key: 'cover', label: 'cover image url or path', full: true },
    { key: 'note', label: 'notes', type: 'textarea', full: true }
  ],
  'floating-icons': [
    { key: 'title', label: 'icon name', required: true },
    { key: 'page', label: 'page', type: 'select', required: true, options: ['about', 'ihsoh'] },
    { key: 'image', label: 'image url or path', required: true, full: true },
    { key: 'alt', label: 'image alt text', full: true },
    { key: 'caption', label: 'hover caption', type: 'textarea', full: true },
    { key: 'x', label: 'x position', type: 'number' },
    { key: 'y', label: 'y position', type: 'number' },
    { key: 'size', label: 'size', type: 'number' },
    { key: 'rotation', label: 'rotation', type: 'number' },
    { key: 'spawnBias', label: 'mobile spawn bias', type: 'select', options: ['', 'left-top', 'right-top', 'left-bottom', 'right-bottom'] }
  ],
  resume: [
    { key: 'title', label: 'page name', required: true },
    { key: 'html', label: 'resume content html', type: 'textarea', required: true, full: true }
  ]
};
