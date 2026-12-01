// =============================================================================
//  Controles táctiles — jugar DIRECTAMENTE en el celular
//  -----------------------------------------------------------
//  Pinta botones en pantalla (D-pad + A + B) solo en dispositivos táctiles y,
//  al tocarlos, emite las MISMAS teclas sintéticas que el juego ya entiende
//  (igual que remote.js, pero sin servidor ni WebSocket: todo en el celular).
//
//  - En menús:  flechas = moverse, A = ENTER (confirmar), B = ESC (volver).
//  - En carrera (Jugador 1): A/↑ = acelerar, ↓ = frenar, ←/→ = girar,
//                            B = derrape / usar poder.
// =============================================================================

(function () {
  "use strict";

  // Solo en pantallas táctiles (celular / tablet). En PC no estorba.
  const isTouch =
    "ontouchstart" in window ||
    (navigator.maxTouchPoints && navigator.maxTouchPoints > 0);
  if (!isTouch) return;

  // ---- Bloquear el ZOOM del celular (Safari iOS ignora user-scalable=no) ----
  // Pellizco con dos dedos:
  document.addEventListener("touchmove", (e) => {
    if (e.touches.length > 1) e.preventDefault();
  }, { passive: false });
  // Gestos de zoom de Safari:
  ["gesturestart", "gesturechange", "gestureend"].forEach((ev) =>
    document.addEventListener(ev, (e) => e.preventDefault(), { passive: false })
  );
  // Doble toque rápido (al machacar los botones) para hacer zoom:
  let lastTouchEnd = 0;
  document.addEventListener("touchend", (e) => {
    const now = Date.now();
    if (now - lastTouchEnd < 350) e.preventDefault();
    lastTouchEnd = now;
  }, { passive: false });
  document.addEventListener("dblclick", (e) => e.preventDefault(), { passive: false });

  // ---- ¿Estamos corriendo una carrera (no en menú ni en resultados)? ----
  function isRacing() {
    // Online: la carrera vive en __netRace, no en currentRace.
    if (window.OnlineRace && window.OnlineRace.active &&
        window.__netRace && !window.__netRace.finished) {
      return true;
    }
    return (
      typeof state !== "undefined" && state === "race" &&
      typeof currentRace !== "undefined" && currentRace && !currentRace.finished
    );
  }

  // ---- Mapeo botón -> código(s) de tecla del juego (Jugador 1) ----
  function mapButton(button) {
    const K = (code, key) => ({ code, key });
    if (isRacing()) {
      switch (button) {
        case "UP":    return [K("ArrowUp", "ArrowUp")];
        case "DOWN":  return [K("ArrowDown", "ArrowDown")];
        case "LEFT":  return [K("ArrowLeft", "ArrowLeft")];
        case "RIGHT": return [K("ArrowRight", "ArrowRight")];
        case "A":     return [K("ArrowUp", "ArrowUp")];   // acelerar
        case "B":     return [K("Space", " ")];           // derrape / poder
      }
    } else {
      switch (button) {
        case "UP":    return [K("ArrowUp", "ArrowUp")];
        case "DOWN":  return [K("ArrowDown", "ArrowDown")];
        case "LEFT":  return [K("ArrowLeft", "ArrowLeft")];
        case "RIGHT": return [K("ArrowRight", "ArrowRight")];
        case "A":     return [K("Enter", "Enter")];       // confirmar
        case "B":     return [K("Escape", "Escape")];     // volver
      }
    }
    return [];
  }

  // ---- Conteo de referencias por código (varios botones -> misma tecla) ----
  const codeCount = new Map();
  const activeByButton = new Map();

  function keyEvent(type, d) {
    window.dispatchEvent(new KeyboardEvent(type, {
      code: d.code, key: d.key, bubbles: true, cancelable: true,
    }));
  }

  function pressButton(button) {
    if (activeByButton.has(button)) return;
    const descs = mapButton(button);
    activeByButton.set(button, descs);
    for (const d of descs) {
      const n = (codeCount.get(d.code) || 0) + 1;
      codeCount.set(d.code, n);
      if (n === 1) keyEvent("keydown", d);
    }
  }

  function releaseButton(button) {
    const descs = activeByButton.get(button);
    if (!descs) return;
    activeByButton.delete(button);
    for (const d of descs) {
      const n = (codeCount.get(d.code) || 1) - 1;
      if (n <= 0) { codeCount.delete(d.code); keyEvent("keyup", d); }
      else codeCount.set(d.code, n);
    }
  }

  // =========================================================================
  //  Botones en pantalla
  // =========================================================================
  const style = document.createElement("style");
  style.textContent = `
    #touch-pad {
      position: fixed; inset: 0; z-index: 9000;
      pointer-events: none;              /* solo los botones capturan */
      touch-action: none; user-select: none; -webkit-user-select: none;
      -webkit-tap-highlight-color: transparent;
    }
    #touch-pad .tbtn {
      position: absolute; pointer-events: auto;
      display: flex; align-items: center; justify-content: center;
      font-family: system-ui, sans-serif; font-weight: 800; color: #fff;
      background: rgba(20, 20, 30, 0.42);
      border: 2px solid rgba(255, 255, 255, 0.55);
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.4);
      border-radius: 14px; backdrop-filter: blur(2px);
      transition: transform .06s, background .06s;
    }
    #touch-pad .tbtn.pressed { background: rgba(255, 215, 0, 0.55); transform: scale(0.92); }
    #touch-pad .dir { width: 15vmin; height: 15vmin; font-size: 7vmin; }
    #touch-pad .act { width: 17vmin; height: 17vmin; font-size: 5.2vmin; border-radius: 50%; }
    /* D-pad abajo-izquierda */
    #t-up    { left: 17vmin; bottom: 34vmin; }
    #t-down  { left: 17vmin; bottom: 4vmin; }
    #t-left  { left: 3vmin;  bottom: 19vmin; }
    #t-right { left: 31vmin; bottom: 19vmin; }
    /* A / B abajo-derecha */
    #t-a { right: 4vmin;  bottom: 8vmin;  background: rgba(40, 170, 90, 0.5); }
    #t-b { right: 22vmin; bottom: 22vmin; background: rgba(200, 60, 60, 0.5); }
    @media (orientation: portrait) {
      #touch-pad { display: block; }
    }
  `;
  document.head.appendChild(style);

  const pad = document.createElement("div");
  pad.id = "touch-pad";
  pad.innerHTML = `
    <div class="tbtn dir" id="t-up"    data-btn="UP">▲</div>
    <div class="tbtn dir" id="t-down"  data-btn="DOWN">▼</div>
    <div class="tbtn dir" id="t-left"  data-btn="LEFT">◀</div>
    <div class="tbtn dir" id="t-right" data-btn="RIGHT">▶</div>
    <div class="tbtn act" id="t-a" data-btn="A">A</div>
    <div class="tbtn act" id="t-b" data-btn="B">B</div>
  `;

  function attach() {
    if (!document.body) return;
    document.body.appendChild(pad);
    pad.querySelectorAll(".tbtn").forEach((el) => {
      const btn = el.dataset.btn;
      const down = (e) => {
        e.preventDefault();
        el.classList.add("pressed");
        pressButton(btn);
      };
      const up = (e) => {
        if (e) e.preventDefault();
        el.classList.remove("pressed");
        releaseButton(btn);
      };
      // Pointer events cubren touch + ratón de forma uniforme.
      el.addEventListener("pointerdown", down);
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", up);
      el.addEventListener("pointerleave", up);
      // Evita el menú contextual al mantener pulsado.
      el.addEventListener("contextmenu", (e) => e.preventDefault());
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", attach);
  } else {
    attach();
  }
})();
