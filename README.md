# Virtual plant (prototype)

A 3D industrial site that will hold all the team's physics-based AI models: every machine is a 3D object you can click to see its details.
Machines are grouped in **buildings and yards** by what they do (substation, electrical & UPS building, compressor house, pump station, ...).
Two sample sites: **Industrial facility** and **Oil & gas facility** (switch with the site button at the top, or in Settings).
The shapes are built in code, and all readings are **dummy data**. No model is connected yet.

The first version (open site, no buildings) is saved in `saved_v1_open_site/`.

## Run it

```bash
python -m http.server 8767 --bind 127.0.0.1 --directory virtual_plant
```

Then open http://127.0.0.1:8767 (add `?site=oilgas` to open the oil & gas site). It needs internet for now (three.js comes from a CDN).

Controls: drag to turn, right-drag to pan, scroll to zoom, click a building or a machine.
`1` = plant, `2` = dashboard, `H` = whole site, `X` = see inside all buildings, `/` = search, `T` = auto tour, `Esc` = back.

Screen: 3D site in the middle; on the left the site numbers, energy or production charts and the list of buildings and machines;
on the right the machine status ring, the AI models and recent events (or the selected building or machine).
At the bottom: whole-site button, layers (Overview, AI models, Energy, Alarms) and a "Show" menu for what the 3D shows
(building names, machine markers, cables and pipes, see inside buildings). Clicking a building opens it: the walls turn
see-through and the roof lifts off so the machines inside show. Settings (gear icon): dark / light theme, site, side panels, auto tour.
The plan is in `PLAN.md`.

## Files

| File | What it holds |
|---|---|
| `js/sites.js` | **Where things are**: the sites, their buildings and yards, the machines in each, and the cable and pipe links. Edit this to add machines. |
| `js/catalog.js` | **Kinds of machine**: name, description, AI model status, dummy readings. |
| `js/equipment.js` | **3D shapes of the machines**, one function per kind. |
| `js/facility.js` | Ground, roads, fences, yards, buildings (and how they open), trucks, trees, cable and pipe routes. |
| `js/kit.js` | Shared materials and shape helpers. |
| `js/icons.js` | Icons for the building pins. |
| `js/dummy.js` | Fake live readings (replace with real data later). |
| `js/data.js` | **Shared data layer**: every building and machine, AI status, state, readings, site totals, events. Both views read from here. |
| `js/scene3d.js` | The 3D site: machines, pins, markers, camera, clicking, layers, buildings opening, light/dark. |
| `js/main.js` | The screen: top bar, site switch, Plant / Dashboard, side panels, layer bar, legend, settings. |

## Add a machine of an existing kind (1 line)

In `js/sites.js`, add a line to a group's `devices` (position is from the group's centre, in metres):

```js
{ id: 'T-4', type: 'powerTransformer', name: 'Transformer T-4', at: [18, 2] },
```

Optional: `rot: 90`, `alarm: { level: 'warning', metric: 1, offset: 10, text: 'Oil temperature high' }`, `offline: 'Maintenance'`.

## Add a building or yard

Add an entry to the site's `groups` with `kind: 'building'` (and `h` for its height) or `kind: 'yard'` (`fence: true` or `bund: true`),
a `pos` and `size`, an `icon` from `js/icons.js`, and its machines. Add `['newId', 'elec', 'power']` to `links` to draw a cable to it.

## Add a new kind of machine

1. In `js/catalog.js`, add an entry to `TYPES` (name, category, model status, description, metrics).
2. Use it in `js/sites.js`. With no 3D shape yet it appears as a placeholder box. That works straight away.
3. Later, give it a shape: write a builder in `js/equipment.js` and add it to `BUILDERS`, or set `gltf: 'assets/<file>.glb'` on the type.

## Model status and machine state

Model: `ready` = the team has a physics-based AI model (the axial compressors, which open in the machine view, and the centrifugal pumps, whose model comes next), `dev` = in progress, `planned` = placeholder.
State (coloured dot): green normal, amber warning, red alarm, grey offline.
