// Máquina de estados: Title -> Mode Select -> Character Select -> World Intro -> Race

const screens = {
  title: document.getElementById("screen-title"),
  mode: document.getElementById("screen-mode"),
  select: document.getElementById("screen-select"),
  worldintro: document.getElementById("screen-worldintro"),
  race: document.getElementById("screen-race"),
};

let state = "title";
let modeIndex = 0; // 0 = 1 jugador, 1 = 2 jugadores (deshabilitado)
let charIndex = 0;
let selectedCharacter = null;
let currentRace = null;

// ---------- MÚSICA DE FONDO (Octavio Mesa) ----------
const bgMusic = new Audio(encodeURI("sonidos/LA PELEA CON EL DIABLO-OCTAVIO MEZA.mp3"));
bgMusic.loop = true;
bgMusic.volume = 0.5;
let musicStarted = false;
let userPausedMusic = false; // true si el jugador la pausó a propósito
const musicBtn = document.getElementById("music-toggle");

function updateMusicBtn() {
  const off = bgMusic.paused || bgMusic.muted;
  musicBtn.textContent = off ? "🔇" : "🔊";
  musicBtn.classList.toggle("muted", off);
}
// La canción SOLO suena en la carrera (no en los menús). Se llama en startRace().
function startMusic() {
  ensureSfx();
  if (userPausedMusic) return;         // si el jugador la apagó, respétalo
  musicStarted = true;
  bgMusic.play().then(updateMusicBtn).catch(() => {});
}
function stopMusic() {
  bgMusic.pause();
  updateMusicBtn();
}
function toggleMusic() {
  if (bgMusic.paused) { userPausedMusic = false; bgMusic.play().catch(() => {}); }
  else { userPausedMusic = true; bgMusic.pause(); }
  updateMusicBtn();
}
musicBtn.addEventListener("click", (e) => { e.stopPropagation(); toggleMusic(); });
updateMusicBtn();

// ---------- SONIDO DE CHOQUE (golpe de machete, cargado por Web Audio) ----------
let sfxCtx = null;
let bumpBuffer = null;        // sonido decodificado del choque
let lastBump = 0;             // antirrebote entre golpes muy seguidos

function ensureSfx() {
  if (!sfxCtx) {
    try { sfxCtx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch (e) { return null; }
    // carga y decodifica el mp3 del golpe una sola vez
    fetch("sonidos/golpe_choque.mp3")
      .then((r) => r.arrayBuffer())
      .then((ab) => sfxCtx.decodeAudioData(ab, (b) => { bumpBuffer = b; }))
      .catch(() => {});
  }
  if (sfxCtx.state === "suspended") sfxCtx.resume();
  return sfxCtx;
}

function playBump() {
  const ctx = ensureSfx();
  if (!ctx) return;
  const now = performance.now();
  if (now - lastBump < 60) return;   // evita solapes molestos
  lastBump = now;
  if (bumpBuffer) {
    const src = ctx.createBufferSource();
    src.buffer = bumpBuffer;
    const g = ctx.createGain();
    g.gain.value = 0.9;
    src.connect(g).connect(ctx.destination);
    src.start();
  }
}
window.playBump = playBump;

// precalienta el AudioContext (para el golpe) con la primera interacción
window.addEventListener("pointerdown", ensureSfx);
window.addEventListener("keydown", ensureSfx);

// ---------- VOCES DE PERSONAJE (al seleccionar en la pantalla de personajes) ----------
const charVoices = {};
CHARACTERS.forEach((c) => {
  const a = new Audio(`sonidos/voces/${c.id}.mp3`);
  a.preload = "auto";
  a.volume = 0.9;
  charVoices[c.id] = a;
});
let currentVoice = null;
function stopCharVoice() {
  if (currentVoice) { currentVoice.pause(); currentVoice.currentTime = 0; currentVoice = null; }
}
function playCharVoice(id) {
  stopCharVoice();
  const a = charVoices[id];
  if (!a) return;
  a.currentTime = 0;
  a.play().catch(() => {});
  currentVoice = a;
}

function showScreen(name) {
  Object.values(screens).forEach((s) => s.classList.remove("active"));
  screens[name].classList.add("active");
  state = name;
  // al salir de la selección, corta la voz del personaje
  if (name !== "select") stopCharVoice();
  // la canción de fondo solo suena en la carrera
  if (name !== "race") stopMusic();
}

// ---------- MODE SELECT ----------
function renderModeSelect() {
  document.querySelectorAll(".mode-box").forEach((box, i) => {
    box.classList.toggle("selected", i === modeIndex);
  });
}

// ---------- CHARACTER SELECT ----------
const charGrid = document.getElementById("char-grid");
CHARACTERS.forEach((c, i) => {
  const box = document.createElement("div");
  box.className = "char-box";
  box.dataset.index = i;
  box.innerHTML = `
    <div class="player-badge">1</div>
    <img class="char-photo" src="${c.photo}" alt="${c.name}" />
    <div class="char-name">${c.name}</div>
  `;
  box.addEventListener("click", () => {
    charIndex = i;
    renderCharSelect();
  });
  box.addEventListener("dblclick", () => confirmCharacter());
  charGrid.appendChild(box);
});

function renderCharSelect() {
  const boxes = charGrid.querySelectorAll(".char-box");
  boxes.forEach((box, i) => box.classList.toggle("selected", i === charIndex));
  const c = CHARACTERS[charIndex];
  document.getElementById("selected-face").style.backgroundImage = `url(${c.photo})`;
  document.getElementById("selected-name").textContent = c.name;
  // suena la voz del personaje resaltado (solo dentro de la pantalla de selección)
  if (state === "select") playCharVoice(c.id);
}

function confirmCharacter() {
  selectedCharacter = CHARACTERS[charIndex];
  document.getElementById("worldintro-face").style.backgroundImage = `url(${selectedCharacter.photo})`;
  showScreen("worldintro");
}

// ---------- RACE ----------
function startRace() {
  showScreen("race");
  document.getElementById("race-message").textContent = "";
  const canvas = document.getElementById("race-canvas");
  if (currentRace) currentRace.stop();
  currentRace = new Race(canvas, selectedCharacter);
  currentRace.start();
  startMusic(); // la canción arranca aquí, al iniciar la carrera
}

// ---------- INPUT GLOBAL ----------
window.addEventListener("keydown", (e) => {
  if (e.code === "KeyM") { toggleMusic(); return; } // tecla M: pausar/activar música
  switch (state) {
    case "title":
      if (e.code === "Enter" || e.code === "Space") {
        modeIndex = 0;
        renderModeSelect();
        showScreen("mode");
      }
      break;

    case "mode":
      if (e.code === "ArrowLeft") { modeIndex = 0; renderModeSelect(); }
      if (e.code === "ArrowRight") { modeIndex = 1; renderModeSelect(); }
      if (e.code === "Enter") {
        if (modeIndex === 0) {
          charIndex = 0;
          showScreen("select");   // primero activa la pantalla…
          renderCharSelect();     // …para que suene la voz del 1er personaje
        }
        // modo 2 jugadores: deshabilitado por ahora
      }
      if (e.code === "Escape") showScreen("title");
      break;

    case "select": {
      const cols = 4;
      const prev = charIndex;
      if (e.code === "ArrowRight") charIndex = Math.min(CHARACTERS.length - 1, charIndex + 1);
      if (e.code === "ArrowLeft") charIndex = Math.max(0, charIndex - 1);
      if (e.code === "ArrowDown") charIndex = Math.min(CHARACTERS.length - 1, charIndex + cols);
      if (e.code === "ArrowUp") charIndex = Math.max(0, charIndex - cols);
      if (charIndex !== prev) renderCharSelect();   // solo re-suena si cambió
      if (e.code === "Enter") confirmCharacter();
      if (e.code === "Escape") showScreen("mode");
      break;
    }

    case "worldintro":
      if (e.code === "Enter") startRace();
      if (e.code === "Escape") showScreen("select");
      break;

    case "race":
      if (e.code === "Escape") {
        if (currentRace) currentRace.stop();
        showScreen("worldintro");
      }
      break;
  }
});

// Inicializa
renderModeSelect();
renderCharSelect();
showScreen("title");
