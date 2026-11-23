// Motor de carrera pseudo-3D "Mundo 1": cámara en perspectiva detrás del
// kart, al estilo de los clásicos juegos de carreras de los 90 (N64/OutRun).
// 100% canvas 2D, sin librerías externas.

const CAMERA_HEIGHT = 900;
const CAMERA_DEPTH = 1 / Math.tan((100 / 2) * Math.PI / 180);
const DRAW_DISTANCE = 180;
const FOG_DISTANCE = 140;
const CENTRIFUGAL = 0.3;
const MAX_SPEED = 950;
const ACCEL = 620;
const BRAKE = 1100;
const OFFROAD_DECEL = 900;
const OFFROAD_MAX_SPEED = MAX_SPEED * 0.45;

const COLORS = {
  sky: "#5fb4ff",
  light: { road: "#6b6b6b", grass: "#3a8f3a", rumble: "#e8e8e8", lane: "#e8c93f" },
  dark: { road: "#656565", grass: "#358a35", rumble: "#c0392b", lane: "#656565" },
  finish: { road: "#444444", grass: "#3a8f3a", rumble: "#111111", lane: "#ffffff" },
};

function project(p, cameraX, cameraY, cameraZ, width, height, roadWidth) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  const clampedZ = Math.max(p.camera.z, 1);
  p.screen.scale = CAMERA_DEPTH / clampedZ;
  p.screen.x = Math.round((width / 2) + (p.screen.scale * p.camera.x * width / 2));
  p.screen.y = Math.round((height / 2) - (p.screen.scale * p.camera.y * height / 2));
  p.screen.w = Math.round(p.screen.scale * roadWidth * width / 2);
}

function rumbleWidth(projectedW) { return projectedW / Math.max(6, LANES * 2); }
function laneMarkerWidth(projectedW) { return projectedW / Math.max(32, LANES * 8); }

class Race {
  constructor(canvas, character) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.character = character;

    this.playerZ = 0;
    this.playerX = 0;
    this.speed = 0;
    this.lap = 1;
    this.totalLaps = 3;
    this.raceTime = 0;
    this.finished = false;
    this.started = false;
    this.countdown = 3;
    this.countdownTimer = 1;
    this.running = false;

    this.faceImg = new Image();
    this.faceImg.src = character.photo;

    // Rivales: el resto de personajes, no seleccionables, corriendo en pista
    this.ai = CHARACTERS.filter((c) => c.id !== character.id).map((c, i) => {
      const img = new Image();
      img.src = c.photo;
      return {
        character: c,
        img,
        z: i * 260 + Math.random() * 80,
        lapsCompleted: 0,
        x: (Math.random() * 1.2 - 0.6),
        baseSpeed: 520 + Math.random() * 230,
        wobblePhase: Math.random() * Math.PI * 2,
      };
    });

    this.keys = {};
    this._onKeyDown = (e) => { this.keys[e.code] = true; };
    this._onKeyUp = (e) => { this.keys[e.code] = false; };
    this._loop = this._loop.bind(this);
  }

  start() {
    window.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("keyup", this._onKeyUp);
    this.resize();
    this._resizeHandler = () => this.resize();
    window.addEventListener("resize", this._resizeHandler);
    this.running = true;
    this.lastTs = performance.now();
    document.getElementById("race-message").textContent = "3";
    requestAnimationFrame(this._loop);
  }

  stop() {
    this.running = false;
    window.removeEventListener("keydown", this._onKeyDown);
    window.removeEventListener("keyup", this._onKeyUp);
    window.removeEventListener("resize", this._resizeHandler);
  }

  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  _loop(ts) {
    if (!this.running) return;
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.update(dt);
    this.render();
    requestAnimationFrame(this._loop);
  }

  update(dt) {
    if (!this.started) {
      this.countdownTimer -= dt;
      if (this.countdownTimer <= 0) {
        this.countdown -= 1;
        this.countdownTimer += 1;
        const msg = document.getElementById("race-message");
        if (this.countdown > 0) msg.textContent = String(this.countdown);
        else { msg.textContent = "¡YA!"; this.started = true; setTimeout(() => { if (!this.finished) document.getElementById("race-message").textContent = ""; }, 500); }
      }
      this._updateAI(dt, 0.4);
      return;
    }

    if (this.finished) { this._updateAI(dt, 1); return; }
    this.raceTime += dt;

    const accelerating = this.keys["ArrowUp"] || this.keys["KeyW"];
    const braking = this.keys["ArrowDown"] || this.keys["KeyS"];
    const left = this.keys["ArrowLeft"] || this.keys["KeyA"];
    const right = this.keys["ArrowRight"] || this.keys["KeyD"];

    const offRoad = Math.abs(this.playerX) > 1;
    const maxSpeed = offRoad ? OFFROAD_MAX_SPEED : MAX_SPEED;

    if (accelerating) this.speed += ACCEL * dt;
    else if (braking) this.speed -= BRAKE * dt;
    else this.speed -= (ACCEL * 0.5) * dt;

    if (offRoad && this.speed > OFFROAD_MAX_SPEED) this.speed -= OFFROAD_DECEL * dt;

    this.speed = Math.max(0, Math.min(maxSpeed, this.speed));

    const segment = findSegment(this.playerZ);
    const speedPercent = this.speed / MAX_SPEED;

    this.playerX -= (segment.curve * speedPercent * CENTRIFUGAL) * dt * 2.2;

    const steer = 2.6 * speedPercent;
    if (left) this.playerX -= steer * dt;
    if (right) this.playerX += steer * dt;

    this.playerX = Math.max(-1.5, Math.min(1.5, this.playerX));

    const prevZ = this.playerZ;
    this.playerZ += this.speed * dt;

    // vueltas
    if (this.playerZ >= TRACK_LENGTH) {
      this.playerZ -= TRACK_LENGTH;
      this.lap += 1;
      if (this.lap > this.totalLaps) {
        this.finished = true;
        this.lap = this.totalLaps;
        document.getElementById("race-message").textContent = "¡META!";
      }
    }

    this._updateAI(dt, 1);

    document.getElementById("hud-lap").textContent = `VUELTA ${Math.min(this.lap, this.totalLaps)}/${this.totalLaps}`;
    const m = Math.floor(this.raceTime / 60).toString().padStart(2, "0");
    const s = (this.raceTime % 60).toFixed(1).padStart(4, "0");
    document.getElementById("hud-time").textContent = `${m}:${s}`;

    // posición entre todos los corredores
    const playerDist = (this.lap - 1) * TRACK_LENGTH + this.playerZ;
    let ahead = 0;
    for (const a of this.ai) { if (a.totalDistance > playerDist) ahead++; }
    document.getElementById("hud-pos").textContent = `POS ${ahead + 1}/${this.ai.length + 1}`;
  }

  _updateAI(dt, speedMul) {
    for (const a of this.ai) {
      const seg = findSegment(a.z);
      const spd = a.baseSpeed * speedMul;
      a.z += spd * dt;
      a.wobblePhase += dt * 1.5;
      a.x = Math.max(-0.9, Math.min(0.9, a.x - seg.curve * 0.002 * spd * dt + Math.sin(a.wobblePhase) * 0.002));
      if (a.z >= TRACK_LENGTH) { a.z -= TRACK_LENGTH; a.lapsCompleted += 1; }
      a.totalDistance = a.lapsCompleted * TRACK_LENGTH + a.z;
    }
  }

  render() {
    const { ctx, canvas } = this;
    const width = canvas.width, height = canvas.height;

    // cielo
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height * 0.55);
    skyGrad.addColorStop(0, "#1e6fd9");
    skyGrad.addColorStop(1, "#9fd8ff");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height * 0.55);

    // montañas lejanas con parallax simple
    const baseSegment = findSegment(this.playerZ);
    const basePercent = (this.playerZ % SEGMENT_LENGTH) / SEGMENT_LENGTH;
    const playerY = baseSegment.p1.world.y + (baseSegment.p2.world.y - baseSegment.p1.world.y) * basePercent;

    ctx.fillStyle = "#2f8f52";
    this._drawHills(width, height * 0.55, 0.3, 90, "#2f8f52");
    this._drawHills(width, height * 0.58, 0.55, 60, "#276f40");

    // césped de fondo (debajo del horizonte)
    ctx.fillStyle = COLORS.light.grass;
    ctx.fillRect(0, height * 0.55, width, height * 0.45);

    const cameraHeight = CAMERA_HEIGHT + playerY;
    const cameraZ = this.playerZ;
    let x = 0, dx = -(baseSegment.curve * basePercent);
    let maxy = height;

    const spritesToDraw = [];

    for (let n = 0; n < DRAW_DISTANCE; n++) {
      const segment = SEGMENTS[(baseSegment.index + n) % SEGMENTS.length];
      const looped = (baseSegment.index + n) >= SEGMENTS.length;
      const segZOffset = looped ? TRACK_LENGTH : 0;

      project(segment.p1, this.playerX * ROAD_WIDTH - x, cameraHeight, cameraZ - segZOffset, width, height, ROAD_WIDTH);
      project(segment.p2, this.playerX * ROAD_WIDTH - (x + dx), cameraHeight, cameraZ - segZOffset, width, height, ROAD_WIDTH);

      x += dx;
      dx += segment.curve;

      if (segment.p1.camera.z <= CAMERA_DEPTH) continue;
      if (segment.p2.screen.y >= maxy) continue;

      const fog = Math.max(0, Math.min(1, (n / FOG_DISTANCE)));
      this._drawSegment(
        width,
        segment.p1.screen, segment.p2.screen,
        COLORS[segment.color] || COLORS.light,
        fog
      );
      maxy = segment.p1.screen.y;

      // posiciona rivales cuyo z cae dentro de este segmento
      for (const a of this.ai) {
        const relative = ((a.z - this.playerZ) % TRACK_LENGTH + TRACK_LENGTH) % TRACK_LENGTH;
        const spriteZ = this.playerZ + relative;
        if (spriteZ >= segment.p1.world.z + segZOffset && spriteZ < segment.p2.world.z + segZOffset) {
          const sp = { world: { x: a.x * ROAD_WIDTH / 2, y: 0, z: spriteZ }, camera: {}, screen: {} };
          project(sp, this.playerX * ROAD_WIDTH - x, cameraHeight, cameraZ - segZOffset, width, height, ROAD_WIDTH);
          if (sp.screen.w > 1 && sp.screen.y < maxy + 400) {
            spritesToDraw.push({ sp, a, fog });
          }
        }
      }
    }

    // dibuja rivales de atrás hacia adelante (ya vienen en orden por n creciente -> lejos primero)
    for (const { sp, a, fog } of spritesToDraw) {
      this._drawKartSprite(sp, a.img, a.character.color, fog);
    }

    // kart del jugador, siempre al frente-centro-abajo
    this._drawPlayerKart(width, height);
  }

  _drawHills(width, horizonY, parallax, amplitude, color) {
    const { ctx } = this;
    const offset = ((this.playerX * 400) * parallax) % width;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-offset - width, horizonY);
    for (let i = -1; i <= 2; i++) {
      const bx = -offset + i * width;
      ctx.lineTo(bx, horizonY);
      ctx.quadraticCurveTo(bx + width * 0.25, horizonY - amplitude, bx + width * 0.5, horizonY);
      ctx.quadraticCurveTo(bx + width * 0.75, horizonY - amplitude * 0.6, bx + width, horizonY);
    }
    ctx.lineTo(width * 2, horizonY + 10);
    ctx.lineTo(-width, horizonY + 10);
    ctx.closePath();
    ctx.fill();
  }

  _drawSegment(width, p1, p2, color, fog) {
    const { ctx } = this;
    const r1 = rumbleWidth(p1.w), r2 = rumbleWidth(p2.w);
    const l1 = laneMarkerWidth(p1.w), l2 = laneMarkerWidth(p2.w);

    // césped
    ctx.fillStyle = color.grass;
    ctx.fillRect(0, p2.y, width, p1.y - p2.y);

    // rumble (borde)
    this._poly(p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, color.rumble);
    this._poly(p1.x + p1.w, p1.y, p1.x + p1.w + r1, p1.y, p2.x + p2.w + r2, p2.y, p2.x + p2.w, p2.y, color.rumble);

    // carretera
    this._poly(p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, color.road);

    // líneas de carril
    if (color.lane !== color.road) {
      const lw1 = p1.w / 16, lw2 = p2.w / 16;
      for (let lane = 1; lane < LANES; lane++) {
        const laneX1 = p1.x - p1.w + (2 * p1.w * lane) / LANES;
        const laneX2 = p2.x - p2.w + (2 * p2.w * lane) / LANES;
        this._poly(laneX1 - lw1, p1.y, laneX1 + lw1, p1.y, laneX2 + lw2, p2.y, laneX2 - lw2, p2.y, color.lane);
      }
    }

    if (fog > 0) {
      ctx.fillStyle = `rgba(159, 216, 255, ${fog * 0.55})`;
      ctx.fillRect(0, p2.y, width, p1.y - p2.y);
    }
  }

  _poly(x1, y1, x2, y2, x3, y3, x4, y4, color) {
    const { ctx } = this;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.lineTo(x4, y4);
    ctx.closePath();
    ctx.fill();
  }

  _drawKartSprite(sp, img, color, fog) {
    const { ctx, canvas } = this;
    const scale = sp.screen.w / 1100;
    const maxSize = canvas.width * 0.32;
    const kartW = Math.min(maxSize, 260 * scale), kartH = Math.min(maxSize, 260 * scale);
    const sx = sp.screen.x, sy = sp.screen.y;

    ctx.save();
    ctx.translate(sx, sy - kartH * 0.5);

    // sombra
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(0, kartH * 0.42, kartW * 0.4, kartH * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();

    // cuerpo del kart
    ctx.fillStyle = color || "#d63031";
    ctx.beginPath();
    ctx.roundRect(-kartW * 0.32, -kartH * 0.1, kartW * 0.64, kartH * 0.42, kartW * 0.12);
    ctx.fill();
    ctx.strokeStyle = "#000";
    ctx.lineWidth = Math.max(1, scale);
    ctx.stroke();

    // cabeza / foto
    const r = kartW * 0.28;
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, -kartH * 0.12, r, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    if (img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, -r, -kartH * 0.12 - r, r * 2, r * 2);
    } else {
      ctx.fillStyle = "#fff";
      ctx.fillRect(-r, -kartH * 0.12 - r, r * 2, r * 2);
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, -kartH * 0.12, r, 0, Math.PI * 2);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = Math.max(1, 1.5 * scale);
    ctx.stroke();

    if (fog > 0) {
      ctx.fillStyle = `rgba(159, 216, 255, ${Math.min(0.85, fog)})`;
      ctx.fillRect(-kartW, -kartH, kartW * 2, kartH * 2);
    }

    ctx.restore();
  }

  _drawPlayerKart(width, height) {
    const { ctx } = this;
    const bounce = Math.min(8, this.speed / 90) * Math.sin(performance.now() / 70);
    const cx = width / 2 + this.playerX * width * 0.12;
    const cy = height - height * 0.14 + bounce;
    const kartW = width * 0.22, kartH = width * 0.22;

    ctx.save();
    ctx.translate(cx, cy);

    // sombra
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(0, kartH * 0.46, kartW * 0.42, kartH * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();

    // ruedas traseras
    ctx.fillStyle = "#111";
    ctx.fillRect(-kartW * 0.46, -kartH * 0.02, kartW * 0.16, kartH * 0.28);
    ctx.fillRect(kartW * 0.30, -kartH * 0.02, kartW * 0.16, kartH * 0.28);

    // cuerpo
    ctx.fillStyle = this.character.color || "#d63031";
    ctx.beginPath();
    ctx.roundRect(-kartW * 0.3, -kartH * 0.3, kartW * 0.6, kartH * 0.5, kartW * 0.12);
    ctx.fill();
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 2;
    ctx.stroke();

    // volante
    ctx.strokeStyle = "#222";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, -kartH * 0.3, kartW * 0.12, Math.PI, Math.PI * 2);
    ctx.stroke();

    // cabeza / foto del jugador
    const r = kartW * 0.2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, -kartH * 0.42, r, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    if (this.faceImg.complete && this.faceImg.naturalWidth > 0) {
      ctx.drawImage(this.faceImg, -r, -kartH * 0.42 - r, r * 2, r * 2);
    } else {
      ctx.fillStyle = "#fff";
      ctx.fillRect(-r, -kartH * 0.42 - r, r * 2, r * 2);
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, -kartH * 0.42, r, 0, Math.PI * 2);
    ctx.strokeStyle = "#ffe600";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.restore();
  }
}
