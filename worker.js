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

  // -------- mensajes --------
  webSocketMessage(ws, raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch (_) { return; }

    if (msg.t === "hello") {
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
    return env.ASSETS.fetch(request);
  },
};
