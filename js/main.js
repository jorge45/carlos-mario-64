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
function startMusic() {
  ensureSfx();
  if (musicStarted || userPausedMusic) return;
  musicStarted = true;
  // se intenta en cuanto carga; si el navegador lo bloquea, se reintenta
  // con la primera interacción del usuario (tecla/clic/toque)
  bgMusic.play().then(updateMusicBtn).catch(() => { musicStarted = false; });
}
function toggleMusic() {
  if (bgMusic.paused) { userPausedMusic = false; musicStarted = true; bgMusic.play().catch(() => {}); }
  else { userPausedMusic = true; bgMusic.pause(); }
  updateMusicBtn();
}
musicBtn.addEventListener("click", (e) => { e.stopPropagation(); toggleMusic(); });
updateMusicBtn();

// ---------- SONIDO DE CHOQUE (Web Audio, generado al vuelo) ----------
let sfxCtx = null;
function ensureSfx() {
  if (!sfxCtx) {
    try { sfxCtx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch (e) { return null; }
  }
  if (sfxCtx.state === "suspended") sfxCtx.resume();
  return sfxCtx;
}
function playBump() {
  const ctx = ensureSfx();
  if (!ctx) return;
  const t = ctx.currentTime;
  // golpe grave corto ("pum")
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(170, t);
  osc.frequency.exponentialRampToValueAtTime(55, t + 0.12);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.45, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  osc.connect(g).connect(ctx.destination);
  osc.start(t); osc.stop(t + 0.2);
  // golpe seco (ruido) para el "clack"
  const len = Math.floor(ctx.sampleRate * 0.08);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const ns = ctx.createBufferSource(); ns.buffer = buf;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.22, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
  ns.connect(ng).connect(ctx.destination); ns.start(t);
}
window.playBump = playBump;

// intento inmediato + reintento en la primera interacción (política de autoplay)
startMusic();
["pointerdown", "keydown", "touchstart"].forEach((ev) =>
  window.addEventListener(ev, startMusic));

function showScreen(name) {
  Object.values(screens).forEach((s) => s.classList.remove("active"));
  screens[name].classList.add("active");
  state = name;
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
}

// ---------- INPUT GLOBAL ----------
window.addEventListener("keydown", (e) => {
  if (e.code === "KeyM") { toggleMusic(); return; } // tecla M: pausar/activar música
  startMusic(); // arranca la música de fondo con la primera tecla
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
          renderCharSelect();
          showScreen("select");
        }
        // modo 2 jugadores: deshabilitado por ahora
      }
      if (e.code === "Escape") showScreen("title");
      break;

    case "select": {
      const cols = 4;
      if (e.code === "ArrowRight") charIndex = Math.min(CHARACTERS.length - 1, charIndex + 1);
      if (e.code === "ArrowLeft") charIndex = Math.max(0, charIndex - 1);
      if (e.code === "ArrowDown") charIndex = Math.min(CHARACTERS.length - 1, charIndex + cols);
      if (e.code === "ArrowUp") charIndex = Math.max(0, charIndex - cols);
      renderCharSelect();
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
