// Pista 3D del Mundo 1: "Circuito Carlos Mario".
// Definida como una curva cerrada Catmull-Rom en el plano XZ (y = altura).
// Three.js genera la geometría de la carretera, el césped y los adornos.

const ROAD_WIDTH = 22;          // ancho total de la carretera (unidades)
const ROAD_HALF = ROAD_WIDTH / 2;

// Puntos de control de un circuito ovalado con curvas tipo Mario Kart.
function buildControlPoints() {
  const pts = [];
  const rx = 185, rz = 140;
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    // variación suave de radio para curvas limpias tipo raceway
    const wobble = 1 + 0.06 * Math.sin(a * 2) + 0.04 * Math.cos(a * 3);
    const x = Math.cos(a) * rx * wobble;
    const z = Math.sin(a) * rz * wobble;
    pts.push(new THREE.Vector3(x, 0, z));
  }
  return pts;
}

const TRACK_CURVE = new THREE.CatmullRomCurve3(buildControlPoints(), true, "catmullrom", 0.5);
const TRACK_LENGTH = TRACK_CURVE.getLength();

// Posición y marco de referencia en el parámetro u (0..1) con un offset lateral
function trackFrame(u) {
  u = ((u % 1) + 1) % 1;
  const pos = TRACK_CURVE.getPointAt(u);
  const tangent = TRACK_CURVE.getTangentAt(u).normalize();
  // normal horizontal (perpendicular a la tangente en el plano XZ)
  const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  return { pos, tangent, normal };
}

// Puntos 2D (XZ) para dibujar el minimapa
function minimapPoints(samples = 120) {
  const arr = [];
  for (let i = 0; i <= samples; i++) {
    const p = TRACK_CURVE.getPointAt(i / samples);
    arr.push({ x: p.x, z: p.z });
  }
  return arr;
}
