// Escenario de CALI al atardecer: bailarines de salsa en tarimas junto a la pista,
// la Calle del Sabor, los túneles de grafitis, La Ermita, el Gato del Río, Cristo
// Rey, el monumento de las trompetas, el MIO y el MIO Cable, con los Farallones al
// fondo. race.js lo llama con Cali.build(race) cuando el mundo trae features.cali.
// Lo que se mueve (bailarines, buses y cabinas) se anota en race.animators.

const Cali = (() => {
  const lambert = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
  const glow = (color, extra) => new THREE.MeshBasicMaterial({ color, ...extra });

  function put(parent, geometry, material, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  const box = (parent, material, w, h, d, x, y, z) =>
    put(parent, new THREE.BoxGeometry(w, h, d), material, x, y, z);
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const pick = (list) => list[(Math.random() * list.length) | 0];

  // Barra delgada entre dos puntos
  function beam(parent, material, a, b, thick) {
    const mesh = put(parent, new THREE.BoxGeometry(thick, thick, a.distanceTo(b)), material);
    mesh.position.copy(a).lerp(b, 0.5);
    mesh.lookAt(b);
    return mesh;
  }

  const TRONCAL_X = -286;                      // eje de la troncal del MIO
  const TARIMAS = 18;                          // van a mitad de camino entre las vallas
  const FIESTA = [0xffc21a, 0xff7a1a, 0xe8338a, 0x12b5c9, 0xe0252f, 0x35b84b, 0x8e4fd0];
  const CASAS = [0xff6b5e, 0xffa02e, 0xffd23f, 0x6fce5a, 0x2fc4b2, 0x3fa9f5, 0xb06ad9, 0xf46fa8, 0xfaf3e0];

  const inTunnel = (race, u, pad) =>
    (race.world.features.tunnels || []).some((t) => u > t.u0 - pad && u < t.u1 + pad);

  function textTexture(race, w, h, draw) {
    return race._canvasTexture((g) => {
      g.textAlign = "center"; g.textBaseline = "middle";
      draw(g, w, h);
    }, w, h);
  }

  // ---------------- Suelo ----------------
  function buildGround(race, land, troncalY) {
    const SIZE = 1500, SEGS = 190;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEGS, SEGS);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const city = new THREE.Color(0x8a7a6c), green = new THREE.Color(0x4f8f3c), c = new THREE.Color();
    const colors = [];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      let y = Math.max(-0.2, land.height(x, z));
      if (Math.abs(x - TRONCAL_X) < 24) y = Math.min(y, troncalY - 0.6);   // que no tape al MIO
      pos.setY(i, y);
      c.copy(green).lerp(city, Math.max(0, Math.sin(x / 55) * Math.sin(z / 70)) * 1.4);
      c.offsetHSL(0, 0, (Math.random() - 0.5) * 0.05);
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    race.scene.add(new THREE.Mesh(geo, lambert(0xffffff, { vertexColors: true })));
  }

  // ---------------- Bailarines de salsa ----------------
  // Cada pieza del cuerpo es una sola InstancedMesh para todos. El esqueleto son
  // Object3D sueltos (no van a la escena): se animan y se copian sus matrices.
  function buildDancers(race, couples) {
    const count = couples.length * 2;
    if (!count) return;
    const unit = new THREE.BoxGeometry(1, 1, 1);
    const ball = new THREE.SphereGeometry(0.5, 10, 8);
    const cone = new THREE.CylinderGeometry(0.22, 0.5, 1, 12, 1, true);
    const parts = {};                          // nombre -> { mesh, n }
    const part = (name, geometry, max) => {
      const mesh = new THREE.InstancedMesh(geometry, lambert(0xffffff, { side: THREE.DoubleSide }), max);
      mesh.count = 0;
      mesh.frustumCulled = false;
      race.scene.add(mesh);
      parts[name] = mesh;
    };
    part("caja", unit, count * 12);
    part("bola", ball, count * 4);
    part("vuelo", cone, count * 2);

    const color = new THREE.Color();
    const slots = [];                          // { node, mesh, index }
    const node = (parent, x = 0, y = 0, z = 0) => {
      const n = new THREE.Object3D();
      n.position.set(x, y, z);
      if (parent) parent.add(n);
      return n;
    };
    const skin = (name, parent, hex, sx, sy, sz, x = 0, y = 0, z = 0) => {
      const n = node(parent, x, y, z);
      n.scale.set(sx, sy, sz);
      const mesh = parts[name], index = mesh.count++;
      mesh.setColorAt(index, color.setHex(hex));
      slots.push({ node: n, mesh, index });
    };

    const rigs = [];
    const dancer = (root, woman, dress, tone, phase, mirror) => {
      const body = node(root);
      const hips = node(body, 0, 3.1, 0);
      const legs = [-1, 1].map((s) => {
        const thigh = node(hips, s * 0.42, 0, 0);
        skin("caja", thigh, woman ? tone : dress, 0.55, 1.55, 0.55, 0, -0.75, 0);
        const knee = node(thigh, 0, -1.5, 0);
        skin("caja", knee, woman ? tone : dress, 0.45, 1.5, 0.45, 0, -0.72, 0);
        skin("caja", knee, woman ? 0xf4ecd8 : 0xffffff, 0.55, 0.32, 0.95, 0, -1.48, 0.2);
        return { thigh, knee, s };
      });
      const torso = node(hips, 0, 0, 0);
      skin("caja", torso, dress, woman ? 1.05 : 1.35, 1.9, 0.7, 0, 1.0, 0);
      const arms = [-1, 1].map((s) => {
        const shoulder = node(torso, s * (woman ? 0.7 : 0.85), 1.75, 0);
        skin("caja", shoulder, woman ? tone : dress, 0.34, 1.15, 0.34, 0, -0.55, 0);
        const elbow = node(shoulder, 0, -1.1, 0);
        skin("caja", elbow, tone, 0.3, 1.15, 0.3, 0, -0.55, 0);
        return { shoulder, elbow, s };
      });
      const head = node(torso, 0, 2.65, 0);
      skin("bola", head, tone, 1.15, 1.25, 1.15);
      skin("bola", head, pick([0x1d120c, 0x2b1a10, 0x14100e, 0x4a2a14]), 1.28, 1.0, 1.28, 0, 0.3, -0.14);
      let skirt = null;
      if (woman) {
        skirt = node(hips, 0, -0.35, 0);
        skin("vuelo", skirt, dress, 2.7, 1.25, 2.7, 0, 0, 0);
        skin("vuelo", skirt, pick([0xffd23f, 0xff8a1f, 0xfff1d6]), 3.1, 0.55, 3.1, 0, -0.62, 0);
        skin("bola", head, dress, 0.85, 0.65, 0.85, 0.5, 0.72, 0);       // flor
        skin("bola", head, 0xffd23f, 0.35, 0.35, 0.35, 0.55, 0.95, 0.25);
      } else {
        skin("caja", torso, 0xffffff, 0.3, 1.5, 0.06, 0, 1.05, 0.37);    // solapa
      }
      rigs.push({ body, hips, torso, legs, arms, skirt, woman, phase, mirror });
    };

    const roots = [];
    for (const c of couples) {
      const couple = node(null, c.x, c.y, c.z);
      couple.rotation.y = c.ry;
      couple.scale.setScalar(1.5);             // grandes, para verlos al pasar
      roots.push(couple);
      const dress = pick(FIESTA), tone = () => pick([0x8a5230, 0xb5744a, 0xd99a6c, 0x6b3d24, 0xe8b489]);
      const phase = Math.random() * 8;
      // frente a frente y medio girados hacia la pista (+Z de la pareja)
      const her = node(couple, -1.35, 0, 0), him = node(couple, 1.35, 0, 0);
      her.rotation.y = 0.85; him.rotation.y = -0.85;
      dancer(her, true, dress, tone(), phase, 1);
      dancer(him, false, pick([dress, 0xfaf7f0, 0x6a2fa0]), tone(), phase, -1);
    }

    const BEATS = 190 / 60;                    // al tempo de la canción
    let beat = 0;
    const move = (dt) => {
      beat += dt * BEATS;
      for (const r of rigs) {
        const t = beat + r.phase;
        const step = Math.sin(t * Math.PI);
        r.body.position.y = Math.abs(Math.sin(t * Math.PI)) * 0.22;
        r.hips.position.x = Math.sin(t * Math.PI / 2) * 0.22 * r.mirror;
        r.hips.rotation.y = step * 0.22;
        r.torso.rotation.z = -Math.sin(t * Math.PI / 2) * 0.1 * r.mirror;
        // cada 16 tiempos ella da una vuelta completa
        const turn = ((t % 16) + 16) % 16;
        r.body.rotation.y = r.woman && turn < 2 ? turn * Math.PI : 0;
        for (const leg of r.legs) {
          // repique caleño: patadas rápidas alternando los pies
          const kick = Math.max(0, step * leg.s * r.mirror);
          const high = turn > 8 && turn < 12 ? 1.25 : 0.6;
          leg.thigh.rotation.x = -kick * high;
          leg.knee.rotation.x = kick * high * 1.1;
          leg.thigh.rotation.z = leg.s * 0.07;
        }
        for (const arm of r.arms) {
          const up = 0.5 + 0.5 * Math.sin(t * Math.PI / 4 + arm.s * r.mirror * Math.PI / 2);
          arm.shoulder.rotation.x = -0.4 - up * 1.5;
          arm.shoulder.rotation.z = arm.s * (0.35 + up * 0.55);
          arm.elbow.rotation.x = -0.5 - (1 - up) * 0.8;
        }
        if (r.skirt) r.skirt.scale.setScalar(1 + Math.abs(step) * 0.12 + (turn < 2 ? 0.25 : 0));
      }
      for (const root of roots) root.updateMatrixWorld(true);
      for (const s of slots) s.mesh.setMatrixAt(s.index, s.node.matrixWorld);
      for (const name in parts) parts[name].instanceMatrix.needsUpdate = true;
    };
    move(0);
    race.animators.push(move);
  }

  // ---------------- Tarimas junto a la pista ----------------
  function buildStages(race, land, reserved, couples) {
    const track = race.sim.track;
    const deck = lambert(0x5a3524), rim = FIESTA.map((c) => lambert(c));
    const speaker = lambert(0x16161c), cone = glow(0x55555f);
    for (let i = 0; i < TARIMAS; i++) {
      const u = (i + 0.5) / TARIMAS;
      if (inTunnel(race, u, 0.012)) continue;
      // por el lado que tenga campo; si ninguno, no hay tarima
      for (const side of i % 2 ? [1, -1] : [-1, 1]) {
        const { f, x, z } = track.point(u, (track.half + 8.5) * side);
        if (land.dist(x, z) < track.half + 7 || Math.abs(x - TRONCAL_X) < 26) continue;
        const ry = Math.atan2(-f.normal.x * side, -f.normal.z * side);   // mirando a la pista
        const y = f.pos.y + 3.3;
        const g = new THREE.Group();
        g.position.set(x, y, z);
        g.rotation.y = ry;
        box(g, deck, 17, 0.6, 8, 0, -0.3, 0);
        box(g, rim[i % rim.length], 17.4, 1.2, 0.4, 0, -0.9, 4.1);
        box(g, deck, 16, 16, 7, 0, -8.6, 0);                             // base hasta el suelo
        for (const s of [-1, 1]) {
          box(g, speaker, 2.2, 4.4, 2, s * 9.8, 2.2, -1);
          for (const h of [1.2, 3.2]) put(g, new THREE.CircleGeometry(0.7, 12), cone, s * 9.8, h, 0.02);
        }
        race.scene.add(g);
        const cos = Math.cos(ry), sin = Math.sin(ry);
        for (const off of [-4.2, 4.2]) couples.push({ x: x + cos * off, y, z: z - sin * off, ry });
        reserved.push({ x, z, r: 12 });
        break;
      }
    }
  }

  // ---------------- Calle del Sabor ----------------
  function buildCalleDelSabor(race, land, reserved, couples) {
    const track = race.sim.track;
    const U0 = 0.035, U1 = 0.125, half = track.half;
    const step = 7 / track.length;
    const LANES = 7, W = half * 2 + 8;
    const tones = [0xe0252f, 0xff8a1a, 0xffc21a];

    // cintas de colores colgando a lo largo de la calle, más bajas en el centro
    const height = (k) => 21 - 4 * (1 - ((k - (LANES - 1) / 2) / ((LANES - 1) / 2)) ** 2);
    for (let k = 0; k < LANES; k++) {
      const lateral = (k / (LANES - 1) - 0.5) * W;
      const pos = [], idx = [];
      let n = 0;
      for (let u = U0; u <= U1 + 1e-6; u += step, n++) {
        const a = track.point(u, lateral - 1.6), b = track.point(u, lateral + 1.6);
        const sag = Math.sin(n * Math.PI / 3) ** 2 * 1.3;
        pos.push(a.x, a.y + height(k) - sag, a.z, b.x, b.y + height(k) - sag, b.z);
        if (n) { const v = n * 2; idx.push(v - 2, v - 1, v, v - 1, v + 1, v); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      race.scene.add(new THREE.Mesh(geo, glow(tones[k % 3], { side: THREE.DoubleSide })));
    }

    // bombillitos entre cinta y cinta
    const bulbs = [];
    for (let u = U0; u <= U1; u += step / 2) {
      for (let k = 0; k < LANES - 1; k++) {
        const p = track.point(u, ((k + 0.5) / (LANES - 1) - 0.5) * W);
        bulbs.push({ x: p.x, y: p.y + (height(k) + height(k + 1)) / 2 - 0.6, z: p.z });
      }
    }
    Manizales.instances(race.scene, new THREE.SphereGeometry(0.34, 6, 5), glow(0xfff0b0), bulbs);

    // casonas del centro a los dos lados, con su gente bailando en la puerta
    const facade = textTexture(race, 128, 128, (g, w, h) => {
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h);
      for (const x of [14, 52, 90]) {
        g.fillStyle = "#5a3524"; g.fillRect(x - 3, 17, 30, 40); g.fillRect(x - 3, 77, 30, 51);
        g.fillStyle = "#ffdf8a"; g.fillRect(x, 20, 24, 34); g.fillRect(x, 82, 24, 34);
      }
      g.fillStyle = "#3a2418"; g.fillRect(0, 56, w, 7);
      for (let x = 2; x < w; x += 9) g.fillRect(x, 44, 3, 14);
    });
    const houses = [], cornices = [];
    for (let u = U0; u <= U1; u += 15 / track.length) {
      for (const side of [-1, 1]) {
        const { f, x, z } = track.point(u, (half + 17) * side);
        const h = 24 + Math.random() * 9, ry = Math.atan2(f.tangent.x, f.tangent.z);
        const item = { x, y: f.pos.y + h / 2 - 7, z, sx: 11, sy: h + 4, sz: 14, ry };
        houses.push({ ...item, color: pick([0xffb45e, 0xffd98a, 0xf2a08a, 0xfaf0da, 0xe8905a]) });
        cornices.push({ x, y: f.pos.y + h - 4.6, z, sx: 12, sy: 1.2, sz: 14.6, ry, color: 0xfff4dd });
        reserved.push({ x, z, r: 10 });
      }
    }
    const unit = new THREE.BoxGeometry(1, 1, 1);
    Manizales.instances(race.scene, unit, lambert(0xffffff, { map: facade, emissive: 0x332010 }), houses);
    Manizales.instances(race.scene, unit, lambert(0xffffff), cornices);

    for (let i = 0; i < 5; i++) {
      for (const side of [-1, 1]) {
        const { f, x, z } = track.point(U0 + (U1 - U0) * (i + 0.5) / 5, (half + 7) * side);
        const ry = Math.atan2(-f.normal.x * side, -f.normal.z * side), y = f.pos.y + 2.8;
        const g = put(race.scene, new THREE.BoxGeometry(6.5, 14, 6), lambert(0x6d4a3a), x, y - 7, z);
        g.rotation.y = ry;
        couples.push({ x, y, z, ry });
      }
    }

    // letrero de neón a la entrada (y por detrás, al salir)
    const sign = textTexture(race, 1024, 320, (g, w) => {
      g.shadowColor = "#19d7ff"; g.shadowBlur = 26; g.fillStyle = "#eaffff";
      g.font = "italic 900 150px 'Brush Script MT', cursive";
      g.fillText("Calle del Sabor", w / 2, 110, w - 60);
      g.font = "900 66px Arial, Helvetica, sans-serif";
      g.fillText("CALI ES DONDE DEBES ESTAR", w / 2, 250, w - 40);
    });
    const mat = glow(0xffffff, { map: sign, transparent: true });
    const gate = new THREE.Group();
    const X = half + 5.5;
    for (const s of [-1, 1]) box(gate, lambert(0x2a2a34), 1.4, 36, 1.4, s * X, 16, 0);
    box(gate, lambert(0x14182a), X * 2, 12, 0.8, 0, 28, 0);
    for (const [z, ry] of [[-0.5, Math.PI], [0.5, 0]]) {
      put(gate, new THREE.PlaneGeometry(X * 2 - 1, 11.4), mat, 0, 28, z).rotation.y = ry;
    }
    const f = track.frame(U0 - 0.004);
    gate.position.copy(f.pos);
    gate.rotation.y = Math.atan2(f.tangent.x, f.tangent.z);
    race.scene.add(gate);
  }

  // ---------------- Túneles de grafitis ----------------
  function graffiti(race, seed, words) {
    const tex = textTexture(race, 2048, 256, (g, w, h) => {
      const tones = ["#ffc21a", "#ff5a1f", "#e8338a", "#12b5c9", "#35b84b", "#7a2fb5", "#e0252f", "#1d5fd0"];
      const grad = g.createLinearGradient(0, 0, w, 0);
      for (let i = 0; i <= 6; i++) grad.addColorStop(i / 6, tones[(i + seed) % 6]);
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      const disc = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
      // chorros de color y hojas
      for (let i = 0; i < 90; i++) {
        g.fillStyle = pick(tones);
        g.beginPath();
        g.ellipse(Math.random() * w, Math.random() * h, 12 + Math.random() * 60, 6 + Math.random() * 22, Math.random() * 3, 0, Math.PI * 2);
        g.fill();
      }
      for (let n = 0; n < 4; n++) {
        const x = 260 + n * 512;
        const kind = (n + seed) % 4;
        if (kind === 0) {                               // rostro de matrona con turbante
          disc(x, 150, 92, "#c9702f"); disc(x, 78, 96, "#241a4a"); disc(x, 166, 74, "#e08a3c");
          for (const s of [-1, 1]) { disc(x + s * 30, 150, 13, "#fff6e0"); disc(x + s * 30, 152, 7, "#20130c"); }
          g.strokeStyle = "#7a3416"; g.lineWidth = 7;
          g.beginPath(); g.arc(x, 182, 30, 0.3, Math.PI - 0.3); g.stroke();
          g.beginPath(); g.moveTo(x, 156); g.lineTo(x - 9, 184); g.stroke();
          for (let k = 0; k < 7; k++) disc(x - 75 + k * 25, 50 + Math.abs(k - 3) * 7, 14, tones[k]);
        } else if (kind === 1) {                        // tucán
          disc(x, 140, 90, "#14141c"); disc(x + 30, 110, 40, "#fff6e0"); disc(x + 38, 102, 12, "#14141c");
          g.fillStyle = "#ff8a1a";
          g.beginPath(); g.moveTo(x + 60, 90); g.quadraticCurveTo(x + 230, 90, x + 170, 180); g.lineTo(x + 55, 135); g.fill();
          g.fillStyle = "#ffd23f";
          g.beginPath(); g.moveTo(x + 70, 100); g.quadraticCurveTo(x + 185, 102, x + 165, 135); g.lineTo(x + 68, 118); g.fill();
        } else if (kind === 2) {                        // pareja bailando en silueta
          g.strokeStyle = "#14141c"; g.lineWidth = 22; g.lineCap = "round";
          const line = (...p) => { g.beginPath(); g.moveTo(x + p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(x + p[i], p[i + 1]); g.stroke(); };
          disc(x - 55, 55, 26, "#14141c"); line(-55, 85, -45, 150, -90, 235); line(-45, 150, -10, 190, 0, 238);
          disc(x + 75, 62, 26, "#14141c"); line(75, 92, 62, 150, 45, 235); line(62, 150, 110, 180, 150, 145);
          line(-55, 100, 8, 70, 75, 105);
          g.fillStyle = "#14141c"; g.beginPath(); g.moveTo(x + 66, 125); g.lineTo(x + 5, 190); g.lineTo(x + 130, 195); g.fill();
        } else {                                        // timbales y notas
          for (const [dx, r] of [[-60, 62], [62, 52]]) {
            disc(x + dx, 165, r, "#c9ced6"); disc(x + dx, 165, r - 10, "#fff6e0");
          }
          g.font = "900 100px Arial, Helvetica, sans-serif"; g.fillStyle = "#14141c";
          g.fillText("♪ ♫ ♪", x, 60);
        }
      }
      g.font = "italic 900 96px 'Arial Black', Arial, sans-serif";
      g.lineJoin = "round";
      words.forEach((word, i) => {
        const x = 510 + i * 512, y = 140 + (i % 2 ? -28 : 28);
        g.save(); g.translate(x, y); g.rotate(i % 2 ? 0.07 : -0.07);
        g.lineWidth = 24; g.strokeStyle = "#14141c"; g.strokeText(word, 0, 0, 290);
        g.lineWidth = 9; g.strokeStyle = "#ffffff"; g.strokeText(word, 0, 0, 290);
        g.fillStyle = tones[(i * 2 + seed + 1) % tones.length]; g.fillText(word, 0, 0, 290);
        g.restore();
      });
    });
    tex.wrapS = THREE.RepeatWrapping;
    tex.anisotropy = race.maxAniso;
    return tex;
  }

  // Cinta que sigue la pista con un perfil [lateral, altura] entre u0 y u1
  function shell(race, t, profile, material, uvAt) {
    const steps = Math.max(16, Math.round((t.u1 - t.u0) * race.sim.track.length / 4));
    const pos = [], uv = [], idx = [], row = profile.length;
    for (let i = 0; i <= steps; i++) {
      const u = t.u0 + (t.u1 - t.u0) * i / steps;
      const f = race.sim.track.frame(u);
      for (let j = 0; j < row; j++) {
        const [s, h] = profile[j];
        pos.push(f.pos.x + f.normal.x * s, f.pos.y + h, f.pos.z + f.normal.z * s);
        uv.push(...uvAt((u - t.u0) * race.sim.track.length, j / (row - 1)));
      }
      if (i < steps) {
        for (let j = 0; j < row - 1; j++) {
          const a = i * row + j, b = a + row;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }
    race.scene.add(race._mesh(pos, uv, idx, material));
  }

  function buildTunnels(race) {
    const track = race.sim.track;
    const SIDE = track.half + 1.5, WALL = 4, OUT = track.half + 3.6;
    const arc = (side, from, to, n) => Array.from({ length: n + 1 }, (_, k) => {
      const a = from + (to - from) * k / n;
      return [side * Math.cos(a), WALL + side * Math.sin(a)];
    });
    const SPLIT = Math.PI * 0.27;                          // hasta dónde llega cada mural
    const leftP = [[-SIDE, 0], ...arc(SIDE, Math.PI, Math.PI - SPLIT, 5)];
    const rightP = [[SIDE, 0], ...arc(SIDE, 0, SPLIT, 5)];
    const roofP = arc(SIDE, Math.PI - SPLIT, SPLIT, 10);
    const outer = [[-OUT, -1], ...arc(OUT, Math.PI, 0, 14), [OUT, -1]];
    const paint = (map) => glow(0xffffff, { map, side: THREE.DoubleSide });
    const signTex = textTexture(race, 1024, 128, (g, w, h) => {
      g.fillStyle = "#14141c"; g.fillRect(0, 0, w, h);
      g.font = "italic 900 84px 'Arial Black', Arial, sans-serif"; g.fillStyle = "#ffd23f";
      g.fillText("CALI ES ARTE", w / 2, h / 2 + 4, w - 40);
    });

    (race.world.features.tunnels || []).forEach((t, n) => {
      const words = n ? [["AZÚCAR", "SABOR", "OIGA, VE", "RUMBA"], ["MIRÁ", "¡WEPA!", "CALI PACHANGUERO", "SON"]]
        : [["CALI", "SALSA", "¡AZÚCAR!", "MELO"], ["SULTANA", "DEL VALLE", "GUAGUANCÓ", "BOOGALOO"]];
      const M = 68;                                        // largo de cada repetición del mural
      shell(race, t, leftP, paint(graffiti(race, n * 2, words[0])), (along, v) => [along / M, v]);
      // en la pared derecha se avanza de derecha a izquierda: así las letras se leen
      shell(race, t, rightP, paint(graffiti(race, n * 2 + 1, words[1])), (along, v) => [-along / M, v]);
      shell(race, t, roofP, paint(graffiti(race, n * 2 + 3, words[0].slice().reverse())), (along, v) => [along / M, v]);
      shell(race, t, outer, lambert(0x5f9a44, { side: THREE.DoubleSide }), (a, v) => [a, v]);

      // tiras de luz a lo largo del techo
      for (const s of [-1, 1]) {
        const a = Math.PI / 2 + s * 0.42, r = SIDE - 0.15;
        shell(race, t, [[r * Math.cos(a) - 0.35, WALL + r * Math.sin(a)], [r * Math.cos(a) + 0.35, WALL + r * Math.sin(a)]],
          glow(0xfff6d8, { side: THREE.DoubleSide }), (x, v) => [x, v]);
      }

      // portales: fachada con baranda oxidada, como los puentes del centro
      for (const [u, ry] of [[t.u0, Math.PI], [t.u1, 0]]) {
        const W = OUT + 3, TOP = WALL + OUT + 3;
        const face = new THREE.Shape();
        face.moveTo(-W, -2); face.lineTo(W, -2); face.lineTo(W, TOP); face.lineTo(-W, TOP);
        face.closePath();
        const hole = new THREE.Path();
        hole.moveTo(-SIDE, -2);
        hole.lineTo(-SIDE, WALL);
        hole.absarc(0, WALL, SIDE, Math.PI, 0, true);
        hole.lineTo(SIDE, -2);
        hole.closePath();
        face.holes.push(hole);
        const g = new THREE.Group();
        put(g, new THREE.ExtrudeGeometry(face, { depth: 1.6, bevelEnabled: false }), lambert(0xd9c7a8), 0, 0, -0.8);
        const rust = lambert(0x8a4a26);
        box(g, rust, W * 2 + 1, 1.4, 2.4, 0, TOP + 0.4, 0);
        box(g, rust, W * 2 + 1, 0.6, 0.6, 0, TOP + 3.6, 0);
        for (let x = -W; x <= W; x += 3) box(g, rust, 0.5, 3, 0.5, x, TOP + 2, 0);
        for (const [z, turn] of [[-0.85, Math.PI], [0.85, 0]]) {
          put(g, new THREE.PlaneGeometry(SIDE * 1.5, 2.8), glow(0xffffff, { map: signTex }), 0, TOP - 1.7, z).rotation.y = turn;
        }
        const f = track.frame(u);
        g.position.copy(f.pos);
        g.rotation.y = Math.atan2(f.tangent.x, f.tangent.z) + ry;
        race.scene.add(g);
      }
    });
  }

  // ---------------- Iglesia La Ermita (fachada hacia +Z) ----------------
  function ermita(race) {
    const g = new THREE.Group();
    const white = lambert(0xf4f7fb, { emissive: 0x22262c }), blue = lambert(0x9fb6d6);
    const slate = lambert(0x5d6f8c, { flatShading: true }), door = lambert(0xc9952e);
    const dark = lambert(0x3a4a66);
    const spire = (x, y, z, r, h) => {
      put(g, new THREE.ConeGeometry(r, h, 8), white, x, y + h / 2, z);
      box(g, blue, 0.3, 2.4, 0.3, x, y + h + 1, z);
      box(g, blue, 1.4, 0.3, 0.3, x, y + h + 1.4, z);
    };
    const arch = (mat, x, y, z, w, h) => {
      box(g, mat, w, h, 0.4, x, y + h / 2, z);
      const tip = put(g, new THREE.ConeGeometry(w / 1.55, w, 4), mat, x, y + h + w / 2, z);
      tip.scale.z = 0.15;
    };
    // nave con contrafuertes y pináculos
    box(g, white, 26, 22, 44, 0, 11, -23);
    const gable = new THREE.Shape();
    gable.moveTo(-13.5, 0); gable.lineTo(13.5, 0); gable.lineTo(0, 11); gable.closePath();
    put(g, new THREE.ExtrudeGeometry(gable, { depth: 44, bevelEnabled: false }), slate, 0, 22, -45);
    for (let z = -42; z <= -6; z += 9) {
      for (const s of [-1, 1]) {
        box(g, blue, 1.8, 24, 1.8, s * 13.4, 12, z);
        spire(s * 13.4, 24, z, 1.1, 5);
        box(g, dark, 0.3, 8, 3, s * 13.1, 10, z + 4.5);
      }
    }
    // torre central del reloj
    box(g, white, 12, 46, 10, 0, 23, -3);
    for (const y of [17, 31, 46]) box(g, blue, 13, 1, 11, 0, y, -3);
    for (const x of [-6, 6]) for (const z of [-8, 2]) spire(x, 46, z, 1.3, 9);
    box(g, white, 8, 12, 7, 0, 52, -3);
    for (const x of [-4, 4]) spire(x, 58, 0, 0.9, 7);
    spire(0, 58, -3, 4.6, 22);
    put(g, new THREE.CircleGeometry(2.4, 24), lambert(0xfffbe8), 0, 39, 2.2);
    box(g, dark, 0.3, 2, 0.2, 0, 39.9, 2.35);
    box(g, dark, 1.5, 0.3, 0.2, 0.6, 39, 2.35);
    put(g, new THREE.TorusGeometry(3.2, 0.5, 8, 24), blue, 0, 24, 2.2);
    put(g, new THREE.CircleGeometry(3, 16), dark, 0, 24, 2.15);
    for (const x of [-2.4, 2.4]) arch(dark, x, 50, 0.6, 2, 4);
    // torres laterales y tres portales dorados
    for (const x of [-10, 10]) {
      box(g, white, 8, 30, 8, x, 15, -3);
      for (const y of [15, 30]) box(g, blue, 9, 0.9, 9, x, y, -3);
      spire(x, 30, -3, 3.6, 14);
      for (const sx of [-4, 4]) spire(x + sx, 30, 1, 0.8, 6);
      arch(dark, x, 18, 1.2, 3, 7);
    }
    for (const x of [-10, 0, 10]) {
      arch(blue, x, 0, x ? 1.1 : 2.1, 6, x ? 8 : 10);
      arch(door, x, 0, x ? 1.4 : 2.4, 4, x ? 7 : 9);
    }
    box(g, lambert(0x8fa0b5), 34, 14, 56, 0, -7, -20);          // atrio
    return g;
  }

  // ---------------- El Gato del Río (mira hacia +Z) ----------------
  function gato(race) {
    const g = new THREE.Group();
    const bronze = lambert(0x8a3f22, { emissive: 0x1c0a04 }), dark = lambert(0x3a1a0e);
    const ivory = lambert(0xf2e6c4, { emissive: 0x3a3424 });
    box(g, lambert(0xd9d3c6), 22, 2, 15, 0, 1, 0);
    box(g, lambert(0xefeae0), 18, 7, 11, 0, 5.5, 0);
    const plaque = textTexture(race, 512, 256, (c, w) => {
      c.fillStyle = "#24503a"; c.fillRect(0, 0, w, 256);
      c.fillStyle = "#f4e8b8"; c.font = "900 84px Arial, Helvetica, sans-serif";
      c.fillText("EL GATO", w / 2, 82); c.fillText("DEL RÍO", w / 2, 180);
    });
    put(g, new THREE.PlaneGeometry(6, 3), glow(0xffffff, { map: plaque }), 0, 5.5, 5.55);

    const ball = (mat, x, y, z, sx, sy, sz) => {
      const m = put(g, new THREE.SphereGeometry(1, 18, 14), mat, x, y, z);
      m.scale.set(sx, sy, sz);
      return m;
    };
    ball(bronze, 0, 15, -1, 5.2, 6.4, 4.2);                                  // ancas
    put(g, new THREE.CylinderGeometry(2.6, 4.6, 13, 16), bronze, -1.8, 19.5, 0);   // pecho
    for (const x of [-4.4, -0.8]) {
      put(g, new THREE.CylinderGeometry(1.1, 1.4, 11, 12), bronze, x, 14.5, 3);
      ball(bronze, x, 9.6, 3.8, 1.6, 0.9, 2);
    }
    ball(bronze, 2.6, 13.4, 1, 3.6, 4.4, 3.8);                               // muslo
    ball(bronze, -2, 29, 0.6, 5.6, 4.7, 3.8);                                // cabeza
    for (const s of [-1, 1]) {
      const ear = put(g, new THREE.ConeGeometry(2.1, 4.6, 4), bronze, -2 + s * 3.6, 34, 0.4);
      ear.rotation.z = -s * 0.25;
      put(g, new THREE.CircleGeometry(1.5, 24), ivory, -2 + s * 2.2, 30, 4.45);
      put(g, new THREE.CircleGeometry(0.5, 16), dark, -2 + s * 2.2, 30, 4.5);
      // bigotes enroscados
      put(g, new THREE.TorusGeometry(0.9, 0.16, 6, 20), dark, -2 + s * 2.2, 27, 4.2);
      put(g, new THREE.TorusGeometry(0.4, 0.14, 6, 14), dark, -2 + s * 2.2, 27, 4.25);
    }
    const nose = put(g, new THREE.ConeGeometry(0.9, 2.6, 4), dark, -2, 28.2, 4.4);
    nose.rotation.x = Math.PI;

    // cola que sube y remata en espiral
    const pts = [v3(1, 10, -2), v3(6.5, 11, 0), v3(8.6, 17, 0), v3(7, 23, 0), v3(6.4, 27, 0)];
    for (let i = 0; i <= 26; i++) {
      const k = i / 26, a = Math.PI - k * Math.PI * 3.5, r = 4.4 * (1 - k * 0.82);
      pts.push(v3(10.6 + Math.cos(a) * r, 29 + Math.sin(a) * r, 0));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    put(g, new THREE.TubeGeometry(curve, 160, 1.5, 10), bronze);
    return g;
  }

  // ---------------- Monumento de las trompetas, con el letrero CALI ----------------
  function trompetas(race) {
    const g = new THREE.Group();
    const gold = lambert(0xd4a843, { emissive: 0x3a2a08 });
    const tube = (a, b, r = 0.8) => {
      const m = put(g, new THREE.CylinderGeometry(r, r, a.distanceTo(b), 10), gold);
      m.position.copy(a).lerp(b, 0.5);
      m.quaternion.setFromUnitVectors(v3(0, 1, 0), b.clone().sub(a).normalize());
    };
    const bell = (x, y, z, rz) => {
      const m = put(g, new THREE.CylinderGeometry(0.9, 3.6, 5, 18, 1, true),
        lambert(0xe0b64c, { side: THREE.DoubleSide, emissive: 0x3a2a08 }), x, y, z);
      m.rotation.z = rz;
    };
    for (const [y, from] of [[28, -24], [21, -24], [13, -24]]) {
      tube(v3(from, y, 0), v3(14, y, 0));
      bell(from - 2.4, y, 0, -Math.PI / 2);
    }
    tube(v3(14, 28, 0), v3(19, 24.5, 0)); tube(v3(19, 24.5, 0), v3(14, 21, 0));
    for (const [x, top] of [[-12, 36], [0, 35], [10, 30]]) {
      tube(v3(x, 4, 0), v3(x, top, 0));
      bell(x, 2.6, 0, 0);
      for (const y of [top, top - 2.2]) put(g, new THREE.CylinderGeometry(1.7, 1.7, 0.9, 14), gold, x, y, 0);
    }
    tube(v3(24, 4, 0), v3(24, 24, 0)); tube(v3(24, 24, 0), v3(27, 27, 0));
    tube(v3(27, 27, 0), v3(32, 27, 0)); tube(v3(32, 27, 0), v3(35, 24, 0));
    tube(v3(35, 24, 0), v3(35, 4, 0));
    bell(24, 2.6, 0, 0); bell(35, 2.6, 0, 0);

    [..."CALI"].forEach((letter, i) => {
      const tex = textTexture(race, 128, 160, (c, w, h) => {
        c.font = "900 160px 'Arial Black', Arial, sans-serif";
        c.lineWidth = 8; c.strokeStyle = "#14141c"; c.strokeText(letter, w / 2, h / 2 + 8, w - 8);
        c.fillStyle = ["#1d3f9a", "#ffffff", "#d8262c", "#1f9d55"][i];
        c.fillText(letter, w / 2, h / 2 + 8, w - 8);
      });
      put(g, new THREE.PlaneGeometry(8, 10), glow(0xffffff, { map: tex, transparent: true, side: THREE.DoubleSide }),
        -22 + i * 8.2, 5.2, 9);
    });
    box(g, lambert(0xe9e4da), 36, 1.6, 3, -9.7, 0, 9);
    box(g, lambert(0xb9ab90), 72, 14, 26, 3, -7, 2);                         // plazoleta

    // el CAM: dos bloques con ventanería y el paso de arriba
    const win = textTexture(race, 128, 256, (c, w, h) => {
      c.fillStyle = "#d9c9a3"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#57503f";
      for (let x = 6; x < w; x += 14) for (let y = 8; y < h; y += 17) c.fillRect(x, y, 8, 12);
    });
    const front = lambert(0xffffff, { map: win });
    for (const x of [-18, 22]) box(g, front, 26, 56, 12, x, 28, -18);
    box(g, lambert(0x8d8478), 15, 9, 10, 2, 51, -18);
    box(g, lambert(0x8d8478), 15, 18, 10, 2, 9, -18);
    return g;
  }

  // ---------------- Cristo Rey en su cerro (mira hacia +Z) ----------------
  function cristoRey() {
    const g = new THREE.Group();
    const hill = lambert(0x4a7a36, { flatShading: true });
    const white = lambert(0xf2efe6, { emissive: 0x33302a }), shade = lambert(0xd5d0c2, { flatShading: true });
    put(g, new THREE.CylinderGeometry(16, 74, 62, 14, 3), hill, 0, 29, 0);
    put(g, new THREE.CylinderGeometry(15, 16, 2, 20), lambert(0xb9ab90), 0, 61, 0);
    const s = new THREE.Group();
    s.position.y = 62;
    s.scale.setScalar(1.6);                                                 // que se vea desde toda la pista
    put(s, new THREE.CylinderGeometry(5.5, 6.5, 9, 8), shade, 0, 4.5, 0);     // pedestal
    put(s, new THREE.CylinderGeometry(3.2, 5, 22, 16), white, 0, 20, 0);      // túnica
    box(s, white, 8, 8, 5, 0, 32, 0);
    for (const side of [-1, 1]) {
      box(s, white, 13, 3.2, 3, side * 9.5, 34, 0);                          // brazo
      box(s, shade, 5, 6, 2.2, side * 6, 30.5, 0);                           // manto
      box(s, white, 3, 1.6, 2, side * 17.4, 34, 0.2);                        // mano
    }
    put(s, new THREE.SphereGeometry(2.8, 14, 12), white, 0, 39, 0);
    put(s, new THREE.SphereGeometry(3, 14, 12), shade, 0, 39.4, -0.9);
    put(s, new THREE.ConeGeometry(1.7, 3, 8), shade, 0, 37, 1.4).rotation.x = Math.PI;
    g.add(s);
    return g;
  }

  // ---------------- MIO: troncal, estaciones y articulados azules ----------------
  function buildMio(race, Y, reserved) {
    const Z0 = -640, Z1 = 640, X = TRONCAL_X;
    box(race.scene, lambert(0x6a6b70), 32, 12, Z1 - Z0, X, Y - 6, 0);
    for (const s of [-1, 1]) {
      box(race.scene, lambert(0xf4c20d), 0.6, 0.2, Z1 - Z0, X + s * 4.6, Y + 0.1, 0);
      box(race.scene, lambert(0xd0d0d0), 0.8, 1.2, Z1 - Z0, X + s * 15.6, Y + 0.6, 0);
    }
    for (let z = Z0; z <= Z1; z += 24) reserved.push({ x: X, z, r: 17 });

    const steel = lambert(0xc3c9d1), roof = lambert(0xf2f4f7);
    const glass = lambert(0x8fc4e0, { transparent: true, opacity: 0.5 });
    const name = textTexture(race, 512, 96, (g, w, h) => {
      g.fillStyle = "#1565c0"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#ffffff"; g.font = "900 62px Arial, Helvetica, sans-serif";
      g.fillText("ESTACIÓN MIO", w / 2, h / 2 + 3, w - 20);
    });
    for (const z of [-150, 70, 250]) {
      box(race.scene, lambert(0x9a9a9d), 7, 2.4, 66, X, Y + 1.2, z);
      for (const s of [-1, 1]) box(race.scene, glass, 0.3, 6, 60, X + s * 3, Y + 5.4, z);
      for (let k = -30; k <= 30; k += 7.5) for (const s of [-1, 1]) box(race.scene, steel, 0.5, 8, 0.5, X + s * 3, Y + 6.4, z + k);
      box(race.scene, roof, 10, 0.9, 70, X, Y + 10.6, z);
      for (const [dx, ry] of [[5.05, Math.PI / 2], [-5.05, -Math.PI / 2]]) {
        put(race.scene, new THREE.PlaneGeometry(22, 3.4), glow(0xffffff, { map: name }), X + dx, Y + 9, z).rotation.y = ry;
      }
    }

    const side = lambert(0xffffff, {
      map: textTexture(race, 256, 64, (g, w, h) => {
        g.fillStyle = "#4ea5ea"; g.fillRect(0, 0, w, h);
        g.fillStyle = "#1c2430";
        for (let x = 8; x < w - 20; x += 32) g.fillRect(x, 8, 26, 26);
        g.fillStyle = "#ffffff"; g.font = "900 italic 24px Arial, Helvetica, sans-serif";
        g.fillText("MIO", w / 2, 50);
      }),
    });
    const route = textTexture(race, 256, 48, (g, w, h) => {
      g.fillStyle = "#101014"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#ffb02e"; g.font = "900 26px Arial, Helvetica, sans-serif";
      g.fillText("T31 UNIVERSIDADES", w / 2, h / 2 + 2, w - 12);
    });
    const blue = lambert(0x4ea5ea), dark = lambert(0x1c2430);
    const bus = (dir) => {
      const g = new THREE.Group();
      for (const i of [-1, 1]) {
        const z = i * 9.3;
        put(g, new THREE.BoxGeometry(6.4, 7, 17), [side, side, blue, dark, dark, dark], 0, 5.2, z);
        box(g, lambert(0xe6e9ee), 4, 0.8, 10, 0, 9.1, z);
        for (const sx of [-3, 3]) for (const sz of [-5.6, 5.6]) {
          put(g, new THREE.CylinderGeometry(1.5, 1.5, 0.9, 10), dark, sx, 1.5, z + sz).rotation.z = Math.PI / 2;
        }
      }
      box(g, dark, 5.6, 6, 1.8, 0, 5, 0);                                    // fuelle
      put(g, new THREE.PlaneGeometry(5.4, 1.1), glow(0xffffff, { map: route }), 0, 7.9, dir * 17.85)
        .rotation.y = dir > 0 ? 0 : Math.PI;
      return g;
    };
    const buses = [];
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const g = bus(dir);
        g.position.set(X + (dir < 0 ? 9.5 : -9.5), Y, -540 + i * 232 + (dir < 0 ? 0 : 90));
        race.scene.add(g);
        buses.push({ g, dir });
      }
    }
    race.animators.push((dt) => {
      for (const b of buses) {
        b.g.position.z += b.dir * dt * 38;
        if (b.g.position.z > 580) b.g.position.z -= 1160;
        if (b.g.position.z < -580) b.g.position.z += 1160;
      }
    });
  }

  // ---------------- MIO Cable (cabinas azules) ----------------
  function buildCable(race, land, reserved) {
    const half = race.sim.track.half;
    const a = v3(-190, 0, 340), b = v3(390, 0, 40);
    const along = (t) => a.clone().lerp(b, t);
    const HA = 40, HB = 66;
    let raise = 0;
    for (let t = 0; t <= 1; t += 0.01) {
      const p = along(t);
      raise = Math.max(raise, land.height(p.x, p.z) + 34 - (HA + (HB - HA) * t));
    }
    const cableY = (t) => HA + (HB - HA) * t + raise;
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), GAP = 7;
    const lane = (t, s) => along(t).add(v3(-dz / L * GAP * s, cableY(t), dx / L * GAP * s));
    const steel = lambert(0xc9ced6), wire = lambert(0x23252b), blue = lambert(0x2a78d8), glass = lambert(0x1d2b3a);
    for (const s of [-1, 1]) beam(race.scene, wire, lane(0, s), lane(1, s), 0.35);
    for (let i = 0; i <= 6; i++) {
      let t = i / 6, p = along(t);
      for (let k = 0; k < 20 && land.dist(p.x, p.z) < half + 8; k++) { t += 0.008; p = along(t); }
      if (t > 1.001) continue;
      const ground = land.height(p.x, p.z), top = cableY(t) + 1;
      const tower = new THREE.Group();
      put(tower, new THREE.CylinderGeometry(1, 1.8, top - ground, 8), steel, 0, (top + ground) / 2, 0);
      box(tower, steel, GAP * 2 + 3, 1, 1.6, 0, top, 0);
      tower.position.set(p.x, 0, p.z);
      tower.rotation.y = Math.atan2(dx, dz);
      race.scene.add(tower);
      reserved.push({ x: p.x, z: p.z, r: 8 });
    }
    const cabins = [];
    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group();
      box(g, wire, 0.4, 5, 0.4, 0, -2.5, 0);
      box(g, blue, 5.4, 1.2, 6.4, 0, -5.4, 0);
      box(g, glass, 5.2, 3, 6.2, 0, -7.4, 0);
      box(g, blue, 5.4, 2, 6.4, 0, -9.8, 0);
      g.rotation.y = Math.atan2(dx, dz);
      race.scene.add(g);
      cabins.push({ g, s: i % 2 ? 1 : -1, t: Math.floor(i / 2) / 7 });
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

  // ---------------- Barrios, edificios y palmeras ----------------
  function buildCity(race, land, reserved) {
    const half = race.sim.track.half;
    const free = (x, z, r) => reserved.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + r);
    const houses = [], roofs = [], towers = [], trees = [], trunks = [], leaves = [];
    const palm = (x, y, z) => {
      const h = 16 + Math.random() * 12;
      trunks.push({ x, y: y + h / 2 - 1, z, sy: h });
      for (let k = 0; k < 4; k++) leaves.push({ x, y: y + h - 1, z, sx: 12, sy: 0.6, sz: 2.2, ry: k * Math.PI / 4 });
    };
    const STEP = 20;
    for (let gx = -540; gx <= 540; gx += STEP) {
      for (let gz = -560; gz <= 560; gz += STEP) {
        const x = gx + (Math.random() - 0.5) * 7, z = gz + (Math.random() - 0.5) * 7;
        const { d, y } = land.probe(x, z);
        if (d < half + 24 || d > 280 || !free(x, z, 10)) continue;
        const ry = (Math.random() * 4 | 0) * Math.PI / 2 + (Math.random() - 0.5) * 0.3;
        const roll = Math.random();
        if (roll < 0.16) {
          const s = 3 + Math.random() * 3;
          trees.push({ x, y: y + s * 0.6, z, sx: s, sy: s, sz: s, color: pick([0x2f7d32, 0x3f9142, 0x6a9a2c, 0xf2b01e, 0xe8589a]) });
        } else if (roll < 0.24) {
          palm(x, y, z);
        } else if (roll < 0.33 && d > 60) {
          const h = 30 + Math.random() * 40;
          towers.push({ x, y: y + h / 2 - 3, z, sx: 12, sy: h, sz: 12, ry, color: pick([0xffffff, 0xf2d5bc, 0xd9a58a]) });
        } else if (roll < 0.85) {
          const w = 11 + Math.random() * 5, h = 7 + Math.random() * 6, dp = 11 + Math.random() * 4;
          houses.push({ x, y: y + h / 2 - 3, z, sx: w, sy: h + 6, sz: dp, ry, color: pick(CASAS) });
          roofs.push({ x, y: y + h + 1.6, z, sx: w * 1.1, sy: 3.4, sz: dp * 1.1, ry, color: pick([0xb5472f, 0xa8452c, 0xc4683c]) });
        }
      }
    }
    // palmeras a la orilla de la pista
    for (let i = 0; i < 72; i++) {
      const u = i / 72;
      if (inTunnel(race, u, 0.008)) continue;
      const { f, x, z } = race.sim.track.point(u, (half + 6.5) * (i % 2 ? 1 : -1));
      const { d, y } = land.probe(x, z);
      if (d < half + 5.5 || !free(x, z, 12)) continue;     // sin tapar monumentos ni tarimas
      palm(x, Math.min(y, f.pos.y), z);
    }

    const { instances } = Manizales;
    const unit = new THREE.BoxGeometry(1, 1, 1);
    const windows = (wall, cols, rows) => textTexture(race, 128, 256, (g, w, h) => {
      g.fillStyle = wall; g.fillRect(0, 0, w, h);
      const cw = w / cols, rh = h / rows;
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        g.fillStyle = Math.random() < 0.3 ? "#ffd27a" : "#3a4a5e";
        g.fillRect(i * cw + cw * 0.2, j * rh + rh * 0.25, cw * 0.6, rh * 0.5);
      }
    });
    instances(race.scene, unit, lambert(0xffffff, { map: windows("#ffffff", 4, 5) }), houses);
    const roofGeo = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4);
    roofGeo.rotateY(Math.PI / 4);
    instances(race.scene, roofGeo, lambert(0xffffff, { flatShading: true }), roofs);
    instances(race.scene, unit, lambert(0xffffff, { map: windows("#e6d6c4", 6, 16) }), towers);
    instances(race.scene, new THREE.IcosahedronGeometry(1, 0), lambert(0xffffff, { flatShading: true }), trees);
    instances(race.scene, new THREE.CylinderGeometry(0.4, 0.6, 1, 6), lambert(0xb8a98a), trunks);
    instances(race.scene, unit, lambert(0x2f8a3a), leaves);
  }

  // ---------------- Fondo: atardecer y Farallones al occidente (-X) ----------------
  function mountains(race) {
    const R = 900, TOP = 340, BOTTOM = -60, W = 2048, H = 512;
    const Y = (worldY) => H * (1 - (worldY - BOTTOM) / (TOP - BOTTOM));
    const tex = race._canvasTexture((g) => {
      for (let i = 0; i < 120; i++) {                       // nubes encendidas
        g.fillStyle = `rgba(${pick(["255,214,140", "255,160,110", "170,120,150"])},${0.2 + Math.random() * 0.35})`;
        g.beginPath();
        g.ellipse(Math.random() * W, Y(190 + Math.random() * 140), 30 + Math.random() * 100, 5 + Math.random() * 11, 0, 0, Math.PI * 2);
        g.fill();
      }
      // altura máxima en u = 0.75 del cilindro, que es el occidente
      const west = (x) => Math.max(0, Math.cos((x / W - 0.75) * Math.PI * 2));
      const ridge = (color, low, high, noise) => {
        const top = (x) => low + high * Math.pow(west(x), 0.7) * (0.8 + 0.2 * Math.sin(x / 47)) + noise * Math.sin(x / 19);
        g.fillStyle = color; g.beginPath(); g.moveTo(0, H);
        for (let x = 0; x <= W; x += 16) g.lineTo(x, Y(top(x)));
        g.lineTo(W, H); g.fill();
      };
      ridge("#8a6a86", 65, 200, 10);
      ridge("#7a5a3e", 40, 140, 8);
      ridge("#4f6b34", 22, 70, 6);
      for (let i = 0; i < 3000; i++) {                       // la ciudad en el valle
        g.fillStyle = pick(["#d9825a", "#f0d8b4", "#b4704e", "#ffe08a"]);
        g.fillRect(Math.random() * W, Y(-30 + Math.pow(Math.random(), 1.8) * 66), 4 + Math.random() * 5, 4);
      }
      for (let i = 0; i < 120; i++) {
        const x = Math.random() * W, h = 14 + Math.random() * Math.random() * 60;
        g.fillStyle = pick(["#c99a84", "#e8cdb4", "#a86a58"]);
        g.fillRect(x, Y(h), 8 + Math.random() * 7, Y(BOTTOM) - Y(h));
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
    const troncalY = track.frame(0).pos.y - 0.3;
    buildGround(race, land, troncalY);
    mountains(race);

    const reserved = race.landmarks = [];       // race.js no pone vallas delante
    const free = (x, z, r) => land.dist(x, z) > track.half + r &&
      reserved.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + r);
    // Monumento junto al punto u: en el claro más cercano, mirando a la pista
    const place = (object, u, side, dist, r, lift = 0) => {
      const want = track.point(u, side * (track.half + dist));
      for (let ring = 0; ring < 200; ring += 6) {
        for (let k = 0; k < 16; k++) {
          const x = want.x + Math.cos(k * Math.PI / 8) * ring, z = want.z + Math.sin(k * Math.PI / 8) * ring;
          if (!free(x, z, r)) continue;
          const road = track.frame(u).pos;
          object.position.set(x, Math.max(land.height(x, z), road.y) + lift, z);
          object.rotation.y = Math.atan2(road.x - x, road.z - z);
          race.scene.add(object);
          reserved.push({ x, z, r });
          return;
        }
      }
    };

    const couples = [];
    buildMio(race, troncalY, reserved);
    buildTunnels(race);
    buildCalleDelSabor(race, land, reserved, couples);
    buildStages(race, land, reserved, couples);

    const cerro = cristoRey();
    cerro.position.set(-105, land.height(-105, -355) - 2, -355);
    race.scene.add(cerro);
    reserved.push({ x: -105, z: -355, r: 74 });

    const iglesia = ermita(race);
    iglesia.scale.setScalar(1.25);
    place(iglesia, 0.29, -1, 38, 30, 1);
    place(gato(race), 0.515, 1, 24, 14);
    place(trompetas(race), 0.62, -1, 34, 26, 4);
    // otro gato para la otra mitad de la vuelta
    place(gato(race), 0.9, -1, 24, 14);

    buildDancers(race, couples);
    buildCable(race, land, reserved);
    buildCity(race, land, reserved);
  }

  return { build };
})();
