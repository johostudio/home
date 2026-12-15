import { albums } from "./music-albums.js";
import { playerSlug, validatePlayer } from "./player-library.js";

const player = document.querySelector(".mini-player");
const record = player.querySelector(".mini-player-record");
const cover = record.querySelector("img");
const previous = player.querySelector('[data-player-action="previous"]');
const next = player.querySelector('[data-player-action="next"]');
const picker = player.querySelector("details");
const summary = picker.querySelector("summary");
const caption = picker.querySelector("[data-player-caption]");
const albumLink = picker.querySelector("[data-album-link]");
const trackTitle = albumLink.querySelector("[data-track-title]");
const albumList = picker.querySelector(".mini-player-albums");
const embed = player.querySelector(".mini-player-embed");
const status = player.querySelector('[role="status"]');
const fallback = player.querySelector(".mini-player-fallback");

let album = albums[0];
let index = 0;
let showTrack = false;
let preview;
let timeout;

function render() {
  const track = album.tracks[index];
  const description = track.title + " — " + (track.artist || album.artist);
  const state = player.dataset.playerState;
  const action = { loading: "Cancel", playing: "Pause", paused: "Play", unavailable: "Retry" }[state];
  record.title = action + " preview of " + description;
  record.setAttribute("aria-label", record.title);
  previous.disabled = next.disabled = album.tracks.length < 2;
  previous.title = "Previous song in " + album.title;
  next.title = "Next song in " + album.title;
  caption.textContent = showTrack ? track.title : album.title;
  summary.setAttribute("aria-label", "Choose album, currently " + album.title + " by " + album.artist);
  trackTitle.textContent = description;
  albumLink.href = "https://open.spotify.com/album/" + album.id;
  fallback.href = "https://open.spotify.com/track/" + track.id;
  fallback.hidden = state !== "unavailable";
  status.textContent = state === "unavailable"
    ? "Preview unavailable. Open " + description + " on Spotify."
    : description + ", preview " + state;
}

function setState(state) {
  clearTimeout(timeout);
  player.dataset.playerState = state;
  if (state === "loading") {
    timeout = setTimeout(unavailable, 12000);
  }
  render();
}

function discardPreview() {
  preview = null;
  embed.replaceChildren();
}

function unavailable() {
  discardPreview();
  setState("unavailable");
}

function requestMixing(context) {
  // On supporting devices, ask to mix this page's sound with other apps.
  try {
    const session = context.navigator.audioSession;
    if (session?.type === "auto") session.type = "ambient";
  } catch {
    // Audio focus is ultimately controlled by the browser and OS.
  }
}

function connectPreview(current, controller) {
  if (preview !== current) return;
  // Play was explicitly requested. A lazy widget would wait for the user
  // to open the album picker before loading.
  const widget = current.frame.contentDocument.querySelector("iframe");
  if (widget) widget.loading = "eager";

  controller.addListener("playback_update", ({ data }) => {
    // Also reflect play/pause from Spotify’s own controls in the picker.
    if (preview !== current || data.playingURI !== current.uri) return;
    const state = player.dataset.playerState;
    if (state === "loading" && (data.isPaused || data.isBuffering)) return;
    const nextState = data.isPaused ? "paused" : "playing";
    if (nextState !== state) setState(nextState);
  });
  controller.addListener("ready", () => {
    if (preview !== current || current.controller) return;
    current.controller = controller;
    controller.play();
  });
}

function loadPreview(current) {
  if (preview !== current) return;
  const host = current.frame.contentWindow;
  const doc = host.document;
  requestMixing(host);
  host.onSpotifyIframeApiReady = api => {
    if (preview !== current) return;
    const options = { uri: current.uri, width: "100%", height: 152 };
    api.createController(doc.querySelector("div"), options, instance => connectPreview(current, instance));
  };
  const script = doc.createElement("script");
  script.src = "https://open.spotify.com/embed/iframe-api/v1";
  script.onerror = () => { if (preview === current) unavailable(); };
  doc.head.append(script);
}

function startPreview() {
  setState("loading");
  requestMixing(window);
  if (preview?.controller) {
    preview.controller.resume();
    return;
  }

  // Isolate the whole Spotify SDK, including any frames it creates. The
  // permissions policy limits the widget to previews even without guest storage.
  const frame = document.createElement("iframe");
  frame.title = "Spotify preview of " + album.tracks[index].title;
  frame.setAttribute("credentialless", "");
  frame.allow = "autoplay; encrypted-media 'none'";
  frame.srcdoc = '<!doctype html><style>body{margin:0}iframe{display:block;border:0}</style><div></div>';
  const current = { frame, uri: "spotify:track:" + album.tracks[index].id };
  preview = current;
  frame.addEventListener("load", () => loadPreview(current), { once: true });
  embed.replaceChildren(frame);
}

function active() {
  return ["loading", "playing"].includes(player.dataset.playerState);
}

function pause() {
  if (player.dataset.playerState === "loading") discardPreview();
  else preview?.controller?.pause();
  setState("paused");
}

function select() {
  discardPreview();
  if (active()) startPreview();
  else setState("paused");
}

function skip(offset) {
  index = (index + offset + album.tracks.length) % album.tracks.length;
  showTrack = true;
  select();
}

// Browsing, hovering and keyboard focus must never start a Spotify session.
record.addEventListener("click", () => {
  if (active()) return pause();
  showTrack = true;
  startPreview();
});
previous.addEventListener("click", () => skip(-1));
next.addEventListener("click", () => skip(1));
window.addEventListener("pagehide", () => {
  discardPreview();
  setState("paused");
});

// The original gallery paired each photo with an album. Here the covers
// themselves select albums, leaving the arrows for tracks within an album.
function selectAlbum(choice) {
  album = choice;
  index = 0;
  showTrack = active();
  cover.hidden = false;
  cover.src = album.cover;
  for (const button of albumList.children) {
    button.setAttribute("aria-pressed", String(button.dataset.album === album.id));
  }
  select();
}

function closePicker() {
  picker.open = false;
  summary.focus({ preventScroll: true });
}

function albumButton(choice) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.album = choice.id;
  button.innerHTML = '<img loading="lazy" alt="" data-no-lightbox><span><b></b><small></small></span>';
  button.querySelector("img").src = choice.cover;
  button.querySelector("b").textContent = choice.title;
  button.querySelector("small").textContent = choice.artist;
  button.addEventListener("click", () => {
    if (choice !== album) selectAlbum(choice);
    closePicker();
  });
  return button;
}

function showLibrary(choices) {
  albumList.replaceChildren(...choices.map(albumButton));
  selectAlbum(choices[0]);
  player.hidden = false;
}

cover.addEventListener("error", () => { cover.hidden = true; });
document.addEventListener("pointerdown", event => {
  if (picker.open && !picker.contains(event.target)) picker.open = false;
});
document.addEventListener("focusin", event => {
  if (picker.open && !picker.contains(event.target)) picker.open = false;
});
window.addEventListener("blur", () => {
  // Focusing the native Spotify controls also blurs the top-level window.
  if (!embed.contains(document.activeElement)) picker.open = false;
});
player.addEventListener("keydown", event => {
  if (event.key === "Escape" && picker.open) closePicker();
  // Keep the site's page transitions from intercepting external links.
  if (event.key === "Enter" && event.target.matches("a")) event.stopPropagation();
});

showLibrary(albums);
// Keep the built-in player immediate and offline-safe. A late CMS response
// must never replace what someone is already listening to or browsing.
window.JOHO_HOME?.liveRecords?.then(rows => {
  const config = rows.find(row => row.slug === playerSlug)?.data;
  if (!config || showTrack || picker.open || album !== albums[0] || player.contains(document.activeElement)) return;
  showLibrary(validatePlayer(config).albums);
}).catch(() => { /* The bundled albums remain available. */ });
