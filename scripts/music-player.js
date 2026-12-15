import { albums } from "./music-albums.js";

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
const status = player.querySelector('[role="status"]');
const fallback = player.querySelector(".mini-player-fallback");

let album = albums[0];
let index = 0;
let showTrack = false;
let controller;
let script;
let timeout;
let loadedUri;
let selectedUri = "spotify:album:" + album.id;

function render() {
  const track = album.tracks[index];
  const description = track.title + " — " + (track.artist || album.artist);
  const state = player.dataset.playerState;
  const action = { loading: "Cancel", playing: "Pause", paused: "Play", unavailable: "Retry" }[state];
  record.title = action + " " + description;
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
    : description + ", " + state;
}

function setState(state) {
  clearTimeout(timeout);
  player.dataset.playerState = state;
  if (state === "loading") {
    timeout = setTimeout(() => {
      controller?.pause();
      setState("unavailable");
    }, 12000);
  }
  render();
}

function onPlayback({ data }) {
  const state = player.dataset.playerState;
  if (state === "paused" || state === "unavailable") {
    // A queued play request may complete after the user has cancelled it.
    if (!data.isPaused) controller?.pause();
    return;
  }
  const playingIndex = album.tracks.findIndex(t => data.playingURI === "spotify:track:" + t.id);
  // Switching tracks reloads the iframe. Ignore late updates from the old song.
  if (playingIndex < 0 || (state === "loading" && (data.isPaused || playingIndex !== index))) return;
  if (playingIndex !== index || state !== "playing" || data.isPaused) {
    index = playingIndex;
    setState(data.isPaused ? "paused" : "playing");
  }
}

function playSelection() {
  if (!controller) return;
  if (loadedUri !== selectedUri) {
    loadedUri = selectedUri;
    controller.loadEntity(loadedUri);
    controller.play();
  } else {
    controller.resume();
  }
}

// Warm up on intent, so the homepage doesn't load a second embed on every visit.
function prepareSpotify() {
  if (script) return;
  window.onSpotifyIframeApiReady = api => {
    loadedUri = selectedUri;
    const target = player.querySelector("[data-spotify-controller]");
    api.createController(target, { uri: loadedUri, width: 300, height: 152 }, instance => {
      instance.addListener("playback_update", onPlayback);
      instance.addListener("ready", () => {
        if (controller) return;
        controller = instance;
        if (player.dataset.playerState === "loading") playSelection();
      });
    });
  };
  script = document.createElement("script");
  script.src = "https://open.spotify.com/embed/iframe-api/v1";
  script.onerror = () => {
    script.remove();
    script = null;
    if (player.dataset.playerState === "loading") setState("unavailable");
  };
  document.head.append(script);
}

function active() {
  return ["loading", "playing"].includes(player.dataset.playerState);
}

function pause() {
  setState("paused");
  controller?.pause();
}

function select(uri) {
  selectedUri = uri;
  if (active()) {
    setState("loading");
    playSelection();
  } else {
    setState("paused");
  }
}

function skip(offset) {
  index = (index + offset + album.tracks.length) % album.tracks.length;
  showTrack = true;
  select("spotify:track:" + album.tracks[index].id);
}

record.addEventListener("pointerenter", prepareSpotify);
record.addEventListener("focus", prepareSpotify);
record.addEventListener("click", () => {
  if (active()) return pause();
  showTrack = true;
  setState("loading");
  prepareSpotify();
  playSelection();
});
previous.addEventListener("click", () => skip(-1));
next.addEventListener("click", () => skip(1));
window.addEventListener("pagehide", () => { if (active()) pause(); });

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
  select("spotify:album:" + album.id);
}

function closePicker() {
  picker.open = false;
  summary.focus({ preventScroll: true });
}

for (const choice of albums) {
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
  albumList.append(button);
}

cover.addEventListener("error", () => { cover.hidden = true; });
document.addEventListener("pointerdown", event => {
  if (picker.open && !picker.contains(event.target)) picker.open = false;
});
document.addEventListener("focusin", event => {
  if (picker.open && !picker.contains(event.target)) picker.open = false;
});
window.addEventListener("blur", () => { picker.open = false; });
player.addEventListener("keydown", event => {
  if (event.key === "Escape" && picker.open) closePicker();
  // Keep the site's page transitions from intercepting external links.
  if (event.key === "Enter" && event.target.matches("a")) event.stopPropagation();
});

selectAlbum(album);
player.hidden = false;
