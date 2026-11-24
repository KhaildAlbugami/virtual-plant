# Virtual plant (prototype)

A 3D industrial site that will hold all the team's physics-based AI models: every machine is a 3D object you can click to see its details.
Machines are grouped in **buildings and yards** by what they do (substation, electrical & UPS building, compressor house, pump station, ...).
Two sample sites: **Industrial facility** and **Oil & gas facility** (switch with the site button at the top, or in Settings).
The shapes are built in code, and all plant readings are **dummy data**. One real model is connected: the compressors open into a
**machine view** that runs the team's final 3D blade model in the browser (see below).

The first version (open site, no buildings) is saved in `saved_v1_open_site/`.

## Run it

```bash
python -m http.server 8767 --bind 127.0.0.1 --directory virtual_plant
```

Then open http://127.0.0.1:8767 (add `?site=oilgas` to open the oil & gas site). It needs internet for now (three.js and ONNX Runtime come from a CDN).

Controls: drag to turn, right-drag to pan, scroll to zoom, click a building or a machine.
`1` = plant, `2` = dashboard, `H` = whole site, `X` = see inside all buildings, `/` = search, `T` = auto tour, `Esc` = back.

Screen: 3D site in the middle; on the left the site numbers, energy or production charts and the list of buildings and machines;
on the right the machine status ring, the AI models and recent events (or the selected building or machine).
At the bottom: whole-site button, layers (Overview, AI models, Energy, Alarms) and a "Show" menu for what the 3D shows
(building names, machine markers, cables and pipes, see inside buildings). Clicking a building opens it: the walls turn
see-through and the roof lifts off so the machines inside show. Settings (gear icon): dark / light theme, site, side panels, auto tour.
The plan is in `PLAN.md`.

## Machine view: the compressor with its AI model

Click a compressor (C-101, C-102, C-103 on the industrial site; K-101, K-102 on the oil & gas site), then **Open model**.
- **Outside / Taken apart / Airflow** (bottom bar): the upper casing and the rotor lift out and the first blade row (the one with the
  AI model) glows; then one passage of that row is shown unrolled flat (3 copies side by side), coloured by the model's prediction
  from the bottom wall to the top wall. Colour by Mach, speed, pressure or temperature; "Middle height" adds the mid-height map;
  point at the passage to read the values.
- **Inputs**: inlet flow angle and exit pressure sliders (dots = the conditions the simulation was run at). The model runs as you move
  them (graphics card) or when you let go / press **Run model** (processor).
- **Results**: exit flow angle, exit Mach, pressure loss and shock position (the team's scalar model, precomputed on a fine grid),
  highest Mach and pressure rise (from the predicted map), plus the same warnings as `bladenet_pinn/predict.py`.
- Each compressor uses a real **test blade** the model never saw (blades 394, 115, 121, 383, 140). The compressor body is an illustration;
  its blades use the real blade shape. Checked: the browser gives the same numbers as `predict.py` (blade 394: highest Mach 1.59,
  exit angle 23.7°).
- Speed: about 0.16-0.2 s for all 32 heights on a graphics card (WebGPU). Without one it runs 9 heights on the processor (~2 s) and fills in between.
- Files: `models/compressor/` (model 16 MB with half-precision weights, blade data), made by
  `python virtual_plant/tools/pack_compressor.py` from the project folder (needs the project's `models/` and `features/`).
  Code: `js/bladeModel.js` (loads and runs the model), `js/machineView.js` (the view).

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
| `js/machineView.js` | Machine view of a compressor: comes apart, sliders, airflow passage, results. |
| `js/bladeModel.js` | Loads and runs the compressor blade model in the browser (ONNX Runtime Web). |
| `models/compressor/` | The packed model and blade data (`tools/pack_compressor.py`). |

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

## Showroom (new main mode, first scene, 2026-11-24)

Open http://127.0.0.1:8767/showroom.html. One machine at a time on a turntable in a grey studio ("Clay & Colour" concept).
- **Four inks:** clay = the world and real machines; orange = things you touch; spectrum colours = only a real model answer;
  pencil (line drawing, hatching, dashed) = a machine whose model does not exist yet. Real machines cast shadows, drawings do not.
- **Now:** the compressor C-101 (clay, real blade 394) and a power transformer (placeholder, drawn on stroke by stroke).
  `→ / ←` next and previous (turntables slide across the stage), `O` take it apart (compressor: casing and rotor lift,
  the modelled row lights up; transformer: tank slides aside, windings lift off the core), `Space` stop the turntable,
  drag to turn it, `F` full screen, `H` hide the cards. Pins tie labels to parts.
- Right card: what the model answers (live) or the "model signature" (placeholder: inputs it would take, empty drawn instruments,
  "Nothing on this card is a prediction"). Bottom: portfolio bar, one segment per machine kind in `js/catalog.js`.
- No model runs yet in the showroom (the colours come with the next step: dial and rail on the machine, live answer).
- Files: `showroom.html`, `css/showroom.css`, `js/showroom/` (`main.js` screen and transitions, `stage.js` studio and turntable,
  `exhibits.js` clay compressor and pencil transformer), texts and brand colour in `config/showroom.json`,
  font Funnel Display in `fonts/` (local, works offline; three.js still comes from the CDN).
- The plant page now opens on the dashboard with `index.html?view=dashboard` (the showroom's Dashboard link).

### Showroom: its own plant and dashboard (2026-11-24, second step)
The showroom no longer links to the old plant page. It has three modes in one continuous 3D scene (`1` plant, `2` showroom, `3` dashboard):
- **Plant:** the camera zooms out while the turntable melts away and the site grows out of a clay model base around the machine
  (ripple outwards). Buildings are shown as an architect's section cut (low walls, dark cut edge, no roof) so the machines inside
  are always visible. Dots: spectrum = live model, half = in development, pencil = coming. Hover = pop-over card (live compressors
  show their energy lost at usual settings, from the model); click a machine with an exhibit = fly back into the showroom with it
  (any compressor gets its own real blade). Drag to turn, scroll to zoom. Thin guide lines like an architect's sheet.
- **Dashboard:** the camera tips over the plant, the plant blurs and the compressor cards fly out of their machines. Headline banner
  (one sentence from the model's answers), portfolio, fleet what-if (one set of controls: how the air arrives relative to each
  blade's design angle, exit pressure; every compressor answers with a loss gauge, exit angle, exit-speed bar with the speed-of-sound
  notch, shock position; tiles re-rank by loss), operating map (loss over angle x pressure, draggable ring, lowest point, hatched =
  outside what the model learned), trust card (the model's own warnings), models coming (pencil tiles with the question each will answer).
  All numbers = the team's scalar model, precomputed per blade (`blades.bin`); nothing is a sensor reading.
- Files: `js/showroom/plant.js` (clay site from `js/sites.js` layout + `equipment.js` shapes recoloured), `js/showroom/dashboard.js`,
  `css/showroom-modes.css`; questions for future models in `config/showroom.json` → `signatures`.

### Showroom: every machine kind (2026-11-24, third step)
- The showroom has one turntable per kind of machine: all 36 kinds in `js/catalog.js` (live first, then in development, then coming;
  machines on this site first). `→ / ←` step through them; click any segment of the portfolio bar (showroom and dashboard) or a
  "models coming" tile to slide or fly straight to it.
- The compressor and the transformer keep their own exhibits. Every other kind is drawn in pencil from its plant shape
  (`pencilExhibit` in `js/showroom/exhibits.js`): drawn on band by band from the bottom, moving parts keep moving (pumpjack, fans,
  crane), "Take it apart" spreads its parts like an exploded drawing. The pump (model in development) is drawn on clay-tinted paper.
- Its card is the model's plan: question, inputs it would take, empty drawn instruments for what it would give
  (`config/showroom.json` -> `signatures`, written for all 34 placeholder kinds; plans, not results).
- Kinds that are only on the oil & gas site (for example the gas compressor, blade 383) say so; zooming out to the plant they fade
  away instead of landing.
- Plant: a colour ring pulses under machines with a live model; an orange ring follows the pointer; clicking any machine opens it.
- Dashboard: each compressor tile has a curve of energy lost across arrival angles (-6 to +6 degrees from its design angle) at the
  current pressure, with the current setting marked; the map's lowest-loss star stays inside the map.
