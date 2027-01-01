import test from "node:test";
import assert from "node:assert/strict";
import { game, race, seeded, power, GAS } from "./load-game.mjs";

const { POWERS, WORLDS, MAX_SPEED, RaceSim } = game;
const DT = 1 / 60;
const use = { ...GAS, use: true };
const kinds = (sim) => sim.takeEvents().map((e) => e.k);
// Coloca a un corredor en la pista.
const put = (sim, r, u, lateral = 0) => { r.u = u; r.lastU = u; r.lateral = lateral; sim.place(r); };

test("una carrera entera es repetible y todos los mundos se pueden terminar", () => {
  WORLDS.forEach((w, world) => {
    const run = () => {
      const sim = race({ world, seed: 5, racing: false });
      const P = sim.players[0];
      for (let i = 0; i < 60 * 300 && !sim.over; i++) {
        // piloto sencillo: apunta hacia el centro de la pista
        const want = Math.max(-0.5, Math.min(0.5, -P.lateral * 0.06));
        sim.step(DT, [{ ...GAS, left: P.angle > want + 0.03, right: P.angle < want - 0.03, use: i % 50 < 5 }]);
        assert.ok(sim.racers.every((r) => Number.isFinite(r.progress)), w.id);
      }
      return sim;
    };
    const a = run(), b = run();
    assert.equal(a.phase, "finished", w.id);
    assert.deepEqual(a.standings().map((r) => r.character.id), b.standings().map((r) => r.character.id));
    assert.equal(new Set(a.standings()).size, 8);
  });
});

test("la intro enciende el semáforo en orden y suelta la carrera", () => {
  const sim = race({ racing: false });
  const seen = new Set();
  for (let i = 0; i < 60 * 7 && !sim.racing; i++) { sim.step(DT, [GAS]); seen.add(sim.lights); }
  assert.deepEqual([...seen], [0, 1, 2, 3]);
  assert.equal(sim.players[0].laps, 0);
});

test("la parrilla respeta el orden y pone detrás a quien no venía", () => {
  const sim = race({ grid: ["gallo", "diomedes"], players: ["betty", "gallo"] });
  assert.equal(sim.standings().slice(0, 2).map((r) => r.character.id).sort().join(), "diomedes,gallo");
  assert.equal(new Set(sim.racers.map((r) => r.u + ":" + r.lateral)).size, 8);
});

test("cada poder funciona para quien le puede tocar", () => {
  for (const p of POWERS) {
    for (const human of [true, false]) {
      if (!human && !p.rivalOdds) continue;
      const sim = race();
      const r = human ? sim.players[0] : sim.rivals[0];
      r.heldPower = p;
      sim._usePower(r);
      assert.equal(r.heldPower, null);
      if (p.boost || p.star) assert.ok(r.boost > 0, p.id);
      if (p.trap) assert.equal(sim.bananas.length, 1);
      if (p.shot) assert.equal(sim.projectiles.length, human && p.shot.spread ? 3 : 1);
      if (p.lightning) assert.ok(sim.rivals.every((x) => x.shrink > 0));
    }
  }
});

test("el poder se usa al pulsar, no mientras se mantiene", () => {
  const sim = race();
  const P = sim.players[0];
  P.heldPower = power("turbo");
  sim.step(DT, [use]);
  P.heldPower = power("turbo");
  sim.step(DT, [use]);
  assert.ok(P.heldPower);
  sim.step(DT, [GAS]); sim.step(DT, [use]);
  assert.equal(P.heldPower, null);
});

test("la estrella protege de un proyectil; sin ella hay trompo", () => {
  for (const star of [0, 5]) {
    const sim = race();
    const P = sim.players[0], owner = sim.rivals[0];
    put(sim, P, 0.5); put(sim, owner, 0.49);
    P.speed = 50; P.star = star;
    sim._shoot(power("verde"), owner, 0, null);
    sim._stepProjectiles(0.05);
    assert.equal(P.spin > 0, !star);
    assert.equal(kinds(sim).includes("hit"), !star);
  }
});

test("el retén congela, no te vuelve a pillar enseguida y no retiene a rivales", () => {
  const sim = race();
  const P = sim.players[0];
  put(sim, P, 0.22); put(sim, sim.rivals[0], 0.22);
  P.speed = 60;
  sim._stepRetenes();
  assert.ok(P.reten); assert.equal(sim.rivals[0].reten, null);
  let held = 0;
  while (P.reten) { sim._drive(P, GAS, DT); held += DT; }
  assert.ok(Math.abs(held - 3.2) < 0.05);
  sim._stepRetenes();
  assert.equal(P.reten, null);
});

test("nadie atraviesa la valla", () => {
  const sim = race();
  const P = sim.players[0];
  for (let i = 0; i < 600; i++) sim.step(DT, [{ ...GAS, right: true }]);
  assert.ok(Math.abs(P.lateral) <= sim.track.half + 1.5);
});

test("el orden de llegada manda aunque el que ganó siga rodando menos", () => {
  const sim = race({ players: ["betty", "gallo"] });
  const [a, b] = sim.players;
  for (const [P, progress] of [[a, 0.999], [b, 0.99]]) { P.laps = 2; put(sim, P, progress); P.speed = 80; }
  while (!a.finished) sim.step(DT, [GAS, GAS]);
  assert.equal(sim.phase, "racing");
  while (!b.finished) sim.step(DT, [GAS, GAS]);
  assert.equal(sim.phase, "finished");
  assert.deepEqual([a.finishOrder, b.finishOrder], [1, 2]);
  assert.equal(sim.standings()[0], a);
});

test("la carrera no se entera si cambia el mundo activo", () => {
  const sim = race({ world: 2 });
  assert.equal(sim.track.world.id, WORLDS[2].id);
  assert.ok(MAX_SPEED > 0 && new RaceSim({ track: sim.track, players: [game.CHARACTERS[0]], random: seeded() }));
});

// Sin rivales, cajas ni retenes: solo el jugador y la pista.
const alone = (world = 0) => {
  const sim = race({ world });
  sim.rivals = []; sim.racers = sim.players; sim.items = []; sim.retenes = [];
  return sim;
};

test("sin tocar el volante el carro no sigue las curvas: choca con la valla y se frena", () => {
  for (const [world, boost] of [[0, 0], [0, 60], [4, 0], [4, 60]]) {
    const sim = alone(world), P = sim.players[0];
    P.boost = boost;
    let crashed = false;
    for (let i = 0; i < 60 * 20; i++) {
      sim.step(DT, [GAS]);
      crashed ||= kinds(sim).includes("wall");
    }
    assert.ok(crashed, "choca");
    assert.ok(P.speed < MAX_SPEED * 0.3, `velocidad ${P.speed}`);
    assert.ok(P.laps + P.u < 0.6, `recorrió ${P.laps + P.u}`);
  }
});

test("después de estrellarse se sale girando el volante", () => {
  const sim = alone(), P = sim.players[0];
  for (let i = 0; i < 60 * 20; i++) sim.step(DT, [GAS]);
  const stuck = P.u, side = Math.sign(P.lateral);
  for (let i = 0; i < 60; i++) sim.step(DT, [{ ...GAS, left: side > 0, right: side < 0 }]);
  assert.ok(P.u > stuck && P.speed > 30, `u ${P.u - stuck} v ${P.speed}`);
});

test("primero giran las llantas delanteras; el carro cambia de rumbo poco a poco", () => {
  const run = (input) => {
    const sim = alone(), P = sim.players[0];
    P.speed = 60;
    for (let i = 0; i < 6; i++) sim.step(DT, [input]);
    return P;
  };
  const straight = run(GAS), P = run({ ...GAS, right: true });
  assert.ok(P.wheelSteer < -0.12, "llantas");
  // lo que añade el volante al rumbo, sin contar lo que dobla la pista
  const turned = P.angle - straight.angle;
  assert.ok(turned > 0 && turned < 0.2, `rumbo ${turned}`);
  assert.equal(P.pose.roll, 0);
});

test("el volante es suave: un toque corrige poco y sostenerlo no se cruza de más", () => {
  const angle = (seconds) => {
    const sim = alone(), P = sim.players[0];
    sim._yawAt = () => 0;
    P.speed = 60; P.lateral = 0;
    for (let i = 0; i < seconds * 60; i++) sim.step(DT, [{ ...GAS, right: true }]);
    return P.angle;
  };
  const tap = angle(0.15), held = angle(0.5);
  assert.ok(tap > 0 && tap < 0.16, `toque ${tap}`);
  assert.ok(held > 0.3 && held <= 0.46, `sostenido ${held}`);
});

test("al oprimir el lado contrario el carro responde enseguida", () => {
  const run = (input) => {
    const sim = alone(), P = sim.players[0];
    P.speed = 60;
    for (let i = 0; i < 24; i++) sim.step(DT, [{ ...GAS, right: true }]);
    const crossed = P.angle;
    for (let i = 0; i < 20; i++) sim.step(DT, [input]);
    return { crossed, now: P.angle };
  };
  const back = run({ ...GAS, left: true });
  assert.ok(back.crossed > 0.05 && back.now < 0, `${back.crossed} -> ${back.now}`);
});

test("el freno manda aunque haya turbo", () => {
  const sim = alone(), P = sim.players[0];
  P.speed = 80; P.boost = 5;
  sim.step(DT, [{ ...GAS, brake: true }]);
  assert.ok(P.speed < 80);
});

test("el joystick gira proporcional a la inclinación", () => {
  const turned = (stick) => {
    const run = (input) => {
      const sim = alone(), P = sim.players[0];
      sim._yawAt = () => 0;
      P.speed = 60;
      for (let i = 0; i < 30; i++) sim.step(DT, [input]);
      return P.angle;
    };
    return run({ ...GAS, stick }) - run(GAS);
  };
  const full = turned(1);
  assert.equal(turned(0.1), 0);                                   // zona muerta
  assert.ok(turned(0.35) > 0 && turned(0.35) < full * 0.25, "poco");
  assert.ok(turned(0.6) > full * 0.3 && turned(0.6) < full * 0.7, "medio");
  assert.ok(Math.abs(turned(-0.6) + turned(0.6)) < 0.08, "simétrico");
  // a fondo manda el joystick aunque las flechas digan otra cosa
  const sim = alone(), P = sim.players[0];
  P.speed = 60;
  for (let i = 0; i < 30; i++) sim.step(DT, [{ ...GAS, right: true, stick: 0.4 }]);
  assert.ok(P.wheelSteer > -0.25, `llantas ${P.wheelSteer}`);
});

test("la ayuda evita chocar al zigzaguear y endereza al soltar", () => {
  const sim = alone(), P = sim.players[0];
  sim._yawAt = () => 0;
  P.speed = 70;
  let touched = false;
  for (let i = 0; i < 60 * 12; i++) {
    const right = Math.floor(i / 90) % 2 === 0;          // 1,5 s a cada lado, sin soltar
    sim.step(DT, [{ ...GAS, right, left: !right }]);
    touched ||= P.onWall;
  }
  assert.ok(!touched, `lateral ${P.lateral}`);
  for (let i = 0; i < 20; i++) sim.step(DT, [{ ...GAS, right: true }]);
  for (let i = 0; i < 60; i++) sim.step(DT, [GAS]);
  assert.ok(Math.abs(P.angle) < 0.08, `ángulo ${P.angle}`);
});
