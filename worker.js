// =============================================================================
//  Carlos Mario 64 — Worker de Cloudflare (juego + relay del control)
//  -----------------------------------------------------------
//  Reemplaza a control-server.js para el despliegue en la nube:
//    1. Sirve el juego completo como archivos estáticos (binding ASSETS).
//    2. En  /ws?room=XXXX  hace de "relay" WebSocket entre el PC (juego) y los
//       celulares (pads), usando un Durable Object por SALA (room).
//
//  El protocolo (hello / slot / presence / btn / ping) es idéntico al de
//  control-server.js, así que el mismo index.html / control.html funcionan
//  tanto en local (node control-server.js) como aquí.
// =============================================================================

import { DurableObject } from "cloudflare:workers";

// Cada Durable Object = UNA sala. Dentro de un DO todos los sockets son de la
// misma sala, así que no hace falta guardar el "room" en cada cliente.
export class RelayRoom extends DurableObject {
  // Cloudflare entrega aquí la petición de upgrade que le reenvía el Worker.
  async fetch(request) {
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    // WebSocket Hibernation: el DO puede "dormir" entre mensajes sin cortar la
    // conexión (gratis y sin consumir tiempo de CPU mientras nadie pulsa).
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  // -------- helpers --------
  _send(ws, obj) {
    try { ws.send(JSON.stringify(obj)); } catch (_) {}
  }

  // El rol/slot de cada socket se guarda en su "attachment" para que sobreviva
  // a la hibernación del Durable Object.
  _state(ws) {
    try { return ws.deserializeAttachment() || {}; } catch (_) { return {}; }
  }

  _countRole(role, except) {
    let n = 0;
    for (const s of this.ctx.getWebSockets()) {
      if (s === except) continue;
      if (this._state(s).role === role) n++;
    }
    return n;
  }

  _broadcast(role, obj, except) {
    for (const s of this.ctx.getWebSockets()) {
      if (s === except) continue;
      if (this._state(s).role === role) this._send(s, obj);
    }
  }

  // El primer celular libre es J1, el segundo J2; un 3º comparte J1.
  _assignSlot() {
    const used = new Set();
    for (const s of this.ctx.getWebSockets()) {
      const st = this._state(s);
      if (st.role === "pad" && st.slot) used.add(st.slot);
    }
    if (!used.has(1)) return 1;
    if (!used.has(2)) return 2;
    return 1;
  }

  // =========================================================================
  //  Multijugador ONLINE (rol "player")
  //  -------------------------------------------------------------------------
  //  A diferencia de pad/game (un PC simula, los celulares son mandos), aquí
  //  cada celular es un JUGADOR con su propia pantalla. El primero en entrar es
  //  el "host": su navegador simula la carrera de verdad y manda el estado; los
  //  demás ("invitados") mandan su input y dibujan lo que recibe del host.
  // =========================================================================

  // Lista de sockets que son jugadores online, ordenada por pid.
  _players() {
    const out = [];
    for (const s of this.ctx.getWebSockets()) {
      const st = this._state(s);
      if (st.role === "player") out.push(s);
    }
    out.sort((a, b) => (this._state(a).pid || 0) - (this._state(b).pid || 0));
    return out;
  }

  // El primer pid libre entre 1..4 (null si la sala está llena).
  _assignPid() {
    const used = new Set(this._players().map((s) => this._state(s).pid));
    for (let p = 1; p <= 4; p++) if (!used.has(p)) return p;
    return null;
  }

  // El host es el jugador con menor pid (el "más antiguo" que sigue conectado).
  _hostSocket() {
    const ps = this._players();
    return ps.length ? ps[0] : null;
  }

  // Foto de la sala para el lobby: quién está, con qué personaje y quién es host.
  _rosterData() {
    const host = this._hostSocket();
    return this._players().map((s) => {
      const st = this._state(s);
      return { pid: st.pid, name: st.name || null, char: st.char || null, host: s === host };
    });
  }

  _broadcastToPlayers(obj, except) {
    for (const s of this._players()) {
      if (s === except) continue;
      this._send(s, obj);
    }
  }

  _broadcastRoster() {
    const data = this._rosterData();
    this._broadcastToPlayers({ t: "roster", players: data });
  }

  // -------- mensajes --------
  webSocketMessage(ws, raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch (_) { return; }

    if (msg.t === "hello") {
      // ---- Jugador ONLINE ----
      if (msg.role === "player") {
        const pid = this._assignPid();
        if (pid === null) { this._send(ws, { t: "full" }); return; }
        const st = { role: "player", pid, name: (msg.name || "").slice(0, 24), char: msg.char || null };
        ws.serializeAttachment(st);
        const host = this._hostSocket();
        this._send(ws, { t: "welcome", pid, host: host === ws });
        this._broadcastRoster();
        return;
      }
      const role = msg.role === "game" ? "game" : "pad";
      const st = { role };
      if (role === "pad") st.slot = this._assignSlot();
      ws.serializeAttachment(st);
      if (role === "pad") this._send(ws, { t: "slot", slot: st.slot });
      // Confirma al recién llegado cuántos del otro lado hay en SU sala…
      const other = role === "pad" ? "game" : "pad";
      this._send(ws, { t: "presence", role: other, count: this._countRole(other) });
      // …y avisa al otro lado que apareció.
      this._broadcast(other, { t: "presence", role, count: this._countRole(role) });
      return;
    }

    // ---- Online: el jugador elige/actualiza su personaje y nombre ----
    if (msg.t === "pick") {
      const st = this._state(ws);
      if (st.role !== "player") return;
      if (typeof msg.char === "string") st.char = msg.char;
      if (typeof msg.name === "string") st.name = msg.name.slice(0, 24);
      ws.serializeAttachment(st);
      this._broadcastRoster();
      return;
    }

    // ---- Online: el host arranca la carrera (misma semilla/roster para todos) ----
    if (msg.t === "start") {
      const st = this._state(ws);
      if (st.role !== "player" || this._hostSocket() !== ws) return;
      this._broadcastToPlayers({ t: "start", seed: msg.seed, world: msg.world,
        cup: msg.cup, roster: msg.roster, music: msg.music }, ws);
      return;
    }

    // ---- Online: clasificación / campeón del campeonato (host -> todos) ----
    if (msg.t === "gp") {
      const st = this._state(ws);
      if (st.role !== "player" || this._hostSocket() !== ws) return;
      this._broadcastToPlayers({ t: "gp", phase: msg.phase, points: msg.points,
        raceNum: msg.raceNum, totalRaces: msg.totalRaces }, ws);
      return;
    }

    // ---- Online: input del invitado -> solo al host ----
    if (msg.t === "input") {
      const st = this._state(ws);
      if (st.role !== "player") return;
      const host = this._hostSocket();
      if (host && host !== ws) this._send(host, { t: "input", pid: st.pid, keys: msg.keys });
      return;
    }

    // ---- Online: estado del host -> a todos los invitados ----
    if (msg.t === "state") {
      const st = this._state(ws);
      if (st.role !== "player" || this._hostSocket() !== ws) return;
      this._broadcastToPlayers({ t: "state", s: msg.s }, ws);
      return;
    }

    if (msg.t === "btn") {
      // El celular manda pulsaciones -> solo a los juegos de SU sala, con su slot.
      const st = this._state(ws);
      if (st.role !== "game") {
        this._broadcast("game", { t: "btn", b: msg.b, p: msg.p, slot: st.slot || 1 });
      }
      return;
    }

    if (msg.t === "ping") {
      this._send(ws, { t: "pong" });
    }
  }

  webSocketClose(ws, code, reason) {
    this._onGone(ws);
    try { ws.close(code, reason); } catch (_) {}
  }

  webSocketError(ws) {
    this._onGone(ws);
  }

  // Avisa a la otra parte (misma sala) que alguien se fue.
  _onGone(ws) {
    const st = this._state(ws);
    if (st.role === "player") {
      // Si se fue el host, el siguiente jugador (menor pid) pasa a ser host.
      // El roster lleva quién es host; los invitados reaccionan al nuevo host.
      const hostBefore = this._hostSocket();
      const data = this._rosterData().filter((p) => p.pid !== st.pid);
      const newHost = data.length ? data[0] : null;
      if (newHost) newHost.host = true;
      this._broadcastToPlayers({ t: "roster", players: data,
        hostLeft: hostBefore === ws }, ws);
      return;
    }
    if (st.role === "pad") {
      this._broadcast("game", { t: "presence", role: "pad", count: this._countRole("pad", ws) }, ws);
    } else if (st.role === "game") {
      this._broadcast("pad", { t: "presence", role: "game", count: this._countRole("game", ws) }, ws);
    }
  }
}

// =============================================================================
//  Worker de entrada: /ws -> relay (Durable Object);  resto -> archivos del juego
// =============================================================================
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/ws") {
      if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") {
        return new Response("Se esperaba una conexión WebSocket.", { status: 426 });
      }
      const room = (url.searchParams.get("room") || "default").slice(0, 32);
      const stub = env.RELAY.getByName(room);
      return stub.fetch(request);
    }

    // Todo lo demás (index.html, control.html, assets/, js/, sonidos/, style.css)
    // lo sirve el almacén de archivos estáticos.
    const res = await env.ASSETS.fetch(request);
    // El HTML NO se cachea: así, al desplegar una versión nueva, el celular baja
    // el index fresco (que apunta a los .js nuevos) en vez de quedarse con el viejo.
    const ct = res.headers.get("content-type") || "";
    if (ct.includes("text/html")) {
      const h = new Headers(res.headers);
      h.set("Cache-Control", "no-cache, no-store, must-revalidate");
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
    }
    return res;
  },
};
