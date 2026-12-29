// Sistema de MUNDOS del Grand Prix de Carlos Mario 64.
// Cada mundo define sus puntos de control (curva cerrada Catmull-Rom en XZ,
// con 'y' para lomas y bajadas), su ancho de carretera, su tema de colores y
// sus adornos especiales (túneles, estatuas, colinas, edificios).
// musicVolume: los mundos 2 y 3 van más bajos para no tapar efectos y voces.
//
// Globals mutables que consume race.js para dibujar: TRACK, TRACK_LENGTH,
// ROAD_WIDTH, ROAD_HALF, WORLD. Se cambian con setWorld(i).

// ---------- Definición de los tres mundos ----------
const WORLDS = [
  // ---------------- MUNDO 1: el circuito original (plano) ----------------
  {
    id: "carlosmario",
    name: "COLOMBIA CITY",
    subtitle: "COLOMBIA CITY",
    resumen: "Circuito plano y veloz para calentar motores.",
    lugares: ["Vallas y tiendas", "Retenes"],
    musicVolume: 0.5,
    roadWidth: 34,
    build: function () {
      const pts = [];
      const rx = 185, rz = 140, n = 12;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const wobble = 1 + 0.06 * Math.sin(a * 2) + 0.04 * Math.cos(a * 3);
        pts.push(new THREE.Vector3(Math.cos(a) * rx * wobble, 0, Math.sin(a) * rz * wobble));
      }
      return pts;
    },
    theme: {
      sky: ["#1f78e0", "#7fc0ff", "#d9f0ff"],
      fog: [0xbfe3ff, 110, 380],
      hemi: [0xffffff, 0x557733],
      grass: ["#3f9e3f", "#46ab46"],
      wall: ["#f4c20d", "#1d4ed8"],   // bloques azul/amarillo
    },
    features: {},
  },

  // ---------------- MUNDO 2: lomas, bajadas y túneles ----------------
  {
    id: "lomas",
    name: "MUNDO 2",
    subtitle: "LOMAS Y TÚNELES",
    resumen: "Lomas y bajadas con dos túneles en el camino.",
    lugares: ["Túneles", "Colinas"],
    musicVolume: 0.3,
    roadWidth: 36,
    build: function () {
      const pts = [];
      const rx = 250, rz = 180, n = 16;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        // curvas complejas: varias armónicas de radio
        const wobble = 1 + 0.14 * Math.sin(a * 3) + 0.08 * Math.cos(a * 2) + 0.05 * Math.sin(a * 5);
        const x = Math.cos(a) * rx * wobble;
        const z = Math.sin(a) * rz * wobble;
        // lomas y bajadas suaves que se mantienen SOBRE el césped (no trincheras)
        const y = 8 + 7 * Math.sin(a * 2) + 4 * Math.sin(a * 3);
        pts.push(new THREE.Vector3(x, y, z));
      }
      return pts;
    },
    theme: {
      sky: ["#ffd54a", "#ffe9a0", "#eaf7c8"],   // cielo cálido estilo pradera
      fog: [0xf3eab0, 150, 460],
      hemi: [0xfff3c4, 0x6b8f3a],
      grass: ["#4fb24a", "#58c152"],
      wall: ["#e84d3d", "#2f8f36"],             // bloques rojo/verde
    },
    features: {
      // túneles: tramos (u0..u1) donde la pista pasa bajo una bóveda
      tunnels: [{ u0: 0.16, u1: 0.25 }, { u0: 0.62, u1: 0.72 }],
      bigHills: true,
    },
  },

  // ---------------- MUNDO 3: circuito del estadio (serpenteante, con rampas) --
  {
    id: "estadio",
    name: "MUNDO 3",
    subtitle: "ESTADIO DE LAS ESTATUAS",
    resumen: "Eses, horquillas y rampas frente a la gradería.",
    lugares: ["Estatuas doradas", "Fuente", "Rampas"],
    musicVolume: 0.3,
    roadWidth: 38,
    // Trazado complejo inspirado en el mapa: horquillas, eses y rectas.
    // Algunos puntos llevan altura (y) para formar RAMPAS con salto.
    build: function () {
      const P = [
        [ -50, 240,  0],   // 0  meta (recta inferior)
        [-205, 235,  0],   // 1  recta inferior-izq
        [-305, 165,  0],   // 2  curva inferior-izq
        [-305,  35,  0],   // 3  recta izquierda
        [-225, -25,  0],   // 4  entra (pellizco izq)
        [-290,-125,  0],   // 5  sale, sube
        [-225,-220,  0],   // 6  esquina superior-izq
        [-105,-220,  0],   // 7  recta superior
        [ -70,-105,  0],   // 8  ese: baja
        [  35,-130,  0],   // 9  ese: vuelve
        [  45,-235,  0],   // 10 pico superior-centro
        [ 180,-230,  0],   // 11 recta superior-der
        [ 300,-150,  0],   // 12 esquina superior-der
        [ 250, -35,  0],   // 13 pellizco der
        [ 325,  65,  0],   // 14 panza derecha
        [ 280, 170,  0],   // 15 baja por la derecha
        [ 210, 240,  0],   // 16 esquina inferior-der (entra a la recta de meta)
        // La recta de meta es un tramo limpio z=240 desde aquí hasta el punto 0.
        // (Antes había una horquilla que se doblaba sobre la meta y hacía que
        //  la parrilla de salida apareciera dentro de un muro cruzado.)
      ];
      return P.map((p) => new THREE.Vector3(p[0], p[2], p[1]));
    },
    theme: {
      sky: ["#1f9fd0", "#7fd4e8", "#eafbff"],   // cielo de estadio, azul brillante
      fog: [0xdff4ff, 170, 540],
      hemi: [0xffffff, 0x4f6a44],
      grass: ["#49ab49", "#57bb57"],
      wall: ["#ffffff", "#e23b3b"],             // vallas rojo/blanco
    },
    features: {
      // estatuas DORADAS grandes, junto a la pista para que se vean al pasar
      statues: [
        { type: "man",   x: -120, z: 120, scale: 3.0, rot: 0.9 },
        { type: "woman", x:  120, z: -60, scale: 3.0, rot: -1.2 },
      ],
      fountain: { x: 10, z: 10, radius: 30 },
      buildings: true,
      grandstand: { u0: 0.015, u1: 0.075 },      // gradería junto a la recta de meta
      ramps: [0.21, 0.52, 0.80],                  // paneles-rampa (salto pequeño)
    },
  },

  // ---------------- MUNDO 4: Navidad colombiana (de noche, pólvora) ----------
  {
    id: "navidad",
    name: "MUNDO 4",
    subtitle: "NAVIDAD COLOMBIANA",
    resumen: "Pueblo empinado de noche, iluminado para diciembre.",
    lugares: ["Pólvora", "Años viejos", "Iglesia"],
    musicVolume: 0.5,
    roadWidth: 36,
    // Pueblo de montaña en diciembre: subidas y bajadas EMPINADAS.
    build: function () {
      const pts = [];
      const rx = 235, rz = 175, n = 16;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const wobble = 1 + 0.12 * Math.sin(a * 3) + 0.07 * Math.cos(a * 2);
        const x = Math.cos(a) * rx * wobble;
        const z = Math.sin(a) * rz * wobble;
        // relieve fuerte: lomas altas y bajones (pueblo empinado)
        const y = 20 + 15 * Math.sin(a * 2) + 9 * Math.sin(a * 3);
        pts.push(new THREE.Vector3(x, y, z));
      }
      return pts;
    },
    theme: {
      sky: ["#04060f", "#0a1430", "#2a1d3a"],     // noche: cenit negro-azul, horizonte morado
      fog: [0x0a1226, 150, 500],
      hemi: [0x2a3a66, 0x0a0c16],                 // luna tenue arriba, suelo oscuro
      grass: ["#16311d", "#1b3b24"],              // césped oscuro de noche
      wall: ["#c81d25", "#1f8a3b"],               // vallas rojo/verde navidad
      night: true,
    },
    features: {
      bigHills: true,
      fireworks: true,                            // pólvora estallando en el cielo
      christmas: true,                            // casas con luces + iglesia + pinos
      // muñecos de año viejo SENTADOS al borde de la pista (nunca en el asfalto).
      // u = punto del circuito (0..1), side = 1 derecha / -1 izquierda.
      anoViejos: [
        { u: 0.08, side: 1, scale: 1.2 },
        { u: 0.30, side: -1, scale: 1.2 },
        { u: 0.55, side: 1, scale: 1.2 },
        { u: 0.80, side: -1, scale: 1.2 },
      ],
    },
  },

  // ---------------- MANIZALES: pueblo de montaña (copa Ciudades Melas) ---------------
  {
    id: "manizales",
    cup: "melas",                                // Ciudades Melas: no entra en la copa Colombia City
    name: "MANIZALES",
    subtitle: "FALDAS DE MANIZALES",
    resumen: "Curvas de montaña entre palmas de cera, con el Nevado al fondo.",
    lugares: ["Catedral Basílica", "Chipre", "Nevado del Ruiz"],
    musicVolume: 0.4,
    roadWidth: 28,                               // más angosta: tiene muchas curvas
    // [x, z, altura] sobre un plano de 556 x 578. El punto 0 es la meta.
    build: function () {
      const P = [
        [97,295,4], [97,255,4], [110,228,6], [145,213,12], [192,200,18],
        [222,170,24], [228,118,31], [234,70,34], [258,50,34], [282,64,32],
        [292,103,27], [290,148,20], [270,190,12], [261,228,8], [284,255,9],
        [312,234,15], [336,197,23], [370,172,31], [402,186,34], [430,212,32],
        [468,224,27], [486,252,21], [474,282,18], [438,291,19], [382,286,26],
        [350,300,31], [354,326,33], [390,362,28], [430,402,20], [470,445,11],
        [492,478,7], [476,505,7], [440,509,10], [406,484,17], [374,456,24],
        [346,420,31], [310,393,36], [262,380,37], [232,357,33], [215,318,28],
        [192,298,26], [171,312,25], [167,362,21], [168,440,13], [154,470,11],
        [125,478,10], [101,460,8], [95,420,5], [96,360,4],
      ];
      return P.map(([x, z, y]) => new THREE.Vector3((x - 290) * 1.4, y * 1.15, (z - 280) * 1.4));
    },
    theme: {
      sky: ["#2a66b8", "#79aee4", "#dcecfa"],
      fog: [0xc6dbee, 300, 1000],
      hemi: [0xffffff, 0x55703f],
      grass: ["#3f9440", "#4ba64a"],
      wall: ["#c4362c", "#f3e7bf"],
    },
    features: {
      manizales: true,                            // escenario propio (manizales.js)
      roadColor: 0x8794a8,                        // asfalto oscuro, como el del plano
      pendientes: true,                           // las subidas frenan y las bajadas empujan
    },
  },
  // ---------------- COMUNA 13: lomas empinadas de Medellín (copa Ciudades Melas) ------
  {
    id: "comuna13",
    cup: "melas",
    name: "COMUNA 13",
    subtitle: "LOMAS DE LA COMUNA 13",
    resumen: "Loma de casas de colores, murales y escaleras eléctricas.",
    lugares: ["Metrocable", "Murales", "Cristo con ruana"],
    musicVolume: 0.4,
    roadWidth: 28,
    // [x, z, altura] sobre un plano de 560 x 600. El punto 0 es la meta.
    build: function () {
      const P = [
        [49,335,6], [49,285,6], [62,248,10], [90,224,18], [132,208,30], [170,190,40],
        [196,160,44], [200,110,32], [200,62,18], [216,30,14], [246,20,18], [274,36,26],
        [285,72,38], [283,112,50], [270,145,54], [262,185,40], [240,220,24], [233,250,16],
        [243,275,15], [265,284,20], [292,268,30], [316,240,44], [342,212,54], [362,188,52],
        [386,174,44], [406,187,34], [430,216,22], [462,232,18], [500,245,26], [516,272,36],
        [505,304,46], [470,318,52], [420,314,38], [380,302,24], [346,300,16], [326,316,14],
        [328,346,20], [356,376,32], [400,420,48], [442,462,60], [482,502,46], [510,532,32],
        [510,564,22], [486,582,18], [454,576,18], [430,554,24], [408,524,34], [370,503,44],
        [351,478,48], [330,450,42], [288,436,28], [246,426,18], [216,402,20], [196,362,30],
        [176,328,42], [150,318,46], [132,338,42], [125,378,30], [125,424,18], [127,468,10],
        [116,516,8], [96,540,10], [70,536,12], [52,512,12], [49,465,8], [49,400,6],
      ];
      return P.map(([x, z, y]) => new THREE.Vector3((x - 280) * 1.2, y * 1.1, (z - 300) * 1.2));
    },
    theme: {
      sky: ["#3563a8", "#8fb4de", "#ffe2bd"],
      fog: [0xe8d9cc, 320, 1050],
      hemi: [0xffffff, 0x6a5a48],
      grass: ["#4c8a3a", "#5d9a45"],
      wall: ["#f4c20d", "#d92f4a", "#2b6fd6"],     // valla de colores
    },
    features: {
      comuna13: true,                             // escenario propio (comuna13.js)
      roadColor: 0x9aa0aa,
      pendientes: true,
    },
  },
  // ---------------- BOGOTÁ: ciudad al atardecer (copa Ciudades Melas) ----------
  {
    id: "bogota",
    cup: "melas",
    name: "BOGOTÁ",
    subtitle: "BOGOTÁ AL ATARDECER",
    resumen: "La capital al atardecer, junto a la troncal del TransMilenio.",
    lugares: ["Plaza de Bolívar", "Salitre Mágico", "TransMiCable"],
    musicVolume: 0.4,
    roadWidth: 30,
    // [x, z, altura]. El punto 0 es la meta; la recta del oeste va junto a la
    // troncal de TransMilenio y el nororiente sube hacia los cerros.
    build: function () {
      const P = [
        [-230,160,3], [-230,90,3], [-230,0,3], [-230,-90,3], [-230,-170,4],
        [-205,-235,6], [-145,-262,10], [-80,-245,15], [-20,-215,20], [40,-205,25],
        [90,-240,30], [155,-268,34], [225,-248,36], [258,-185,32], [240,-118,24],
        [185,-90,18], [112,-95,14], [62,-55,10], [66,10,7], [120,42,6],
        [200,36,8], [265,70,12], [275,140,18], [235,195,24], [170,192,20],
        [110,150,12], [45,142,8], [2,185,8], [-5,250,8], [-55,286,6],
        [-130,290,4], [-200,265,3], [-228,220,3],
      ];
      return P.map(([x, z, y]) => new THREE.Vector3(x, y, z));
    },
    theme: {
      sky: ["#44598c", "#d9998a", "#ffd9a0"],     // atardecer bogotano
      fog: [0xe4c0a8, 320, 1050],
      hemi: [0xffe6c8, 0x5a5560],
      grass: ["#77736b", "#87827a"],              // ciudad: andén, no césped
      wall: ["#c8102e", "#f4f1ea"],
    },
    features: {
      bogota: true,                               // escenario propio (bogota.js)
      roadColor: 0x8d93a0,
      pendientes: true,
    },
  },
  // ---------------- CALI: salsa, lomas y túneles de grafiti (copa Ciudades Melas) ------
  {
    id: "cali",
    cup: "melas",
    name: "CALI",
    subtitle: "CALI, LA SUCURSAL DEL CIELO",
    resumen: "Salsa en las calles, lomas y túneles llenos de grafitis.",
    lugares: ["Calle del Sabor", "La Ermita", "El Gato del Río"],
    musicVolume: 0.45,
    // En Cali suena al azar una de estas, con el reproductor oficial de YouTube
    youtube: [
      "4XctaL5aHPg",                              // Las caleñas son como las flores, The Latin Brothers
      "wwh3umSa2vE",                              // Del puente para allá, Grupo Niche
      "hQQGqP_h8-w",                              // Somos una ola de candela (Pa' Cali), Tirso Duarte
    ],
    music: "sonidos/cali_salsa.mp3",              // respaldo si YouTube no carga o no deja
    roadWidth: 30,
    // [x, z, altura]. El punto 0 es la meta, en la recta de la Calle del Sabor.
    build: function () {
      const P = [
        [-220,150,4], [-220,80,4], [-220,0,4], [-222,-75,7], [-215,-145,16], [-180,-205,28],
        [-115,-235,40], [-40,-228,44], [10,-190,36], [35,-135,20], [75,-105,10], [135,-110,8],
        [185,-150,12], [245,-185,22], [310,-160,30], [335,-95,26], [320,-25,14], [265,5,8],
        [190,10,6], [115,0,8], [55,20,14], [50,75,24], [95,110,32], [170,110,28],
        [250,115,16], [295,160,8], [280,230,6], [215,262,14], [130,250,26], [60,205,30],
        [-5,200,20], [-55,250,10], [-125,280,5], [-190,262,4], [-218,215,4],
      ];
      return P.map(([x, z, y]) => new THREE.Vector3(x, y, z));
    },
    theme: {
      sky: ["#3b3f8f", "#f0806a", "#ffd27a"],     // atardecer caleño
      fog: [0xf2b088, 320, 1050],
      hemi: [0xffe0bc, 0x6a5a60],
      grass: ["#4f8f3c", "#5d9c44"],
      wall: ["#e0252f", "#ffc21a", "#12b5c9"],
    },
    features: {
      cali: true,                                 // escenario propio (cali.js)
      tunnels: [{ u0: 0.31, u1: 0.4 }, { u0: 0.74, u1: 0.81 }],
      ramps: [0.56, 0.93],
      roadColor: 0x9298a6,
      pendientes: true,
    },
  },
];

// ---------- Estado activo (lo que lee race.js) ----------
// Un circuito ya construido: su curva, sus medidas y su mundo. Quien guarda uno
// (la simulación de una carrera) no se entera si luego se cambia el mundo activo.
function createTrack(index) {
  const world = WORLDS[((index % WORLDS.length) + WORLDS.length) % WORLDS.length];
  const curve = new THREE.CatmullRomCurve3(world.build(), true, "catmullrom", 0.5);

  // Posición y marco de referencia en el parámetro u (0..1).
  // pos incluye la altura (y) para las lomas; la normal es horizontal.
  function frame(u) {
    u = ((u % 1) + 1) % 1;
    const pos = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u).normalize();
    const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    return { pos, tangent, normal };
  }

  // Punto a 'lateral' unidades del centro de la pista en u (+ derecha, - izquierda)
  function point(u, lateral) {
    const f = frame(u);
    return {
      f, x: f.pos.x + f.normal.x * lateral, y: f.pos.y, z: f.pos.z + f.normal.z * lateral,
    };
  }

  const length = curve.getLength();

  // Pendiente en u: cuánto sube la pista por cada unidad recorrida.
  function slope(u) {
    const du = 2.5 / length;
    return (frame(u + du).pos.y - frame(u - du).pos.y) / 5;
  }

  return { world, curve, frame, point, slope, length, half: world.roadWidth / 2 };
}

let TRACK, WORLD, ROAD_WIDTH, ROAD_HALF, TRACK_LENGTH;

// Cambia el circuito activo (el que dibujan race.js y las vistas previas).
function setWorld(index) {
  TRACK = createTrack(index);
  WORLD = TRACK.world;
  ROAD_WIDTH = WORLD.roadWidth;
  ROAD_HALF = TRACK.half;
  TRACK_LENGTH = TRACK.length;
  return WORLD;
}
setWorld(0);

// Atajos sobre el circuito activo
function trackFrame(u) { return TRACK.frame(u); }
function trackPoint(u, lateral) { return TRACK.point(u, lateral); }

// Puntos 2D (XZ) para dibujar el minimapa
function minimapPoints(samples = 120) {
  const arr = [];
  for (let i = 0; i <= samples; i++) {
    const p = TRACK.curve.getPointAt(i / samples);
    arr.push({ x: p.x, z: p.z });
  }
  return arr;
}
