// Escenario de BOGOTÁ al atardecer: Plaza de Bolívar y La Candelaria, el centro
// lleno de edificios (con la Torre Colpatria en tricolor), el TransMilenio por
// su troncal, el TransMiCable sobre el barrio del sur, Salitre Mágico y los
// cerros orientales con Monserrate. race.js lo llama con Bogota.build(race)
// cuando el mundo trae features.bogota. Lo que se mueve se anota en
// race.animators.

const Bogota = (() => {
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

  // Barra delgada entre dos puntos
  function beam(parent, material, a, b, thick) {
    const mesh = put(parent, new THREE.BoxGeometry(thick, thick, a.distanceTo(b)), material);
    mesh.position.copy(a).lerp(b, 0.5);
    mesh.lookAt(b);
    return mesh;
  }
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const pick = (list) => list[(Math.random() * list.length) | 0];

  const TRONCAL_X = -282;                      // eje de la troncal de TransMilenio
  const BARRIO = [0xff4d5e, 0xff8a1f, 0xffd21f, 0x8ed81f, 0x1fbf8f, 0x25b7e8, 0x8e4fd0, 0xf0489a, 0xb9603f, 0xb9603f];
  const LADRILLO = [0xb4563a, 0xa84b32, 0xc46a48, 0x9c4a36, 0xd08a62];
  const COLONIAL = [0xfaf3e0, 0xfaf3e0, 0xf2c14e, 0xd9775a, 0x8fb8c9, 0xe8a0a0, 0xa9c78b];
  const TEJA = [0xa8452c, 0xb75532, 0x8f3b27];

  // ---------------- Suelo: asfalto y andenes en la ciudad, verde al oriente ------
  function buildGround(race, land) {
    const SIZE = 1500, SEGS = 190;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEGS, SEGS);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const city = new THREE.Color(0x625e5c), green = new THREE.Color(0x3f6b3a), c = new THREE.Color();
    const colors = [];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, Math.max(-0.2, land.height(x, z)));
      c.copy(city).lerp(green, Math.min(1, Math.max(0, (x - 320) / 90)));
      c.offsetHSL(0, 0, (Math.random() - 0.5) * 0.05);
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    race.scene.add(new THREE.Mesh(geo, lambert(0xffffff, { vertexColors: true })));
  }

  // ---------------- Texturas de fachada ----------------
  function windowsTexture(race, wall, glass, lit, cols, rows) {
    return race._canvasTexture((g, w, h) => {
      g.fillStyle = wall; g.fillRect(0, 0, w, h);
      const cw = w / cols, rh = h / rows;
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          g.fillStyle = Math.random() < 0.22 ? lit : glass;
          g.fillRect(i * cw + cw * 0.2, j * rh + rh * 0.22, cw * 0.62, rh * 0.55);
        }
      }
    }, 128, 256);
  }

  function colonialTexture(race) {
    return race._canvasTexture((g, w, h) => {
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#35603f";                                    // carpintería verde
      for (const x of [12, 88]) { g.fillRect(x, 14, 28, 40); g.fillRect(x, 82, 28, 34); }
      g.fillRect(50, 14, 28, 40);
      g.fillStyle = "#ffe3a0";
      for (const x of [17, 55, 93]) g.fillRect(x, 19, 18, 30);
      g.fillStyle = "#5a3524";
      g.fillRect(2, 52, w - 4, 7);                                // balcón corrido
      for (let x = 4; x < w; x += 9) g.fillRect(x, 40, 3, 14);
      g.fillRect(48, 78, 32, 50);                                 // portón
      g.fillStyle = "#8d8478"; g.fillRect(0, 118, w, 10);         // zócalo de piedra
    }, 128, 128);
  }

  // ---------------- Ciudad ----------------
  function buildCity(race, land, reserved) {
    const half = race.sim.track.half;
    const free = (x, z, r) => reserved.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + r);
    const colonial = [], tejas = [], barrio = [], losas = [], ladrillo = [], vidrio = [], oficinas = [], copas = [];

    const STEP = 21;
    for (let gx = -546; gx <= 340; gx += STEP) {
      for (let gz = -567; gz <= 567; gz += STEP) {
        const x = gx + (Math.random() - 0.5) * 5, z = gz + (Math.random() - 0.5) * 5;
        const { d, y } = land.probe(x, z);
        if (d < half + 16 || !free(x, z, 10)) continue;
        const ry = (Math.random() - 0.5) * 0.12;
        const w = 12 + Math.random() * 5, dp = 12 + Math.random() * 5;
        const block = (list, h, color) =>
          list.push({ x, y: y + h / 2 - 3, z, sx: w, sy: h + 6, sz: dp, ry, color });
        if (Math.random() < 0.07) {
          const s = 3 + Math.random() * 2.5;
          copas.push({ x, y: y + s * 0.7, z, sx: s, sy: s, sz: s, color: pick([0x2f6f34, 0x3f8142, 0x5f8a2c]) });
        } else if (z < -125 && x > -215 && x < 215 && d < 120) {      // La Candelaria
          const h = 8 + Math.random() * 4;
          block(colonial, h, pick(COLONIAL));
          tejas.push({ x, y: y + h + 2, z, sx: w * 1.12, sy: 4.2, sz: dp * 1.12, ry, color: pick(TEJA) });
        } else if (z > 235 && d < 200) {                              // barrio del sur
          const h = 6 + Math.random() * 6;
          block(barrio, h, pick(BARRIO));
          losas.push({ x, y: y + h + 0.4, z, sx: w + 1, sy: 0.8, sz: dp + 1, ry, color: pick([0x9aa3ab, 0x7d858e, 0xb5472f]) });
        } else if (d < 45) {                                          // cerca: edificios bajos
          block(ladrillo, 10 + Math.random() * 10, pick(LADRILLO));
        } else if (Math.random() < (x > 40 && x < 320 && z > -90 && z < 130 ? 0.55 : 0.13)) {   // centro
          const h = 45 + Math.random() * 55;
          block(Math.random() < 0.5 ? vidrio : oficinas, h, pick([0xffffff, 0xf2e2d0, 0xdce8f2]));
        } else {
          block(ladrillo, 12 + Math.random() * (Math.random() < 0.15 ? 40 : 16), pick(LADRILLO));
        }
      }
    }

    const { instances } = Manizales;
    const unit = new THREE.BoxGeometry(1, 1, 1);
    const facade = (tex) => lambert(0xffffff, { map: tex });
    instances(race.scene, unit, facade(colonialTexture(race)), colonial);
    const roofGeo = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4);
    roofGeo.rotateY(Math.PI / 4);
    instances(race.scene, roofGeo, lambert(0xffffff, { flatShading: true }), tejas);
    instances(race.scene, unit, facade(windowsTexture(race, "#ffffff", "#3a4a5e", "#ffd98a", 4, 5)), barrio);
    instances(race.scene, unit, lambert(0xffffff), losas);
    instances(race.scene, unit, facade(windowsTexture(race, "#f4ede6", "#3d4759", "#ffd27a", 5, 10)), ladrillo);
    instances(race.scene, unit, facade(windowsTexture(race, "#5c7f9e", "#9fc6e0", "#ffe2a0", 7, 20)), vidrio);
    instances(race.scene, unit, facade(windowsTexture(race, "#d9d2c6", "#2f3f55", "#ffcf70", 6, 18)), oficinas);
    instances(race.scene, new THREE.IcosahedronGeometry(1, 0), lambert(0xffffff, { flatShading: true }), copas);
  }

  // ---------------- Torres emblemáticas ----------------
  // Torre Colpatria: esbelta y con la bandera encendida en la fachada.
  function colpatria(race) {
    const g = new THREE.Group();
    const flag = race._canvasTexture((c, w, h) => {
      c.fillStyle = "#1c2130"; c.fillRect(0, 0, w, h);
      for (let x = 4; x < w; x += 16) {
        for (const [color, from, to] of [["#fcd116", 0.02, 0.5], ["#2b62d9", 0.5, 0.74], ["#e0252f", 0.74, 0.98]]) {
          c.fillStyle = color; c.fillRect(x, h * from, 8, h * (to - from));
        }
      }
    }, 128, 512);
    box(g, glow(0xffffff, { map: flag }), 24, 150, 24, 0, 75, 0);
    box(g, lambert(0x2a3040), 26, 6, 26, 0, 153, 0);
    box(g, lambert(0x8a93a6), 1, 24, 1, 0, 168, 0);
    box(g, lambert(0x2a3040), 30, 16, 30, 0, -2, 0);
    return g;
  }

  // Torre de vidrio dorado con la punta facetada
  function goldenTower(race) {
    const g = new THREE.Group();
    const tex = windowsTexture(race, "#b98a3e", "#f4cf7a", "#fff0c0", 8, 28);
    put(g, new THREE.CylinderGeometry(14, 17, 140, 6), lambert(0xffffff, { map: tex }), 0, 66, 0);
    put(g, new THREE.ConeGeometry(14, 30, 6), lambert(0xd9a84e, { flatShading: true }), 0, 151, 0);
    return g;
  }

  // Torre escalonada blanca
  function steppedTower(race) {
    const g = new THREE.Group();
    const mat = lambert(0xffffff, { map: windowsTexture(race, "#e8e4dc", "#46607c", "#ffd98a", 6, 20) });
    box(g, mat, 30, 80, 20, 0, 36, 0);
    box(g, mat, 22, 40, 18, -3, 96, 0);
    box(g, mat, 13, 26, 14, -5, 129, 0);
    return g;
  }

  // ---------------- Plaza de Bolívar (fachada hacia +Z) ----------------
  function plaza(race) {
    const g = new THREE.Group();
    const stone = lambert(0xcdb183), trim = lambert(0xe6d3a8), shade = lambert(0x9c8058);
    const dark = lambert(0x33271d), slate = lambert(0x5b6068, { flatShading: true });
    const brick = lambert(0x9e3d32, { flatShading: true });
    const arch = (x, y, z, w, h) => {
      box(g, dark, w, h, 0.4, x, y + h / 2, z);
      put(g, new THREE.CircleGeometry(w / 2, 14, 0, Math.PI), dark, x, y + h, z + 0.22);
    };
    const dome = (x, y, z, r, mat) => {
      put(g, new THREE.CylinderGeometry(r, r, r * 0.6, 14), trim, x, y + r * 0.3, z);
      put(g, new THREE.SphereGeometry(r * 1.02, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat, x, y + r * 0.6, z);
      box(g, trim, r * 0.3, r * 0.5, r * 0.3, x, y + r * 1.75, z);
      box(g, dark, 0.4, 3, 0.4, x, y + r * 2.1 + 1, z);
    };

    // Catedral Primada: cuerpo, frontón y dos campanarios
    box(g, stone, 40, 34, 22, -38, 17, -11);
    for (const y of [15, 34]) box(g, trim, 42, 1.6, 24, -38, y, -11);
    const front = new THREE.Shape();
    front.moveTo(-12, 0); front.lineTo(12, 0); front.lineTo(0, 9); front.closePath();
    put(g, new THREE.ExtrudeGeometry(front, { depth: 3, bevelEnabled: false }), stone, -38, 34.5, -3);
    box(g, dark, 0.5, 5, 0.5, -38, 46, -1.5);
    box(g, dark, 2.6, 0.5, 0.5, -38, 47, -1.5);
    for (const x of [-48, -38, -28]) arch(x, 0, 0.3, x === -38 ? 6 : 4.5, x === -38 ? 9 : 7);
    arch(-38, 20, 0.3, 5, 6);
    for (let x = -50; x <= -26; x += 4) box(g, shade, 0.8, 30, 0.6, x + 2, 16, 0.2);
    for (const x of [-60, -16]) {
      box(g, stone, 14, 40, 14, x, 20, -7);
      for (const y of [15, 34, 40]) box(g, trim, 15.5, 1.4, 15.5, x, y, -7);
      box(g, stone, 11, 14, 11, x, 47, -7);
      arch(x, 42, -1.3, 4, 6);
      box(g, trim, 12.5, 1.2, 12.5, x, 54.5, -7);
      box(g, stone, 7, 7, 7, x, 58.5, -7);
      arch(x, 56, -3.3, 2.6, 3);
      dome(x, 62, -7, 4.2, slate);
      put(g, new THREE.CircleGeometry(2.4, 20), lambert(0xf4f1e6), x, 29, 0.3);
    }

    // Casa amarilla y Capilla del Sagrario (cúpula roja)
    box(g, lambert(0xefdca0), 18, 24, 16, 0, 12, -8);
    for (const y of [6, 14, 20]) for (let x = -6; x <= 6; x += 4) box(g, lambert(0x35603f), 2, 3.4, 0.3, x, y, 0.1);
    box(g, stone, 24, 34, 18, 21, 17, -9);
    arch(21, 0, 0.3, 7, 10);
    box(g, trim, 10, 8, 0.6, 21, 21, 0.2);
    for (const x of [13, 29]) {
      box(g, stone, 6, 8, 4, x, 38, -3);
      arch(x, 35, -0.9, 2.4, 4);
      dome(x, 42, -3, 2.4, slate);
    }
    dome(34, 36, -20, 9, brick);

    // Palacio de piedra con hileras de ventanas
    box(g, stone, 62, 28, 20, 64, 14, -10);
    box(g, trim, 64, 1.8, 22, 64, 28.5, -10);
    box(g, trim, 64, 1, 22, 64, 11, -10);
    for (const y of [5.5, 16, 23]) for (let x = 38; x <= 92; x += 6) box(g, dark, 2.6, 4, 0.3, x, y, 0.1);
    arch(64, 0, 0.5, 7, 7);
    for (let x = 36; x <= 92; x += 7) box(g, trim, 1, 2.4, 1, x, 30.4, -1);

    // explanada, estatua de Bolívar, faroles y palomas
    box(g, lambert(0xb9ab90), 178, 12, 34, 10, -6, 6);
    box(g, lambert(0x8d8478), 178, 12, 24, 10, -6, -12);
    const bronze = lambert(0x3f5a4c, { flatShading: true });
    box(g, trim, 5, 7, 5, 4, 3.5, 17);
    put(g, new THREE.CylinderGeometry(1, 1.5, 7, 8), bronze, 4, 10.5, 17);
    put(g, new THREE.SphereGeometry(1.1, 8, 6), bronze, 4, 15, 17);
    box(g, bronze, 0.4, 5, 0.4, 5.6, 11.5, 17).rotation.z = -0.5;
    for (const x of [-64, -24, 36, 90]) {
      box(g, dark, 0.6, 11, 0.6, x, 5.5, 17);
      for (const s of [-1.4, 1.4]) put(g, new THREE.SphereGeometry(0.9, 8, 6), glow(0xffe9b0), x + s, 11, 17);
    }
    const pigeon = lambert(0x80848f);
    for (let i = 0; i < 70; i++) {
      box(g, pigeon, 0.7, 0.6, 1, -55 + Math.random() * 130, 0.3, 8 + Math.random() * 14).rotation.y = Math.random() * 6;
    }
    return g;
  }

  // ---------------- Salitre Mágico ----------------
  function park(race, x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const white = lambert(0xf2f4f7), grey = lambert(0x77777d);
    put(g, new THREE.CylinderGeometry(78, 80, 8, 32), grey, 0, -3.6, 0);

    // montaña rusa blanca: subida, caída y dos rizos
    const pts = [
      v3(-62, 6, 48), v3(-62, 30, 8), v3(-55, 44, -28), v3(-34, 8, -50),
      v3(-12, 6, -48), v3(2, 22, -44), v3(-4, 36, -40), v3(-18, 22, -36), v3(-2, 7, -32),
      v3(14, 8, -30), v3(28, 24, -26), v3(22, 36, -22), v3(8, 22, -18), v3(26, 7, -14),
      v3(46, 16, -30), v3(62, 26, -6), v3(50, 12, 18), v3(22, 20, 30), v3(-8, 9, 22),
      v3(-30, 18, 40), v3(-50, 6, 56),
    ];
    const curve = new THREE.CatmullRomCurve3(pts, true, "catmullrom", 0.5);
    for (const off of [0, 2.4]) {
      const rail = put(g, new THREE.TubeGeometry(curve, 260, 0.55, 5, true), white);
      rail.position.y = off;
    }
    for (let i = 0; i < 60; i++) {
      const p = curve.getPointAt(i / 60);
      box(g, white, 0.6, p.y, 0.6, p.x, p.y / 2, p.z);
    }
    const cart = new THREE.Group();
    box(cart, lambert(0xd8262c), 3.6, 2.4, 6, 0, 3.6, 0);
    g.add(cart);
    let t = 0;
    race.animators.push((dt) => {
      t = (((t + dt * 0.07) % 1) + 1) % 1;         // dt puede llegar negativo
      cart.position.copy(curve.getPointAt(t));
      cart.lookAt(curve.getPointAt((t + 0.01) % 1).add(g.position));
    });

    // rueda de la fortuna que gira
    const R = 24, wheel = new THREE.Group();
    wheel.position.set(34, R + 7, 40);
    put(wheel, new THREE.TorusGeometry(R, 0.6, 6, 40), white);
    const cars = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      box(wheel, white, R, 0.35, 0.35, Math.cos(a) * R / 2, Math.sin(a) * R / 2, 0).rotation.z = a;
      const car = box(wheel, lambert(BARRIO[i % 8]), 4, 3.4, 4, Math.cos(a) * R, Math.sin(a) * R, 0);
      cars.push(car);
    }
    g.add(wheel);
    for (const s of [-1, 1]) beam(g, grey, v3(34 + s * 12, 0, 40), v3(34, R + 7, 40), 1.2);
    race.animators.push((dt) => {
      wheel.rotation.z += dt * 0.3;
      for (const c of cars) c.rotation.z = -wheel.rotation.z;
    });

    // carpas a rayas y castillo
    const stripes = race._canvasTexture((c, w, h) => {
      for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? "#ffffff" : "#2f62c4"; c.fillRect(i * w / 16, 0, w / 16, h); }
    }, 256, 32);
    for (const [px, pz, r] of [[-20, 4, 10], [2, 56, 8], [-28, 66, 6], [56, 16, 7]]) {
      put(g, new THREE.CylinderGeometry(r * 0.8, r * 0.8, 6, 16), lambert(0xf0c040), px, 3, pz);
      put(g, new THREE.ConeGeometry(r, r * 0.7, 16), lambert(0xffffff, { map: stripes }), px, 6 + r * 0.35, pz);
    }
    const wall = lambert(0x9aa0a8), roof = lambert(0x3f4f8a, { flatShading: true });
    box(g, wall, 20, 14, 8, -44, 7, 20);
    box(g, lambert(0x2b2220), 6, 8, 0.4, -44, 4, 24.2);
    for (const px of [-55, -33]) {
      put(g, new THREE.CylinderGeometry(4, 4, 22, 10), wall, px, 11, 20);
      put(g, new THREE.ConeGeometry(5, 9, 10), roof, px, 26.5, 20);
    }
    return g;
  }

  // ---------------- TransMilenio ----------------
  function busTexture(race, body) {
    return race._canvasTexture((g, w, h) => {
      g.fillStyle = body; g.fillRect(0, 0, w, h);
      g.fillStyle = "#1c2430";
      for (let x = 8; x < w - 20; x += 32) g.fillRect(x, 10, 26, 24);
      g.fillStyle = "#ffffff";
      g.font = "900 italic 17px Arial, Helvetica, sans-serif"; g.textAlign = "center";
      g.fillText("TransMilenio", w / 2, 54);
    }, 256, 64);
  }

  function bus(race, body, sections) {
    const g = new THREE.Group();
    const color = lambert(new THREE.Color(body).getHex()), dark = lambert(0x1c2430);
    const side = lambert(0xffffff, { map: busTexture(race, body) });
    const LEN = 17;
    for (let i = 0; i < sections; i++) {
      const z = (i - (sections - 1) / 2) * (LEN + 1.6);
      put(g, new THREE.BoxGeometry(6.4, 7, LEN), [side, side, color, dark, dark, dark], 0, 5.2, z);
      box(g, lambert(0xd9d9d9), 4, 0.8, LEN * 0.6, 0, 9.1, z);
      for (const sx of [-3, 3]) for (const sz of [-LEN * 0.33, LEN * 0.33]) {
        put(g, new THREE.CylinderGeometry(1.5, 1.5, 0.9, 10), dark, sx, 1.5, z + sz).rotation.z = Math.PI / 2;
      }
      if (i) box(g, dark, 5.6, 6, 1.8, 0, 5, z - LEN / 2 - 0.8);      // fuelle
    }
    return g;
  }

  function signTexture(race, text, bg) {
    return race._canvasTexture((g, w, h) => {
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.fillStyle = "#ffffff"; g.textAlign = "center"; g.textBaseline = "middle";
      g.font = "900 italic 104px Arial, Helvetica, sans-serif";
      g.fillText(text, w / 2, h / 2 + 6, w - 40);
    }, 1024, 160);
  }

  function buildTransmilenio(race, reserved) {
    const track = race.sim.track;
    const Y = track.frame(0).pos.y - 0.3;                 // a la altura de la recta
    const Z0 = -640, Z1 = 640, X = TRONCAL_X;
    box(race.scene, lambert(0x55565c), 32, 12, Z1 - Z0, X, Y - 6, 0);
    for (const s of [-1, 1]) {
      box(race.scene, lambert(0xf4c20d), 0.6, 0.2, Z1 - Z0, X + s * 4.6, Y + 0.1, 0);
      box(race.scene, lambert(0xc9c9c9), 0.8, 1.2, Z1 - Z0, X + s * 15.6, Y + 0.6, 0);
    }
    for (let z = Z0; z <= Z1; z += 24) reserved.push({ x: X, z, r: 17 });

    // estaciones en el separador
    const steel = lambert(0x9aa4ad), roof = lambert(0x6d747d), glass = lambert(0x8fc4e0, { transparent: true, opacity: 0.5 });
    for (const z of [-190, 40, 270]) {
      box(race.scene, lambert(0x8d8d90), 7, 2.4, 70, X, Y + 1.2, z);
      for (const s of [-1, 1]) box(race.scene, glass, 0.3, 6, 64, X + s * 3, Y + 5.4, z);
      for (let k = -32; k <= 32; k += 8) for (const s of [-1, 1]) box(race.scene, steel, 0.5, 7, 0.5, X + s * 3, Y + 5.9, z + k);
      box(race.scene, roof, 9, 1, 72, X, Y + 10, z);
      box(race.scene, lambert(0xc8102e), 9.4, 0.8, 72.4, X, Y + 9.2, z);
    }

    // articulados rojos, biarticulados y uno amarillo, en ambos sentidos
    const fleet = [["#d0141f", 3], ["#d0141f", 2], ["#f2c200", 1], ["#d0141f", 2], ["#d0141f", 3], ["#d0141f", 2]];
    const buses = [];
    for (const dir of [-1, 1]) {
      fleet.forEach(([color, sections], i) => {
        const g = bus(race, color, sections);
        g.position.set(X + (dir < 0 ? 9.5 : -9.5), Y, -560 + i * 190 + (dir < 0 ? 0 : 80));
        race.scene.add(g);
        buses.push({ g, dir });
      });
    }
    race.animators.push((dt) => {
      for (const b of buses) {
        b.g.position.z += b.dir * dt * 38;
        if (b.g.position.z > 580) b.g.position.z -= 1160;
        if (b.g.position.z < -580) b.g.position.z += 1160;
      }
    });
  }

  // ---------------- Pórtico sobre la pista ----------------
  function gantry(race, u, text, bg) {
    const track = race.sim.track;
    const g = new THREE.Group();
    const X = track.half + 5.5, W = X * 2 + 3;
    const post = lambert(0x3a3f4a);
    for (const s of [-1, 1]) box(g, post, 2, 28, 2, s * X, 10, 0);
    box(g, post, W, 8.4, 1.6, 0, 23, 0);
    const mat = glow(0xffffff, { map: signTexture(race, text, bg) });
    for (const [z, ry] of [[-0.9, Math.PI], [0.9, 0]]) put(g, new THREE.PlaneGeometry(W - 2, 7), mat, 0, 23, z).rotation.y = ry;
    const f = track.frame(u);
    g.position.copy(f.pos);
    g.rotation.y = Math.atan2(f.tangent.x, f.tangent.z);
    race.scene.add(g);
  }

  // ---------------- TransMiCable (cabinas rojas y negras) ----------------
  function buildCable(race, land, reserved) {
    const half = race.sim.track.half;
    const a = v3(-200, 0, 400), b = v3(400, 0, 230);
    const along = (t) => a.clone().lerp(b, t);
    const HA = 36, HB = 62;
    let raise = 0;
    for (let t = 0; t <= 1; t += 0.01) {
      const p = along(t);
      raise = Math.max(raise, land.height(p.x, p.z) + 34 - (HA + (HB - HA) * t));
    }
    const cableY = (t) => HA + (HB - HA) * t + raise;
    const dirx = b.x - a.x, dirz = b.z - a.z, L = Math.hypot(dirx, dirz), GAP = 7;
    const lane = (t, s) => along(t).add(v3(-dirz / L * GAP * s, cableY(t), dirx / L * GAP * s));
    const steel = lambert(0xc9ced6), wire = lambert(0x23252b), red = lambert(0xc8102e), black = lambert(0x17181c);

    for (const s of [-1, 1]) beam(race.scene, wire, lane(0, s), lane(1, s), 0.35);
    for (let i = 0; i <= 6; i++) {
      let t = i / 6, p = along(t);
      for (let k = 0; k < 20 && land.dist(p.x, p.z) < half + 8; k++) { t += 0.008; p = along(t); }
      if (t > 1.001) continue;
      const ground = land.height(p.x, p.z), top = cableY(t) + 1;
      const tower = new THREE.Group();
      put(tower, new THREE.CylinderGeometry(1, 1.8, top - ground, 8), steel, 0, (top + ground) / 2, 0);
      box(tower, red, GAP * 2 + 3, 1.2, 2, 0, top, 0);
      tower.position.set(p.x, 0, p.z);
      tower.rotation.y = Math.atan2(dirx, dirz);
      race.scene.add(tower);
      reserved.push({ x: p.x, z: p.z, r: 8 });
    }
    const cabins = [];
    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group();
      box(g, wire, 0.4, 5, 0.4, 0, -2.5, 0);
      box(g, red, 5.6, 1.2, 6.6, 0, -5.4, 0);
      box(g, black, 5.2, 3.6, 6.2, 0, -7.6, 0);
      box(g, red, 5.6, 1.2, 6.6, 0, -9.8, 0);
      g.rotation.y = Math.atan2(dirx, dirz);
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

  // ---------------- Fondo: cerros orientales al +X, sabana al resto ------------
  function mountains(race) {
    const R = 900, TOP = 340, BOTTOM = -60, W = 2048, H = 512;
    const Y = (worldY) => H * (1 - (worldY - BOTTOM) / (TOP - BOTTOM));
    const tex = race._canvasTexture((g) => {
      for (let i = 0; i < 130; i++) {                       // nubes
        g.fillStyle = `rgba(${pick(["255,236,215", "255,190,150", "120,125,160"])},${0.15 + Math.random() * 0.3})`;
        g.beginPath();
        g.ellipse(Math.random() * W, Y(190 + Math.random() * 140), 30 + Math.random() * 100, 6 + Math.random() * 12, 0, 0, Math.PI * 2);
        g.fill();
      }
      // altura de los cerros: máxima en u = 0.25 (que es +X en el cilindro)
      const east = (x) => Math.max(0, Math.cos((x / W - 0.25) * Math.PI * 2));
      const ridge = (color, low, high, noise) => {
        const top = (x) => low + high * Math.pow(east(x), 0.6) * (0.85 + 0.15 * Math.sin(x / 61)) + noise * Math.sin(x / 23);
        g.fillStyle = color; g.beginPath(); g.moveTo(0, H);
        for (let x = 0; x <= W; x += 16) g.lineTo(x, Y(top(x)));
        g.lineTo(W, H); g.fill();
        return top;
      };
      ridge("#66709a", 55, 260, 8);
      const top = ridge("#2f5a46", 30, 205, 6);
      for (let i = 0; i < 2600; i++) {                       // bosque de los cerros
        const x = W * (0.02 + Math.random() * 0.46), h = top(x);
        g.fillStyle = pick(["#24493a", "#3c6b4e", "#4b7650"]);
        g.fillRect(x, Y(h * (0.25 + Math.random() * 0.72)), 4 + Math.random() * 6, 4);
      }
      // santuarios: Monserrate y Guadalupe
      for (const [x, s] of [[W * 0.2, 1.3], [W * 0.31, 0.8]]) {
        const base = Y(top(x)) + 4;
        g.fillStyle = "#fdf8ee";
        g.fillRect(x - 16 * s, base - 16 * s, 32 * s, 16 * s);
        g.fillRect(x + 8 * s, base - 30 * s, 8 * s, 30 * s);
        g.fillStyle = "#b5472f";
        g.beginPath(); g.moveTo(x - 18 * s, base - 16 * s); g.lineTo(x, base - 26 * s); g.lineTo(x + 8 * s, base - 16 * s); g.fill();
      }
      for (let i = 0; i < 3200; i++) {                       // ciudad hasta el horizonte
        g.fillStyle = pick(["#b4563a", "#c97f5c", "#e8d3b0", "#8f8a96", "#ffd27a"]);
        g.fillRect(Math.random() * W, Y(-30 + Math.pow(Math.random(), 1.8) * 70), 4 + Math.random() * 5, 4);
      }
      for (let i = 0; i < 130; i++) {                        // edificios lejanos
        const x = Math.random() * W, h = 14 + Math.random() * Math.random() * 70;
        g.fillStyle = pick(["#a98f86", "#8c93a8", "#c4886a", "#d8cbbd"]);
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
    buildGround(race, land);
    mountains(race);

    const reserved = race.landmarks = [];       // race.js no pone vallas delante
    // Primero los monumentos: los edificios ocupan lo que sobre.
    const place = (object, x, z, ry = 0) => {
      object.position.set(x, land.height(x, z), z);
      object.rotation.y = ry;
      race.scene.add(object);
      return object;
    };

    // Plaza de Bolívar, mirando a la subida de La Candelaria
    place(plaza(race), -88, -165, Math.PI).position.y += 2;
    for (let x = -185; x <= 0; x += 22) reserved.push({ x, z: -168, r: 28 });

    race.scene.add(park(race, -105, land.height(-105, 25) + 1, 25));
    reserved.push({ x: -105, z: 25, r: 82 });

    for (const [make, x, z] of [[colpatria, 172, -28], [goldenTower, 150, 98], [steppedTower, 12, 72]]) {
      place(make(race), x, z);
      reserved.push({ x, z, r: 22 });
    }

    buildTransmilenio(race, reserved);
    gantry(race, 85 / track.length, "BOGOTÁ", "#1b3f8f");
    gantry(race, 300 / track.length, "TransMilenio", "#c8102e");
    buildCable(race, land, reserved);
    buildCity(race, land, reserved);
  }

  return { build };
})();
