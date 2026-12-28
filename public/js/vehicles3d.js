// Modelos 3D de los vehículos: balinera, mazamorra, mototaxi y domi.
// Todos miran a +Z y apoyan en y = 0. El conductor (characters3d.js) va sentado
// con las manos en (±0.33, 1.4, 0.58) y los pies en (±0.27, 0.8, 1.22), así que
// cada vehículo pone su timón y su silla alrededor de esos puntos.
//
// build(group, { paint, accent, woodTexture }) recibe `paint` con el color del
// jugador (o null para los colores originales, que son los de los rivales) y
// devuelve { wheels, driver, tall }: las ruedas que giran (userData.steer =
// dirección), la escala del conductor y si es tan alto que puede tapar la cámara.

const Vehicles3D = (() => {
  const { mat, add, ball, rbox, limb, bake, canvasTex } = Characters3D.tools;

  const black = () => mat("#1a1a1d");
  const metal = () => mat("#8a9099", { emissive: 0x151619 });
  const chrome = () => mat("#c3c8cf", { emissive: 0x26282c });

  // ---------------- Piezas comunes ----------------
  // Rueda que gira sobre X. spokes: radios; thick: grosor de cada radio.
  function wheel(group, { x, y, z, r, tube, rim, spoke = rim, spokes = 0, thick = 0.02, disc = null, steer = false }) {
    const w = new THREE.Group();
    const tire = new THREE.TorusGeometry(r, tube, 10, 28);
    tire.rotateY(Math.PI / 2);
    add(w, tire, black());
    const ring = new THREE.TorusGeometry(r - tube, 0.035, 6, 28);
    ring.rotateY(Math.PI / 2);
    add(w, ring, rim);
    if (disc) {
      const g = new THREE.CylinderGeometry(r - tube, r - tube, tube, 20);
      g.rotateZ(Math.PI / 2);
      add(w, g, disc);
    }
    const hub = new THREE.CylinderGeometry(0.09, 0.09, tube * 2.2, 10);
    hub.rotateZ(Math.PI / 2);
    add(w, hub, metal());
    for (let i = 0; i < spokes; i++) {   // se ve el giro
      const a = (i / spokes) * Math.PI * 2, len = r - tube;
      const s = add(w, new THREE.BoxGeometry(thick, len, thick), spoke,
        0, Math.cos(a) * len / 2, Math.sin(a) * len / 2);
      s.rotation.x = a;
    }
    bake(w, []);
    w.position.set(x, y, z);
    w.rotation.order = "YXZ";   // primero apunta la dirección y luego rueda
    w.userData.steer = steer;
    group.add(w);
    return w;
  }

  // Guardabarros: arco sobre una rueda de radio r
  function fender(group, material, r, x, y, z, width = 2.6, arc = 0.7) {
    const g = new THREE.TorusGeometry(r, 0.06, 6, 20, Math.PI * arc);
    g.rotateZ(Math.PI * (1 - arc) / 2);
    g.rotateY(Math.PI / 2);
    add(group, g, material, x, y, z).scale.x = width;
  }

  // Letrero pintado en un plano. ry: hacia dónde mira.
  function sign(group, lines, w, h, x, y, z, ry, color, background) {
    const tex = canvasTex(512, Math.round(512 * h / w), (g, cw, ch) => {
      if (background) { g.fillStyle = background; g.fillRect(0, 0, cw, ch); }
      g.fillStyle = color;
      g.textAlign = "center"; g.textBaseline = "middle";
      const size = Math.min(ch / (lines.length + 0.15), 130);
      g.font = `900 ${size}px Arial, Helvetica, sans-serif`;
      lines.forEach((t, i) => g.fillText(t, cw / 2, ch / 2 + (i - (lines.length - 1) / 2) * size, cw * 0.94));
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshLambertMaterial({ map: tex, transparent: true, emissive: 0x222222, emissiveMap: tex });
    add(group, new THREE.PlaneGeometry(w, h), m, x, y, z).rotation.y = ry;
  }

  const shade = (hex, k) => "#" + new THREE.Color(hex).multiplyScalar(k).getHexString();

  // ---------------- Carro de balineras ----------------
  function balinera(group, { paint, accent, woodTexture }) {
    const wood = woodTexture ? new THREE.MeshLambertMaterial({ map: woodTexture }) : mat("#8a5a2b");
    if (woodTexture) { woodTexture.wrapS = woodTexture.wrapT = THREE.RepeatWrapping; woodTexture.repeat.set(0.7, 0.7); }
    const body = mat(paint || "#f0c22c", { emissive: paint ? 0x0c0c0c : 0x241a00 });
    const accentMat = mat(accent);
    const gold = mat("#d9a521", { emissive: 0x2a1d00 });

    add(group, rbox(1.24, 0.2, 4.1, 0.08), wood, 0, 0.56, 0);
    add(group, rbox(1.3, 0.3, 0.3, 0.12), wood, 0, 0.6, 2.1);
    [-1, 1].forEach((s) => {
      add(group, rbox(0.17, 0.26, 3.9, 0.07), body, s * 0.72, 0.66, 0.05);
      add(group, rbox(0.06, 0.08, 2.6, 0.03), accentMat, s * 0.81, 0.68, -0.1);
      // poste del marco delantero
      add(group, rbox(0.12, 0.95, 0.12, 0.04), body, s * 0.62, 1.05, 1.62).rotation.x = 0.12;
    });
    add(group, rbox(1.42, 0.13, 0.14, 0.05), body, 0, 1.52, 1.68);

    // asiento y espaldar (bajo, para que se vea la espalda del conductor)
    add(group, rbox(1.02, 0.2, 0.9, 0.09), black(), 0, 0.76, -0.55);
    add(group, rbox(1.02, 0.85, 0.2, 0.09), paint ? body : black(), 0, 1.15, -1.02).rotation.x = -0.14;
    add(group, rbox(0.62, 0.14, 0.07, 0.03), accentMat, 0, 1.38, -1.17).rotation.x = -0.14;

    // volante inclinado y su columna
    add(group, new THREE.TorusGeometry(0.36, 0.06, 10, 28), black(), 0, 1.38, 0.66).rotation.x = -0.35;
    add(group, rbox(0.66, 0.07, 0.07, 0.03), black(), 0, 1.38, 0.66).rotation.x = -0.35;
    limb(group, metal(), [[0, 1.36, 0.66], [0, 0.66, 1.05]], 0.055);

    [-1.6, 1.6].forEach((z) => add(group, rbox(1.95, 0.12, 0.15, 0.05), metal(), 0, 0.42, z));

    const tireGeo = new THREE.TorusGeometry(0.3, 0.13, 12, 24); tireGeo.rotateY(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.2, 20); rimGeo.rotateZ(Math.PI / 2);
    const capGeo = new THREE.SphereGeometry(0.1, 10, 8);
    const boltGeo = new THREE.SphereGeometry(0.035, 6, 5);

    const wheels = [[-1, 1.6], [1, 1.6], [-1, -1.6], [1, -1.6]].map(([s, z]) => {
      const w = new THREE.Group();
      add(w, tireGeo, black());
      add(w, rimGeo, gold);
      add(w, capGeo, metal(), s * 0.12, 0, 0);
      for (let i = 0; i < 5; i++) {   // balines visibles: se nota el giro
        const a = (i / 5) * Math.PI * 2;
        add(w, boltGeo, metal(), s * 0.11, Math.sin(a) * 0.15, Math.cos(a) * 0.15);
      }
      bake(w, []);   // antes de colocarla: 8 mallas -> 3 (una por material)
      w.position.set(s * 1.02, 0.43, z);
      w.rotation.order = "YXZ";
      w.userData.steer = z > 0;
      group.add(w);
      fender(group, black(), 0.53, s * 1.02, 0.43, z, 2.6, 0.78);
      return w;
    });
    return { wheels, driver: { scale: 1 } };
  }

  // ---------------- Triciclo de mazamorra ----------------
  function mazamorra(group, { paint }) {
    const box = mat(paint || "#c8341f", { emissive: 0x140603 });
    const canopy = mat(paint || "#f6cf2a", { side: THREE.DoubleSide, emissive: paint ? 0x111111 : 0x2a2000 });
    const steel = mat("#c7ccd2", { emissive: 0x2a2d31 });
    const white = mat("#f4f4ef", { emissive: 0x1c1c1c });
    const red = mat("#d8332c");

    // cajón delantero con su baranda
    add(group, rbox(1.9, 0.12, 1.5, 0.05), box, 0, 0.72, 2.27);
    [1.55, 2.99].forEach((z) => add(group, rbox(1.9, 0.5, 0.1, 0.04), box, 0, 1.0, z));
    [-1, 1].forEach((s) => add(group, rbox(0.1, 0.5, 1.5, 0.04), box, s * 0.92, 1.0, 2.27));
    const rail = [[-0.92, 1.4, 1.55], [-0.92, 1.4, 2.99], [0.92, 1.4, 2.99], [0.92, 1.4, 1.55], [-0.92, 1.4, 1.55]];
    for (let i = 0; i < rail.length - 1; i++) {
      limb(group, black(), [rail[i], rail[i + 1]], 0.035);
      limb(group, black(), [rail[i], [rail[i][0], 1.2, rail[i][2]]], 0.03);
    }

    // olla de mazamorra, vasos y tarros
    add(group, new THREE.CylinderGeometry(0.5, 0.5, 1.15, 24), steel, -0.22, 1.36, 2.3);
    add(group, new THREE.CylinderGeometry(0.53, 0.53, 0.09, 24), steel, -0.22, 1.98, 2.3);
    add(group, new THREE.TorusGeometry(0.11, 0.028, 6, 14, Math.PI), black(), -0.22, 2.03, 2.3);
    [[0.55, 1.9], [0.55, 2.3], [0.55, 2.7]].forEach(([x, z], i) => {
      const n = i === 1 ? 4 : 3;
      for (let k = 0; k < n; k++) {
        add(group, new THREE.CylinderGeometry(0.15, 0.12, 0.2, 12), k % 2 ? red : white, x, 0.9 + k * 0.22, z);
      }
    });
    add(group, new THREE.CylinderGeometry(0.2, 0.2, 0.24, 14), white, -0.45, 0.92, 2.78);
    add(group, new THREE.CylinderGeometry(0.16, 0.16, 0.34, 14), mat("#f0c22c"), 0.05, 0.96, 2.82);

    // marco del triciclo, silla, manubrio y pedales
    limb(group, black(), [[0, 0.72, 1.55], [0, 0.55, 0.9], [0, 0.5, -0.35], [0, 0.64, -1.55]], 0.07);
    limb(group, black(), [[0, 0.5, -0.35], [0, 0.76, -0.46]], 0.065);
    add(group, rbox(0.42, 0.11, 0.66, 0.05), black(), 0, 0.8, -0.46);
    limb(group, black(), [[0, 0.56, 0.92], [0, 1.42, 0.66]], 0.06);
    limb(group, chrome(), [[-0.55, 1.42, 0.55], [-0.3, 1.38, 0.66], [0.3, 1.38, 0.66], [0.55, 1.42, 0.55]], 0.045);
    limb(group, metal(), [[-0.34, 0.68, 1.2], [0.34, 0.68, 1.2]], 0.035);
    [-1, 1].forEach((s) => add(group, rbox(0.22, 0.07, 0.16, 0.02), black(), s * 0.3, 0.68, 1.2));
    add(group, new THREE.TorusGeometry(0.2, 0.035, 6, 18), metal(), 0.1, 0.55, 0.9).rotation.y = Math.PI / 2;

    // nevera de icopor atrás
    limb(group, black(), [[0, 0.64, -1.55], [0, 1.18, -1.5]], 0.05);
    add(group, rbox(0.82, 0.55, 0.62, 0.08), paint ? box : mat("#20305a"), 0, 1.46, -1.55);
    add(group, rbox(0.88, 0.17, 0.68, 0.07), white, 0, 1.83, -1.55);

    // parasol con megáfono (a un lado, para que no tape la cara)
    const px = 0.74, pz = 1.42, top = 4.55;
    limb(group, metal(), [[px, 0.75, pz], [px, 2.6, pz]], 0.05);
    limb(group, mat("#c9a15a"), [[px, 2.6, pz], [px, top + 0.55, pz]], 0.05);
    const horn = new THREE.Group();
    horn.position.set(px, 2.85, pz + 0.1);
    add(horn, new THREE.CylinderGeometry(0.3, 0.09, 0.62, 16, 1, true),
      mat("#eeeeea", { side: THREE.DoubleSide, emissive: 0x1c1c1c }), 0, 0, 0.3).rotation.x = Math.PI / 2;
    add(horn, new THREE.CylinderGeometry(0.13, 0.13, 0.22, 14), red, 0, 0, -0.08).rotation.x = Math.PI / 2;
    group.add(horn);

    const umbrella = new THREE.Group();
    umbrella.position.set(0.45, top, pz);
    const R = 1.45, turn = -Math.PI / 8;       // un gajo queda mirando al frente
    const profile = [[R, 0], [1.05, 0.34], [0.55, 0.52], [0.04, 0.6]].map((p) => new THREE.Vector2(p[0], p[1]));
    add(umbrella, new THREE.LatheGeometry(profile, 8, turn), canopy);
    add(umbrella, new THREE.CylinderGeometry(R, R, 0.38, 8, 1, true, turn), canopy, 0, -0.19, 0);
    ball(umbrella, chrome(), 0.09, 0, 0.64, 0);
    const face = R * Math.cos(Math.PI / 8) + 0.012;
    [0, 1, 2, 3].forEach((i) => {
      const a = (i * Math.PI) / 2;
      sign(umbrella, ["MAZAMORRA", "26-PILÓN"], 1.06, 0.37,
        Math.sin(a) * face, -0.19, Math.cos(a) * face, a, paint ? "#ffffff" : "#3a1408");
    });
    group.add(umbrella);

    const wheels = [-1, 1].map((s) => {
      fender(group, black(), 0.66, s * 1.1, 0.62, 2.15, 2);
      return wheel(group, { x: s * 1.1, y: 0.62, z: 2.15, r: 0.53, tube: 0.09, rim: chrome(), spokes: 14, steer: true });
    });
    fender(group, black(), 0.7, 0, 0.66, -1.55, 2);
    wheels.push(wheel(group, { x: 0, y: 0.66, z: -1.55, r: 0.56, tube: 0.1, rim: chrome(), spokes: 14 }));
    return { wheels, driver: { scale: 1 }, tall: true };
  }

  // ---------------- Mototaxi ----------------
  function mototaxi(group, { paint }) {
    const color = paint || "#f1f1ec";
    const body = mat(color, { emissive: 0x161616 });
    const canvas = mat(paint ? shade(paint, 0.6) : "#45464c", { side: THREE.DoubleSide, emissive: 0x0d0d0d });
    const dark = mat("#2a2b30");
    const glass = mat("#bfe2ee", { transparent: true, opacity: 0.16, depthWrite: false });
    const amber = mat("#ff9a1f", { emissive: 0x6a3200 });
    const red = mat("#d92c2c", { emissive: 0x500808 });
    const light = mat("#fff6cf", { emissive: 0x8a8050 });

    add(group, rbox(1.9, 0.18, 3.2, 0.07), black(), 0, 0.54, -0.2);

    // trompa: carrocería, máscara negra con farolas y direccionales
    add(group, rbox(1.56, 1.1, 0.66, 0.28), body, 0, 1.02, 1.62);
    add(group, rbox(1.24, 0.5, 0.14, 0.06), black(), 0, 1.14, 1.98);
    [-1, 1].forEach((s) => {
      ball(group, light, 0.15, s * 0.4, 1.15, 2.05, 1, 1, 0.6);
      add(group, rbox(0.28, 0.1, 0.1, 0.04), amber, s * 0.48, 1.51, 1.97);
    });

    // parabrisas, espejos y limpiabrisas
    [-1, 1].forEach((s) => {
      limb(group, body, [[s * 0.76, 1.55, 1.8], [s * 0.82, 3.86, 1.34]], 0.08);
      limb(group, black(), [[s * 0.8, 2.2, 1.72], [s * 1.12, 2.3, 1.82]], 0.03);
      ball(group, black(), 0.16, s * 1.18, 2.34, 1.82, 0.7, 1.15, 0.5);
    });
    add(group, new THREE.PlaneGeometry(1.5, 2.2), glass, 0, 2.7, 1.58).rotation.x = -0.2;
    limb(group, black(), [[0.05, 1.62, 1.84], [0.5, 2.25, 1.72]], 0.02);

    // capota
    add(group, rbox(1.94, 0.24, 3.5, 0.12), canvas, 0, 3.96, -0.33);
    add(group, rbox(1.7, 0.14, 2.9, 0.07), canvas, 0, 4.12, -0.45);
    // pared trasera de lona con la ventana abierta (por ahí se ve quién maneja)
    add(group, rbox(1.94, 0.42, 0.14, 0.05), canvas, 0, 2.2, -1.98);
    add(group, rbox(1.94, 0.34, 0.14, 0.05), canvas, 0, 3.72, -1.98);
    [-1, 1].forEach((s) => {
      add(group, rbox(0.34, 1.3, 0.14, 0.05), canvas, s * 0.8, 2.94, -1.98);
      add(group, rbox(0.1, 1.8, 0.72, 0.04), canvas, s * 0.94, 2.95, -1.62);
      // parales y puertas de lona
      limb(group, black(), [[s * 0.93, 1.7, 0.62], [s * 0.93, 3.88, 0.62]], 0.045);
      limb(group, black(), [[s * 0.93, 1.7, -0.3], [s * 0.93, 3.88, -0.3]], 0.04);
      add(group, rbox(0.08, 1.05, 0.8, 0.03), dark, s * 0.94, 1.18, 0.55);
      add(group, rbox(0.08, 1.05, 0.62, 0.03), dark, s * 0.94, 1.18, -0.6);
    });

    // cola: tapa del motor con rejillas, stops y placa
    add(group, rbox(2.02, 1.42, 1.02, 0.18), body, 0, 1.34, -1.48);
    add(group, rbox(1.06, 0.84, 0.08, 0.04), body, 0, 1.42, -2.03);
    [-1, 1].forEach((s) => {
      for (let i = 0; i < 4; i++) add(group, rbox(0.36, 0.08, 0.06, 0.03), dark, s * 0.25, 1.15 + i * 0.18, -2.09);
      add(group, rbox(0.17, 0.3, 0.1, 0.04), red, s * 0.8, 1.32, -2.03);
      add(group, rbox(0.17, 0.14, 0.1, 0.04), amber, s * 0.8, 1.57, -2.03);
      add(group, rbox(0.4, 0.36, 0.05, 0.02), black(), s * 1.08, 0.4, -1.92);
    });
    add(group, rbox(2.08, 0.16, 0.16, 0.06), body, 0, 0.72, -2.0);
    add(group, rbox(0.46, 0.2, 0.05, 0.02), mat("#f2c318", { emissive: 0x3a2c00 }), 0.56, 0.9, -2.09);
    limb(group, metal(), [[-0.5, 0.45, -1.9], [0.3, 0.45, -1.9]], 0.1);

    // silla y manubrio
    add(group, rbox(1.1, 0.2, 0.82, 0.09), black(), 0, 0.76, -0.52);
    limb(group, black(), [[-0.5, 1.4, 0.56], [0, 1.36, 0.66], [0.5, 1.4, 0.56]], 0.05);
    limb(group, metal(), [[0, 1.36, 0.66], [0, 1.0, 1.35]], 0.06);

    const rims = chrome();
    const wheels = [wheel(group, { x: 0, y: 0.46, z: 2.3, r: 0.34, tube: 0.12, rim: rims, disc: metal(), spokes: 5, thick: 0.07, steer: true })];
    fender(group, body, 0.55, 0, 0.46, 2.3, 3.2, 0.72);
    [-1, 1].forEach((s) => {
      wheels.push(wheel(group, { x: s * 1.12, y: 0.46, z: -1.35, r: 0.34, tube: 0.12, rim: rims, disc: metal(), spokes: 5, thick: 0.07 }));
      fender(group, body, 0.55, s * 1.08, 0.46, -1.35, 3, 0.85);
    });
    return { wheels, driver: { scale: 0.92 }, tall: true };
  }

  // ---------------- Moto de domicilios ----------------
  function domi(group, { paint }) {
    const color = paint || "#d8382a";
    const bag = mat(color, { emissive: 0x140503 });
    const stripe = mat(paint || "#c0262b", { emissive: 0x100303 });
    const shine = mat("#f2f2f2", { emissive: 0x333333 });
    const gloss = mat("#17171b", { emissive: 0x050505 });
    const reflect = mat("#c9ced4", { emissive: 0x4a4d52 });
    const amber = mat("#ff9a1f", { emissive: 0x6a3200 });

    // ruedas con rines de color
    const wheels = [[1.9, true], [-1.35, false]].map(([z, steer]) =>
      wheel(group, { x: 0, y: 0.66, z, r: 0.54, tube: 0.13, rim: stripe, spoke: gloss, spokes: 5, thick: 0.1, steer }));
    fender(group, gloss, 0.76, 0, 0.66, 1.9, 2.8, 0.52);
    fender(group, gloss, 0.76, 0, 0.66, -1.35, 2.6, 0.45);

    // suspensión delantera, manubrio y espejos
    [-1, 1].forEach((s) => {
      limb(group, chrome(), [[s * 0.2, 0.66, 1.9], [s * 0.19, 1.45, 1.1]], 0.06);
      limb(group, black(), [[s * 0.36, 1.43, 0.6], [s * 0.6, 1.95, 0.72]], 0.025);
      ball(group, black(), 0.15, s * 0.66, 2.0, 0.72, 1.2, 0.8, 0.5);
      ball(group, amber, 0.085, s * 0.4, 1.28, 1.36, 1.4, 1, 1);
      ball(group, amber, 0.085, s * 0.34, 0.95, -1.82, 1.4, 1, 1);
    });
    limb(group, black(), [[-0.58, 1.44, 0.55], [-0.2, 1.4, 0.72], [0.2, 1.4, 0.72], [0.58, 1.44, 0.55]], 0.05);
    limb(group, gloss, [[0, 1.45, 1.1], [0, 1.4, 0.74]], 0.09);

    // carenaje con farola
    add(group, rbox(0.52, 0.52, 0.36, 0.17), gloss, 0, 1.4, 1.27);
    add(group, rbox(0.42, 0.3, 0.06, 0.03), mat("#3a4550"), 0, 1.76, 1.2).rotation.x = -0.5;
    ball(group, mat("#fff6cf", { emissive: 0x8a8050 }), 0.17, 0, 1.36, 1.47, 1.15, 1, 0.55);

    // tanque, tapas laterales y cola
    ball(group, gloss, 0.34, 0, 0.99, 0.42, 0.8, 0.82, 1.55);
    limb(group, gloss, [[0, 1.25, 1.05], [0, 0.95, 0.6], [0, 0.72, -0.2], [0, 0.78, -1.1]], 0.1);
    add(group, rbox(0.5, 0.16, 1.4, 0.07), black(), 0, 0.77, -0.46);
    add(group, rbox(0.44, 0.24, 0.72, 0.1), gloss, 0, 0.82, -1.35).rotation.x = 0.12;
    add(group, rbox(0.26, 0.14, 0.08, 0.04), mat("#d92c2c", { emissive: 0x500808 }), 0, 0.93, -1.73);
    [-1, 1].forEach((s) => {
      add(group, rbox(0.04, 0.09, 0.62, 0.02), stripe, s * 0.27, 1.05, 0.45).rotation.x = 0.14;
      add(group, rbox(0.04, 0.05, 0.46, 0.02), shine, s * 0.265, 0.93, 0.5).rotation.x = 0.14;
      add(group, rbox(0.04, 0.08, 0.66, 0.02), stripe, s * 0.23, 0.84, -1.3).rotation.x = 0.12;
      // amortiguadores, posapiés
      limb(group, metal(), [[s * 0.2, 0.66, -1.35], [s * 0.23, 1.05, -1.05]], 0.06);
      limb(group, black(), [[s * 0.16, 0.66, -1.35], [s * 0.14, 0.55, -0.1]], 0.05);
      limb(group, metal(), [[0, 0.62, 1.05], [s * 0.4, 0.66, 1.2]], 0.045);
    });
    // motor y exhosto
    add(group, rbox(0.42, 0.46, 0.62, 0.12), mat("#4a4d54"), 0, 0.57, 0.38);
    for (let i = 0; i < 4; i++) add(group, rbox(0.54, 0.035, 0.44, 0.015), metal(), 0, 0.5 + i * 0.09, 0.5);
    limb(group, chrome(), [[0.2, 0.6, 0.75], [0.34, 0.38, 0.4], [0.36, 0.42, -0.6], [0.38, 0.6, -1.6]], 0.085);

    // parrilla y maletín térmico
    const by = 1.78, bz = -1.45, w = 1.22, h = 1.22, d = 0.94;
    add(group, rbox(0.7, 0.07, 0.9, 0.03), black(), 0, by - h / 2 - 0.05, bz);
    [-1, 1].forEach((s) => limb(group, black(), [[s * 0.3, by - h / 2 - 0.05, bz], [s * 0.2, 0.8, -1.1]], 0.035));
    add(group, rbox(w, h, d, 0.07), bag, 0, by, bz);
    add(group, rbox(w + 0.04, 0.07, d + 0.04, 0.02), black(), 0, by + h / 2 - 0.2, bz);
    add(group, rbox(w + 0.03, 0.1, d + 0.03, 0.02), reflect, 0, by + h / 2 - 0.1, bz);
    const label = (x, y, z, ry, lw) => sign(group, ["JOVEX"], lw, 0.34, x, y, z, ry, "#ffffff");
    label(0, by - 0.08, bz - d / 2 - 0.06, Math.PI, 1.04);
    label(-w / 2 - 0.06, by - 0.08, bz, -Math.PI / 2, 0.8);
    label(w / 2 + 0.06, by - 0.08, bz, Math.PI / 2, 0.8);

    return { wheels, driver: { scale: 1 } };
  }

  return { BUILDERS: { balinera, mazamorra, mototaxi, domi } };
})();
