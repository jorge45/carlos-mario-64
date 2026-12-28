// El taller: la vista 3D y las miniaturas de la elección de vehículo (también las
// usa la sala online). Un solo renderer para todo; las miniaturas se pintan en él
// y se copian a cada <canvas>.
const Garage = (() => {
  let renderer, scene, camera, view = null, shown = null, raf = 0, angle = 0.6;
  const cache = new Map();

  function setup() {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x6b5a48, 0.95));
    const sun = new THREE.DirectionalLight(0xffffff, 0.45);
    sun.position.set(3, 6, 5);
    scene.add(sun);
    camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  }

  function model(character, vehicle, paint, driver) {
    const key = [driver ? character.id : "", vehicle, paint].join("|");
    if (!cache.has(key)) {
      cache.set(key, Characters3D.buildKart(character, { vehicle, paint, driver }).group);
    }
    return cache.get(key);
  }

  // Encuadra `group` en un lienzo de w × h, girado `yaw`.
  function render(group, w, h, yaw) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    group.position.set(0, 0, 0);
    const box = new THREE.Box3().setFromObject(group);
    const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    const half = Math.tan((camera.fov / 2) * Math.PI / 180);
    // radio del giro en el piso: que quepa se mire por donde se mire
    const radius = Math.hypot(size.x, size.z) / 2;
    const dist = Math.max(size.y / 2, radius / camera.aspect) / half * 1.12 + radius * 0.8;
    camera.position.set(Math.sin(yaw) * dist, mid.y + dist * 0.2, Math.cos(yaw) * dist);
    camera.lookAt(0, mid.y, 0);
    group.position.set(-mid.x, 0, -mid.z);
    scene.add(group);
    renderer.render(scene, camera);
    scene.remove(group);
  }

  // Miniatura del vehículo (sin conductor) en un <canvas> 2D.
  function thumb(canvas, vehicle, paint) {
    if (!renderer) setup();
    renderer.setPixelRatio(1);
    render(model(CHARACTERS[0], vehicle, paint, false), canvas.width, canvas.height, 0.9);
    const g = canvas.getContext("2d");
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(renderer.domElement, 0, 0, canvas.width, canvas.height);
  }

  function frame() {
    raf = requestAnimationFrame(frame);
    const w = view.clientWidth, h = view.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(w * ratio), H = Math.round(h * ratio);
    if (view.width !== W || view.height !== H) { view.width = W; view.height = H; }
    angle += 0.008;
    renderer.setPixelRatio(1);
    render(shown, W, H, angle);
    const g = view.getContext("2d");
    g.clearRect(0, 0, W, H);
    g.drawImage(renderer.domElement, 0, 0, W, H);
  }

  // Vehículo con su conductor, girando en `canvas`.
  function open(canvas, character, vehicle, paint) {
    if (!renderer) setup();
    view = canvas;
    shown = model(character, vehicle, paint, true);
    if (!raf) frame();
  }

  function close() {
    cancelAnimationFrame(raf);
    raf = 0;
  }

  return { open, close, thumb };
})();
