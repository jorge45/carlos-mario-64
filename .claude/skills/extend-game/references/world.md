# Worlds

Append an object to `WORLDS` in `public/js/track.js`. A world without `cup` joins the COLOMBIA CITY cup; give it `cup: "name"` and add that cup to `CUPS` in `main.js` (and a `.cup-box` in `index.html`) to race it on its own. Online play runs every world.

```js
{
  id: "atardecer", name: "MUNDO 5", subtitle: "ATARDECER EN EL VALLE",
  musicVolume: 0.4,        // music only; keep low if effects get buried
  roadWidth: 36,           // existing: 34 to 38
  build() {                // closed loop of THREE.Vector3 (x, height, z)
    const pts = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2, w = 1 + 0.1 * Math.sin(a * 3);
      pts.push(new THREE.Vector3(Math.cos(a) * 220 * w, 6 + 5 * Math.sin(a * 2), Math.sin(a) * 165 * w));
    }
    return pts;
  },
  theme: { sky: ["#ff7b39", "#ffb36b", "#ffe3b0"], fog: [0xffc48a, 140, 450],
           hemi: [0xffe0b0, 0x4a5a30], grass: ["#5a9e3a", "#66ab44"], wall: ["#7b2d8e", "#f4c20d"] },
  features: {},
}
```

## Track shape

- Point 0 is the start line. The grid lines up behind it, so keep that stretch straight and clear.
- Keep height `y >= 0` (above the grass) and never let the road cross or double back onto itself: walls appear across the track.
- Heights give hills; `rx`/`rz` around 185 to 325 match existing lap lengths.

## Features (all optional, built in `race.js`)

| Key | Value |
|---|---|
| `tunnels`, `grandstand` | `[{u0, u1}]`, `{u0, u1}`: `u` is the lap fraction 0..1 |
| `ramps` | `[u, ...]` jump panels |
| `statues` | `[{type: "man"\|"woman", x, z, scale, rot}]` |
| `fountain` | `{x, z, radius}` |
| `anoViejos` | `[{u, side: 1\|-1, scale}]` |
| `bigHills`, `buildings`, `christmas`, `fireworks` | `true` |
| `pendientes` | `true`: uphill slows and downhill speeds up (`race-sim.js`) |
| `manizales` | `true`: own terrain that follows the road, town and landmarks (`manizales.js`); `roadColor` tints the asphalt |
| `comuna13` | `true`: same kind of own terrain, hillside barrio and moving cable car and metro (`comuna13.js`) |
| `bogota` | `true`: same kind of own terrain, city with TransMilenio, TransMiCable and landmarks (`bogota.js`) |
| `cali` | `true`: same kind of own terrain, salsa dancers, MIO, landmarks and graffiti tunnels taken from `tunnels` (`cali.js`) |
| `theme.night` | `true` (in `theme`) |

A new kind of decoration needs a `_buildX` method and a line in the `if (feat.…)` block of `race.js`. `ramps` also change the physics (`race-sim.js`); a new feature that affects driving goes there too.

`npm test` drives a full race on every world, so a new track that cannot be finished fails there.

## Fields and menus

- `id` is unique. `name` is the title on the world intro; `subtitle` labels the map thumbnail.
- Each race picks a random song from `MUSIC_POOL` ([sound.md](sound.md)); a world with `music: "sonidos/x.mp3"` always plays that one, and a world with `youtube: [videoId, …]` plays one of those in a visible player, using `music` as fallback.
- Map select (`map-preview.js`) builds a 3D card for each world of the cup from its real scenery. Give it `resumen` (one sentence) and `lugares` (up to three landmarks).

## Check by eye

Map select: the 3D view and the card show the whole track, also on a short landscape window. Then drive a full lap, including tunnels and ramps.
