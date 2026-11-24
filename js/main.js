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

// Sonido de recoger la caja mágica (chirp sintetizado, sin archivo)
function playItem() {
  const ctx = ensureSfx();
  if (!ctx) return;
  const t0 = ctx.currentTime;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.3, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
  g.connect(ctx.destination);
  [660, 880, 1320].forEach((f, i) => {
    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.setValueAtTime(f, t0 + i * 0.07);
    o.connect(g);
    o.start(t0 + i * 0.07);
    o.stop(t0 + i * 0.07 + 0.1);
  });
}
window.playItem = playItem;

// Ruido blanco reutilizable (para fuego y trueno)
function noiseBurst(ctx, t0, dur, filterType, freq, gainVal) {
  const n = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const flt = ctx.createBiquadFilter();
  flt.type = filterType; flt.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gainVal, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(flt).connect(g).connect(ctx.destination);
  src.start(t0); src.stop(t0 + dur);
}

// Disparo de caparazón (pew descendente)
function playShoot() {
  const ctx = ensureSfx(); if (!ctx) return;
  const t0 = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = "square";
  o.frequency.setValueAtTime(880, t0);
  o.frequency.exponentialRampToValueAtTime(180, t0 + 0.22);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.25, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25);
  o.connect(g).connect(ctx.destination);
  o.start(t0); o.stop(t0 + 0.26);
}
window.playShoot = playShoot;

// Bola de fuego (whoosh con crepitar)
function playFire() {
  const ctx = ensureSfx(); if (!ctx) return;
  const t0 = ctx.currentTime;
  noiseBurst(ctx, t0, 0.35, "bandpass", 1200, 0.35);
  const o = ctx.createOscillator(); o.type = "sawtooth";
  o.frequency.setValueAtTime(320, t0);
  o.frequency.exponentialRampToValueAtTime(90, t0 + 0.3);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.2, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.32);
  o.connect(g).connect(ctx.destination);
  o.start(t0); o.stop(t0 + 0.33);
}
window.playFire = playFire;

// Trueno / rayo: clip real de relámpago (YouTube seg 1-3)
const rayoSound = new Audio("sonidos/rayo.mp3");
rayoSound.volume = 0.9;
function playThunder() {
  try { rayoSound.currentTime = 0; rayoSound.play().catch(() => {}); } catch (e) {}
}
window.playThunder = playThunder;

// Sonido de arranque de carrera (YouTube seg 5-8)
const startSound = new Audio("sonidos/inicio.mp3");
startSound.volume = 0.95;
function playRaceStart() {
  try { startSound.currentTime = 0; startSound.play().catch(() => {}); } catch (e) {}
}
window.playRaceStart = playRaceStart;

// Estrella: arpegio brillante tipo invencibilidad
function playStar() {
  const ctx = ensureSfx(); if (!ctx) return;
  const t0 = ctx.currentTime;
  const notes = [523, 659, 784, 1047, 1319, 1568]; // Do-Mi-Sol-Do-Mi-Sol ascendente
  notes.forEach((f, i) => {
    const o = ctx.createOscillator(); o.type = "square";
    const g = ctx.createGain();
    const t = t0 + i * 0.09;
    o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + 0.19);
  });
}
window.playStar = playStar;

// ---------- MOTOR: sonido continuo de carro acelerando ----------
let engine = null;
function startEngine() {
  const ctx = ensureSfx(); if (!ctx || engine) return;
  const osc1 = ctx.createOscillator(); osc1.type = "sawtooth";
  const osc2 = ctx.createOscillator(); osc2.type = "square"; osc2.detune.value = -8;
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 700;
  const g = ctx.createGain(); g.gain.value = 0.0001;
  osc1.connect(lp); osc2.connect(lp); lp.connect(g); g.connect(ctx.destination);
  osc1.start(); osc2.start();
  g.gain.setTargetAtTime(0.025, ctx.currentTime, 0.3); // fade in (volumen más bajo)
  engine = { ctx, osc1, osc2, lp, g };
}
function setEngineLevel(pct) {
  if (!engine) return;
  pct = Math.max(0, Math.min(1, pct));
  const t = engine.ctx.currentTime;
  const f = 55 + pct * 150;                 // rpm sube con la velocidad
  engine.osc1.frequency.setTargetAtTime(f, t, 0.08);
  engine.osc2.frequency.setTargetAtTime(f * 0.5, t, 0.08);
  engine.lp.frequency.setTargetAtTime(500 + pct * 1700, t, 0.1);
  engine.g.gain.setTargetAtTime(0.02 + pct * 0.03, t, 0.1); // volumen más bajo
}
function stopEngine() {
  if (!engine) return;
  const e = engine; engine = null;
  e.g.gain.setTargetAtTime(0.0001, e.ctx.currentTime, 0.15);
  setTimeout(() => { try { e.osc1.stop(); e.osc2.stop(); } catch (_) {} }, 400);
}
window.startEngine = startEngine;
window.setEngineLevel = setEngineLevel;
window.stopEngine = stopEngine;

// Activar poder (zap ascendente)
function playPowerUse() {
  const ctx = ensureSfx(); if (!ctx) return;
  const t0 = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = "triangle";
  o.frequency.setValueAtTime(300, t0);
  o.frequency.exponentialRampToValueAtTime(1200, t0 + 0.18);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.2, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
  o.connect(g).connect(ctx.destination);
  o.start(t0); o.stop(t0 + 0.23);
}
window.playPowerUse = playPowerUse;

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
  // el motor solo suena en la carrera
  if (name !== "race") stopEngine();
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
      // tras la meta, ENTER o ESC vuelven; durante la carrera ENTER no hace nada
      if (e.code === "Escape" || (e.code === "Enter" && currentRace && currentRace.finished)) {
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
