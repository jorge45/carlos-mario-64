// Escenario de MANIZALES: montaña bajo la pista, pueblo en las laderas, palmas de
// cera, la Catedral Basílica, el tanque de Chipre, la puerta de bienvenida y el
// Nevado del Ruiz al fondo. race.js lo llama con Manizales.build(race) cuando el
// mundo trae features.manizales.

const Manizales = (() => {
  const lambert = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });

  function put(parent, geometry, material, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  const box = (parent, material, w, h, d, x, y, z) =>
    put(parent, new THREE.BoxGeometry(w, h, d), material, x, y, z);

  // ---------------- Terreno ----------------
  // Devuelve { height(x, z), dist(x, z) }. Cerca de la pista el suelo queda SIEMPRE
  // por debajo del asfalto; lejos, sigue las lomas y baja hasta cero.
  function terrain(track) {
    const samples = track.curve.getSpacedPoints(700);
    const NEAR = track.half + 14, BLEND = 30;
    function probe(x, z) {
      let d2min = Infinity, low = Infinity, sum = 0, weights = 0;
      for (const p of samples) {
        const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (d2 < d2min) d2min = d2;
        if (d2 < NEAR * NEAR && p.y < low) low = p.y;
        const w = 1 / (d2 * d2 + 1e4);
        sum += p.y * w; weights += w;
      }
      const d = Math.sqrt(d2min);
      const far = (sum / weights) * Math.max(0, 1 - Math.max(0, d - 90) / 260) - 0.8;
      if (low === Infinity) {
        // zona de transición entre el borde de la pista y la ladera libre
        const k = Math.min(1, (d - NEAR) / BLEND);
        const edge = nearestY(x, z) - 1.2;
        return { d, y: Math.min(edge + (far - edge) * k, k < 1 ? edge + k * 12 : far) };
      }
      return { d, y: low - 1.2 };
    }
    function nearestY(x, z) {
      let best = Infinity, y = 0;
      for (const p of samples) {
        const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (d2 < best) { best = d2; y = p.y; }
      }
      return y;
    }
    return { height: (x, z) => probe(x, z).y, dist: (x, z) => probe(x, z).d, probe };
  }

  function buildGround(race, land) {
    const SIZE = 1500, SEGS = 190;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEGS, SEGS);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, Math.max(-0.2, land.height(pos.getX(i), pos.getZ(i))));
    }
    geo.computeVertexNormals();
    const tex = race._grassTexture();
    tex.repeat.set(60, 60);
    race.scene.add(new THREE.Mesh(geo, lambert(0xb4c4a4, { map: tex })));
  }

  // ---------------- Pueblo ----------------
  function facadeTexture(race) {
    return race._canvasTexture((g, w, h) => {
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#4a3226";
      for (const x of [14, 82]) g.fillRect(x, 22, 32, 30);    // ventanas
      g.fillRect(48, 76, 32, 52);                             // puerta
      for (const x of [10, 86]) g.fillRect(x, 80, 28, 26);
      g.fillStyle = "#ffe9a8";
      for (const x of [18, 86]) g.fillRect(x, 26, 24, 22);
      g.fillStyle = "#6b4a36"; g.fillRect(0, 60, w, 6);       // balcón
      for (let x = 2; x < w; x += 10) g.fillRect(x, 48, 3, 14);
    }, 128, 128);
  }

  // Hasta dónde bajar una casa para que ninguna esquina quede al aire en la
  // ladera: el suelo más bajo bajo su huella (w × d, girada ry), y un poco más.
  function footing(land, x, z, w, d, ry) {
    const c = Math.cos(ry), s = Math.sin(ry);
    let low = Infinity;
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
      const lx = a * w / 2, lz = b * d / 2;
      low = Math.min(low, land.height(x + lx * c + lz * s, z - lx * s + lz * c));
    }
    return low - 5.5;
  }

  // Instancias de una misma pieza. items: [{ x, y, z, sx, sy, sz, ry, color }]
  function instances(scene, geometry, material, items) {
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    const dummy = new THREE.Object3D(), color = new THREE.Color();
    items.forEach((it, i) => {
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.y = it.ry || 0;
      dummy.scale.set(it.sx || 1, it.sy || 1, it.sz || 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (it.color !== undefined) mesh.setColorAt(i, color.setHex(it.color));
    });
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  }

  // Reparte casas, árboles y palmas en las laderas, sin pisar la pista ni los
  // sitios reservados para los monumentos.
  function buildTown(race, land, reserved) {
    const half = race.sim.track.half;
    const WALLS = [0xfff3df, 0xffd166, 0xef8354, 0x8ecae6, 0xb5e48c, 0xf4a6c1, 0xffffff, 0xc9a0dc];
    const houses = [], roofs = [], trees = [], trunks = [], palms = [], crowns = [], towers = [];
    const free = (x, z, r) => reserved.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + r);
    const pick = (list) => list[(Math.random() * list.length) | 0];

    for (let gx = -520; gx <= 520; gx += 24) {
      for (let gz = -540; gz <= 540; gz += 24) {
        const x = gx + (Math.random() - 0.5) * 9, z = gz + (Math.random() - 0.5) * 9;
        const { d, y } = land.probe(x, z);
        if (d < half + 15 || d > 190 || !free(x, z, 10)) continue;
        const roll = Math.random();
        if (roll < (d < 90 ? 0.62 : 0.38)) {
          const w = 11 + Math.random() * 5, h = 8 + Math.random() * 5, dp = 10 + Math.random() * 4;
          const ry = (Math.random() * 4 | 0) * Math.PI / 2 + (Math.random() - 0.5) * 0.3;
          // el cuerpo se entierra lo que haga falta para que no flote en la pendiente
          const base = Math.min(y - 4, footing(land, x, z, w, dp, ry)), top = y + h - 1;
          houses.push({ x, y: (base + top) / 2, z, sx: w, sy: top - base, sz: dp, ry, color: pick(WALLS) });
          roofs.push({ x, y: y + h - 1 + 2.4, z, sx: w * 0.82, sy: 4.8, sz: dp * 0.82, ry,
            color: pick([0xb5472f, 0xa63d28, 0xc4593a, 0x8c3b2a]) });
        } else if (roll < 0.8) {
          const s = 2.6 + Math.random() * 2.2;
          trees.push({ x, y: y + s * 0.7, z, sx: s, sy: s * 1.15, sz: s, color: pick([0x2f7d32, 0x3f9142, 0x256b2c]) });
        } else if (roll < 0.87) {
          const h = 24 + Math.random() * 18;
          trunks.push({ x, y: y + h / 2 - 1, z, sy: h });
          crowns.push({ x, y: y + h - 1, z, ry: Math.random() * 6 });
        }
      }
    }
    // palmas de cera junto a la pista, como en las avenidas
    for (let i = 0; i < 90; i++) {
      const u = i / 90, side = i % 2 ? 1 : -1;
      const { x, z } = race.sim.track.point(u, (half + 9) * side);
      const { d, y } = land.probe(x, z);
      if (d < half + 6 || !free(x, z, 4) || i % 3 === 0) continue;
      const h = 22 + Math.random() * 14, base = Math.min(y, race.sim.track.frame(u).pos.y - 2);
      trunks.push({ x, y: base + h / 2, z, sy: h });
      crowns.push({ x, y: base + h, z, ry: Math.random() * 6 });
    }
    // edificios altos del centro, al fondo
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * Math.PI * 2, r = 480 + Math.random() * 130;
      const h = 35 + Math.random() * 70;
      towers.push({ x: Math.cos(a) * r, y: h / 2 - 4, z: Math.sin(a) * r, sx: 20 + Math.random() * 14, sy: h,
        sz: 20 + Math.random() * 14, color: pick([0xd8d3c8, 0xb9c3cf, 0xc98c6b, 0xe8e0d0]) });
    }

    const unit = new THREE.BoxGeometry(1, 1, 1);
    instances(race.scene, unit, lambert(0xffffff, { map: facadeTexture(race) }), houses);
    const roofGeo = new THREE.ConeGeometry(Math.SQRT1_2 * 1.3, 1, 4);
    roofGeo.rotateY(Math.PI / 4);
    instances(race.scene, roofGeo, lambert(0xffffff, { flatShading: true }), roofs);
    instances(race.scene, new THREE.IcosahedronGeometry(1, 0), lambert(0xffffff, { flatShading: true }), trees);
    instances(race.scene, new THREE.CylinderGeometry(0.35, 0.6, 1, 6), lambert(0xb8b09a), trunks);
    instances(race.scene, palmCrown(), lambert(0x2e7d38, { side: THREE.DoubleSide, flatShading: true }), crowns);
    const windows = race._canvasTexture((g, w, h) => {
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#50677d";
      for (let y = 6; y < h; y += 14) for (let x = 6; x < w; x += 16) g.fillRect(x, y, 9, 8);
    }, 64, 128);
    instances(race.scene, unit, lambert(0xffffff, { map: windows }), towers);
  }

  // Copa de palma: hojas que salen del centro y caen
  function palmCrown() {
    const verts = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const mid = [c * 3.6, 1.6, s * 3.6], tip = [c * 7, -1.8, s * 7];
      const left = [mid[0] - s * 1.1, mid[1], mid[2] + c * 1.1];
      const right = [mid[0] + s * 1.1, mid[1], mid[2] - c * 1.1];
      verts.push(0, 0, 0, ...left, ...right, ...left, ...tip, ...right);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    return geo;
  }

  // ---------------- Catedral Basílica (fachada hacia +Z) ----------------
  function cathedral(race) {
    const g = new THREE.Group();
    const stone = lambert(0xbfae8a), stoneDark = lambert(0x9b8c6e), slate = lambert(0x3d3a42, { flatShading: true });
    const dark = lambert(0x2b2220);

    // aguja: pirámide octogonal con cruz
    const spire = (x, z, base, r, h) => {
      put(g, new THREE.ConeGeometry(r, h, 8), slate, x, base + h / 2, z);
      box(g, dark, 0.5, 5, 0.5, x, base + h + 2, z);
      box(g, dark, 2.4, 0.5, 0.5, x, base + h + 3, z);
    };
    const tower = (x, z, w, h, spireH) => {
      box(g, stone, w, h, w, x, h / 2, z);
      for (let y = 12; y < h; y += 14) box(g, stoneDark, w + 1, 1.2, w + 1, x, y, z);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        put(g, new THREE.ConeGeometry(1.2, 8, 4), slate, x + sx * w / 2, h + 4, z + sz * w / 2);
      }
      box(g, dark, w * 0.3, 8, 0.4, x, h - 8, z + w / 2);
      spire(x, z, h, w * 0.6, spireH);
    };

    // nave y techo a dos aguas
    box(g, stone, 36, 30, 60, 0, 15, -32);
    const gable = new THREE.Shape();
    gable.moveTo(-19, 0); gable.lineTo(19, 0); gable.lineTo(0, 17); gable.closePath();
    put(g, new THREE.ExtrudeGeometry(gable, { depth: 60, bevelEnabled: false }), slate, 0, 30, -62);

    tower(0, -40, 16, 52, 56);                    // torre central (la más alta)
    tower(-22, -4, 12, 42, 32);                   // torres de la fachada
    tower(22, -4, 12, 42, 32);
    tower(-17, -60, 8, 36, 20);
    tower(17, -60, 8, 36, 20);

    // fachada: rosetón, frontón y puertas en arco
    const rose = race._canvasTexture((c, w, h) => {
      c.fillStyle = "#bfae8a"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#2c2438"; c.beginPath(); c.arc(w / 2, h / 2, w * 0.46, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "#d8c9a4"; c.lineWidth = 8;
      for (const r of [0.46, 0.27, 0.1]) { c.beginPath(); c.arc(w / 2, h / 2, w * r, 0, Math.PI * 2); c.stroke(); }
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        c.beginPath(); c.moveTo(w / 2, h / 2);
        c.lineTo(w / 2 + Math.cos(a) * w * 0.46, h / 2 + Math.sin(a) * h * 0.46); c.stroke();
      }
    }, 256, 256);
    box(g, stone, 32, 34, 6, 0, 17, -1);
    put(g, new THREE.CircleGeometry(9, 32), new THREE.MeshLambertMaterial({ map: rose }), 0, 24, 2.1);
    const front = new THREE.Shape();
    front.moveTo(-16, 0); front.lineTo(16, 0); front.lineTo(0, 18); front.closePath();
    put(g, new THREE.ExtrudeGeometry(front, { depth: 3, bevelEnabled: false }), stone, 0, 34, -1);
    spire(0, 0.5, 49, 2.5, 10);
    for (const x of [-10, 0, 10]) {
      const tall = x === 0 ? 8 : 6;
      box(g, dark, 6, tall, 0.5, x, tall / 2, 2.1);
      put(g, new THREE.CircleGeometry(3, 16, 0, Math.PI), dark, x, tall, 2.36);
    }
    for (const x of [-12, -8, -4, 0, 4, 8, 12]) box(g, dark, 2, 5, 0.4, x, 37, 2.1);
    // reloj en la torre izquierda
    put(g, new THREE.CircleGeometry(3, 24), lambert(0xf4f1e6), -22, 30, 2.2);
    box(g, dark, 0.35, 2.4, 0.2, -22, 30.9, 2.4);
    box(g, dark, 1.8, 0.35, 0.2, -21.3, 30, 2.4);
    // escalinata (y base que la entierra en la ladera)
    for (let i = 0; i < 5; i++) box(g, stoneDark, 52 - i * 2, 1, 4, 0, -i - 0.5, 4 + i * 3.4);
    box(g, stoneDark, 58, 14, 72, 0, -7.2, -31);
    return g;
  }

  // ---------------- Tanque de Chipre y letrero MANIZALES ----------------
  function chipre() {
    const g = new THREE.Group();
    const white = lambert(0xe9edf0), steel = lambert(0x9aa4ad), blue = lambert(0x3d6f9e);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const leg = box(g, white, 1.1, 46, 1.1, Math.cos(a) * 10, 22, Math.sin(a) * 10);
      leg.rotation.set(-Math.sin(a) * 0.06, 0, Math.cos(a) * 0.06);
    }
    put(g, new THREE.CylinderGeometry(3, 3.5, 46, 12), white, 0, 23, 0);
    for (const y of [15, 30]) {
      const ring = put(g, new THREE.TorusGeometry(10, 0.5, 6, 24), steel, 0, y, 0);
      ring.rotation.x = Math.PI / 2;
    }
    put(g, new THREE.CylinderGeometry(15, 6, 10, 24), white, 0, 49, 0);      // fondo del tanque
    put(g, new THREE.CylinderGeometry(15, 15, 8, 24), white, 0, 58, 0);
    put(g, new THREE.CylinderGeometry(15.3, 15.3, 2, 24), blue, 0, 58, 0);
    put(g, new THREE.CylinderGeometry(9, 14, 3, 24), steel, 0, 63.5, 0);
    for (const y of [54, 66]) {                                              // barandas
      const rail = put(g, new THREE.TorusGeometry(17, 0.35, 6, 32), steel, 0, y, 0);
      rail.rotation.x = Math.PI / 2;
    }
    box(g, steel, 0.5, 18, 0.5, 0, 73, 0);
    box(g, white, 14, 12, 14, 0, -5.5, 0);                                   // cimiento
    return g;
  }

  function letters(race) {
    const tex = race._canvasTexture((g, w, h) => {
      g.textAlign = "center"; g.textBaseline = "middle";
      g.font = "900 130px Arial, Helvetica, sans-serif";
      const colors = ["#2e9e4f", "#e8622c", "#2b4fb8", "#d92f4a", "#7a3fa0", "#f2b01e", "#d92f4a", "#2e9e4f", "#2b8fc4"];
      [..."MANIZALES"].forEach((c, i) => {
        g.fillStyle = colors[i];
        g.lineWidth = 8; g.strokeStyle = "#ffffff";
        const x = 60 + i * 113;
        g.strokeText(c, x, 80); g.fillText(c, x, 80);
      });
      g.font = "700 62px Arial, Helvetica, sans-serif";
      g.lineWidth = 10; g.strokeStyle = "#1c2a3a"; g.fillStyle = "#ffffff";
      g.strokeText("está de moda", w * 0.62, 188); g.fillText("está de moda", w * 0.62, 188);
    }, 1024, 232);
    const g = new THREE.Group();
    put(g, new THREE.PlaneGeometry(40, 9), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }), 0, 6.5, 0);
    box(g, lambert(0x7d7a72), 42, 30, 3, 0, -13, 0);                        // muro de piedra hasta el suelo
    return g;
  }

  // ---------------- Puerta de bienvenida sobre la pista ----------------
  function welcomeArch(race) {
    const track = race.sim.track;
    const g = new THREE.Group();
    const red = lambert(0xc4362c), green = lambert(0x1f7a46), cream = lambert(0xf3e7bf);
    const X = track.half + 6;                     // columnas por fuera de la valla
    for (const s of [-1, 1]) {
      box(g, red, 5, 22, 4, s * X, 9, 0);
      box(g, green, 5.8, 1.2, 4.8, s * X, 20, 0);
      box(g, green, 0.6, 22, 4.4, s * (X - 2.6), 9, 0);
    }
    const W = X * 2 + 5;
    box(g, cream, W, 8, 4.2, 0, 19, 0);
    box(g, green, W + 1, 1, 4.6, 0, 23.4, 0);
    box(g, red, W, 0.8, 4.6, 0, 14.8, 0);

    const banner = (w, h, cw, ch, draw) => new THREE.MeshBasicMaterial({
      map: race._canvasTexture(draw, cw, ch), transparent: true,
    });
    const names = banner(W - 6, 7.4, 1024, 192, (c, w) => {
      c.fillStyle = "#1c1c1c"; c.textAlign = "center"; c.textBaseline = "middle";
      c.font = "700 92px Georgia, serif"; c.fillText("M A N I Z A L E S", w / 2, 60, w - 20);
      c.font = "700 50px Georgia, serif"; c.fillText("CIUDAD DE LAS PUERTAS ABIERTAS", w / 2, 145, w - 20);
    });
    const hello = banner(W * 0.7, 5, 1024, 160, (c, w, h) => {
      c.fillStyle = "#c4362c"; c.textAlign = "center"; c.textBaseline = "middle";
      c.font = "900 140px Arial, Helvetica, sans-serif"; c.fillText("BIENVENIDOS", w / 2, h / 2, w - 10);
    });
    // letreros por las dos caras; la pista llega desde -Z
    for (const [z, ry] of [[-2.4, Math.PI], [2.4, 0]]) {
      put(g, new THREE.PlaneGeometry(W - 6, 7.4), names, 0, 19, z).rotation.y = ry;
      put(g, new THREE.PlaneGeometry(W * 0.7, 5), hello, 0, 26.4, z).rotation.y = ry;
    }
    const u = 85 / track.length;
    const f = track.frame(u);
    g.position.copy(f.pos);
    g.rotation.y = Math.atan2(f.tangent.x, f.tangent.z);
    return g;
  }

  // ---------------- Fondo: cordillera y Nevado del Ruiz ----------------
  // Cilindro lejano. azimuth: hacia dónde queda el volcán (la recta de salida).
  function mountains(race, azimuth) {
    const R = 900, TOP = 380, BOTTOM = -60, W = 2048, H = 512;
    const Y = (worldY) => H * (1 - (worldY - BOTTOM) / (TOP - BOTTOM));
    const tex = race._canvasTexture((g) => {
      // nubes en franjas
      for (let i = 0; i < 90; i++) {
        g.fillStyle = `rgba(255,255,255,${0.12 + Math.random() * 0.3})`;
        g.beginPath();
        g.ellipse(Math.random() * W, Y(230 + Math.random() * 130), 30 + Math.random() * 90, 5 + Math.random() * 10, 0, 0, Math.PI * 2);
        g.fill();
      }
      const ridge = (color, base, amp, step) => {
        g.fillStyle = color;
        g.beginPath(); g.moveTo(0, H); g.lineTo(0, Y(base));
        for (let x = step; x < W; x += step) g.lineTo(x, Y(base + Math.random() * amp));
        g.lineTo(W, Y(base)); g.lineTo(W, H); g.fill();
      };
      ridge("#7d9cc4", 62, 40, 46);

      // el Nevado: macizo ancho de cumbre plana
      const c = W / 2;
      const shape = [[-330, 60], [-220, 130], [-150, 175], [-105, 215], [-70, 232], [-30, 222], [5, 244],
        [45, 236], [80, 240], [115, 205], [165, 190], [200, 205], [230, 170], [340, 60]];
      const trace = () => {
        g.beginPath();
        shape.forEach(([x, y], i) => (i ? g.lineTo(c + x * 0.62, Y(y)) : g.moveTo(c + x * 0.62, Y(y))));
        g.closePath();
      };
      g.fillStyle = "#5f7ba6"; trace(); g.fill();
      g.save(); trace(); g.clip();
      g.fillStyle = "#f6f9ff";
      g.beginPath(); g.moveTo(c - 340, 0); g.lineTo(c + 340, 0);
      for (let x = 340; x >= -340; x -= 17) g.lineTo(c + x, Y(168 + ((x / 17) % 2 ? 20 : 0) + Math.random() * 12));
      g.fill();
      g.strokeStyle = "rgba(110,140,185,0.55)"; g.lineWidth = 4;
      for (let i = 0; i < 22; i++) {
        const x = c - 100 + Math.random() * 200, y = 180 + Math.random() * 50;
        g.beginPath(); g.moveTo(x, Y(y)); g.lineTo(x + (Math.random() - 0.5) * 40, Y(y - 35)); g.stroke();
      }
      g.restore();
      // fumarola del cráter
      for (let i = 0; i < 16; i++) {
        g.fillStyle = `rgba(245,245,250,${0.85 - i * 0.04})`;
        g.beginPath(); g.arc(c - 38 + i * 6 + Math.random() * 6, Y(240 + i * 4.5), 7 + i * 1.3, 0, Math.PI * 2); g.fill();
      }
      ridge("#4f7690", 45, 45, 38);
      ridge("#3f7256", 5, 40, 30);
    }, W, H);
    const mesh = put(race.scene, new THREE.CylinderGeometry(R, R, TOP - BOTTOM, 72, 1, true),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, transparent: true, depthWrite: false }),
      0, (TOP + BOTTOM) / 2, 0);
    mesh.rotation.y = azimuth - Math.PI;          // el centro del lienzo queda en u = 0.5
    mesh.renderOrder = -1;
  }

  // ---------------- Montaje ----------------
  function build(race) {
    const track = race.sim.track;
    const land = terrain(track);
    buildGround(race, land);

    const start = track.frame(0).tangent;
    mountains(race, Math.atan2(start.x, start.z));

    // La catedral queda en el claro más cercano al sitio pedido, mirando a la pista.
    const reserved = race.landmarks = [];       // race.js no pone vallas delante
    const clearing = (x0, z0, r) => {
      for (let ring = 0; ring < 400; ring += 10) {
        for (let k = 0; k < 16; k++) {
          const x = x0 + Math.cos(k * Math.PI / 8) * ring, z = z0 + Math.sin(k * Math.PI / 8) * ring;
          if (land.dist(x, z) > track.half + r && reserved.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + r)) {
            reserved.push({ x, z, r });
            return { x, z, y: land.height(x, z) };
          }
        }
      }
      return null;
    };
    // gira un monumento para que su frente (+Z) mire al punto u de la pista
    const facing = (obj, at, u) => {
      const p = track.frame(u).pos;
      obj.rotation.y = Math.atan2(p.x - at.x, p.z - at.z);
    };

    const place = (obj, spot, lift, u, scale = 1) => {
      if (!spot) return;
      obj.position.set(spot.x, spot.y + lift, spot.z);
      obj.scale.setScalar(scale);
      facing(obj, spot, u);
      race.scene.add(obj);
    };
    const nearRoad = (u, side, dist) => track.point(u, side * dist);

    const church = clearing(-190, -240, 58);
    place(cathedral(race), church, 7, 0.02, 1.2);
    const tankAt = nearRoad(0.19, -1, track.half + 40);
    place(chipre(), clearing(tankAt.x, tankAt.z, 28), 1, 0.17);
    const signAt = nearRoad(0.17, -1, track.half + 16);
    const sign = clearing(signAt.x, signAt.z, 26);
    if (sign) sign.y = track.frame(0.17).pos.y + 3;
    place(letters(race), sign, 0, 0.16);
    const church2 = clearing(270, 110, 40);
    place(cathedral(race), church2, 4, 0.55, 0.6);

    race.scene.add(welcomeArch(race));
    buildTown(race, land, reserved);
  }

  return { build, terrain, instances, footing };
})();
