// Escenario de la COMUNA 13 (Medellín): loma tapizada de casas de colores,
// murales, escaleras eléctricas, Metrocable, el metro sobre su viaducto, el
// Cristo con ruana tricolor y antenas en la montaña. race.js lo llama con
// Comuna13.build(race) cuando el mundo trae features.comuna13. Lo que se mueve
// (cabinas y tren) se anota en race.animators.

const Comuna13 = (() => {
  const lambert = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });

  function put(parent, geometry, material, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  const box = (parent, material, w, h, d, x, y, z) =>
    put(parent, new THREE.BoxGeometry(w, h, d), material, x, y, z);

  // Barra delgada entre dos puntos (cables, barandas)
  function beam(parent, material, a, b, thick) {
    const from = new THREE.Vector3(a.x, a.y, a.z), to = new THREE.Vector3(b.x, b.y, b.z);
    const mesh = put(parent, new THREE.BoxGeometry(thick, thick, from.distanceTo(to)), material);
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.lookAt(to);
    return mesh;
  }

  // Las posiciones se dan sobre el plano del circuito (mismas medidas que track.js)
  const at = (px, py) => ({ x: (px - 280) * 1.2, z: (py - 300) * 1.2 });

  const PAINT = [0xff4d5e, 0xff8a1f, 0xffd21f, 0x8ed81f, 0x1fbf8f, 0x25b7e8, 0x2f6fe0,
    0x8e4fd0, 0xf0489a, 0xfff1d6, 0xe2734a, 0xb9603f];
  const ROOFS = [0x9aa3ab, 0x7d858e, 0xc4593a, 0xb5472f, 0xd9d4c7, 0x3f7fc4, 0x3c9d68];
  const pick = (list) => list[(Math.random() * list.length) | 0];

  // ---------------- Suelo ----------------
  function buildGround(race, land) {
    const SIZE = 1500, SEGS = 190;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEGS, SEGS);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, Math.max(-0.2, land.height(pos.getX(i), pos.getZ(i))));
    geo.computeVertexNormals();
    const tex = race._grassTexture();
    tex.repeat.set(60, 60);
    race.scene.add(new THREE.Mesh(geo, lambert(0xc9b79a, { map: tex })));
  }

  // ---------------- Barrio ----------------
  function facadeTexture(race) {
    return race._canvasTexture((g, w, h) => {
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h);
      for (const [x, y] of [[12, 14], [52, 14], [92, 14], [12, 72], [92, 72]]) {
        g.fillStyle = "#ffffff"; g.fillRect(x - 3, y - 3, 30, 34);
        g.fillStyle = "#33465c"; g.fillRect(x, y, 24, 28);
        g.fillStyle = "#8fb8d8"; g.fillRect(x + 3, y + 3, 8, 22);
      }
      g.fillStyle = "#5a3524"; g.fillRect(52, 76, 26, 52);       // puerta
      g.fillStyle = "rgba(0,0,0,0.22)"; g.fillRect(0, 56, w, 7);  // placa del segundo piso
    }, 128, 128);
  }

  function buildTown(race, land, reserved) {
    const half = race.sim.track.half;
    const houses = [], roofs = [], tanks = [], trees = [];
    const free = (x, z, r) => reserved.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + r);

    const house = (x, y, z, w, h, d, ry, sink) => {
      // sink = 0: segundo piso, apoyado en la casa de abajo
      const base = sink ? Math.min(y - sink, Manizales.footing(land, x, z, w, d, ry)) : y;
      houses.push({ x, y: (base + y + h) / 2, z, sx: w, sy: y + h - base, sz: d, ry, color: pick(PAINT) });
      roofs.push({ x, y: y + h + 0.4, z, sx: w + 1.2, sy: 0.8, sz: d + 1.2, ry, color: pick(ROOFS) });
    };

    const STEP = 13.5;
    for (let gx = -560; gx <= 560; gx += STEP) {
      for (let gz = -580; gz <= 580; gz += STEP) {
        const x = gx + (Math.random() - 0.5) * 5, z = gz + (Math.random() - 0.5) * 5;
        const { d, y } = land.probe(x, z);
        if (d < half + 13 || d > 300 || !free(x, z, 7)) continue;
        const roll = Math.random();
        if (d > 190 && roll < 0.45) continue;            // más ralo a lo lejos
        if (roll < 0.09) {
          const s = 3 + Math.random() * 2.5;
          trees.push({ x, y: y + s * 0.6, z, sx: s, sy: s, sz: s, color: pick([0x2f7d32, 0x3f9142, 0x256b2c]) });
          continue;
        }
        const w = 9 + Math.random() * 4.5, dp = 9 + Math.random() * 4, h = 6 + Math.random() * 5;
        const ry = (Math.random() * 4 | 0) * Math.PI / 2 + (Math.random() - 0.5) * 0.35;
        house(x, y, z, w, h, dp, ry, 6);
        let top = y + h + 0.8;
        if (Math.random() < 0.34 && d > half + 18) {     // segundo piso encima
          const h2 = 5 + Math.random() * 3;
          house(x + (Math.random() - 0.5) * 3, top, z + (Math.random() - 0.5) * 3, w * 0.7, h2, dp * 0.7, ry, 0);
          top += h2 + 0.8;
        }
        if (Math.random() < 0.22) tanks.push({ x: x + 1.5, y: top + 1.2, z, color: pick([0x22262b, 0x2766b8]) });
      }
    }

    const { instances } = Manizales;
    const unit = new THREE.BoxGeometry(1, 1, 1);
    instances(race.scene, unit, lambert(0xffffff, { map: facadeTexture(race) }), houses);
    instances(race.scene, unit, lambert(0xffffff), roofs);
    instances(race.scene, new THREE.CylinderGeometry(1.4, 1.4, 2.4, 10), lambert(0xffffff), tanks);
    instances(race.scene, new THREE.IcosahedronGeometry(1, 0), lambert(0xffffff, { flatShading: true }), trees);
  }

  // ---------------- Murales junto a la pista ----------------
  function muralTexture(race, kind) {
    return race._canvasTexture((g, w, h) => {
      const bg = [["#16b8c9", "#7a2fb5"], ["#ff5a36", "#ffc21a"], ["#1f3fbf", "#e8389a"], ["#149a5b", "#f2e02a"]][kind];
      const grad = g.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, bg[0]); grad.addColorStop(1, bg[1]);
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      const disc = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
      for (let i = 0; i < 40; i++) disc(Math.random() * w, Math.random() * h, 3 + Math.random() * 14, pick(["#ffffff55", "#ffd21f99", "#ff4d5e99", "#1fbf8f99"]));
      if (kind === 0) {                       // guacamaya
        disc(130, 74, 52, "#d92332"); disc(148, 62, 20, "#ffffff"); disc(152, 60, 7, "#111111");
        g.fillStyle = "#f4c21a"; g.beginPath(); g.moveTo(172, 56); g.quadraticCurveTo(232, 70, 188, 112); g.lineTo(168, 88); g.fill();
        g.fillStyle = "#1d5fd0"; g.beginPath(); g.moveTo(90, 90); g.lineTo(20, 128); g.lineTo(120, 128); g.fill();
      } else if (kind === 1) {                // rostro con pañoleta
        disc(128, 58, 50, "#2b1a12"); disc(128, 78, 34, "#8a5231");
        g.fillStyle = "#1d9bd1"; g.fillRect(92, 38, 72, 16);
        for (const x of [115, 141]) disc(x, 74, 5, "#111111");
        g.fillStyle = "#d8324a"; g.fillRect(116, 94, 24, 6);
      } else if (kind === 2) {                // letrero
        g.font = "900 58px Arial, Helvetica, sans-serif"; g.textAlign = "center";
        g.lineWidth = 9; g.strokeStyle = "#14141c"; g.fillStyle = "#ffffff";
        for (const [t, y] of [["LA 13", 58], ["VIVE", 114]]) { g.strokeText(t, w / 2, y); g.fillText(t, w / 2, y); }
      } else {                                // flores
        for (const [x, y, c] of [[52, 70, "#e8389a"], [128, 52, "#ff7a1a"], [204, 76, "#7a2fb5"]]) {
          for (let k = 0; k < 8; k++) disc(x + Math.cos(k * Math.PI / 4) * 25, y + Math.sin(k * Math.PI / 4) * 25, 15, c);
          disc(x, y, 16, "#ffe21a");
        }
      }
    }, 256, 128);
  }

  function buildMurals(race, land, reserved) {
    const track = race.sim.track;
    const textures = [0, 1, 2, 3].map((k) => muralTexture(race, k));
    const stone = lambert(0x8d8478);
    for (let i = 0; i < 26; i++) {
      const u = (i + 0.6) / 26, side = i % 2 ? 1 : -1;
      const { f, x, z } = track.point(u, (track.half + 7.5) * side);
      if (land.dist(x, z) < track.half + 6) continue;
      const g = new THREE.Group();
      box(g, stone, 18, 30, 1.2, 0, -10, -0.7);          // muro hasta el suelo
      put(g, new THREE.PlaneGeometry(17, 7), new THREE.MeshLambertMaterial({ map: textures[i % 4] }), 0, 1.2, 0);
      g.position.set(x, f.pos.y + 2.5, z);
      g.rotation.y = Math.atan2(-f.normal.x * side, -f.normal.z * side);
      race.scene.add(g);
      reserved.push({ x, z, r: 6 });
    }
  }

  // ---------------- Puestos de cuadros con sombrilla ----------------
  function buildStalls(race, land, reserved) {
    const track = race.sim.track;
    const pole = lambert(0x55555f);
    [0.045, 0.2, 0.37, 0.51, 0.66, 0.9].forEach((u, i) => {
      const side = i % 2 ? -1 : 1;
      const { f, x, z } = track.point(u, (track.half + 8) * side);
      if (land.dist(x, z) < track.half + 6) return;
      const g = new THREE.Group();
      box(g, pole, 0.4, 24, 0.4, 0, -3, 0);              // parte enterrada
      put(g, new THREE.ConeGeometry(6, 2.6, 8), lambert([0xff7a1a, 0xe8389a, 0x25b7e8][i % 3], { flatShading: true }), 0, 10, 0);
      for (let k = 0; k < 4; k++) {
        box(g, lambert(PAINT[(i * 3 + k) % PAINT.length]), 2.4, 3, 0.3, -4 + k * 2.7, 2, 2);
      }
      g.position.set(x, f.pos.y, z);
      g.rotation.y = Math.atan2(-f.normal.x * side, -f.normal.z * side);
      race.scene.add(g);
      reserved.push({ x, z, r: 6 });
    });
  }

  // ---------------- Escaleras eléctricas (techos naranjas) ----------------
  function buildEscalators(race, land, reserved) {
    const half = race.sim.track.half;
    const orange = lambert(0xf0601c), red = lambert(0xc9341c), steps = lambert(0x6c6f76), glass = lambert(0x33404e);
    const chains = [
      [[88, 470], [88, 300]], [[318, 415], [205, 305]], [[520, 440], [415, 345]],
      [[30, 40], [165, 130]], [[480, 70], [350, 160]], [[215, 575], [215, 455]],
    ];
    for (const [from, to] of chains) {
      const a = at(...from), b = at(...to);
      const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 20));
      const point = (k) => {
        const x = a.x + (b.x - a.x) * k / n, z = a.z + (b.z - a.z) * k / n;
        return new THREE.Vector3(x, land.height(x, z) + 1, z);
      };
      for (let k = 0; k < n; k++) {
        const p = point(k), q = point(k + 1);
        const mid = p.clone().lerp(q, 0.5);
        if (land.dist(mid.x, mid.z) < half + 14) continue;      // no atraviesa la pista
        reserved.push({ x: mid.x, z: mid.z, r: 8 });
        const len = p.distanceTo(q);
        const g = new THREE.Group();
        g.position.copy(mid);
        g.lookAt(q);
        box(g, steps, 5, 1, len, 0, 0, 0);
        box(g, orange, 7.5, 0.8, len * 0.9, 0, 6.2, 0);          // techo
        for (const sx of [-1, 1]) {
          box(g, red, 0.6, 1, len * 0.9, sx * 3.7, 5.7, 0);
          box(g, glass, 0.3, 2, len, sx * 2.7, 1.4, 0);
          for (const sz of [-1, 1]) box(g, red, 0.4, 6, 0.4, sx * 3.2, 3, sz * len * 0.4);
        }
        race.scene.add(g);
      }
    }
  }

  // ---------------- Metrocable ----------------
  function buildCable(race, land, reserved) {
    const half = race.sim.track.half;
    const a = at(-90, 290), b = at(660, 70);
    const along = (t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    // cable recto entre dos alturas, subido hasta librar la loma y la pista
    const HEIGHT_A = 40, HEIGHT_B = 70;
    let raise = 0;
    for (let t = 0; t <= 1; t += 0.01) {
      const p = along(t);
      raise = Math.max(raise, land.height(p.x, p.z) + 34 - (HEIGHT_A + (HEIGHT_B - HEIGHT_A) * t));
    }
    const cableY = (t) => HEIGHT_A + (HEIGHT_B - HEIGHT_A) * t + raise;

    const dirx = b.x - a.x, dirz = b.z - a.z, L = Math.hypot(dirx, dirz);
    const nx = -dirz / L, nz = dirx / L, GAP = 7;
    const steel = lambert(0xc9ced6), wire = lambert(0x23252b);
    const lane = (t, s) => { const p = along(t); return new THREE.Vector3(p.x + nx * GAP * s, cableY(t), p.z + nz * GAP * s); };

    for (const s of [-1, 1]) beam(race.scene, wire, lane(0, s), lane(1, s), 0.35);
    for (let i = 0; i <= 8; i++) {
      let t = i / 8, p = along(t);
      // la torre se corre si caería sobre el asfalto
      for (let k = 0; k < 20 && land.dist(p.x, p.z) < half + 8; k++) { t += 0.006; p = along(t); }
      if (t > 1) continue;
      const ground = land.height(p.x, p.z), top = cableY(t) + 1;
      const tower = new THREE.Group();
      put(tower, new THREE.CylinderGeometry(1, 1.8, top - ground, 8), steel, 0, (top + ground) / 2, 0);
      box(tower, steel, GAP * 2 + 3, 1, 1.6, 0, top, 0);
      tower.position.set(p.x, 0, p.z);
      tower.rotation.y = Math.atan2(dirx, dirz);
      race.scene.add(tower);
      reserved.push({ x: p.x, z: p.z, r: 6 });
    }

    const white = lambert(0xf2f4f7), green = lambert(0x1f9d55), glass = lambert(0x1d2b3a);
    const cabins = [];
    for (let i = 0; i < 18; i++) {
      const g = new THREE.Group();
      box(g, wire, 0.4, 5, 0.4, 0, -2.5, 0);
      box(g, white, 5, 1, 6, 0, -5.2, 0);
      box(g, glass, 5.2, 2.6, 6.2, 0, -7, 0);
      box(g, green, 5, 1.6, 6, 0, -9, 0);
      g.rotation.y = Math.atan2(dirx, dirz);
      race.scene.add(g);
      cabins.push({ g, s: i % 2 ? 1 : -1, t: Math.floor(i / 2) / 9 });
    }
    const move = (dt) => {
      for (const c of cabins) {
        c.t = (c.t + c.s * dt * 11 / L + 1) % 1;
        c.g.position.copy(lane(c.t, c.s));
      }
    };
    move(0);
    race.animators.push(move);
  }

  // ---------------- Metro sobre viaducto ----------------
  function buildMetro(race, land, reserved) {
    const X = at(-34, 0).x, Z0 = -640, Z1 = 640, DECK = 32;
    const concrete = lambert(0xc4bfb4), rail = lambert(0x4a4d55);
    box(race.scene, concrete, 11, 2.5, Z1 - Z0, X, DECK - 1.25, 0);
    for (const s of [-1, 1]) {
      box(race.scene, rail, 0.5, 0.5, Z1 - Z0, X + s * 2, DECK + 0.25, 0);
      box(race.scene, concrete, 0.6, 1.4, Z1 - Z0, X + s * 5.6, DECK + 0.3, 0);
    }
    for (let z = Z0; z <= Z1; z += 34) {
      const ground = Math.min(DECK - 3, land.height(X, z)) - 2;
      if (land.dist(X, z) > race.sim.track.half + 7) {
        box(race.scene, concrete, 4, DECK - ground, 4, X, (DECK + ground) / 2 - 1, z);
      }
    }
    for (let z = Z0; z <= Z1; z += 14) reserved.push({ x: X, z, r: 9 });

    const windows = race._canvasTexture((g, w, h) => {
      g.fillStyle = "#f4f6f8"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#1f9d55"; g.fillRect(0, 44, w, 9);
      g.fillStyle = "#1d2b3a";
      for (let x = 8; x < w; x += 42) g.fillRect(x, 12, 30, 26);
    }, 256, 64);
    const side = new THREE.MeshLambertMaterial({ map: windows });
    const white = lambert(0xf4f6f8), dark = lambert(0x1d2b3a);
    const train = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      put(train, new THREE.BoxGeometry(7, 7, 25), [side, side, white, dark, dark, dark], 0, 4.6, i * 26.5);
    }
    train.position.set(X, DECK, -150);
    race.scene.add(train);
    race.animators.push((dt) => {
      train.position.z += dt * 42;
      if (train.position.z > 460) train.position.z = -560;
    });
  }

  // ---------------- Cristo con ruana tricolor (frente hacia +Z) ----------------
  function christ(race) {
    const g = new THREE.Group();
    const stone = lambert(0xc3c6cb, { flatShading: true }), hair = lambert(0x9da1a8, { flatShading: true });
    const yellow = lambert(0xfcd116), blue = lambert(0x1b4db3), red = lambert(0xce1126);
    const white = lambert(0xeeeae2), black = lambert(0x23252b);

    // mirador
    box(g, white, 30, 44, 24, 0, -22, 0);
    for (const z of [-12, 12]) box(g, black, 30, 0.5, 0.5, 0, 3, z);
    for (const x of [-15, 15]) box(g, black, 0.5, 0.5, 24, x, 3, 0);
    for (let x = -15; x <= 15; x += 3) for (const z of [-12, 12]) box(g, black, 0.3, 3, 0.3, x, 1.5, z);

    put(g, new THREE.CylinderGeometry(4, 6, 24, 16), stone, 0, 12, 0);        // túnica
    put(g, new THREE.CylinderGeometry(3.6, 4, 10, 16), stone, 0, 29, 0);      // torso
    for (const s of [-1, 1]) {
      box(g, stone, 15, 3, 3, s * 10, 32, 0);                                // brazo
      box(g, stone, 7, 4, 2.4, s * 7, 29, 0);                                // manga
      box(g, stone, 2.4, 2, 1.6, s * 18.6, 32, 0);                           // mano
    }
    put(g, new THREE.SphereGeometry(3, 12, 10), stone, 0, 37.6, 0.3);
    put(g, new THREE.SphereGeometry(3.3, 12, 10), hair, 0, 38.2, -0.9);
    put(g, new THREE.ConeGeometry(2, 3, 8), hair, 0, 35.4, 1.4).rotation.x = Math.PI; // barba

    // ruana: amarillo ancho, azul y rojo, sobre los hombros y cayendo al frente
    const stripes = [[yellow, 2.6], [blue, 1.3], [red, 1.3]];
    let off = 1.6;
    for (const [mat, w] of stripes) {
      for (const s of [-1, 1]) box(g, mat, w, 3.5, 3.7, s * (off + w / 2), 32, 0);
      off += w;
    }
    let x = 0.4;
    for (const [mat, w] of stripes) { box(g, mat, w, 15, 0.5, x + w / 2, 24.5, 4.2); x += w; }

    const crest = race._canvasTexture((c) => {
      c.fillStyle = "#1c1c1c"; c.beginPath(); c.arc(128, 128, 124, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#f2e3b3"; c.beginPath(); c.arc(128, 128, 108, 0, Math.PI * 2); c.fill();
      for (const [color, y, h] of [["#fcd116", 40, 44], ["#1b4db3", 84, 22], ["#ce1126", 106, 22]]) {
        c.fillStyle = color; c.fillRect(48, y, 160, h);
      }
      c.fillStyle = "#1c1c1c";                                    // cóndor
      c.beginPath(); c.moveTo(128, 196); c.lineTo(36, 130); c.lineTo(100, 150); c.lineTo(128, 128);
      c.lineTo(156, 150); c.lineTo(220, 130); c.closePath(); c.fill();
      c.fillStyle = "#ffffff"; c.beginPath(); c.arc(128, 132, 13, 0, Math.PI * 2); c.fill();
    }, 256, 256);
    put(g, new THREE.CircleGeometry(4.4, 24), new THREE.MeshLambertMaterial({ map: crest, transparent: true }), 0, 26, 4.8);
    return g;
  }

  // ---------------- Antenas rojas y blancas ----------------
  function antenna(h) {
    const g = new THREE.Group();
    const red = lambert(0xd8262c), white = lambert(0xf1f1f1);
    const N = 8, seg = h / N;
    for (let i = 0; i < N; i++) {
      const mat = i % 2 ? white : red, r = 3.2 - 2.4 * (i / N);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, mat, 0.5, seg, 0.5, sx * r, seg * (i + 0.5), sz * r);
      for (const s of [-1, 1]) {
        box(g, mat, r * 2, 0.3, 0.3, 0, seg * (i + 1), s * r);
        box(g, mat, 0.3, 0.3, r * 2, s * r, seg * (i + 1), 0);
      }
    }
    for (const y of [h * 0.8, h * 0.9]) put(g, new THREE.CylinderGeometry(2, 2, 0.8, 10), white, 0, y, 1.6).rotation.x = Math.PI / 2;
    box(g, red, 0.3, 8, 0.3, 0, h + 4, 0);
    return g;
  }

  // ---------------- Arco y letrero COMUNA 13 ----------------
  function signTexture(race, text) {
    return race._canvasTexture((g, w, h) => {
      g.textAlign = "center"; g.textBaseline = "middle";
      g.font = "900 140px Arial, Helvetica, sans-serif";
      const colors = ["#ff4d5e", "#ff8a1f", "#ffd21f", "#35c46a", "#25b7e8", "#8e4fd0", "#f0489a"];
      const widths = [...text].map((c) => g.measureText(c).width);
      let x = (w - widths.reduce((s, v) => s + v, 0)) / 2;
      [...text].forEach((c, i) => {
        g.lineWidth = 14; g.strokeStyle = "#ffffff"; g.fillStyle = colors[i % colors.length];
        g.strokeText(c, x + widths[i] / 2, h / 2); g.fillText(c, x + widths[i] / 2, h / 2);
        x += widths[i];
      });
    }, 1024, 192);
  }

  function startArch(race) {
    const track = race.sim.track;
    const g = new THREE.Group();
    const X = track.half + 6, W = X * 2 + 5;
    for (const s of [-1, 1]) {
      for (let k = 0; k < 6; k++) box(g, lambert(PAINT[(k + (s > 0 ? 3 : 0)) % 9]), 4, 4, 4, s * X, k * 4, 0);
    }
    box(g, lambert(0x20242c), W, 9, 2, 0, 24, 0);
    const mat = new THREE.MeshBasicMaterial({ map: signTexture(race, "COMUNA 13"), transparent: true });
    for (const [z, ry] of [[-1.2, Math.PI], [1.2, 0]]) put(g, new THREE.PlaneGeometry(W - 2, 7.5), mat, 0, 24, z).rotation.y = ry;
    const f = track.frame(85 / track.length);
    g.position.copy(f.pos);
    g.rotation.y = Math.atan2(f.tangent.x, f.tangent.z);
    return g;
  }

  // ---------------- Fondo: montañas de Medellín con barrios y centro ----------------
  function mountains(race) {
    const R = 900, TOP = 340, BOTTOM = -60, W = 2048, H = 512;
    const Y = (worldY) => H * (1 - (worldY - BOTTOM) / (TOP - BOTTOM));
    const tex = race._canvasTexture((g) => {
      for (let i = 0; i < 110; i++) {                       // nubes
        g.fillStyle = `rgba(${pick(["255,255,255", "255,214,170", "150,160,190"])},${0.15 + Math.random() * 0.3})`;
        g.beginPath();
        g.ellipse(Math.random() * W, Y(200 + Math.random() * 120), 30 + Math.random() * 90, 6 + Math.random() * 12, 0, 0, Math.PI * 2);
        g.fill();
      }
      const ridge = (color, base, amp, waves, phase) => {
        const top = (x) => base + amp * (0.5 + 0.5 * Math.sin((x / W) * Math.PI * 2 * waves + phase)) + Math.random() * 8;
        g.fillStyle = color; g.beginPath(); g.moveTo(0, H);
        for (let x = 0; x <= W; x += 24) g.lineTo(x, Y(top(x % W)));
        g.lineTo(W, H); g.fill();
      };
      ridge("#6f8fae", 80, 90, 3, 1);
      ridge("#47765a", 45, 75, 5, 4);
      const colors = ["#c96a45", "#d98a5c", "#e8d3b0", "#c25a3c", "#5fa0d0", "#e0b040"];
      for (let i = 0; i < 2600; i++) {                       // barrios en la ladera
        g.fillStyle = pick(colors);
        g.fillRect(Math.random() * W, Y(-20 + Math.pow(Math.random(), 1.6) * 100), 4 + Math.random() * 4, 4);
      }
      for (let i = 0; i < 70; i++) {                         // edificios del centro
        const x = W * 0.3 + Math.random() * 300, h = 20 + Math.random() * 45;
        g.fillStyle = pick(["#dfe3e8", "#b9c3cf", "#c98c6b"]);
        g.fillRect(x, Y(h), 9, Y(BOTTOM) - Y(h));
      }
    }, W, H);
    const mesh = put(race.scene, new THREE.CylinderGeometry(R, R, TOP - BOTTOM, 72, 1, true),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, transparent: true, depthWrite: false }),
      0, (TOP + BOTTOM) / 2, 0);
    mesh.renderOrder = -1;
  }

  // ---------------- Montaje ----------------
  function build(race) {
    const track = race.sim.track;
    const land = Manizales.terrain(track);
    buildGround(race, land);
    mountains(race);

    const reserved = race.landmarks = [];       // race.js no pone vallas delante
    // Primero los monumentos: las casas ocupan lo que sobre.
    const clearing = (spot, r) => {
      for (let ring = 0; ring < 300; ring += 8) {
        for (let k = 0; k < 16; k++) {
          const x = spot.x + Math.cos(k * Math.PI / 8) * ring, z = spot.z + Math.sin(k * Math.PI / 8) * ring;
          if (land.dist(x, z) > track.half + r) {
            reserved.push({ x, z, r });
            return { x, z, y: land.height(x, z) };
          }
        }
      }
      return null;
    };

    // El Cristo queda al fondo de la recta de salida, sobre su mirador.
    const spot = clearing(at(6, 150), 32);
    if (spot) {
      const statue = christ(race);
      const road = track.frame(0).pos;
      statue.scale.setScalar(1.8);
      statue.position.set(spot.x, Math.max(spot.y, road.y) + 27, spot.z);
      statue.rotation.y = Math.atan2(road.x - spot.x, road.z - spot.z);
      race.scene.add(statue);
    }

    for (const [px, py, h] of [[360, 60, 75], [520, 170, 60], [230, 370, 55]]) {
      const s = clearing(at(px, py), 8);
      if (!s) continue;
      const tower = antenna(h);
      tower.position.set(s.x, s.y, s.z);
      race.scene.add(tower);
    }

    race.scene.add(startArch(race));
    buildMetro(race, land, reserved);
    buildCable(race, land, reserved);
    buildMurals(race, land, reserved);
    buildStalls(race, land, reserved);
    buildEscalators(race, land, reserved);
    buildTown(race, land, reserved);
  }

  return { build };
})();
