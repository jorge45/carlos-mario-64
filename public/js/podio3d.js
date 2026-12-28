// La ceremonia del podio: 3º, 2º y 1º llegan manejando, saltan a su puesto y dicen
// su frase; al final quedan los tres con luces y confeti (también la usa online.js
// a través de renderChampion).
//
//   Podio.open(canvas, puestos, { onSpeak, onFinale })
//       puestos: [{ character, vehicle, paint, me }] del 1º al 3º
//   Podio.skip()    salta al final; false si ya había terminado
//   Podio.close()
const Podio = (() => {
  // por puesto: x y alto del bloque, giro final (mirando al centro), lado por el
  // que entra y color de la medalla
  const SPOTS = [
    { x: 0,    h: 2.3, yaw: 0,     from: -1, medal: "#ffd21a" },
    { x: -4.8, h: 1.5, yaw: 0.3,   from: -1, medal: "#cfd8dc" },
    { x: 4.8,  h: 0.9, yaw: -0.3,  from: 1,  medal: "#e0904a" },
  ];
  const WIDTH = 4.4, DEPTH = 5.2;       // de cada bloque
  const DRIVE = 2.8, HOP = 0.8;         // segundos
  const COLORS = ["#ffd21a", "#e84393", "#3ea7ff", "#2ecc71", "#ff5a36", "#ffffff", "#9b4dff"];
  const PIECES = 700;

  let renderer, scene, camera, stage, confetti, beams, bulbs, spot;
  let canvas = null, hooks = {}, acts = [], raf = 0;
  let start = 0, last = 0, end = 0, finished = false;
  const pieces = [];
  const look = { pos: null, at: null };

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp01 = (t) => Math.max(0, Math.min(1, t));
  const smooth = (t) => t * t * (3 - 2 * t);

  function setup() {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    scene = new THREE.Scene();
    scene.background = new THREE.Color("#0b0a24");
    scene.add(new THREE.HemisphereLight(0xffffff, 0x4a3a70, 0.85));
    const sun = new THREE.DirectionalLight(0xffffff, 0.55);
    sun.position.set(3, 8, 9);
    scene.add(sun);
    camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
    look.pos = new THREE.Vector3();
    look.at = new THREE.Vector3();

    const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 64),
      new THREE.MeshLambertMaterial({ color: 0x241c4a }));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    // reflector que sigue a quien está llegando
    spot = new THREE.SpotLight(0xfff2c0, 2.2, 0, 0.26, 0.6, 0);
    spot.position.set(0, 18, 10);
    scene.add(spot, spot.target);

    buildBeams();
    buildBulbs();
    buildConfetti();
  }

  // haces de luz de colores que barren el fondo
  function buildBeams() {
    beams = [];
    const geo = new THREE.ConeGeometry(2.4, 22, 24, 1, true);
    geo.translate(0, -11, 0);               // gira desde la punta, que va arriba
    for (let i = 0; i < 6; i++) {
      const beam = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        color: COLORS[i], transparent: true, opacity: 0.11, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      beam.position.set((i - 2.5) * 4.6, 18, -7);
      scene.add(beam);
      beams.push(beam);
    }
  }

  // bombillos alrededor de la tarima
  function buildBulbs() {
    bulbs = [];
    const geo = new THREE.SphereGeometry(0.14, 10, 8);
    for (let i = 0; i < 40; i++) {
      const bulb = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
      const a = (i / 39) * Math.PI;
      bulb.position.set(Math.cos(a) * 11.5, 0.4 + Math.sin(a) * 10, -5.5);
      scene.add(bulb);
      bulbs.push(bulb);
    }
  }

  function buildConfetti() {
    confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.26),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), PIECES);
    confetti.frustumCulled = false;
    const color = new THREE.Color();
    for (let i = 0; i < PIECES; i++) {
      confetti.setColorAt(i, color.set(COLORS[i % COLORS.length]));
      pieces.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), spin: 0, live: false });
    }
    scene.add(confetti);
  }

  // estallido en (x, y); `rain` los suelta desde arriba por todo el escenario
  function burst(n, x, y, rain) {
    for (const c of pieces) {
      if (n <= 0) break;
      if (c.live) continue;
      n--;
      c.live = true;
      if (rain) {
        c.p.set(rand(-11, 11), rand(10, 15), rand(-3, 5));
        c.v.set(rand(-0.5, 0.5), rand(-2, -0.5), rand(-0.3, 0.3));
      } else {
        c.p.set(x + rand(-0.4, 0.4), y, rand(-0.5, 0.5));
        c.v.set(rand(-4, 4), rand(3, 9), rand(-2, 4));
      }
      c.r.set(rand(0, 6), rand(0, 6), rand(0, 6));
      c.spin = rand(3, 9);
    }
  }

  const dummy = () => (dummy.o || (dummy.o = new THREE.Object3D()));
  function stepConfetti(dt) {
    const o = dummy();
    pieces.forEach((c, i) => {
      if (c.live) {
        c.v.y -= 6 * dt;
        c.v.multiplyScalar(1 - 1.4 * dt);      // el aire los frena y caen planeando
        c.p.addScaledVector(c.v, dt);
        c.p.x += Math.sin(c.r.x) * dt * 0.8;
        c.r.x += c.spin * dt; c.r.y += c.spin * 0.6 * dt;
        if (c.p.y < 0) c.live = false;
      }
      o.position.copy(c.p);
      o.rotation.copy(c.r);
      o.scale.setScalar(c.live ? 1 : 0);
      o.updateMatrix();
      confetti.setMatrixAt(i, o.matrix);
    });
    confetti.instanceMatrix.needsUpdate = true;
  }

  // frente del bloque: el número grande y el nombre
  function blockFace(pos, entry, h) {
    const c = document.createElement("canvas");
    c.width = 440; c.height = Math.round(h * 100);
    const g = c.getContext("2d");
    const fill = g.createLinearGradient(0, 0, 0, c.height);
    fill.addColorStop(0, "#ffffff"); fill.addColorStop(1, "#c4c4d4");
    g.fillStyle = fill;
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = SPOTS[pos].medal;
    g.fillRect(0, 0, c.width, 12);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `italic 900 ${Math.min(120, c.height * 0.55)}px system-ui, sans-serif`;
    g.fillStyle = "#c0392b";
    g.fillText(String(pos + 1), c.width / 2, 12 + (c.height - 62) / 2);
    g.font = "900 40px system-ui, sans-serif";
    g.fillStyle = entry.me ? "#1668c4" : "#1a1a2e";
    g.fillText(entry.character.name, c.width / 2, c.height - 28, c.width - 24);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function buildStage(entries) {
    if (stage) {
      scene.remove(stage);
      acts.forEach((a) => {
        a.block.geometry.dispose();
        a.block.material.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
      });
    }
    stage = new THREE.Group();
    scene.add(stage);

    let time = 0.6;
    // se presentan del último al primero
    acts = entries.slice(0, 3).map((entry, pos) => ({ entry, pos })).reverse().map(({ entry, pos }) => {
      const s = SPOTS[pos];
      const side = new THREE.MeshLambertMaterial({ color: 0xbcbcd0 });
      const front = new THREE.MeshBasicMaterial({ map: blockFace(pos, entry, s.h), color: 0xdddddd });
      const top = new THREE.MeshLambertMaterial({ color: s.medal });
      const block = new THREE.Mesh(new THREE.BoxGeometry(WIDTH, s.h, DEPTH),
        [side, side, top, side, front, side]);
      block.position.set(s.x, s.h / 2, 0);
      stage.add(block);

      const kart = Characters3D.buildKart(entry.character, { vehicle: entry.vehicle, paint: entry.paint });
      kart.group.rotation.order = "YXZ";
      kart.group.visible = false;
      stage.add(kart.group);

      // entra por un costado, rueda por delante y frena frente a su bloque
      const path = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s.x + s.from * 20, 0, 10),
        new THREE.Vector3(s.x + s.from * 8, 0, 8.5),
        new THREE.Vector3(s.x + s.from * 2, 0, 7),
        new THREE.Vector3(s.x, 0, 5.4),
      ]);
      const t = path.getTangent(1);
      const voice = Sound.voiceLength(entry.character.id);
      const act = { entry, pos, spot: s, block, kart, path, start: time,
        heading: Math.atan2(t.x, t.z), talk: time + DRIVE + HOP, spoke: false, rolled: 0 };
      time = act.talk + voice + 0.4;
      return act;
    });
    end = time;
  }

  function placeKart(a, t) {
    const g = a.kart.group, k = t - a.start;
    g.visible = k >= 0;
    if (!g.visible) return 0;
    const { x, h, yaw } = a.spot;
    let speed = 0, rolled;
    if (k < DRIVE) {
      const u = 1 - Math.pow(1 - k / DRIVE, 2);          // va frenando
      speed = 1 - k / DRIVE;
      g.position.copy(a.path.getPointAt(u));
      const tan = a.path.getTangentAt(u);
      g.rotation.set(0, Math.atan2(tan.x, tan.z), 0);
      rolled = u * a.path.getLength();
    } else if (k < DRIVE + HOP) {
      const u = (k - DRIVE) / HOP;
      const turn = Math.atan2(Math.sin(yaw - a.heading), Math.cos(yaw - a.heading));
      g.position.set(x, h * u + Math.sin(u * Math.PI) * 2.2, 5.4 * (1 - smooth(u)));
      g.rotation.set(-Math.sin(u * Math.PI * 2) * 0.22, a.heading + turn * smooth(u), 0);
      rolled = a.rolled;
    } else {
      // rebote al caer y luego celebra
      const since = k - DRIVE - HOP;
      const talking = t < a.talk + Sound.voiceLength(a.entry.character.id);
      const hopping = talking || finished ? Math.abs(Math.sin(since * 6 + a.pos)) * 0.18 : 0;
      g.position.set(x, h + hopping, 0);
      g.rotation.set(0, yaw + (talking ? Math.sin(since * 3) * 0.12 : 0), 0);
      rolled = a.rolled;
    }
    for (const w of a.kart.wheels) w.rotation.x += (rolled - a.rolled) / 0.6;
    a.rolled = rolled;
    return speed;
  }

  // cámara: cerca de quien está llegando y, al final, los tres
  function frameCamera(t, dt) {
    const act = finished ? null : acts.filter((a) => t >= a.start).pop();
    const tan = Math.tan((camera.fov / 2) * Math.PI / 180);
    const fit = (w, h) => Math.max(w / 2 / (tan * camera.aspect), h / 2 / tan);
    const pos = new THREE.Vector3(), at = new THREE.Vector3();
    if (act && t >= act.talk - HOP) {
      const d = fit(7.5, 11);
      at.set(act.spot.x, act.spot.h + 2.5, 0);
      pos.set(act.spot.x * 0.6, act.spot.h + 3.6, d);
    } else {
      const d = fit(16, 11) + 2;
      at.set(0, 3.6, 0);
      pos.set(finished ? Math.sin(t * 0.35) * 3 : 0, 6, d);
    }
    const k = 1 - Math.exp(-3 * dt);
    look.pos.lerp(pos, k);
    look.at.lerp(at, k);
    camera.position.copy(look.pos);
    camera.lookAt(look.at);
    spot.target.position.set(act ? act.spot.x : 0, act ? act.spot.h : 1, 0);
    spot.angle = act ? 0.26 : 0.6;
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return false;
    const size = renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    return true;
  }

  function frame() {
    raf = requestAnimationFrame(frame);
    if (!resize()) return;
    const now = performance.now() / 1000;
    const t = now - start, dt = Math.min(0.05, now - last);
    last = now;

    let speed = 0;
    for (const a of acts) {
      speed = Math.max(speed, placeKart(a, t));
      if (!a.spoke && t >= a.talk) {
        a.spoke = true;
        Sound.voice(a.entry.character.id);
        Sound.play("firework");
        burst(a.pos === 0 ? 220 : 90, a.spot.x, a.spot.h + 1, false);
        if (hooks.onSpeak) hooks.onSpeak(a.pos, a.entry);
      }
    }
    Sound.engine(speed > 0.02 ? 0.25 + speed * 0.6 : null);

    if (!finished && t >= end) finish();
    if (finished) {
      burst(3, 0, 0, true);
      if (Math.random() < dt * 1.2) {
        Sound.play("firework");
        burst(40, rand(-9, 9), rand(5, 8), false);
      }
    }

    beams.forEach((b, i) => { b.rotation.z = Math.sin(t * 0.9 + i * 1.3) * 0.5; });
    bulbs.forEach((b, i) => {
      const on = (i + Math.floor(t * (finished ? 10 : 4))) % 4;
      b.material.color.set(on === 0 ? "#fff6b0" : on === 1 ? "#ffd21a" : "#5a3d10");
    });
    stepConfetti(dt);
    frameCamera(t, dt);
    renderer.render(scene, camera);
  }

  function finish() {
    finished = true;
    burst(300, 0, 0, true);
    if (hooks.onFinale) hooks.onFinale();
  }

  function open(target, entries, callbacks = {}) {
    close();
    canvas = target;
    hooks = callbacks;
    if (!renderer) setup();
    finished = false;
    pieces.forEach((c) => { c.live = false; });
    buildStage(entries);
    start = last = performance.now() / 1000;
    look.pos.set(0, 7, 30);
    look.at.set(0, 3, 0);
    frame();
  }

  function skip() {
    const now = performance.now() / 1000;
    // el primer segundo no: un ENTER repetido no debe saltarse la ceremonia
    if (!raf || finished || now - start < 1) return false;
    start = now - end;
    acts.forEach((a) => {
      if (!a.spoke && hooks.onSpeak) hooks.onSpeak(a.pos, a.entry);
      a.spoke = true;
    });
    Sound.stopVoice();
    Sound.voice(acts[acts.length - 1].entry.character.id);
    return true;
  }

  function close() {
    if (!raf) return;
    cancelAnimationFrame(raf);
    raf = 0;
    Sound.engine(null);
    Sound.stopVoice();
  }

  return { open, skip, close };
})();
