// =============================================================================
//  Carlos Mario 64 — Multijugador ONLINE (lobby + sala), lado del navegador
//  -----------------------------------------------------------
//  Cada persona abre el juego en SU celular y entra a una "sala" con un código
//  corto (o por un enlace compartido ?sala=XXXX). Dentro de la sala:
//    - El primero en entrar es el ANFITRIÓN (host): su navegador simula la
//      carrera de verdad y transmite el estado (eso vive en race.js, Etapa 3).
//    - Los demás son INVITADOS: mandan su input y dibujan lo que llega del host.
//
//  Este archivo maneja SOLO el lobby: crear/unirse, elegir personaje, ver quién
//  está conectado y arrancar. El arranque de la carrera en red lo hará la
//  Etapa 3 (window.OnlineRace.begin). Hasta entonces, el "¡EMPEZAR!" del host
//  se propaga a todos (prueba de que la sala funciona) y muestra un aviso.
// =============================================================================

(function () {
  "use strict";

  const WS_BASE = (location.protocol === "https:" ? "wss://" : "ws://") + location.host;

  // Estado de la sesión online
  let ws = null;
  let room = null;         // código de la sala (4 chars)
  let myPid = null;        // 1..4 asignado por el servidor
  let isHost = false;
  let roster = [];         // [{pid, name, char, host}]
  let myChar = null;       // id del personaje elegido
  let connected = false;

  // ---- Utilidades ----
  const $ = (id) => document.getElementById(id);

  // Código legible de 4 caracteres (sin letras/números ambiguos).
  function makeCode() {
    const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let s = "";
    for (let i = 0; i < 4; i++) s += ABC[Math.floor(Math.random() * ABC.length)];
    return s;
  }

  function cleanCode(raw) {
    return (raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
  }

  function shareLink() {
    return location.origin.replace(/\/$/, "") + "/?sala=" + encodeURIComponent(room);
  }

  // Nombre por defecto si la persona no escribe uno: "Jugador N".
  function defaultName() {
    return "Jugador " + (myPid || "?");
  }

  // ---------------------------------------------------------------------------
  //  Conexión WebSocket (rol "player")
  // ---------------------------------------------------------------------------
  function connect() {
    try {
      ws = new WebSocket(WS_BASE + "/ws?room=" + encodeURIComponent(room));
    } catch (_) {
      showError("No pude conectar. Revisa tu internet e inténtalo de nuevo.");
      return;
    }

    ws.onopen = () => {
      connected = true;
      ws.send(JSON.stringify({ t: "hello", role: "player", room, char: myChar, name: "" }));
    };

    ws.onmessage = (ev) => {
      let msg; try { msg = JSON.parse(ev.data); } catch (_) { return; }
      handle(msg);
    };

    ws.onclose = () => {
      connected = false;
      // Si seguimos en el lobby, avisamos; si ya estamos en carrera lo maneja race.js.
      if (state === "lobby") showLobbyNote("Se perdió la conexión. Vuelve a entrar.");
    };
    ws.onerror = () => { try { ws.close(); } catch (_) {} };
  }

  function send(obj) {
    if (ws && ws.readyState === 1) {
      try { ws.send(JSON.stringify(obj)); } catch (_) {}
    }
  }

  function handle(msg) {
    switch (msg.t) {
      case "welcome":
        myPid = msg.pid;
        isHost = !!msg.host;
        // Al entrar, si ya habíamos elegido personaje lo reafirmamos.
        if (myChar) send({ t: "pick", char: myChar });
        showLobby();
        break;

      case "full":
        showError("La sala está llena (máximo 4 jugadores).");
        disconnect();
        break;

      case "roster":
        roster = msg.players || [];
        // ¿me quedé como host? (p.ej. si el anfitrión se fue)
        const me = roster.find((p) => p.pid === myPid);
        if (me) isHost = !!me.host;
        // Si el anfitrión se cae EN PLENA carrera, nadie la está simulando:
        // se corta para todos y se vuelve a la sala de espera.
        if (msg.hostLeft && window.OnlineRace && window.OnlineRace.active) {
          window.OnlineRace.exit();
          showLobbyNote("El anfitrión se desconectó. La carrera se detuvo.");
          renderLobby();
          break;
        }
        if (msg.hostLeft) showLobbyNote("El anfitrión se fue. " + (isHost ? "Ahora mandas tú." : ""));
        renderLobby();
        break;

      case "start":
        // El anfitrión arrancó. (Etapa 3: window.OnlineRace.begin arranca la carrera.)
        beginRace(msg);
        break;

      // "state" e "input" los consume la carrera en red (Etapa 3).
      case "state":
      case "input":
        if (window.OnlineRace && window.OnlineRace.onNet) window.OnlineRace.onNet(msg);
        break;
    }
  }

  function disconnect() {
    try { if (ws) ws.close(); } catch (_) {}
    ws = null;
    connected = false;
  }

  // ---------------------------------------------------------------------------
  //  Pantalla: crear / unirse
  // ---------------------------------------------------------------------------
  function enter() {
    // Resetea el estado de sala por si venía de una partida anterior.
    disconnect();
    room = null; myPid = null; isHost = false; roster = []; myChar = null;
    showError("");
    $("online-code").value = "";
    showScreen("online");
    setTimeout(() => $("online-code").focus(), 50);
  }

  function createRoom() {
    room = makeCode();
    openRoom();
  }

  function joinRoom(code) {
    const c = cleanCode(code);
    if (c.length < 4) { showError("El código tiene 4 letras/números."); return; }
    room = c;
    openRoom();
  }

  function openRoom() {
    showError("");
    connect();
  }

  function showError(txt) {
    const el = $("online-error");
    if (el) el.textContent = txt || "";
  }

  // ---------------------------------------------------------------------------
  //  Pantalla: lobby (sala de espera)
  // ---------------------------------------------------------------------------
  let charGridBuilt = false;

  function showLobby() {
    buildCharGrid();
    $("lobby-code").textContent = room;
    renderLobby();
    showLobbyNote("");
    showScreen("lobby");
  }

  function buildCharGrid() {
    if (charGridBuilt) return;
    const grid = $("lobby-char-grid");
    grid.innerHTML = "";
    CHARACTERS.forEach((c) => {
      const box = document.createElement("button");
      box.type = "button";
      box.className = "lobby-char";
      box.dataset.char = c.id;
      box.innerHTML =
        '<img src="' + c.photo + '" alt="' + c.name + '" />' +
        '<span>' + c.name + '</span>';
      box.addEventListener("click", () => pickChar(c.id));
      grid.appendChild(box);
    });
    charGridBuilt = true;
  }

  function pickChar(id) {
    myChar = id;
    send({ t: "pick", char: id });
    renderLobby();
  }

  function renderLobby() {
    // Lista de jugadores conectados
    const list = $("lobby-players");
    if (list) {
      list.innerHTML = "";
      roster.forEach((p) => {
        const ch = CHARACTERS.find((c) => c.id === p.char);
        const row = document.createElement("div");
        row.className = "lobby-player" + (p.pid === myPid ? " me" : "");
        row.innerHTML =
          '<span class="lp-slot">P' + p.pid + '</span>' +
          (ch ? '<img class="lp-face" src="' + ch.photo + '" />'
              : '<span class="lp-face empty">?</span>') +
          '<span class="lp-name">' + (p.pid === myPid ? "TÚ" : (p.name || ("Jugador " + p.pid))) +
            (p.host ? ' 👑' : '') + '</span>' +
          '<span class="lp-char">' + (ch ? ch.name : "eligiendo…") + '</span>';
        list.appendChild(row);
      });
    }

    // Resalta mi personaje elegido
    document.querySelectorAll("#lobby-char-grid .lobby-char").forEach((b) => {
      b.classList.toggle("picked", b.dataset.char === myChar);
    });

    // Botón de arrancar: solo el host, y solo si ya eligió personaje.
    const startBtn = $("lobby-start");
    const wait = $("lobby-wait");
    if (isHost) {
      const ready = !!myChar;
      startBtn.style.display = "";
      startBtn.disabled = !ready;
      startBtn.textContent = ready ? "¡EMPEZAR!" : "ELIGE TU PERSONAJE";
      wait.style.display = "none";
    } else {
      startBtn.style.display = "none";
      wait.style.display = "";
      wait.textContent = myChar
        ? "Esperando a que el anfitrión arranque…"
        : "Elige tu personaje y espera al anfitrión…";
    }
  }

  function showLobbyNote(txt) {
    // Reutiliza el área de "wait" como avisador puntual cuando hay texto.
    if (!txt) return;
    const wait = $("lobby-wait");
    if (wait) { wait.style.display = ""; wait.textContent = txt; }
  }

  // El host arranca: genera semilla y manda start a todos.
  function hostStart() {
    if (!isHost || !myChar) return;
    const seed = (Math.random() * 1e9) | 0;
    const payload = { t: "start", seed, world: 0, cup: 0, roster };
    send(payload);
    beginRace(payload);     // el host también arranca su propia carrera
  }

  // Arranque de la carrera en red. En la Etapa 3 esto construye el Race.
  function beginRace(cfg) {
    if (window.OnlineRace && window.OnlineRace.begin) {
      window.OnlineRace.begin({
        seed: cfg.seed, world: cfg.world, cup: cfg.cup,
        roster: cfg.roster || roster, myPid, isHost,
        send, // para que la carrera mande input/estado por el mismo socket
      });
      return;
    }
    // Etapa 2 (sin netcode todavía): deja constancia visible de que funcionó.
    showLobbyNote("🏁 ¡" + (isHost ? "Arrancaste" : "El anfitrión arrancó") +
      " la carrera! (el online se completa en la Etapa 3)");
  }

  // ---------------------------------------------------------------------------
  //  Compartir enlace
  // ---------------------------------------------------------------------------
  async function doShare() {
    const url = shareLink();
    const data = { title: "Carlos Mario 64", text: "¡Únete a mi carrera! Código " + room, url };
    try {
      if (navigator.share) { await navigator.share(data); return; }
    } catch (_) { /* el usuario canceló */ return; }
    try {
      await navigator.clipboard.writeText(url);
      showLobbyNote("Enlace copiado: " + url);
    } catch (_) {
      showLobbyNote("Comparte este enlace: " + url);
    }
  }

  // ---------------------------------------------------------------------------
  //  Eventos de la UI
  // ---------------------------------------------------------------------------
  function wire() {
    $("online-create").addEventListener("click", createRoom);
    $("online-join").addEventListener("click", () => joinRoom($("online-code").value));
    $("online-code").addEventListener("keydown", (e) => {
      if (e.key === "Enter") joinRoom($("online-code").value);
    });
    $("online-code").addEventListener("input", (e) => {
      e.target.value = cleanCode(e.target.value);
    });
    $("lobby-share").addEventListener("click", doShare);
    $("lobby-start").addEventListener("click", hostStart);

    // ESC / "atrás" dentro de online: volver y cerrar la sala.
    window.addEventListener("keydown", (e) => {
      if (e.code !== "Escape") return;
      if (state === "lobby") { leave(); }
      else if (state === "online") { showScreen("mode"); }
    });
  }

  function leave() {
    disconnect();
    room = null; myPid = null; isHost = false; roster = [];
    showScreen("mode");
  }

  // ---------------------------------------------------------------------------
  //  Enlace compartido: ?sala=XXXX entra directo a esa sala al abrir el juego.
  // ---------------------------------------------------------------------------
  function checkInviteLink() {
    const code = cleanCode(new URLSearchParams(location.search).get("sala") || "");
    if (code.length === 4) {
      // Entra directo al lobby de esa sala, saltando el menú.
      room = code;
      // Pequeña espera para que el resto del juego (CHARACTERS, screens) esté listo.
      connect();
    }
  }

  // ---------------------------------------------------------------------------
  //  Arranque
  // ---------------------------------------------------------------------------
  function init() {
    wire();
    checkInviteLink();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  // ===========================================================================
  //  CARRERA EN RED (host / invitado) — orquesta race.js con el WebSocket
  // ===========================================================================
  let netRace = null;
  let sendFn = null;
  let isHostFlag = false;
  let pidIndex = {};        // pid -> índice de jugador en la carrera
  let raceActive = false;
  let snapTimer = null, inputTimer = null;
  let raceKeysWired = false;

  function stopTimers() {
    if (snapTimer) { clearInterval(snapTimer); snapTimer = null; }
    if (inputTimer) { clearInterval(inputTimer); inputTimer = null; }
  }

  function beginNetRace(cfg) {
    // Roster ordenado por pid -> índices de jugador estables en todos los equipos.
    const r = (cfg.roster || []).slice().sort((a, b) => a.pid - b.pid);
    // Completa los personajes no elegidos con los que queden libres.
    const used = new Set(r.map((p) => p.char).filter(Boolean));
    const spare = CHARACTERS.filter((c) => !used.has(c.id)).map((c) => c.id);
    const chars = r.map((p) => {
      const id = p.char || spare.shift() || CHARACTERS[0].id;
      return CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
    });

    const localIndex = Math.max(0, r.findIndex((p) => p.pid === cfg.myPid));
    pidIndex = {};
    r.forEach((p, i) => { pidIndex[p.pid] = i; });
    isHostFlag = !!cfg.isHost;
    sendFn = cfg.send;

    setWorld(cfg.world || 0);            // fija el mundo antes de construir la pista
    showScreen("race");
    const canvas = document.getElementById("race-canvas");
    netRace = new Race(canvas, chars, null, null);
    netRace.setNet({ role: isHostFlag ? "host" : "guest", localIndex });
    netRace.start();
    raceActive = true;
    window.__netRace = netRace;   // referencia para depurar en consola

    setMusicForWorld(cfg.world || 0);
    startMusic();

    // Host: envía snapshots ~15/seg. Invitado: envía su input ~20/seg.
    stopTimers();
    if (isHostFlag) {
      snapTimer = setInterval(() => {
        if (raceActive && netRace) send({ t: "state", s: netRace.netSnapshot() });
      }, 40);
    } else {
      inputTimer = setInterval(() => {
        if (raceActive && netRace) send({ t: "input", keys: netRace.netLocalInput() });
      }, 50);
    }
    wireRaceKeys();
  }

  // Mensajes de red de la carrera (enrutados desde handle()).
  function onNet(msg) {
    if (!raceActive || !netRace) return;
    if (msg.t === "state" && !isHostFlag) {
      netRace.netApply(msg.s);
    } else if (msg.t === "input" && isHostFlag) {
      const idx = pidIndex[msg.pid];
      if (idx != null) netRace.setRemoteInput(idx, msg.keys || {});
    }
  }

  function endNetRace() {
    raceActive = false;
    stopTimers();
    if (netRace) { try { netRace.stop(); } catch (_) {} netRace = null; }
  }

  // Salir de la carrera: vuelve a la sala de espera (sigue conectado al relay).
  function exitRace() {
    endNetRace();
    showLobby();
  }

  function wireRaceKeys() {
    if (raceKeysWired) return;
    raceKeysWired = true;
    window.addEventListener("keydown", (e) => {
      if (!raceActive || !netRace) return;
      if (e.code === "Escape") { exitRace(); return; }
      // Tras la meta, Enter / F / A vuelven a la sala (host o invitado).
      if ((netRace.finished || netRace._resultsShown) &&
          (e.code === "Enter" || e.code === "KeyF" || e.code === "Space")) {
        exitRace();
      }
    });
  }

  window.OnlineRace = {
    begin: beginNetRace,
    onNet,
    exit: exitRace,
    get active() { return raceActive; },
  };

  // API pública usada por main.js
  window.Online = {
    enter,
    leave,
    isActive: () => connected,
    getRoom: () => room,
  };
})();
