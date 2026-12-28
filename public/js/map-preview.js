// Vista previa 3D de los mapas en MAP SELECT: una maqueta grande que gira con el
// escenario real del mundo elegido y una tarjeta por cada carrera de la copa.
// Arma los escenarios con los mismos métodos de Race, sin karts ni HUD. Los
// suelta al salir de la pantalla para no ocupar la GPU durante la carrera.

const MapPreview = (() => {
  const AUTO_MS = 9000;                 // cada cuánto pasa solo al siguiente mapa
  const scenes = new Map();             // índice de mundo -> escenario armado
  const thumbs = new Map();             // índice de mundo -> canvas con su foto
  let renderer = null, camera = null;
  let maps = [], current = 0, running = false, pinned = false;
  let lastTs = 0, elapsed = 0, angle = 0, pending = null;

  const $ = (id) => document.getElementById(id);

  function ensureRenderer() {
    if (renderer) return;
    renderer = new THREE.WebGLRenderer({ canvas: $("map-stage-canvas"), antialias: true });
    camera = new THREE.PerspectiveCamera(42, 16 / 9, 2, 4000);
  }

  // Un "Race" a medias: solo lo necesario para dibujar el mundo
  function build(index) {
    if (scenes.has(index)) return scenes.get(index);
    setWorld(index);                    // el escenario se arma sobre la pista activa
    const stage = Object.create(Race.prototype);
    stage.world = WORLD;
    stage.sim = new RaceSim({ track: TRACK, players: [CHARACTERS[0]] });
    stage.renderer = renderer;
    stage.icons = {};
    stage._initScene();
    stage._buildWorld();
    stage.scene.fog = null;             // desde arriba la niebla taparía la maqueta
    stage.scene.traverse((o) => {        // y con las luces de carrera se ve quemada
      if (o.isLight) o.intensity *= 0.78;
    });

    const points = TRACK.curve.getSpacedPoints(200);
    const bounds = new THREE.Box3().setFromPoints(points);
    stage.center = bounds.getCenter(new THREE.Vector3());
    stage.radius = Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z) / 2;
    stage.outline = points;
    stage.length = TRACK.length;
    stage.rise = bounds.max.y - bounds.min.y;
    scenes.set(index, stage);
    return stage;
  }

  function aim(stage, a, distance, height) {
    const { center: c, radius: r } = stage;
    camera.position.set(c.x + Math.cos(a) * r * distance, c.y + r * height, c.z + Math.sin(a) * r * distance);
    camera.lookAt(c.x, c.y - r * 0.08, c.z);
  }

  function draw(stage, width, height, ratio) {
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.render(stage.scene, camera);
  }

  // ---------------- Tarjetas ----------------
  function paintThumb(index) {
    const card = $("map-cards").querySelector(`[data-world="${index}"] canvas`);
    const photo = thumbs.get(index);
    if (card && photo) card.getContext("2d").drawImage(photo, 0, 0);
  }

  function takeThumb(index) {
    if (thumbs.has(index)) return;
    const stage = build(index);
    aim(stage, Math.PI * 0.62, 1.35, 1.15);
    draw(stage, 320, 180, 1);
    const photo = document.createElement("canvas");
    photo.width = 320; photo.height = 180;
    photo.getContext("2d").drawImage(renderer.domElement, 0, 0);
    thumbs.set(index, photo);
  }

  function renderCards() {
    const list = $("map-cards");
    list.innerHTML = "";
    maps.forEach((wi, n) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "map-card";
      card.dataset.world = wi;
      card.innerHTML = `<canvas width="320" height="180"></canvas>` +
        `<span class="map-card-name"><b>${n + 1}</b>${WORLDS[wi].subtitle}</span>`;
      card.addEventListener("click", () => select(n, true));
      list.appendChild(card);
      paintThumb(wi);
    });
  }

  // Arma las fotos que falten de una en una, para no congelar el menú
  function queueThumbs() {
    clearTimeout(pending);
    const next = maps.find((wi) => !thumbs.has(wi));
    if (next === undefined) return;
    pending = setTimeout(() => {
      if (!running) return;
      takeThumb(next);
      paintThumb(next);
      queueThumbs();
    }, 60);
  }

  // ---------------- Ficha del mapa elegido ----------------
  function drawOutline(stage) {
    const cv = $("map-stage-outline");
    const g = cv.getContext("2d");
    const { center: c, radius: r, outline } = stage;
    const scale = (cv.width / 2 - 10) / r;
    g.clearRect(0, 0, cv.width, cv.height);
    g.beginPath();
    outline.forEach((p, i) => {
      const x = cv.width / 2 + (p.x - c.x) * scale, y = cv.height / 2 + (p.z - c.z) * scale;
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    });
    g.closePath();
    g.lineJoin = "round";
    g.strokeStyle = "#000000"; g.lineWidth = 9; g.stroke();
    g.strokeStyle = "#ffffff"; g.lineWidth = 4; g.stroke();
  }

  function renderInfo(wi) {
    const world = WORLDS[wi], stage = build(wi);
    const relief = stage.rise < 3 ? "Plana" : stage.rise < 35 ? "Con lomas" : "Empinada";
    $("map-stage-step").textContent = `CARRERA ${current + 1} DE ${maps.length}`;
    $("map-stage-name").textContent = world.subtitle;
    $("map-stage-summary").textContent = world.resumen || "";
    $("map-stage-chips").innerHTML =
      [...(world.lugares || []), relief, `${(stage.length / 1000).toFixed(1)} km por vuelta`]
        .map((t) => `<span>${t}</span>`).join("");
    drawOutline(stage);
  }

  function select(n, byUser = false) {
    current = (n + maps.length) % maps.length;
    pinned = pinned || byUser;
    elapsed = 0;
    renderInfo(maps[current]);
    [...$("map-cards").children].forEach((c, i) => c.classList.toggle("selected", i === current));
  }

  function loop(ts) {
    if (!running) return;
    const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    elapsed += dt * 1000;
    if (!pinned && elapsed > AUTO_MS && maps.length > 1) select(current + 1);
    angle += dt * 0.16;
    const stage = build(maps[current]);
    for (const move of stage.animators) move(dt);
    stage._updateFireworks(dt);
    const box = renderer.domElement.parentElement;
    if (box.clientWidth && box.clientHeight) {
      aim(stage, angle, 1.5, 0.85);
      draw(stage, box.clientWidth, box.clientHeight, Math.min(window.devicePixelRatio || 1, 1.5));
    }
    requestAnimationFrame(loop);
  }

  // Muestra los mapas de una copa (índices de WORLDS)
  function show(list) {
    ensureRenderer();
    const same = running && list.join() === maps.join();
    if (same) return;
    maps = list.slice();
    pinned = false;
    running = true;
    renderCards();
    select(0);
    queueThumbs();
    lastTs = performance.now();
    cancelAnimationFrame(show.frame);
    show.frame = requestAnimationFrame(loop);
  }

  // Pasa al mapa anterior o siguiente de la copa (flechas arriba / abajo)
  function step(delta) { if (running) select(current + delta, true); }

  function close() {
    if (!running) return;
    running = false;
    clearTimeout(pending);
    cancelAnimationFrame(show.frame);
    for (const stage of scenes.values()) stage._disposeScene();
    scenes.clear();
  }

  return { show, step, close };
})();
