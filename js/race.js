// Motor de carrera 3D (Three.js / WebGL) estilo Mario Kart 64.
// Cámara de persecución detrás del kart, carretera 3D, rivales en sprites,
// césped, árboles, muro a rayas y niebla para el look clásico de N64.

const MAX_SPEED = 85;        // unidades/seg
const ACCEL = 55;
const BRAKE = 95;
const OFFROAD_MAX = MAX_SPEED * 0.45;
const OFFROAD_DECEL = 70;
const STEER = 20;            // desplazamiento lateral por seg a velocidad máxima
const CENTRIFUGAL = 10;

class Race {
  constructor(canvas, character) {
    this.canvas = canvas;
    this.character = character;

    this.u = 0;               // parámetro a lo largo de la curva (0..1)
    this.lateral = 0;         // offset lateral en unidades
    this.speed = 0;
    this.heading = 0;         // inclinación visual del kart al girar
    this.lap = 1;
    this.totalLaps = 3;
    this.raceTime = 0;
    this.finished = false;
    this.started = false;
    this.countdown = 3;
    this.countdownTimer = 1;
    this.running = false;

    this.keys = {};
    this._onKeyDown = (e) => { this.keys[e.code] = true; };
    this._onKeyUp = (e) => { this.keys[e.code] = false; };
    this._loop = this._loop.bind(this);

    this._initThree();
    this._buildWorld();
    this._buildRacers();
    this._buildHUD();
  }

  // ---------------- Three.js base ----------------
  _initThree() {
    const renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = this._skyTexture();
    scene.fog = new THREE.Fog(0xbfe3ff, 110, 380);
    this.scene = scene;

    this.maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());

    const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 2000);
    this.camera = camera;
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();

    scene.add(new THREE.HemisphereLight(0xffffff, 0x557733, 1.05));
    const sun = new THREE.DirectionalLight(0xffffff, 0.75);
    sun.position.set(80, 160, 60);
    scene.add(sun);
  }

  _skyTexture() {
    const c = document.createElement("canvas");
    c.width = 16; c.height = 256;
    const g = c.getContext("2d");
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#1f78e0");
    grad.addColorStop(0.55, "#7fc0ff");
    grad.addColorStop(1, "#d9f0ff");
    g.fillStyle = grad;
    g.fillRect(0, 0, 16, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // ---------------- Mundo (carretera, césped, adornos) ----------------
  _buildWorld() {
    // Césped
    const grassTex = this._grassTexture();
    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(4000, 4000),
      new THREE.MeshLambertMaterial({ map: grassTex })
    );
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = -0.3;
    this.scene.add(grass);

    // Carretera como cinta a lo largo de la curva
    const segs = 420;
    const roadTex = this._roadTexture();
    roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.wrapS = THREE.ClampToEdgeWrapping;
    roadTex.repeat.set(1, segs / 6);
    roadTex.anisotropy = this.maxAniso;

    const positions = [], uvs = [], indices = [];
    const rumbleL = { pos: [], uv: [], idx: [] };
    const rumbleR = { pos: [], uv: [], idx: [] };
    const wall = { pos: [], uv: [], idx: [] };
    const RUMBLE = 2.2, WALL_H = 3.5;

    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const f = trackFrame(u);
      const n = f.normal;
      const lx = f.pos.x - n.x * ROAD_HALF, lz = f.pos.z - n.z * ROAD_HALF;
      const rx = f.pos.x + n.x * ROAD_HALF, rz = f.pos.z + n.z * ROAD_HALF;
      positions.push(lx, 0, lz, rx, 0, rz);
      const v = i;
      uvs.push(0, v, 1, v);

      // rumble izquierda
      rumbleL.pos.push(lx - n.x * RUMBLE, 0.02, lz - n.z * RUMBLE, lx, 0.02, lz);
      rumbleL.uv.push(0, v, 1, v);
      // rumble derecha
      rumbleR.pos.push(rx, 0.02, rz, rx + n.x * RUMBLE, 0.02, rz + n.z * RUMBLE);
      rumbleR.uv.push(0, v, 1, v);
      // muro exterior derecha (a rayas)
      const wx = rx + n.x * (RUMBLE + 0.5), wz = rz + n.z * (RUMBLE + 0.5);
      wall.pos.push(wx, 0, wz, wx, WALL_H, wz);
      wall.uv.push(u, 0, u, 1);

      if (i < segs) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        rumbleL.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        rumbleR.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        wall.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }

    this.scene.add(this._mesh(positions, uvs, indices,
      new THREE.MeshLambertMaterial({ map: roadTex }), 0.01));

    const rumbleMat = new THREE.MeshLambertMaterial({ map: this._rumbleTexture() });
    rumbleMat.map.wrapS = THREE.RepeatWrapping;
    rumbleMat.map.repeat.set(segs / 3, 1);
    rumbleMat.map.rotation = Math.PI / 2;
    this.scene.add(this._mesh(rumbleL.pos, rumbleL.uv, rumbleL.idx, rumbleMat.clone()));
    this.scene.add(this._mesh(rumbleR.pos, rumbleR.uv, rumbleR.idx, rumbleMat.clone()));

    const wallTex = this._wallTexture();
    wallTex.wrapS = THREE.RepeatWrapping;
    wallTex.repeat.set(segs / 8, 1);
    wallTex.anisotropy = this.maxAniso;
    this.scene.add(this._mesh(wall.pos, wall.uv, wall.idx,
      new THREE.MeshLambertMaterial({ map: wallTex, side: THREE.DoubleSide })));

    // Línea de meta
    this._buildFinishLine();

    // Árboles a lo largo del lado interior
    this._buildTrees();
  }

  _mesh(pos, uv, idx, material, yOffset = 0) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material);
    m.position.y = yOffset;
    return m;
  }

  _buildFinishLine() {
    const f = trackFrame(0.0005);
    const tex = this._checkerTexture();
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(ROAD_WIDTH / 2.5, 1);
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_WIDTH, 5),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    plane.rotation.x = -Math.PI / 2;
    const angle = Math.atan2(f.tangent.x, f.tangent.z);
    plane.rotation.z = angle;
    plane.position.set(f.pos.x, 0.05, f.pos.z);
    this.scene.add(plane);
  }

  _buildTrees() {
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2b });
    const leafMat = new THREE.MeshLambertMaterial({ color: 0x2f9e44 });
    const trunkGeo = new THREE.CylinderGeometry(0.5, 0.7, 3, 6);
    const leafGeo = new THREE.SphereGeometry(2.6, 8, 6);
    const count = 46;
    for (let i = 0; i < count; i++) {
      const u = i / count;
      const f = trackFrame(u);
      const side = -1; // interior
      const dist = ROAD_HALF + 10 + (i % 3) * 4;
      const x = f.pos.x + f.normal.x * dist * side;
      const z = f.pos.z + f.normal.z * dist * side;
      const g = new THREE.Group();
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.5;
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.position.y = 4.2;
      g.add(trunk); g.add(leaf);
      g.position.set(x, 0, z);
      const s = 0.8 + Math.random() * 0.6;
      g.scale.set(s, s, s);
      this.scene.add(g);
    }
  }

  // ---------------- Karts ----------------
  _buildRacers() {
    // Kart del jugador: modelo 3D visto desde atrás
    this.playerKart = this._makePlayerKart(this.character);
    this.scene.add(this.playerKart.group);

    // Rivales: sprites con la cara, repartidos en la parrilla de salida
    const rivals = CHARACTERS.filter((c) => c.id !== this.character.id);
    this.rivals = rivals.map((c, i) => {
      const sprite = this._makeKartSprite(c);
      this.scene.add(sprite);
      const row = Math.floor(i / 2), col = i % 2;
      return {
        character: c,
        sprite,
        u: (-(row + 1) * 7) / TRACK_LENGTH,   // detrás de la línea
        lateral: col === 0 ? -5 : 5,
        lap: 1,
        laps: 0,
        baseSpeed: MAX_SPEED * (0.62 + Math.random() * 0.12),
        wobble: Math.random() * Math.PI * 2,
      };
    });

    this.allRacers = [{ isPlayer: true }].concat(this.rivals);
  }

  _makePlayerKart(character) {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(character.color || "#d63031") });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 3.4), bodyMat);
    body.position.y = 1.0;
    group.add(body);

    const nose = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.6, 1.2), bodyMat);
    nose.position.set(0, 0.8, 2.0);
    group.add(nose);

    const wheelGeo = new THREE.CylinderGeometry(0.75, 0.75, 0.7, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
    const wheelPos = [[-1.5, 0.75, 1.3], [1.5, 0.75, 1.3], [-1.6, 0.8, -1.2], [1.6, 0.8, -1.2]];
    const wheels = wheelPos.map((p) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(p[0], p[1], p[2]);
      group.add(w);
      return w;
    });

    // Cara del conductor como billboard
    const faceSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._faceTexture(character) }));
    faceSprite.scale.set(2.6, 2.6, 1);
    faceSprite.position.set(0, 2.6, -0.2);
    group.add(faceSprite);

    return { group, wheels, body };
  }

  _makeKartSprite(character) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._kartSpriteTexture(character), depthWrite: false }));
    sprite.scale.set(5, 5, 1);
    sprite.center.set(0.5, 0);
    return sprite;
  }

  // ---------------- Texturas procedurales ----------------
  _canvasTexture(draw, w = 256, h = 256) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  _grassTexture() {
    const t = this._canvasTexture((g, w, h) => {
      g.fillStyle = "#3f9e3f"; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        g.fillStyle = Math.random() > 0.5 ? "#37902f" : "#4bb04b";
        g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(200, 200);
    return t;
  }

  _roadTexture() {
    return this._canvasTexture((g, w, h) => {
      g.fillStyle = "#828282"; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1200; i++) {
        const v = 118 + Math.floor(Math.random() * 28);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      // líneas blancas de borde
      g.fillStyle = "#efefef";
      g.fillRect(5, 0, 5, h); g.fillRect(w - 10, 0, 5, h);
      // línea central blanca discontinua (como raceway)
      g.fillStyle = "#f4f4f4";
      g.fillRect(w / 2 - 3, 0, 6, h * 0.42);
    });
  }

  _rumbleTexture() {
    return this._canvasTexture((g, w, h) => {
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? "#d63031" : "#f3f3f3";
        g.fillRect((i * w) / 8, 0, w / 8, h);
      }
    }, 128, 16);
  }

  _wallTexture() {
    return this._canvasTexture((g, w, h) => {
      for (let i = 0; i < 6; i++) {
        g.fillStyle = i % 2 ? "#f4c20d" : "#1d4ed8";
        g.fillRect((i * w) / 6, 0, w / 6, h);
      }
    }, 96, 48);
  }

  _checkerTexture() {
    return this._canvasTexture((g, w, h) => {
      const n = 6;
      for (let y = 0; y < 2; y++)
        for (let x = 0; x < n; x++) {
          g.fillStyle = (x + y) % 2 ? "#111" : "#f5f5f5";
          g.fillRect((x * w) / n, (y * h) / 2, w / n, h / 2);
        }
    }, 128, 64);
  }

  _faceTexture(character) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d");
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const img = new Image();
    img.onload = () => {
      g.clearRect(0, 0, 256, 256);
      g.save();
      g.beginPath(); g.arc(128, 128, 118, 0, Math.PI * 2); g.closePath(); g.clip();
      g.drawImage(img, 8, 8, 240, 240);
      g.restore();
      g.lineWidth = 12; g.strokeStyle = character.color || "#fff";
      g.beginPath(); g.arc(128, 128, 118, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 5; g.strokeStyle = "#ffffff";
      g.beginPath(); g.arc(128, 128, 118, 0, Math.PI * 2); g.stroke();
      tex.needsUpdate = true;
    };
    img.src = character.photo;
    return tex;
  }

  _kartSpriteTexture(character) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d");
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const draw = (img) => {
      g.clearRect(0, 0, 256, 256);
      // ruedas
      g.fillStyle = "#111";
      g.fillRect(40, 150, 36, 70);
      g.fillRect(180, 150, 36, 70);
      // cuerpo
      g.fillStyle = character.color || "#d63031";
      g.beginPath(); g.roundRect(58, 120, 140, 95, 22); g.fill();
      g.lineWidth = 4; g.strokeStyle = "#000"; g.stroke();
      // cara
      g.save();
      g.beginPath(); g.arc(128, 95, 72, 0, Math.PI * 2); g.closePath(); g.clip();
      if (img) g.drawImage(img, 56, 23, 144, 144);
      else { g.fillStyle = "#eee"; g.fillRect(56, 23, 144, 144); }
      g.restore();
      g.lineWidth = 8; g.strokeStyle = character.color || "#fff";
      g.beginPath(); g.arc(128, 95, 72, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 3; g.strokeStyle = "#fff";
      g.beginPath(); g.arc(128, 95, 72, 0, Math.PI * 2); g.stroke();
      tex.needsUpdate = true;
    };
    draw(null);
    const img = new Image();
    img.onload = () => draw(img);
    img.src = character.photo;
    return tex;
  }

  // ---------------- HUD ----------------
  _buildHUD() {
    this.hud = {
      lap: document.getElementById("hud-lap"),
      time: document.getElementById("hud-time"),
      place: document.getElementById("hud-place"),
      placeSuffix: document.getElementById("hud-place-suffix"),
      positions: document.getElementById("hud-positions"),
      message: document.getElementById("race-message"),
      minimap: document.getElementById("hud-minimap"),
    };
    // columna de posiciones
    this.hud.positions.innerHTML = "";
    this.posSlots = [];
    const total = CHARACTERS.length;
    for (let i = 0; i < total; i++) {
      const slot = document.createElement("div");
      slot.className = "pos-slot";
      slot.innerHTML = `<span class="pos-num">${i + 1}</span><img class="pos-face" />`;
      this.hud.positions.appendChild(slot);
      this.posSlots.push(slot);
    }
    // minimapa
    this.miniPts = minimapPoints();
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of this.miniPts) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    }
    this.miniBounds = { minX, maxX, minZ, maxZ };
  }

  // ---------------- Ciclo ----------------
  start() {
    window.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("keyup", this._onKeyUp);
    this._resizeHandler = () => this.resize();
    window.addEventListener("resize", this._resizeHandler);
    this.resize();
    this.running = true;
    this.lastTs = performance.now();
    this.hud.message.textContent = "3";
    this._placeRacers();
    this._updateCamera(1);
    requestAnimationFrame(this._loop);
  }

  stop() {
    this.running = false;
    window.removeEventListener("keydown", this._onKeyDown);
    window.removeEventListener("keyup", this._onKeyUp);
    window.removeEventListener("resize", this._resizeHandler);
    if (this.renderer) this.renderer.dispose();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _loop(ts) {
    if (!this.running) return;
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(this._loop);
  }

  update(dt) {
    if (!this.started) {
      this.countdownTimer -= dt;
      if (this.countdownTimer <= 0) {
        this.countdown -= 1;
        this.countdownTimer += 1;
        if (this.countdown > 0) this.hud.message.textContent = String(this.countdown);
        else {
          this.hud.message.textContent = "¡YA!";
          this.started = true;
          setTimeout(() => { if (!this.finished) this.hud.message.textContent = ""; }, 600);
        }
      }
      this._updateRivals(dt, 0.0);
      this._placeRacers();
      this._updateCamera(0.1);
      return;
    }

    if (!this.finished) {
      this.raceTime += dt;
      this._updatePlayer(dt);
    }
    this._updateRivals(dt, 1);
    this._placeRacers();
    this._updateCamera(0.14);
    this._updateHUD();
  }

  _updatePlayer(dt) {
    const accel = this.keys["ArrowUp"] || this.keys["KeyW"];
    const brake = this.keys["ArrowDown"] || this.keys["KeyS"];
    const left = this.keys["ArrowLeft"] || this.keys["KeyA"];
    const right = this.keys["ArrowRight"] || this.keys["KeyD"];

    const offRoad = Math.abs(this.lateral) > ROAD_HALF;
    const maxSpeed = offRoad ? OFFROAD_MAX : MAX_SPEED;

    if (accel) this.speed += ACCEL * dt;
    else if (brake) this.speed -= BRAKE * dt;
    else this.speed -= ACCEL * 0.45 * dt;
    if (offRoad && this.speed > OFFROAD_MAX) this.speed -= OFFROAD_DECEL * dt;
    this.speed = Math.max(0, Math.min(maxSpeed, this.speed));

    const speedPct = this.speed / MAX_SPEED;
    let steerInput = 0;
    if (left) steerInput -= 1;
    if (right) steerInput += 1;
    this.lateral += steerInput * STEER * speedPct * dt;

    // fuerza centrífuga hacia afuera según la curvatura
    const f0 = trackFrame(this.u);
    const f1 = trackFrame(this.u + 0.004);
    const curl = f1.tangent.clone().sub(f0.tangent);
    const curveAmt = curl.dot(f0.normal);
    this.lateral += curveAmt * CENTRIFUGAL * speedPct;

    this.lateral = Math.max(-ROAD_HALF - 6, Math.min(ROAD_HALF + 6, this.lateral));
    this.heading += ((steerInput * 0.35 * speedPct) - this.heading) * Math.min(1, dt * 8);

    this.u += (this.speed * dt) / TRACK_LENGTH;
    if (this.u >= 1) {
      this.u -= 1;
      this.lap += 1;
      if (this.lap > this.totalLaps) {
        this.finished = true;
        this.lap = this.totalLaps;
        this.hud.message.textContent = "¡META!";
      }
    }
  }

  _updateRivals(dt, mul) {
    for (const r of this.rivals) {
      r.wobble += dt * 1.5;
      const spd = r.baseSpeed * mul;
      r.lateral += Math.sin(r.wobble) * 2 * dt;
      r.lateral = Math.max(-ROAD_HALF + 2, Math.min(ROAD_HALF - 2, r.lateral));
      const prevU = r.u;
      r.u += (spd * dt) / TRACK_LENGTH;
      if (r.u >= 1) { r.u -= 1; r.laps += 1; }
      r.progress = r.laps + r.u;
    }
  }

  _placeRacers() {
    // jugador
    const pf = trackFrame(this.u);
    const px = pf.pos.x + pf.normal.x * this.lateral;
    const pz = pf.pos.z + pf.normal.z * this.lateral;
    this.playerKart.group.position.set(px, 0, pz);
    const yaw = Math.atan2(pf.tangent.x, pf.tangent.z);
    this.playerKart.group.rotation.y = yaw + Math.PI;
    this.playerKart.group.rotation.z = -this.heading;
    for (const w of this.playerKart.wheels) w.rotation.x += this.speed * 0.02;
    this.playerPos = pf;
    this.playerXZ = { x: px, z: pz };

    // rivales
    for (const r of this.rivals) {
      const f = trackFrame(r.u);
      const x = f.pos.x + f.normal.x * r.lateral;
      const z = f.pos.z + f.normal.z * r.lateral;
      r.sprite.position.set(x, 0, z);
      r.xz = { x, z };
    }
  }

  _updateCamera(lerp) {
    const f = this.playerPos;
    const back = 11, height = 6, look = 14;
    const px = this.playerKart.group.position.x;
    const pz = this.playerKart.group.position.z;
    const targetPos = new THREE.Vector3(
      px - f.tangent.x * back,
      height,
      pz - f.tangent.z * back
    );
    const targetLook = new THREE.Vector3(
      px + f.tangent.x * look,
      2.2,
      pz + f.tangent.z * look
    );
    this.camPos.lerp(targetPos, lerp);
    this.camLook.lerp(targetLook, lerp);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  _updateHUD() {
    this.hud.lap.textContent = `LAP ${Math.min(this.lap, this.totalLaps)}/${this.totalLaps}`;
    const t = this.raceTime;
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    const cs = Math.floor((t * 100) % 100);
    this.hud.time.textContent = `${m}'${String(s).padStart(2, "0")}"${String(cs).padStart(2, "0")}`;

    // ranking
    const playerProgress = (this.lap - 1) + this.u;
    const ranking = this.rivals.map((r) => ({ r, progress: r.progress ?? r.laps + r.u }));
    ranking.push({ player: true, progress: playerProgress });
    ranking.sort((a, b) => b.progress - a.progress);

    let place = 1;
    ranking.forEach((entry, i) => {
      const slot = this.posSlots[i];
      const num = slot.querySelector(".pos-num");
      const face = slot.querySelector(".pos-face");
      num.textContent = i + 1;
      if (entry.player) {
        face.src = this.character.photo;
        slot.classList.add("is-player");
        place = i + 1;
      } else {
        face.src = entry.r.character.photo;
        slot.classList.remove("is-player");
      }
    });

    const suffix = ["th", "st", "nd", "rd"];
    const ord = (place % 10 < 4 && Math.floor(place / 10) !== 1) ? suffix[place % 10] : "th";
    this.hud.place.firstChild && (this.hud.place.childNodes[0].nodeValue = String(place));
    this.hud.place.innerHTML = `${place}<span>${ord}</span>`;

    this._drawMinimap(ranking);
  }

  _drawMinimap() {
    const cv = this.hud.minimap;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    const b = this.miniBounds;
    const pad = 14;
    const sx = (W - pad * 2) / (b.maxX - b.minX);
    const sz = (H - pad * 2) / (b.maxZ - b.minZ);
    const sc = Math.min(sx, sz);
    const toXY = (x, z) => [pad + (x - b.minX) * sc, pad + (z - b.minZ) * sc];

    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    this.miniPts.forEach((p, i) => {
      const [X, Y] = toXY(p.x, p.z);
      if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
    });
    ctx.stroke();

    for (const r of this.rivals) {
      if (!r.xz) continue;
      const [X, Y] = toXY(r.xz.x, r.xz.z);
      ctx.fillStyle = r.character.color || "#fff";
      ctx.beginPath(); ctx.arc(X, Y, 4, 0, Math.PI * 2); ctx.fill();
    }
    if (this.playerXZ) {
      const [X, Y] = toXY(this.playerXZ.x, this.playerXZ.z);
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(X, Y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#000"; ctx.lineWidth = 2; ctx.stroke();
    }
  }
}
