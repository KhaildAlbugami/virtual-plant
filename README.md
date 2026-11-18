# Virtual plant (prototype)

A 3D industrial site that will hold all the team's physics-based AI models: every machine is a 3D object you can click to see its details.
For now the shapes are placeholders built in code, and all readings are **dummy data**. No model is connected yet.

## Run it

```bash
python -m http.server 8767 --bind 127.0.0.1 --directory virtual_plant
```

Then open http://127.0.0.1:8767. It needs internet for now (three.js and the font come from a CDN).

Controls: drag to turn, right-drag to pan, scroll to zoom, click a device. `Esc` = back, `/` = search, `H` = overview, `T` = auto tour.

## Files

| File | What it holds |
|---|---|
| `js/layout.js` | **Where things are**: zones, the list of devices, network links. Edit this to add devices. |
| `js/catalog.js` | **Kinds of device**: name, description, AI model status, dummy readings. |
| `js/builders.js` | **3D shapes**, one function per kind of device. |
| `js/parts.js` | Shared materials and shape helpers. |
| `js/site.js` | Ground, roads, zone pads, power network lines. |
| `js/dummy.js` | Fake live readings (replace with real data later). |
| `js/main.js` | Scene, camera, clicking, side panel. |

## Add another device of an existing kind (1 line)

In `js/layout.js`, add a line to `DEVICES`:

```js
{ id: 'tr-5', type: 'powerTransformer', zone: 'substation', name: 'Transformer T-5', pos: [24, -60] },
```

Leave out `pos` and it is placed in a free spot of its zone. Add `['sb-1', 'tr-5', 'power']` to `LINKS` to draw a network line to it.

## Add a new kind of device

1. In `js/catalog.js`, add an entry to `TYPES` (name, category, model status, description, metrics).
2. Use it in `js/layout.js`. With no 3D shape yet it appears as a placeholder box. That works straight away.
3. Later, give it a shape in one of two ways:
   - write a builder function in `js/builders.js` and add it to `BUILDERS`, then set `builder: '<name>'`
   - or set `gltf: 'assets/<file>.glb'` on the type to load a 3D file (from CAD or a 3D library)

## Model status

`ready` (green) = the team has a physics-based AI model for this device. Today that's the centrifugal pump and the axial air compressor.
`dev` (blue) = model in progress. `planned` (grey) = placeholder only.
