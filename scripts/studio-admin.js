import { $, decorate } from './studio-ui.js';
import { mountCollection } from './collection-editor.js';
import { mountPlayer } from './player-editor.js';
import { mountStickers } from './sticker-editor.js';

const pages = {
  projects: ['projects', '/gallery', 'project'],
  atlas: ['atlas map', '/atlas'],
  bookshelf: ['bookshelf', '/bookshelf', 'book'],
  music: ['music library', '/music-library', 'release'],
  player: ['record player', '/'],
  autumn: ['autumn', '/autumn', 'photo'],
  'floating-icons': ['stickers', '/sticker-book'],
  resume: ['résumé source', '/resume', 'page']
};
const tokenKey = 'joho_cms_admin_token_v1';
let credential = '', dispose, timer, suggestedAlbum;
const token = () => credential;
const root = $('special-editor');

function status(message = '', kind = '') {
  clearTimeout(timer);
  const bar = $('cms-status');
  bar.hidden = !message;
  bar.textContent = message;
  bar.className = kind;
  if (message) timer = setTimeout(() => { bar.hidden = true; }, kind === 'error' ? 8500 : 3900);
}

function account(value) {
  credential = value;
  try {
    if (value) sessionStorage.setItem(tokenKey, value);
    else sessionStorage.removeItem(tokenKey);
  } catch {}
  $('account').classList.toggle('connected', !!value);
  $('session-text').textContent = value ? 'connected' : 'connect CMS';
}

function connect() {
  $('admin-token').value = '';
  $('auth-status').textContent = '';
  $('disconnect').hidden = !credential;
  $('auth').showModal();
  $('admin-token').focus();
}

$('account').onclick = connect;
$('cancel-auth').onclick = () => $('auth').close();
$('auth').onclose = () => { $('admin-token').value = ''; };
$('disconnect').onclick = () => {
  account('');
  $('auth').close();
  route();
  status('disconnected · local drafts are still on this device');
};
$('auth-form').onsubmit = async e => {
  e.preventDefault();
  const value = $('admin-token').value.trim();
  if (!value) return;
  $('connect-button').disabled = true;
  $('auth-status').textContent = 'checking access…';
  try {
    await JOHO_CMS.list('music', { drafts: true, token: value, cache: false });
    if (!$('auth').open) return;
    account(value);
    $('auth').close();
    route();
    status('connected · private drafts are available', 'success');
  } catch (error) {
    $('auth-status').textContent = error.message === 'admin token required'
      ? 'the CMS rejected that token. your local edits are safe.' : error.message;
  } finally { $('connect-button').disabled = false; }
};

function route() {
  const id = location.hash.slice(1);
  const section = Object.hasOwn(pages, id) ? id : 'projects';
  const [title, link, type] = pages[section];
  dispose?.();
  status();
  root.replaceChildren();
  $('sections-toggle').setAttribute('aria-expanded', 'false');
  for (const a of document.querySelectorAll('#studio-nav a')) {
    if (a.hash === '#' + section) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  $('collection-title').textContent = title;
  document.title = title + ' · content studio';
  $('view-live').href = link;
  $('new-button').hidden = !type;
  $('collection-workspace').hidden = !type;
  root.hidden = !!type;
  const tools = { token, connect, status, openPlayer(link) {
    suggestedAlbum = link;
    location.hash = 'player';
  }};
  if (section === 'atlas') dispose = window.JohoAtlasEditor.mount(root, tools);
  else if (section === 'floating-icons') dispose = mountStickers(root, tools);
  else if (section === 'player') {
    dispose = mountPlayer(root, tools, suggestedAlbum);
    suggestedAlbum = '';
  } else {
    $('new-button').textContent = '+ new ' + type;
    dispose = mountCollection(section, type, tools);
  }
  window.scrollTo(0, 0);
}

const toggle = $('sections-toggle');
$('studio-nav').addEventListener('click', () => toggle.setAttribute('aria-expanded', 'false'));
toggle.onclick = () => toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('click', e => {
  if (!$('sidebar').contains(e.target)) toggle.setAttribute('aria-expanded','false');
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') toggle.setAttribute('aria-expanded','false');
});
window.addEventListener('hashchange', route);
decorate();
try { account(sessionStorage.getItem(tokenKey) || ''); } catch {}
route();
