// Máquina de estados: Title -> Anuncio Jovex -> Mode Select -> Character Select
// -> Vehículo -> Map Select -> World Intro -> Race

const screens = {
  title: document.getElementById("screen-title"),
  mode: document.getElementById("screen-mode"),
  select: document.getElementById("screen-select"),
  vehicle: document.getElementById("screen-vehicle"),
  mapselect: document.getElementById("screen-mapselect"),
  worldintro: document.getElementById("screen-worldintro"),
  race: document.getElementById("screen-race"),
  standings: document.getElementById("screen-standings"),
  champion: document.getElementById("screen-champion"),
  online: document.getElementById("screen-online"),
  lobby: document.getElementById("screen-lobby"),
  promo: document.getElementById("screen-promo"),
};

let state = "title";
let modeIndex = 0; // 0 = 1 jugador, 1 = 2 jugadores (pantalla dividida)
let charIndex = 0;
let cupIndex = 0;  // copa seleccionada en el MAP SELECT
let selectedCharacter = null;        // 1er jugador (compat)
let selectedCharacters = [];         // personajes elegidos (1 o 2)
let numPlayers = 1;                  // 1 o 2 jugadores
let selectingPlayer = 0;            // a quién le toca elegir (0 = J1, 1 = J2)
let playerPicks = [null, null];     // índice de personaje elegido por cada jugador
let vehiclePicks = [0, 0];          // índice en VEHICLES de cada jugador

// ---------- ANALÍTICA (Google Tag Manager / dataLayer) ----------
// Empuja un evento al dataLayer para medir cómo se juega (no solo visitas).
// En GTM se crean triggers de "evento personalizado" con estos nombres.
function track(event, params) {
  try {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(Object.assign({ event: "cm64_" + event }, params || {}));
  } catch (_) {}
}
window.track = track;

// ¿este id de personaje es de un jugador humano? (1 o 2 jugadores)
function isHuman(id) {
  if (numPlayers > 1 && selectedCharacters.length) {
    return selectedCharacters.some((c) => c && c.id === id);
  }
  return selectedCharacter && selectedCharacter.id === id;
}

// ---------- COPAS ----------
// Cada copa corre seguidos (Gran Premio) los mundos que la nombran en su campo
// `cup`; los que no tienen `cup` son de "COLOMBIA CITY". El orden de CUPS es el
// de las cajas en MAP SELECT. Online se corren todos los mundos.
const cupMaps = (cup) => WORLDS.map((w, i) => i).filter((i) => WORLDS[i].cup === cup);
const CUPS = [
  { name: "CIUDADES MELAS", maps: cupMaps("melas"), locked: false },
  { name: "COLOMBIA CITY", maps: cupMaps(undefined), locked: false },
];

let gp = null;         // GranPremio en curso (gran-premio.js)

// Puntúa la carrera recién corrida (ids en orden de llegada)
function recordRaceResult(order) {
  if (!gp.score(order)) return;
  // Puesto del/los jugador(es) humano(s) en esta carrera
  const places = order.map((id, i) => (isHuman(id) ? i + 1 : 0)).filter(Boolean);
  track("race_finish", {
    race_number: gp.raceNumber,
    world: WORLDS[gp.world].name,
    players: numPlayers,
    player1_place: places[0] || null,
    player2_place: places[1] || null,
  });
}

// La primera carrera sale con parrilla aleatoria (no siempre se sale de primero)
function randomGrid() {
  const ids = CHARACTERS.map((c) => c.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

function showScreen(name) {
  Object.values(screens).forEach((s) => s.classList.remove("active"));
  screens[name].classList.add("active");
  state = name;
  // al salir de la selección, corta la voz del personaje
  if (name !== "select") Sound.stopVoice();
  if (name !== "vehicle") Garage.close();
  if (name !== "mapselect") MapPreview.close();
  if (name !== "champion") Podio.close();
  // la canción de fondo y el motor solo suenan en la carrera
  if (name !== "race") { Sound.music.stop(); Sound.engine(null); }
}

// ---------- ANUNCIO JOVEX ----------
// Se muestra al iniciar, antes de elegir modo y personaje. `next` es lo que
// sigue al cerrarlo (por defecto el MODE SELECT).
let promoNext = null;
let promoShownAt = 0;
function showPromo(next) {
  promoNext = next || null;
  promoShownAt = performance.now();
  showScreen("promo");
  screens.promo.scrollTop = 0;
  track("promo_view");
}
function closePromo() {
  // pausa corta: un doble ENTER en la portada no debe saltarse el anuncio
  if (state !== "promo" || performance.now() - promoShownAt < 800) return;
  if (promoNext) { promoNext(); return; }
  modeIndex = 0;
  renderModeSelect();
  showScreen("mode");
}
window.showPromo = showPromo;
document.getElementById("promo-continue").addEventListener("click", closePromo);
document.querySelectorAll("#screen-promo a").forEach((a) => {
  a.addEventListener("click", () => track("promo_click", { url: a.href }));
});

// ---------- MODE SELECT ----------
function renderModeSelect() {
  document.querySelectorAll(".mode-box").forEach((box, i) => {
    box.classList.toggle("selected", i === modeIndex);
  });
}

// Elige un modo: 0 = 1 jugador, 1 = 2 jugadores (pantalla dividida), 2 = ONLINE.
function chooseMode(i) {
  modeIndex = i;
  renderModeSelect();
  if (i === 2) {
    track("mode_select", { players: "online" });
    Online.enter();
    return;
  }
  numPlayers = i === 1 ? 2 : 1;
  track("mode_select", { players: numPlayers });
  startCharSelect();
}

// Clic/tap directo en una caja de modo (más cómodo en celular que el d-pad).
document.querySelectorAll("#screen-mode .mode-box").forEach((box, i) => {
  box.addEventListener("click", () => chooseMode(i));
});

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

// Prepara la pantalla de selección al entrar (reinicia las elecciones)
function startCharSelect() {
  selectingPlayer = 0;
  playerPicks = [null, null];
  selectedCharacters = [];
  charIndex = 0;
  showScreen("select");   // activa la pantalla…
  renderCharSelect();     // …para que suene la voz del 1er personaje
}

function renderCharSelect() {
  const boxes = charGrid.querySelectorAll(".char-box");
  boxes.forEach((box, i) => {
    box.classList.toggle("selected", i === charIndex);
    // marca el personaje ya tomado por el otro jugador (J1) y los badges
    const takenByP1 = playerPicks[0] === i;
    const takenByP2 = playerPicks[1] === i;
    box.classList.toggle("taken", (takenByP1 && selectingPlayer !== 0) || (takenByP2 && selectingPlayer !== 1));
    const badge = box.querySelector(".player-badge");
    if (takenByP1 || takenByP2) {
      badge.style.display = "block";
      badge.textContent = takenByP1 ? "1" : "2";
      badge.classList.toggle("p2", takenByP2);
    } else {
      badge.style.display = "none";
    }
  });
  const c = CHARACTERS[charIndex];
  document.getElementById("selected-face").style.backgroundImage = `url(${c.photo})`;
  const tag = numPlayers > 1 ? `J${selectingPlayer + 1}: ` : "";
  document.getElementById("selected-name").textContent = tag + c.name;
  // título indica quién elige en 2 jugadores
  const title = document.querySelector(".player-select-title .title-text");
  if (title) title.textContent = numPlayers > 1 ? `ELIGE JUGADOR ${selectingPlayer + 1}` : "PLAYER SELECT";
  // suena la voz del personaje resaltado (solo dentro de la pantalla de selección)
  if (state === "select") Sound.voice(c.id);
}

function confirmCharacter() {
  // J2 no puede repetir el personaje de J1
  if (numPlayers === 2 && selectingPlayer === 1 && charIndex === playerPicks[0]) return;

  playerPicks[selectingPlayer] = charIndex;
  selectedCharacters[selectingPlayer] = CHARACTERS[charIndex];

  // En 2 jugadores, tras J1 le toca a J2 (no salimos de la pantalla)
  if (numPlayers === 2 && selectingPlayer === 0) {
    selectingPlayer = 1;
    charIndex = playerPicks[0] === 0 ? 1 : 0;  // cursor en un personaje libre
    renderCharSelect();
    return;
  }

  // Listo: finaliza la selección
  selectedCharacter = selectedCharacters[0];
  const chosen = selectedCharacters.slice(0, numPlayers).filter(Boolean);
  track("character_select", {
    players: numPlayers,
    character_1: chosen[0] ? chosen[0].name : null,
    character_2: chosen[1] ? chosen[1].name : null,
    characters: chosen.map((c) => c.name).join(", "),
  });
  document.getElementById("worldintro-face").style.backgroundImage = `url(${selectedCharacter.photo})`;
  startVehicleSelect(0);
}

// ---------- VEHÍCULO ----------
const vehicleGrid = document.getElementById("vehicle-grid");
VEHICLES.forEach((v, i) => {
  const box = document.createElement("div");
  box.className = "vehicle-box";
  box.innerHTML = `<canvas width="240" height="180"></canvas><div class="char-name">${v.name}</div>`;
  box.addEventListener("click", () => { vehiclePicks[selectingPlayer] = i; renderVehicleSelect(); });
  box.addEventListener("dblclick", () => confirmVehicle());
  vehicleGrid.appendChild(box);
});

// Elige el jugador `player`; las miniaturas y la vista salen de su color.
function startVehicleSelect(player) {
  selectingPlayer = player;
  showScreen("vehicle");
  vehicleGrid.style.setProperty("--player", PLAYER_COLORS[player]);
  vehicleGrid.querySelectorAll("canvas").forEach((cv, i) => {
    Garage.thumb(cv, VEHICLES[i].id, PLAYER_COLORS[player]);
  });
  renderVehicleSelect();
}

function renderVehicleSelect() {
  const pick = vehiclePicks[selectingPlayer];
  [...vehicleGrid.children].forEach((box, i) => box.classList.toggle("selected", i === pick));
  const c = selectedCharacters[selectingPlayer];
  document.getElementById("vehicle-title").textContent =
    numPlayers > 1 ? `VEHÍCULO JUGADOR ${selectingPlayer + 1}` : "ELIGE VEHÍCULO";
  document.getElementById("vehicle-name").textContent = `${c.name} · ${VEHICLES[pick].name}`;
  Garage.open(document.getElementById("vehicle-preview"), c, VEHICLES[pick].id, PLAYER_COLORS[selectingPlayer]);
}

function confirmVehicle() {
  // En 2 jugadores, tras J1 le toca a J2
  if (numPlayers === 2 && selectingPlayer === 0) { startVehicleSelect(1); return; }
  const chosen = vehiclePicks.slice(0, numPlayers).map((i) => VEHICLES[i].name);
  track("vehicle_select", { players: numPlayers, vehicles: chosen.join(", ") });
  cupIndex = 0;
  showScreen("mapselect");
  renderMapSelect();
}

// ESC: a la elección anterior (el otro jugador, o de vuelta a los personajes)
function backFromVehicle() {
  if (selectingPlayer === 1) { startVehicleSelect(0); return; }
  selectingPlayer = numPlayers - 1;
  charIndex = playerPicks[selectingPlayer] ?? 0;
  showScreen("select");
  renderCharSelect();
}

// ---------- MAP SELECT ----------
document.getElementById("map-go").addEventListener("click", confirmCup);

// Clic en las copas (solo las desbloqueadas)
document.querySelectorAll("#screen-mapselect .cup-box").forEach((box, i) => {
  box.addEventListener("click", () => {
    if (CUPS[i].locked) return;
    cupIndex = i; renderMapSelect();
  });
  box.addEventListener("dblclick", () => { if (!CUPS[i].locked) confirmCup(); });
});

function renderMapSelect() {
  const boxes = document.querySelectorAll("#screen-mapselect .cup-box");
  boxes.forEach((box, i) => {
    box.classList.toggle("selected", i === cupIndex && !CUPS[i].locked);
  });
  MapPreview.show(CUPS[cupIndex].maps);
}

function confirmCup() {
  const cup = CUPS[cupIndex];
  if (!cup || cup.locked || !cup.maps) return;
  track("grand_prix_start", {
    cup: cup.name,
    races: cup.maps.length,
    players: numPlayers,
    character: selectedCharacter ? selectedCharacter.name : null,
  });
  gp = new GranPremio(cup.maps);   // corre la copa (sus mapas en orden)
  showWorldIntro();
}

// ---------- WORLD INTRO (dinámica según el mundo del GP) ----------
function showWorldIntro() {
  const w = WORLDS[gp.world];
  document.getElementById("worldintro-progress").textContent =
    gp.totalRaces > 1 ? `CARRERA ${gp.raceNumber} DE ${gp.totalRaces}` : "CARRERA";
  document.getElementById("worldintro-title").textContent = w.name;
  document.getElementById("worldintro-name").textContent = w.subtitle;
  document.getElementById("worldintro-face").style.backgroundImage = `url(${selectedCharacter.photo})`;
  showScreen("worldintro");
}

// ---------- RACE ----------
function startRace() {
  setWorld(gp.world);    // fija el mundo activo antes de construir la pista
  const w = WORLDS[gp.world];
  track("race_start", {
    race_number: gp.raceNumber,
    total_races: gp.totalRaces,
    world: w.name,
    world_subtitle: w.subtitle,
    players: numPlayers,
  });
  showScreen("race");
  const canvas = document.getElementById("race-canvas");
  if (Race.current) Race.current.stop();
  new Race(canvas, {
    players: selectedCharacters.slice(0, numPlayers),
    vehicles: vehiclePicks.slice(0, numPlayers).map((i) => VEHICLES[i].id),
    grid: gp.grid() || randomGrid(),
    onFinish: recordRaceResult,
  }).start();
  Sound.music.start(gp.world);
}

// ---------- Tabla y podio (también los usa online.js) ----------
// e = { id, points } (de GranPremio.standings); i = posición (0 = 1º);
// isMe(id) = ¿es un humano?
const characterById = (id) => CHARACTERS.find((c) => c.id === id);

function standingsRow(e, i, isMe) {
  const c = characterById(e.id);
  const row = document.createElement("div");
  row.className = "standings-row" + (isMe(e.id) ? " me" : "");
  row.innerHTML =
    `<span class="st-pos">${i + 1}º</span>` +
    `<img src="${c.photo}" />` +
    `<span class="st-name">${c.name}</span>` +
    `<span class="st-pts">${e.points} pts</span>`;
  return row;
}

// Ceremonia en 3D con los tres primeros (podio3d.js). kartOf(id) = su vehículo.
function renderPodium(ranking, isMe, kartOf) {
  const screen = screens.champion;
  const phrase = document.getElementById("podio-frase");
  screen.classList.remove("campeon", "fin");
  phrase.textContent = "";
  const champ = ranking[0];
  document.getElementById("champ-name").textContent = characterById(champ.id).name;
  document.getElementById("champ-points").textContent = `${champ.points} puntos`;
  // La lista muestra del 4º en adelante (el top 3 está en el podio)
  const listEl = document.getElementById("champ-list");
  listEl.innerHTML = "";
  ranking.slice(3).forEach((e, idx) => listEl.appendChild(standingsRow(e, idx + 3, isMe)));

  const entries = ranking.slice(0, 3).map((e) =>
    ({ character: characterById(e.id), me: isMe(e.id), ...kartOf(e.id) }));
  Podio.open(document.getElementById("podio-canvas"), entries, {
    onSpeak(pos, entry) {
      phrase.textContent = `🎤 ${pos + 1}º PUESTO · ${entry.character.name}`;
      if (pos === 0) screen.classList.add("campeon");
    },
    onFinale() {
      phrase.textContent = "";
      screen.classList.add("campeon", "fin");
    },
  });
}

// Vehículo de cada corredor: el elegido si es humano (humans, en orden de jugador).
function podiumKart(id, humans) {
  const i = humans.findIndex((h) => h.id === id);
  return i >= 0 ? { vehicle: humans[i].vehicle, paint: PLAYER_COLORS[i] }
    : { vehicle: rivalVehicle(id), paint: null };
}

// ---------- STANDINGS (acumulado entre mundos) ----------
function showStandings() {
  renderStandings(gp, isHuman,
    gp.isLast ? "ENTER para ver al CAMPEÓN" : "ENTER para el siguiente mundo");
}

// También la usa online.js
function renderStandings(gp, isMe, hint) {
  document.getElementById("standings-head").textContent = gp.totalRaces > 1
    ? `CLASIFICACIÓN · CARRERA ${gp.raceNumber} DE ${gp.totalRaces}`
    : "CLASIFICACIÓN";
  const listEl = document.getElementById("standings-list");
  listEl.innerHTML = "";
  gp.standings().forEach((e, i) => listEl.appendChild(standingsRow(e, i, isMe)));
  document.getElementById("standings-hint").textContent = hint;
  showScreen("standings");
}

// ---------- CHAMPION (fin del Gran Premio) ----------
function showChampion() {
  const ranking = gp.standings();
  const champ = ranking[0];
  const humanRank = ranking.findIndex((e) => isHuman(e.id));
  track("grand_prix_finish", {
    champion: characterById(champ.id).name,
    champion_points: champ.points,
    players: numPlayers,
    player_won: humanRank === 0,
    player_rank: humanRank >= 0 ? humanRank + 1 : null,
  });
  const humans = selectedCharacters.slice(0, numPlayers)
    .map((c, i) => ({ id: c.id, vehicle: VEHICLES[vehiclePicks[i]].id }));
  renderChampion(ranking, isHuman, "ENTER / ESC para volver al inicio",
    (id) => podiumKart(id, humans));
}

// También la usa online.js
function renderChampion(ranking, isMe, hint, kartOf) {
  document.querySelector("#screen-champion .hint").textContent = hint;
  showScreen("champion");
  renderPodium(ranking, isMe, kartOf);   // después: showScreen corta voz y motor
}

// Avanza tras ver la clasificación: siguiente mundo o campeón final
function advanceAfterStandings() {
  if (gp.next()) showWorldIntro();
  else showChampion();
}

// ---------- INPUT GLOBAL ----------
// En los menús aceptamos flechas + WASD y Enter/Space/F (confirmar) y Esc/G
// (volver), para que cualquiera de los dos mandos (teclado o celular J1/J2)
// pueda navegar.
function navAction(code) {
  if (code === "ArrowLeft" || code === "KeyA") return "left";
  if (code === "ArrowRight" || code === "KeyD") return "right";
  if (code === "ArrowUp" || code === "KeyW") return "up";
  if (code === "ArrowDown" || code === "KeyS") return "down";
  if (code === "Enter" || code === "Space" || code === "KeyF") return "ok";
  if (code === "Escape" || code === "KeyG") return "back";
  return null;
}

window.addEventListener("keydown", (e) => {
  // Si se está escribiendo en un campo (p.ej. el código de sala online), el
  // teclado es para el texto, no para navegar el juego.
  const tag = (e.target && e.target.tagName) || "";
  if (tag === "INPUT" || tag === "TEXTAREA") return;
  if (e.code === "KeyM") { Sound.music.toggle(); return; } // tecla M: pausar/activar música
  // En sala, carrera y resultados tienen sus propias teclas (online.js).
  if (Online.playing) return;
  if (Ads.busy) return;   // hay un anuncio en pantalla
  const act = navAction(e.code);
  switch (state) {
    case "title":
      if (act === "ok") showPromo();
      break;

    case "promo":
      if (act === "ok") {
        e.preventDefault(); // que ENTER no active además un enlace enfocado
        if (!e.repeat) closePromo();
      }
      if (act === "back") showScreen("title");
      break;

    case "mode":
      if (act === "left") { modeIndex = Math.max(0, modeIndex - 1); renderModeSelect(); }
      if (act === "right") { modeIndex = Math.min(2, modeIndex + 1); renderModeSelect(); }
      if (act === "ok") chooseMode(modeIndex);
      if (act === "back") showScreen("title");
      break;

    case "select": {
      // columnas reales según el tamaño de pantalla: tarjetas de la primera fila
      const boxes = [...charGrid.children];
      const cols = boxes.filter((b) => b.offsetTop === boxes[0].offsetTop).length;
      const prev = charIndex;
      if (act === "right") charIndex = Math.min(CHARACTERS.length - 1, charIndex + 1);
      if (act === "left") charIndex = Math.max(0, charIndex - 1);
      if (act === "down") charIndex = Math.min(CHARACTERS.length - 1, charIndex + cols);
      if (act === "up") charIndex = Math.max(0, charIndex - cols);
      if (charIndex !== prev) renderCharSelect();   // solo re-suena si cambió
      if (act === "ok") confirmCharacter();
      if (act === "back") {
        // en 2 jugadores, si J2 está eligiendo, Esc vuelve a la elección de J1
        if (numPlayers === 2 && selectingPlayer === 1) {
          selectingPlayer = 0;
          charIndex = playerPicks[0] ?? 0;
          renderCharSelect();
        } else {
          showScreen("mode");
        }
      }
      break;
    }

    case "vehicle": {
      const last = VEHICLES.length - 1, pick = vehiclePicks[selectingPlayer];
      let next = pick;
      if (act === "right") next = Math.min(last, pick + 1);
      if (act === "left") next = Math.max(0, pick - 1);
      if (next !== pick) { vehiclePicks[selectingPlayer] = next; renderVehicleSelect(); }
      if (act === "ok") confirmVehicle();
      if (act === "back") backFromVehicle();
      break;
    }

    case "mapselect": {
      const unlocked = CUPS.map((c, i) => i).filter((i) => !CUPS[i].locked);
      const cur = Math.max(0, unlocked.indexOf(cupIndex));
      if (act === "right") { cupIndex = unlocked[Math.min(unlocked.length - 1, cur + 1)]; renderMapSelect(); }
      if (act === "left") { cupIndex = unlocked[Math.max(0, cur - 1)]; renderMapSelect(); }
      if (e.code === "ArrowUp" || e.code === "KeyW") MapPreview.step(-1);
      if (e.code === "ArrowDown" || e.code === "KeyS") MapPreview.step(1);
      if (act === "ok") confirmCup();
      if (act === "back") startVehicleSelect(numPlayers - 1);
      break;
    }

    case "worldintro":
      if (act === "ok") startRace();
      if (act === "back") { showScreen("mapselect"); renderMapSelect(); }
      break;

    case "race":
      // tras la meta: ENTER/ESC/F pasan a la clasificación del Gran Premio
      if (racePhase() === "results" && (act === "ok" || act === "back")) {
        Race.current.stop();
        showStandings();
      } else if (e.code === "Escape") {
        // abandonar la carrera en curso: vuelve a la intro de este mundo
        if (Race.current) Race.current.stop();
        showWorldIntro();
      }
      break;

    case "standings":
      if (act === "ok") Ads.breakThen("siguiente_carrera", advanceAfterStandings);
      break;

    case "champion":
      if (act === "ok" && Podio.skip()) break;   // ENTER primero salta al final
      if (act === "ok" || act === "back") Ads.breakThen("fin_campeonato", () => showScreen("title"));
      break;
  }
});

// Inicializa
renderModeSelect();
renderCharSelect();
showScreen("title");

// Analítica: el juego cargó. Distingue si se abre en celular/tablet o PC.
const isTouchDevice =
  "ontouchstart" in window || (navigator.maxTouchPoints && navigator.maxTouchPoints > 0);
track("game_loaded", { device: isTouchDevice ? "touch" : "desktop" });
