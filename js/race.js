// Motor de carrera "Mundo 1": vista superior con cámara que sigue al kart.

class Race {
  constructor(canvas, character) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.character = character;

    this.kart = {
      x: START_POINT.x,
      y: START_POINT.y,
      angle: START_DIR,
      speed: 0,
    };

    this.keys = {};
    this.lap = 1;
    this.totalLaps = 3;
    this.lastProgress = 0;
    this.finished = false;
    this.raceTime = 0;
    this.running = false;

    this.faceImg = new Image();
    this.faceImg.src = character.photo;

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
    if (this.finished) return;
    this.raceTime += dt;

    const k = this.kart;
    const accelerating = this.keys["ArrowUp"] || this.keys["KeyW"];
    const braking = this.keys["ArrowDown"] || this.keys["KeyS"];
    const left = this.keys["ArrowLeft"] || this.keys["KeyA"];
    const right = this.keys["ArrowRight"] || this.keys["KeyD"];

    const surface = surfaceAt(k.x, k.y);
    const maxSpeed = surface === "grass" ? 260 : 620;
    const accel = surface === "grass" ? 220 : 420;
    const friction = 260;
    const brakePower = 520;

    if (accelerating) {
      k.speed += accel * dt;
    } else if (braking) {
      k.speed -= brakePower * dt;
    } else {
      // fricción natural
      if (k.speed > 0) k.speed = Math.max(0, k.speed - friction * dt);
      else if (k.speed < 0) k.speed = Math.min(0, k.speed + friction * dt);
    }
    k.speed = Math.max(-maxSpeed * 0.5, Math.min(maxSpeed, k.speed));

    // muro: rebote y frenado fuerte
    if (surface === "wall") {
      k.speed *= 0.9;
      k.speed -= Math.sign(k.speed || 1) * 400 * dt;
    }

    const steerFactor = Math.min(1, Math.abs(k.speed) / 150);
    const turnSpeed = 2.4 * steerFactor * (k.speed < 0 ? -1 : 1);
    if (left) k.angle -= turnSpeed * dt;
    if (right) k.angle += turnSpeed * dt;

    k.x += Math.cos(k.angle) * k.speed * dt;
    k.y += Math.sin(k.angle) * k.speed * dt;

    // vueltas
    const near = nearestOnTrack(k.x, k.y);
    const progress = trackProgress(near.segIndex, near.t);
    if (this.lastProgress > 0.85 && progress < 0.15) {
      this.lap += 1;
      if (this.lap > this.totalLaps) {
        this.finished = true;
        this.lap = this.totalLaps;
        document.getElementById("race-message").textContent = "¡META!";
      }
    }
    this.lastProgress = progress;

    document.getElementById("hud-lap").textContent = `VUELTA ${Math.min(this.lap, this.totalLaps)}/${this.totalLaps}`;
    const m = Math.floor(this.raceTime / 60).toString().padStart(2, "0");
    const s = (this.raceTime % 60).toFixed(1).padStart(4, "0");
    document.getElementById("hud-time").textContent = `${m}:${s}`;
  }

  render() {
    const { ctx, canvas, kart } = this;
    const w = canvas.width, h = canvas.height;

    ctx.save();
    ctx.fillStyle = "#3a8f3a";
    ctx.fillRect(0, 0, w, h);

    // Cámara centrada en el kart, rotada para que siempre mire "hacia arriba"
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-kart.angle - Math.PI / 2);
    ctx.translate(-kart.x, -kart.y);

    // Carretera
    ctx.beginPath();
    TRACK_PATH.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    ctx.strokeStyle = "#5a5a5a";
    ctx.lineWidth = ROAD_WIDTH;
    ctx.stroke();

    // Bordes rojo/blanco
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = ROAD_WIDTH + 18;
    ctx.setLineDash([40, 40]);
    ctx.globalCompositeOperation = "destination-over";
    ctx.stroke();
    ctx.globalCompositeOperation = "source-over";
    ctx.setLineDash([]);

    // Linea central discontinua
    ctx.strokeStyle = "#f1c40f";
    ctx.lineWidth = 6;
    ctx.setLineDash([30, 30]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Meta
    const a = TRACK_PATH[0], b = TRACK_PATH[1];
    const dirX = b.x - a.x, dirY = b.y - a.y;
    const len = Math.hypot(dirX, dirY) || 1;
    const nx = -dirY / len, ny = dirX / len;
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(Math.atan2(dirY, dirX) + Math.PI / 2);
    const checkW = ROAD_WIDTH, checkH = 24, tiles = 10;
    for (let i = 0; i < tiles; i++) {
      ctx.fillStyle = i % 2 === 0 ? "#111" : "#eee";
      ctx.fillRect(-checkW / 2 + (i * checkW) / tiles, -checkH / 2, checkW / tiles, checkH);
    }
    ctx.restore();

    // Kart del jugador (siempre apuntando hacia arriba en pantalla gracias a la cámara)
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.rotate(kart.angle + Math.PI / 2);
    this._drawKart(ctx);
    ctx.restore();

    ctx.restore();
  }

  _drawKart(ctx) {
    const color = this.character.color || "#d63031";
    // ruedas
    ctx.fillStyle = "#111";
    ctx.fillRect(-26, -4, 14, 20);
    ctx.fillRect(12, -4, 14, 20);
    ctx.fillRect(-26, -28, 14, 20);
    ctx.fillRect(12, -28, 14, 20);

    // cuerpo
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-20, -34, 40, 54, 10);
    ctx.fill();
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 2;
    ctx.stroke();

    // cabeza / foto del personaje
    const r = 16;
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, -16, r, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    if (this.faceImg.complete && this.faceImg.naturalWidth > 0) {
      ctx.drawImage(this.faceImg, -r, -16 - r, r * 2, r * 2);
    } else {
      ctx.fillStyle = "#fff";
      ctx.fillRect(-r, -16 - r, r * 2, r * 2);
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, -16, r, 0, Math.PI * 2);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}
