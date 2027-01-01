// =============================================================================
//  LA CARRERA, sin pantalla ni sonido
//  -----------------------------------------------------------
//  Todas las reglas: parrilla, manejo, rivales, vueltas, cajas, poderes,
//  proyectiles, retenes y choques. No toca el DOM, WebGL ni el audio, así que
//  corre igual en el navegador que en Node (ver test/).
//
//    const sim = new RaceSim({ track, players: [personaje], grid, random });
//    sim.step(dt, [{ accel, brake, left, right, use }]);   // un input por jugador
//    sim.takeEvents();                                     // qué acaba de pasar
//
//  race.js dibuja lo que hay aquí; race-effects.js decide quién oye y ve cada
//  evento; race-net.js lo manda a los invitados.
//
//  Corredor (humano o rival): u = fracción de vuelta, lateral = desvío del centro,
//  angle = hacia dónde apunta respecto a la pista (+ derecha),
//  laps = vueltas COMPLETADAS, progress = lo recorrido (para ordenar), y los
//  segundos que le quedan de boost, star, slow, shrink y spin.
// =============================================================================

const MAX_SPEED = 85;        // unidades/seg
const ACCEL = 55;
const BRAKE = 95;
const TURN_RATE = 1.3;      // rad/seg que gira el carro con el volante a fondo
const STEER_IN = 9;        // qué tan rápido llega el volante al tope (1/seg)
const STEER_OUT = 16;         // y qué tan rápido vuelve al soltar o cambiar de lado
const STEER_LINEAR = 0.75;    // cuánto responde el volante a medio cargar (1 = lineal)
const COUNTER = 2.2;           // cuánto más rápido gira al enderezarse hacia la pista
const MAX_ANGLE = 1.45;      // lo más cruzado que queda respecto a la pista (no va en reversa)
const MAX_WHEEL = 0.55;      // rad que giran las llantas delanteras
const WALL_MARGIN = 1.5;     // cuánto se puede salir del asfalto antes de la valla
const FIELD_SIZE = 8;        // corredores en pista SIEMPRE (jugadores + rivales), pase lo que pase

// JOYSTICK (input.stick, de -1 a 1): proporcional, suave cerca del centro
const STICK_DEAD = 0.12;     // zona muerta del centro
const STICK_FULL = 0.95;     // desde aquí ya es a fondo
const STICK_EXPO = 1.4;      // más alto = más fino cerca del centro
const STICK_COUNTER = 1.5;   // como COUNTER, pero el joystick ya dosifica solo

function stickCurve(x) {
  const t = Math.min(1, Math.max(0, (Math.abs(x) - STICK_DEAD) / (STICK_FULL - STICK_DEAD)));
  return Math.sign(x) * Math.pow(t, STICK_EXPO);
}

// AYUDA DE MANEJO: solo mientras se está manejando. Sin tocar nada, el carro
// sigue derecho y se estrella en la curva, como debe ser.
const ASSIST_TIME = 1;       // seg que dura la ayuda después de soltar
const STRAIGHTEN = 5;        // qué tan rápido se endereza con la pista al soltar
const MAX_CROSS = 0.45;      // rad: lo más cruzado que deja ir girando
const CUSHION = 12;          // a esta distancia de la valla empieza a no dejar ir contra ella
const CUSHION_RATE = 3;      // rad/seg con que endereza para no chocar

// Duración (s) de la intro: toma frontal -> toma trasera -> cada luz del semáforo
const INTRO_FRONT = 2.0;
const INTRO_BACK = 1.6;
const LIGHT_STEP = 1.0;

const RETEN_SPOTS = [
  { u: 0.22, lateral: 0 },
  { u: 0.40, lateral: -9 },
  { u: 0.58, lateral: 9 },
  { u: 0.76, lateral: 0 },
  { u: 0.90, lateral: -7 },
];
// Filas de 3 cajas en varios tramos de la pista (como en Mario Kart)
const ITEM_ROWS = [0.12, 0.28, 0.44, 0.60, 0.76, 0.92];
const ITEM_LANES = [-10, 0, 10];

// Paneles-rampa (race.js dibuja la cuña con estas medidas)
const RAMP_LENGTH = 12;
const RAMP_HEIGHT = 1.8;

const NO_INPUT = { accel: false, brake: false, left: false, right: false, use: false };

class RaceSim {
  // track: createTrack(i). players: personajes de los humanos. grid: ids de
  // delante hacia atrás (null = humanos delante). random: como Math.random.
  constructor({ track, players, grid = null, laps = 3, random = Math.random }) {
    this.track = track;
    this.random = random;
    this.totalLaps = laps;
    this.raceTime = 0;
    this.phase = "introFront";  // introFront -> introBack -> lights -> racing -> finished
    this.phaseTime = 0;
    this.lights = 0;            // semáforo: 0 nada, 1 rojo, 2 rojo+amarillo, 3 verde
    this.projectiles = [];
    this.bananas = [];
    this._events = [];
    this._contacts = new Set(); // pares de corredores en contacto (anti-rebote)
    this._finishSeq = 0;        // contador de orden de llegada (humanos y rivales)
    this._aggroTimer = 2.0;

    this._buildRacers(players, grid);
    this.retenes = RETEN_SPOTS.map((s) => ({ ...s, ...this._at(s.u, s.lateral) }));
    this.items = [];
    for (const u of ITEM_ROWS) {
      for (const lateral of ITEM_LANES) {
        this.items.push({ ...this._at(u, lateral), active: true, respawn: 0 });
      }
    }
    this._place();
  }

  // ---------------- Lo que se puede preguntar ----------------
  get racing() { return this.phase === "racing" || this.phase === "finished"; }

  // ¿cruzaron ya TODOS los humanos?
  get over() { return this.players.every((P) => P.finished); }

  // Corredores del 1º al último.
  standings() {
    return this.racers
      .map((r) => ({ r, rank: this._rankOf(r) }))
      .sort((a, b) => b.rank - a.rank)
      .map((e) => e.r);
  }

  // Lo que vuela o está tirado en la pista: { x, y, z, icon, rot }
  things() {
    return this.projectiles.concat(this.bananas);
  }

  // Eventos desde la última llamada (los tipos están en race-effects.js).
  takeEvents() {
    const events = this._events;
    this._events = [];
    return events;
  }

  // ---------------- Avanzar ----------------
  step(dt, inputs) {
    this.phaseTime += dt;
    if (!this.racing) {
      this._stepIntro();
      this._place();
      return;
    }

    if (this.phase !== "finished") this.raceTime += dt;

    this.players.forEach((P, i) => {
      const input = inputs[i] || NO_INPUT;
      if (P.finished) {
        this._coast(P, dt);   // tras la meta sigue rodando
      } else {
        this._drive(P, input, dt);
        this._countLap(P);
        // el poder se usa al PULSAR, no mientras se mantiene
        if (input.use && !P.useHeld) this._usePower(P);
        P.useHeld = input.use;
      }
      this._tickPlayer(P, dt);
    });
    this._stepRivals(dt);
    if (this.phase !== "finished") this._stepAggression(dt);

    this._place();
    // Desde aquí se comparan posiciones: van las de este paso.
    this._stepRetenes();
    this._stepItems(dt);
    this._stepProjectiles(dt);
    this._stepBananas(dt);
    this._stepCollisions();
  }

  // Un paso SOLO del propio kart: la predicción del invitado online. No cuenta
  // vueltas ni usa poderes, eso lo decide el anfitrión.
  predict(P, input, dt) {
    this._drive(P, input, dt);
    if (P.u >= 1) { P.u -= 1; P.lastU = P.u; }
    this._tickPlayer(P, dt);
  }

  // El golpe que recibe un jugador. Anfitrión e invitado (en su predicción) deben
  // aplicar EXACTAMENTE lo mismo, o el carro del invitado salta al reconciliar.
  applyHit(P, spin) {
    if (P.star > 0) return false;
    P.speed *= 0.3;
    P.shake = Math.max(P.shake, 0.35);
    P.spin = Math.max(P.spin, spin);
    return true;
  }

  // Fija dónde y cómo se ve un corredor a partir de u/lateral.
  place(r) {
    // TOPE DURO: nadie pasa la valla, pase lo que pase (choques, empujones…).
    const WALL = this.track.half + WALL_MARGIN;
    r.lateral = Math.max(-WALL, Math.min(WALL, r.lateral));
    const { f, x, y, z } = this.track.point(r.u, r.lateral);
    r.pos = f;
    r.xz = { x, z };
    r.progress = r.laps + r.u;
    // destello de la superestrella (invencible) o encogido por rempálago
    const flash = r.star > 0 ? 1 + Math.abs(Math.sin(this.raceTime * 20)) * 0.12 : 1;
    r.pose = {
      x, y: y + (r.air ? airHeight(r.air) : this._rampHeight(r.u, r.lateral)), z,
      // el carro apunta hacia donde de verdad va; solo el trompo lo gira de más
      yaw: Math.atan2(f.tangent.x, f.tangent.z) - r.angle + (r.spin > 0 ? r.spinAngle : 0),
      roll: 0,
      scale: r.shrink > 0 ? flash * 0.5 : flash,
    };
  }

  _place() { for (const r of this.racers) this.place(r); }

  // ---------------- Montaje ----------------
  _at(u, lateral) {
    const { x, y, z } = this.track.point(u, lateral);
    return { x, y, z };
  }

  _buildRacers(players, grid) {
    const playerIds = players.map((c) => c.id);
    const others = CHARACTERS.filter((c) => !playerIds.includes(c.id));
    // quien no venga en la parrilla (p.ej. acaba de entrar a la sala) sale detrás
    const order = [...new Set([...(grid || []), ...playerIds, ...others.map((c) => c.id)])];

    const racer = (character, i) => {
      // sale de a 2 por fila, escalonados detrás de la meta
      const place = order.indexOf(character.id);
      const u = -(4 + Math.floor(place / 2) * 9) / this.track.length;
      return {
        character, index: i, isPlayer: i < players.length,
        u, lastU: u, lateral: place % 2 === 0 ? -5.5 : 5.5, laps: 0, progress: 0,
        speed: 0, angle: 0, wheelSteer: 0, assist: 0, onWall: false, air: null,
        heldPower: null, boost: 0, star: 0, slow: 0, shrink: 0, spin: 0, spinAngle: 0,
        shake: 0, reten: null, retenCd: 0, useHeld: false,
        finished: false, finishOrder: 0, pos: null, xz: null, pose: null,
      };
    };

    this.players = players.map(racer);
    // Los rivales completan la parrilla hasta FIELD_SIZE corredores en total.
    this.rivals = others.slice(0, Math.max(0, FIELD_SIZE - players.length)).map((c, i) => ({
      ...racer(c, players.length + i),
      skill: 1.1 + this.random() * 0.22,   // todos más rápidos que el jugador; la carrera es dura
      phase: this.random() * Math.PI * 2,
      wobble: this.random() * Math.PI * 2,
      bumpTimer: 0, useTimer: 0,
    }));
    this.racers = this.players.concat(this.rivals);
  }

  _emit(k, data) { this._events.push({ k, ...data }); }

  // Los que cruzaron la meta van por orden de llegada; los demás, por distancia.
  _rankOf(r) {
    return r.finished ? this.totalLaps + 1 - r.finishOrder * 0.0001 : r.progress;
  }

  // ---------------- Intro ----------------
  _stepIntro() {
    const go = (phase) => { this.phase = phase; this.phaseTime = 0; };
    if (this.phase === "introFront") {
      if (this.phaseTime >= INTRO_FRONT) go("introBack");
    } else if (this.phase === "introBack") {
      if (this.phaseTime >= INTRO_BACK) go("lights");
    } else {
      this.lights = Math.min(3, Math.floor(this.phaseTime / LIGHT_STEP) + 1);
      if (this.lights === 3) this.phase = "racing";
    }
  }

  // ---------------- Jugadores ----------------
  _drive(P, input, dt) {
    // RETÉN DE LA PATRIA: quieto mientras habla el policía.
    if (P.reten) {
      P.reten.t += dt;
      P.speed = 0;
      if (P.reten.t >= P.reten.dur) {
        P.reten = null;
        P.retenCd = 4.0;   // no vuelve a caer en el mismo retén al arrancar
      }
      return;
    }
    if (P.retenCd > 0) P.retenCd -= dt;

    const boosting = P.boost > 0 || P.star > 0;
    let maxSpeed = MAX_SPEED;
    if (boosting) maxSpeed = MAX_SPEED * 1.5;
    if (P.slow > 0) maxSpeed *= 0.5;   // rempálago / bandeja paisa de otro jugador
    maxSpeed *= this._grade(P.u);

    // el freno manda, también con turbo; sin turbo ni acelerador, rueda y se apaga
    if (input.brake) P.speed -= BRAKE * dt;
    else if (boosting) P.speed += ACCEL * 1.6 * dt;
    else if (input.accel) P.speed += ACCEL * dt;
    else P.speed -= ACCEL * 0.45 * dt;
    // al acabarse el turbo (o caer un rempálago) la velocidad baja, no salta
    if (P.speed > maxSpeed) P.speed = Math.max(maxSpeed, P.speed - BRAKE * dt);
    P.speed = Math.max(0, P.speed);

    // VOLANTE: gira las llantas delanteras, y son ellas las que giran el carro.
    // Con joystick manda su inclinación; con teclado, las flechas (todo o nada).
    const analog = !!input.stick;
    const steer = analog ? stickCurve(input.stick) : (input.right ? 1 : 0) - (input.left ? 1 : 0);
    // Como la palanca de Mario Kart: el volante no salta al tope, se va cargando.
    // Un toque corto corrige poquito; sostenerlo gira a fondo.
    const target = -steer * MAX_WHEEL;
    const loading = target * P.wheelSteer >= 0 && Math.abs(target) > Math.abs(P.wheelSteer);
    const reach = (loading ? STEER_IN : STEER_OUT) * MAX_WHEEL * dt;
    P.wheelSteer += Math.max(-reach, Math.min(reach, target - P.wheelSteer));
    // contra la valla se gira a fondo aunque casi no ruede, para no quedar atascado
    const stuck = P.onWall ? 1 : 0.6;
    const grip = Math.min(1, Math.max(P.speed / (MAX_SPEED * 0.4), input.accel || boosting ? stuck : 0));
    const held = P.wheelSteer / MAX_WHEEL;                      // -1..1
    // girar para volver a alinearse con la pista responde más; solo al oprimir
    const counter = analog ? STICK_COUNTER : COUNTER, linear = analog ? 1 : STEER_LINEAR;
    const back = held * P.angle > 0 ? 1 + (counter - 1) * Math.min(1, Math.abs(P.angle) / 0.25) : 1;
    P.angle -= held * (linear + (1 - linear) * Math.abs(held)) * TURN_RATE * back * grip * dt;

    this._assist(P, steer, dt);

    // INERCIA: el carro sigue derecho. Cuando la pista dobla, lo que cambia es su
    // ángulo respecto a ella, y si nadie gira se va contra la valla.
    const du = this._advance(P, dt);
    this._hitWall(P, dt);

    // RAMPAS-PANEL: un saltito, sin turbo ni aceleración extra
    if (P.air) {
      P.air.t += dt;
      if (P.air.t >= P.air.dur) {             // aterriza
        P.air = null;
        P.shake = Math.max(P.shake, 0.08);
      }
    }
    if (!P.air && this._crossesRamp(P, dt)) {
      P.air = this._takeOff(P, 12, 42);        // pequeño y visible
      if (P.speed > MAX_SPEED * 0.3) this._emit("jump", { who: P.index });
    }
    P.lastU = P.u;
    P.u += du;
  }

  _assist(P, steer, dt) {
    if (steer) P.assist = ASSIST_TIME;
    else if (P.assist > 0) {          // al soltar, se endereza con la pista
      P.angle -= P.angle * Math.min(1, STRAIGHTEN * dt) * Math.min(1, P.assist / (ASSIST_TIME / 2));
      P.assist -= dt;
    }
    if (P.assist <= 0) return;
    // colchón: cuanto más cerca de la valla hacia la que va, menos se cruza
    const side = Math.sign(P.angle);
    const room = this.track.half + WALL_MARGIN - side * P.lateral;
    const over = Math.abs(P.angle) - MAX_CROSS * Math.max(0, Math.min(1, room / CUSHION));
    if (over > 0) P.angle -= side * Math.min(over, CUSHION_RATE * dt);
  }

  // Cuánto avanza en u en este paso. Mueve de una vez el lateral y corrige el
  // ángulo con lo que dobló la pista, para que en el mundo siga en línea recta.
  _advance(P, dt) {
    const L = this.track.length, h = 2 / L;
    const bend = turn(this._yawAt(P.u - h), this._yawAt(P.u + h)) / 4;
    // por dentro de una curva se recorre menos pista
    const radius = Math.max(0.5, 1 + bend * P.lateral);
    const du = (P.speed * Math.cos(P.angle) * dt) / radius / L;
    P.lateral += P.speed * Math.sin(P.angle) * dt;
    P.angle += turn(this._yawAt(P.u), this._yawAt(P.u + du));
    P.angle = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, P.angle));
    return du;
  }

  _yawAt(u) {
    const { x, z } = this.track.frame(u).tangent;
    return Math.atan2(x, z);
  }

  // VALLA SÓLIDA: golpe al llegar y, mientras siga apuntando contra ella, frena.
  // Muy de frente se queda parado hasta que se gire el volante.
  _hitWall(P, dt) {
    const limit = this.track.half + WALL_MARGIN;
    const touching = Math.abs(P.lateral) >= limit - 0.05;
    if (touching) {
      P.lateral = Math.sign(P.lateral) * limit;
      const into = Math.sin(P.angle) * Math.sign(P.lateral);   // 0 = rozando, 1 = de frente
      if (into > 0.02) {
        if (!P.onWall) {
          if (P.speed > MAX_SPEED * 0.3) this._emit("wall", { who: P.index });
          P.speed *= Math.max(0.4, 1 - into * 0.8);
          P.shake = Math.max(P.shake, 0.2);
        }
        const cap = MAX_SPEED * Math.max(0, 0.7 - into * 1.2);
        if (P.speed > cap) P.speed = Math.max(cap, P.speed - BRAKE * 2 * dt);
      }
    }
    P.onWall = touching;
  }

  _countLap(P) {
    if (P.u < 1) return;
    P.u -= 1;
    P.laps += 1;
    if (P.laps < this.totalLaps) return;
    P.laps = this.totalLaps - 1;   // sigue rodando en su última vuelta
    P.finished = true;
    P.finishOrder = ++this._finishSeq;
    if (this.over) this.phase = "finished";
    this._emit("finish", { who: P.index, order: this.standings().map((r) => r.character.id) });
  }

  // Tras cruzar la meta: el kart sigue en marcha (crucero) y se centra
  _coast(P, dt) {
    P.speed += (MAX_SPEED * 0.72 - P.speed) * Math.min(1, dt * 0.8);
    P.lateral += (0 - P.lateral) * Math.min(1, dt * 1.5);
    P.angle += (0 - P.angle) * Math.min(1, dt * 6);
    P.wheelSteer += (0 - P.wheelSteer) * Math.min(1, dt * 6);
    P.u += (P.speed * dt) / this.track.length;
    if (P.u >= 1) P.u -= 1;
  }

  _tickPlayer(P, dt) {
    for (const timer of ["boost", "star", "slow", "shrink"]) if (P[timer] > 0) P[timer] -= dt;
    if (P.spin > 0) { P.spin -= dt; P.spinAngle += dt * 16; }
    else P.spinAngle = 0;
    if (P.shake > 0) P.shake = Math.max(0, P.shake - dt * 3);
  }

  // Cuánto dobla la pista en u (con signo: hacia dónde empuja).
  _curveAt(u) {
    const f0 = this.track.frame(u);
    const f1 = this.track.frame(u + 0.004);
    return f1.tangent.clone().sub(f0.tangent).dot(f0.normal);
  }

  // Cuánto frena (subida) o empuja (bajada) la pendiente en los mundos que la usan.
  _grade(u) {
    const features = this.track.world.features || {};
    if (!features.pendientes) return 1;
    return 1 - Math.max(-0.18, Math.min(0.18, this.track.slope(u))) * 0.9;
  }

  // Se salta al llegar al FINAL de la cuña, que es su parte alta.
  _crossesRamp(r, dt) {
    const ramps = this.track.world.features && this.track.world.features.ramps;
    if (!ramps || !(r.speed > 0)) return false;
    const nextU = r.u + (r.speed * dt) / this.track.length;
    const end = RAMP_LENGTH / 2 / this.track.length;
    return ramps.some((ramp) => crossedU(r.lastU, nextU, ramp + end));
  }

  // Altura de la cuña bajo un kart: sin esto las llantas la atraviesan.
  _rampHeight(u, lateral) {
    const ramps = this.track.world.features && this.track.world.features.ramps;
    if (!ramps || Math.abs(lateral) > this.track.half * 0.72 + 1) return 0;
    for (const ramp of ramps) {
      let d = (((u - ramp) % 1) + 1) % 1;
      if (d > 0.5) d -= 1;
      const along = d * this.track.length / RAMP_LENGTH + 0.5;   // 0 entrada, 1 salida
      if (along >= 0 && along <= 1) return along * RAMP_HEIGHT;
    }
    return 0;
  }

  // El salto arranca a la altura de la cuña (si el kart iba sobre ella). Despacio
  // no hay impulso: solo cae.
  _takeOff(r, vy, g) {
    const from = Math.abs(r.lateral) > this.track.half * 0.72 + 1 ? 0 : RAMP_HEIGHT;
    return jump(r.speed > MAX_SPEED * 0.3 ? vy : 0, g, from);
  }

  // ---------------- Rivales ----------------
  _stepRivals(dt) {
    // referencia de "goma elástica": el humano que va más adelante
    const playerProg = Math.max(...this.players.map((P) => P.laps + P.u));
    for (const r of this.rivals) {
      // velocidad objetivo = más alta que el jugador, pero frenando en curvas
      const curveSlow = Math.max(0.92, 1 - Math.abs(this._curveAt(r.u)) * 4);
      let target = MAX_SPEED * r.skill * curveSlow * this._grade(r.u);

      // "goma elástica": el rival que va detrás del jugador acelera para
      // alcanzarlo; el que va muy adelante se modera. Carrera siempre peleada.
      const behind = playerProg - r.progress;
      target *= 1 + Math.max(-0.10, Math.min(0.40, behind * 0.9));
      if (r.bumpTimer > 0) { r.bumpTimer -= dt; target *= 0.45; }
      // efectos de poderes
      if (r.spin > 0)   { r.spin -= dt;   target *= 0.15; r.spinAngle += dt * 14; }
      if (r.slow > 0)   { r.slow -= dt;   target *= 0.5; }
      if (r.shrink > 0) { r.shrink -= dt; target *= 0.75; }
      if (r.boost > 0)  { r.boost -= dt;  target *= 1.45; }

      // acelera/frena hacia el objetivo (misma dinámica que el jugador)
      if (r.speed < target) r.speed = Math.min(target, r.speed + ACCEL * dt);
      else r.speed = Math.max(target, r.speed - BRAKE * 0.6 * dt);

      // salto pequeño en rampas-panel (cosmético para el rival)
      if (r.air) {
        r.air.t += dt;
        if (r.air.t >= r.air.dur) r.air = null;
      } else if (this._crossesRamp(r, dt)) {
        r.air = this._takeOff(r, 10, 44);
      }
      r.lastU = r.u;

      // IA de línea: busca una trazada suave con leve vaivén
      r.wobble += dt * 0.7;
      const line = Math.sin(r.wobble + r.phase) * 4.5;
      const before = r.lateral;
      r.lateral += (line - r.lateral) * Math.min(1, dt * 1.8);
      r.lateral = Math.max(-this.track.half + 2, Math.min(this.track.half - 2, r.lateral));
      // apunta hacia donde va y pone las llantas según la curva
      r.angle = Math.atan2((r.lateral - before) / dt, r.speed + 10);
      const h = 4 / this.track.length;
      const bend = turn(this._yawAt(r.u - h), this._yawAt(r.u + h)) / 8;
      const wheel = Math.max(-MAX_WHEEL, Math.min(MAX_WHEEL, bend * 15 - r.angle * 1.5));
      r.wheelSteer += (wheel - r.wheelSteer) * Math.min(1, dt * 8);

      r.u += (r.speed * dt) / this.track.length;
      if (r.u >= 1) {
        r.u -= 1; r.laps += 1;
        if (!r.finished && r.laps >= this.totalLaps) {
          r.finished = true; r.finishOrder = ++this._finishSeq;
        }
      }
      r.progress = r.laps + r.u;

      // usa su poder cuando vence su temporizador
      if (r.heldPower) {
        r.useTimer -= dt;
        if (r.useTimer <= 0) this._usePower(r);
      }
    }
  }

  // Al que va de PRIMERO siempre le tiran durísimo: cada pocos segundos un
  // rival que va detrás del líder le lanza un caparazón teledirigido.
  _stepAggression(dt) {
    this._aggroTimer -= dt;
    if (this._aggroTimer > 0) return;
    this._aggroTimer = 1.8 + this.random() * 1.8;   // ataque al líder cada ~2-4s

    const leader = this.standings()[0];
    // Quien ya hizo un trompo no vuelve a atacar (spin queda bajo 0): cada golpe
    // que das a un rival te quita un atacante para el resto de la carrera.
    const shooters = this.rivals.filter(
      (r) => r !== leader && this._rankOf(r) < this._rankOf(leader) && !r.spin
    );
    if (!shooters.length) return;
    const shooter = shooters[(this.random() * shooters.length) | 0];
    const id = this.random() < 0.35 ? "azul" : "rojo";  // azul = castigo seguro al líder
    this._shoot(POWERS.find((p) => p.id === id), shooter, 0, leader);
  }

  // ---------------- Cajas y retenes ----------------
  _stepItems(dt) {
    for (const it of this.items) {
      if (!it.active) {
        it.respawn -= dt;
        if (it.respawn > 0) continue;
        it.active = true;
      }
      const taker = this.racers.find((r) => !r.heldPower && near(it, r.xz, 16));   // radio ~4
      if (!taker) continue;
      it.active = false; it.respawn = 4.5;
      this._givePower(taker);
    }
  }

  _givePower(r) {
    if (r.isPlayer) {
      r.heldPower = POWERS[(this.random() * POWERS.length) | 0];
      this._emit("pickup", { who: r.index, power: r.heldPower.id });
      return;
    }
    const draw = POWERS.flatMap((p) => Array(p.rivalOdds).fill(p));
    r.heldPower = draw[(this.random() * draw.length) | 0];
    r.useTimer = 0.4 + this.random() * 1.2;   // lo usan rápido
  }

  // Los policías solo retienen a humanos: te congelan en vez de darte un poder.
  _stepRetenes() {
    for (const P of this.players) {
      if (P.reten || P.finished || P.retenCd > 0) continue;
      if (!this.retenes.some((g) => near(g, P.xz, 20))) continue;   // radio ~4.5
      P.reten = { t: 0, dur: 3.2 };
      P.speed = 0;
      P.boost = 0; P.star = 0;
    }
  }

  // ---------------- Poderes ----------------
  // r usa el poder que lleva. Qué hace cada uno está en POWERS (data.js).
  _usePower(r) {
    const p = r.heldPower;
    if (!p) return;
    r.heldPower = null;
    if (r.isPlayer) this._emit("use", { who: r.index, power: p.id });

    if (p.boost) {
      r.boost = Math.max(r.boost, p.boost);
      if (r.isPlayer) r.speed = Math.max(r.speed, MAX_SPEED * 1.15);
    }
    if (p.star) { r.star = p.star; r.boost = Math.max(r.boost, p.star); }
    if (p.trap) this._dropTrap(p, r);
    if (p.ink) this._castInk(r);
    if (p.lightning) this._castLightning(r);
    if (p.shot) {
      const spread = (r.isPlayer && p.shot.spread) || [0];
      for (const offset of spread) this._shoot(p, r, offset, this._aim(p.shot.aim, r));
    }
  }

  // Encoge y ralentiza a todos menos al lanzador
  _castLightning(caster) {
    for (const r of this.racers) {
      if (r === caster) continue;
      if (r.isPlayer) {
        r.speed *= 0.5; r.boost = 0;
        r.slow = Math.max(r.slow, 3.0); r.shrink = Math.max(r.shrink, 6.0);
      } else {
        r.shrink = 6.0; r.slow = Math.max(r.slow, 4.0);
      }
    }
    this._emit("lightning");
  }

  // Tinta a quien va delante del lanzador (y una salpicada a él mismo)
  _castInk(caster) {
    for (const r of this.racers) {
      if (r === caster || r.progress <= caster.progress) continue;
      r.slow = Math.max(r.slow, 3.0);
      if (!r.isPlayer) continue;
      r.speed *= 0.8;
      this._emit("ink", { who: r.index, ms: 1600 });
    }
    if (caster.isPlayer) this._emit("ink", { who: caster.index, ms: 700 });
  }

  _dropTrap(p, owner) {
    // un poco más lejos si la suelta un jugador; se arma a los 0,5 s para no
    // reventarle al que viene pegado en el mismo instante
    const back = owner.isPlayer ? 6 : 5;
    this.bananas.push({
      icon: p.id, owner, u: owner.u - back / this.track.length, lateral: owner.lateral,
      life: 18, arm: 0.5, rot: 0, x: 0, y: 0, z: 0,
    });
  }

  _aim(aim, owner) {
    const others = this.racers.filter((r) => r !== owner);
    if (aim === "leader") return others.reduce((a, b) => (b.progress > a.progress ? b : a));
    if (aim !== "ahead") return null;
    // el más cercano por delante
    return others.filter((r) => r.progress > owner.progress)
      .reduce((a, b) => (!a || b.progress < a.progress ? b : a), null);
  }

  _shoot(p, owner, offset, target) {
    this.projectiles.push({
      icon: p.shot.icon, shot: p.shot, owner, target,
      u: owner.u + 2 / this.track.length, lateral: owner.lateral + offset,
      speed: MAX_SPEED * p.shot.speed, life: p.shot.life, rot: 0, x: 0, y: 0, z: 0,
    });
    this._emit("shot", { sound: p.shot.sound });
  }

  _stepProjectiles(dt) {
    this.projectiles = this.projectiles.filter((p) => {
      p.life -= dt;
      // teledirigido: ajusta lateral hacia el objetivo
      if (p.target) p.lateral += (p.target.lateral - p.lateral) * Math.min(1, dt * 3);
      p.u += (p.speed * dt) / this.track.length;
      p.rot += dt * (p.shot.turn || 0);
      this._moveThing(p, 1.4);
      const [player, rival] = p.shot.spin;
      return !this._strikes(p, 9, (r) => (r.isPlayer ? player : rival)) && p.life > 0;
    });
  }

  _stepBananas(dt) {
    this.bananas = this.bananas.filter((b) => {
      b.life -= dt;
      b.arm -= dt;
      b.rot += dt * 1.5;
      this._moveThing(b, 1.1);
      return !(b.arm <= 0 && this._strikes(b, 6.25, () => 1.0)) && b.life > 0;
    });
  }

  _moveThing(thing, height) {
    const { x, y, z } = this._at(thing.u, thing.lateral);
    thing.x = x; thing.y = y + height; thing.z = z;
  }

  // ¿golpea a alguien que no sea su dueño? (la estrella lo deja pasar de largo)
  _strikes(thing, radius2, spinOf) {
    return this.racers.some(
      (r) => r !== thing.owner && near(thing, r.xz, radius2) && this._hit(r, spinOf(r))
    );
  }

  // Un corredor recibe un impacto (gira y frena). false si es invencible.
  _hit(r, spin) {
    if (r.isPlayer) {
      if (!this.applyHit(r, spin)) return false;
      this._emit("hit", { who: r.index, spin });
    } else {
      this._spinOut(r, spin);
      this._emit("rivalHit");
    }
    return true;
  }

  _spinOut(r, spin) {
    r.spin = Math.max(r.spin, spin);
    r.speed *= 0.2;
    r.bumpTimer = Math.max(r.bumpTimer, 0.3);
  }

  // ---------------- Choques ----------------
  // Arcade: "pum" al golpear (un solo impulso), se separan y frenan.
  // Todos contra todos (jugador↔jugador, jugador↔rival, rival↔rival).
  _stepCollisions() {
    const R = 3.2;            // radio de choque entre carros
    const rs = this.racers;
    for (let i = 0; i < rs.length; i++) {
      for (let j = i + 1; j < rs.length; j++) {
        const a = rs[i], b = rs[j];
        const d = Math.hypot(b.xz.x - a.xz.x, b.xz.z - a.xz.z);
        const key = i + "-" + j;
        if (d > 0.001 && d < R) {
          const push = (Math.sign(a.lateral - b.lateral) || (i % 2 ? 1 : -1)) * (R - d) * 0.5;
          a.lateral += push;
          b.lateral -= push;
          if (!this._contacts.has(key)) {          // instante del golpe
            this._contacts.add(key);
            this._bump(a, b);
          }
        } else {
          this._contacts.delete(key);
        }
      }
    }
  }

  // Resuelve un choque recién iniciado entre dos corredores
  _bump(a, b) {
    const aStar = a.star > 0, bStar = b.star > 0;
    for (const [r, wins, loses] of [[a, aStar, bStar], [b, bStar, aStar]]) {
      if (loses && !wins) {                   // golpeado por una estrella: sale girando
        if (r.isPlayer) this._hit(r, 1.2);
        else this._spinOut(r, 1.4);
        continue;
      }
      if (!wins || loses) {                   // choque normal: ambos frenan
        r.speed *= r.isPlayer ? 0.5 : 0.6;
        if (!r.isPlayer) r.bumpTimer = 0.4;
      }
      if (r.isPlayer) r.shake = Math.max(r.shake, 0.12);
    }
    const who = [a, b].filter((r) => r.isPlayer).map((r) => r.index);
    if (who.length) this._emit("bump", { who });
  }
}

// Lo que hay que girar para pasar del rumbo a al b, por el camino corto.
function turn(a, b) {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

// ¿a y b (en el plano) están a menos de √radius2?
function near(a, b, radius2) {
  const dx = a.x - b.x, dz = a.z - b.z;
  return dx * dx + dz * dz < radius2;
}

// Salto parabólico con velocidad inicial vy, gravedad g y altura de partida
function jump(vy, g, from = 0) {
  return { t: 0, dur: (vy + Math.sqrt(vy * vy + 2 * g * from)) / g, vy, g, from };
}

// Altura de un salto en curso; 0 si está en el suelo
function airHeight(air) {
  return air ? Math.max(0, air.from + air.vy * air.t - 0.5 * air.g * air.t * air.t) : 0;
}

// ¿se cruzó 'target' al pasar de prev a cur (con wrap 1→0)?
function crossedU(prev, cur, target) {
  if (cur >= prev) return target > prev && target <= cur;
  return target > prev || target <= cur;   // dio la vuelta
}
