// Pista del Mundo 1: "Circuito Carlos Mario"
// Carretera definida como una secuencia de segmentos (estilo pseudo-3D
// clásico de carreras: carretera por segmentos con curva y altura),
// renderizada con cámara en perspectiva detrás del kart.

const SEGMENT_LENGTH = 200;
const ROAD_WIDTH = 2000;
const RUMBLE_LENGTH = 3;
const LANES = 3;

const CURVE = { NONE: 0, EASY: 2, MEDIUM: 4, HARD: 6 };
const HILL = { NONE: 0, LOW: 20, MEDIUM: 40, HIGH: 60 };
const LEN = { NONE: 0, SHORT: 25, MEDIUM: 50, LONG: 100 };

function easeIn(a, b, p) { return a + (b - a) * Math.pow(p, 2); }
function easeInOut(a, b, p) { return a + (b - a) * ((-Math.cos(p * Math.PI) / 2) + 0.5); }

function buildSegments() {
  const segments = [];

  function lastY() { return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y; }

  function addSegment(curve, y) {
    const n = segments.length;
    segments.push({
      index: n,
      p1: { world: { x: 0, y: lastY(), z: n * SEGMENT_LENGTH }, camera: {}, screen: {} },
      p2: { world: { x: 0, y: y, z: (n + 1) * SEGMENT_LENGTH }, camera: {}, screen: {} },
      curve: curve,
      sprites: [],
      color: Math.floor(n / RUMBLE_LENGTH) % 2 ? "dark" : "light",
    });
  }

  function addRoad(enter, hold, leave, curve, height) {
    const startY = lastY();
    const endY = startY + (height || 0);
    const total = enter + hold + leave;
    for (let i = 0; i < enter; i++) addSegment(easeIn(0, curve, i / enter), easeInOut(startY, endY, (i) / total));
    for (let i = 0; i < hold; i++) addSegment(curve, easeInOut(startY, endY, (enter + i) / total));
    for (let i = 0; i < leave; i++) addSegment(easeInOut(curve, 0, i / leave), easeInOut(startY, endY, (enter + hold + i) / total));
  }

  function addStraight(n) { addRoad(n, n, n, CURVE.NONE, 0); }
  function addCurve(n, curve, height) { addRoad(n, n, n, curve, height); }

  // --- Trazado del Circuito Carlos Mario ---
  addStraight(LEN.MEDIUM);
  addCurve(LEN.MEDIUM, CURVE.EASY, 0);
  addStraight(LEN.SHORT);
  addCurve(LEN.LONG, CURVE.MEDIUM, HILL.LOW);
  addStraight(LEN.SHORT);
  addCurve(LEN.MEDIUM, -CURVE.EASY, 0);
  addStraight(LEN.MEDIUM);
  addCurve(LEN.LONG, -CURVE.HARD, -HILL.LOW);
  addStraight(LEN.SHORT);
  addCurve(LEN.MEDIUM, CURVE.MEDIUM, HILL.MEDIUM);
  addCurve(LEN.MEDIUM, CURVE.MEDIUM, -HILL.MEDIUM);
  addStraight(LEN.SHORT);
  addCurve(LEN.LONG, -CURVE.MEDIUM, 0);
  addStraight(LEN.MEDIUM);

  // cierre de vuelta
  segments[segments.length - 1].p2.world.y = 0;

  // línea de meta en el segmento 0
  segments[0].color = "finish";

  return segments;
}

const SEGMENTS = buildSegments();
const TRACK_LENGTH = SEGMENTS.length * SEGMENT_LENGTH;

function findSegment(z) {
  const idx = Math.floor(z / SEGMENT_LENGTH) % SEGMENTS.length;
  return SEGMENTS[(idx + SEGMENTS.length) % SEGMENTS.length];
}
