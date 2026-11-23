// Pista del Mundo 1: "Circuito Carlos Mario"
// Definimos puntos de control de un circuito cerrado y generamos una
// spline suave (Catmull-Rom) para la carretera, el césped y los muros.

const ROAD_WIDTH = 360;
const GRASS_MARGIN = 160; // césped extra antes del muro

const CONTROL_POINTS = [
  { x: 0,    y: 0 },
  { x: 900,  y: -200 },
  { x: 1700, y: 0 },
  { x: 2000, y: 700 },
  { x: 1700, y: 1400 },
  { x: 900,  y: 1700 },
  { x: 300,  y: 1300 },
  { x: 100,  y: 900 },
  { x: 600,  y: 700 },
  { x: 300,  y: 300 },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return {
    x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

function buildTrackPath(samplesPerSegment = 24) {
  const pts = [];
  const n = CONTROL_POINTS.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let s = 0; s < samplesPerSegment; s++) {
      const t = s / samplesPerSegment;
      pts.push(catmullRom(p0, p1, p2, p3, t));
    }
  }
  return pts;
}

const TRACK_PATH = buildTrackPath();

// Devuelve { distance, segIndex, t, nearestPoint } al segmento más cercano
function nearestOnTrack(x, y) {
  let best = { distance: Infinity, segIndex: 0 };
  for (let i = 0; i < TRACK_PATH.length; i++) {
    const a = TRACK_PATH[i];
    const b = TRACK_PATH[(i + 1) % TRACK_PATH.length];
    const dx = b.x - a.x, dy = b.y - a.y;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((x - a.x) * dx + (y - a.y) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = a.x + dx * t, py = a.y + dy * t;
    const d = Math.hypot(x - px, y - py);
    if (d < best.distance) {
      best = { distance: d, segIndex: i, t, nearestPoint: { x: px, y: py } };
    }
  }
  return best;
}

// Progreso 0..1 a lo largo del circuito según el índice de segmento más cercano
function trackProgress(segIndex, t) {
  return (segIndex + t) / TRACK_PATH.length;
}

function surfaceAt(x, y) {
  const near = nearestOnTrack(x, y);
  if (near.distance <= ROAD_WIDTH / 2) return "road";
  if (near.distance <= ROAD_WIDTH / 2 + GRASS_MARGIN) return "grass";
  return "wall";
}

const START_POINT = TRACK_PATH[0];
const START_DIR = (() => {
  const a = TRACK_PATH[0], b = TRACK_PATH[1];
  return Math.atan2(b.y - a.y, b.x - a.x);
})();
