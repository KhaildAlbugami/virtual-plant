# Virtual plant: plan

## The idea
One platform that holds all the team's AI models. Each model appears as the machine it represents inside a 3D industrial plant:
you find a model by clicking its machine, run it, then move on to the next one. Over time it grows into a digital twin:
a live virtual copy of a real plant where each machine shows its real readings and its model predicts how it will behave.

## Decisions so far
- **It is a product to sell to companies.** Each customer gets their own site layout, machines, logo and colours from settings files, not a rebuild.
- **Running models, not checking them.** No CFD-vs-AI comparison screens. Each model still shows a short "how reliable" note from its model card.
- **AI or placeholder must be obvious.** Every machine is marked "AI model", "Model in progress" or "Placeholder".
- **Main screen = 3D plant in the centre, dashboard panels on the left and right** (idea from a cold-storage digital twin we saw; borrowed, not copied).
- **Layer bar at the bottom** changes what the 3D shows (Overview, AI models, Energy, Alarms) and the panels follow.
- **Two views with a switch at the top:** Plant (3D + panels) and Dashboard (executive view of the whole plant and every machine's details, no 3D).
  Both read the same data, so the switch costs nothing to keep and can be removed later if we don't like it. The selected machine carries over.
- **Dark mode by default, light mode in Settings.**
- **Assistant:** placeholder button now; later it answers questions by running the models.
- **Site look follows the cold-storage reference closely (2026-11-19, user's request):** machines grouped in buildings and yards by what they do,
  pins with an icon over each building, a status ring, a recent-events table, bar charts, a legend check list, orange accent.
  Buildings open (see-through walls, roof lifts off) to show the machines inside. Our own shapes and code; nothing copied from their files.
- **Two sample sites:** Industrial facility (substation and overhead lines, electrical & UPS building, battery storage, compressor house,
  pump station, cooling plant, backup diesel, workshop) and Oil & gas facility (wellpad with pumpjacks, separation, gas compression,
  tank farm, crude pumps, gas turbine power plant with export line, flare and LPG spheres, truck loading). The first open-site version is in `saved_v1_open_site/`.

## Phases

### 1. Decide and set up
- Users: companies we sell to (managers see the overview, engineers run the models).
- Model card template for every model: name, machine, inputs, outputs, typical error, known weak spots.
- Agree the pump model's inputs and outputs with the coworker.
- Separate GitHub repository for the plant project.

### 2. The main screen (started; redone 2026-11-19 with buildings and two sites)
- 3D plant in the centre, left panel (site summary, charts, buildings and machines), right panel (status, AI models, events; or the selected building or machine).
- Layer bar at the bottom: Overview, AI models (AI machines in colour, the rest greyed), Energy (power network and loads), Alarms.
- Plant / Dashboard switch; the Dashboard is a full executive view: site numbers, then a card per machine grouped by area.
- Settings: dark / light theme, labels, network lines, auto tour.
- Placeholder Assistant button.
- Done when: one screen shows the plant and the numbers together, the switch works both ways, and anyone can tell AI machines from placeholders at a glance.

### 3. The compressor comes alive (done 2026-11-19, first version)
- Machine view: the compressor comes apart (exploded view) and the inside shows the model's predicted airflow.
- Sliders for the inputs (inlet angle, exit pressure) and a "Run model" button that calls the real model.
- Decide where models run: in the browser (simple, offline) or on a server (better for many models and customers).
- Done when: you can open the compressor, change an input and see a real prediction.
- Result: "Open model" on any compressor -> machine view (Outside / Taken apart / Airflow). The final 3D model runs in the browser
  (ONNX Runtime Web: graphics card ~0.2 s for 32 heights, processor ~2 s for 9). Each compressor = one real unseen test blade.
  Browser numbers match `predict.py`. Decision for now: models run in the browser; a server comes when there are many models or customers.
- Still open: offline copy (ONNX Runtime and three.js from a CDN today); the pump in stage 4.

### 4. The pump, and a routine for any model
- Plug in the pump model the same way as the compressor.
- Write the "how to add a model" guide.
- Better 3D shapes for the pump and compressor (company CAD or a 3D library).
- Done when: a third model could be added from the guide alone.

### 5. Product polish
- Per-customer settings: name, logo, colours, site layout, machine list.
- Works on a wall screen, desktop, laptop and tablet. Offline copy for demos.
- Guided demo and presenter script.
- Done when: a smooth 5-10 minute demo, and a second sample customer site set up from settings only.

### 6. Towards the digital twin (later)
- Live readings from one real machine first, then more.
- Models fed with live readings to predict what happens next.
- The assistant becomes real: answers by running the models and always says which model and inputs it used.

### Showroom redesign (2026-11-24)
- Concept chosen: **Clay & Colour** (product-launch studio, one machine at a time), mixed with a wall-to-wall scan plane,
  pencil drawings for placeholders, a day scrubber on the dashboard and one continuous camera between modes.
  Rule "colour is earned": only a real model answer is in colour. No comparison with simulations anywhere.
- Build order: (1) first scene: studio, clay compressor, pencil transformer, next/previous, take apart (done 2026-11-24);
  (1b) own plant and dashboard modes with zoom transitions (done 2026-11-24); (2) dial at the intake + pressure rail on the machine, real model answer, instruments (loss gauge, exit-angle arrow,
  exit-Mach bar, shock marker); (3) story engine (keyboard scenes, presenter notes); (4) more placeholders;
  (5) plant <-> showroom flight; (6) new dashboard (fleet what-if, operating map, day scenario); (7) offline copy, sound, dark studio.
- Step (2) started 2026-11-26 as a preview: 'Try it' on the compressor (dial at the intake, pressure rail at the outlet, instrument card with real performance-model answers). Still to do: the coloured airflow from the 3D map model inside the machine. Accent colour is now green.
- Settings menu (gear) added 2026-11-26: Style rounded / boxy (square, flat fields, mono capitals, after the user's reference) and Colour light / dark, any mix (keys S and D).
- Coming-soon machines (2026-11-26): dashed edges, diagonal hatching, see-through body with faint hidden edges, so they read as 'not ready'.
- Phase 1 additions from the team review (2026-11-27), built one at a time: (1) two dashboards, 'The machines' and 'The AI' (done, kept); (2) competitor comparison and cost estimate (done, sample data in config/business.json, waiting for the boss's feedback); (3) search and table view (done: Ctrl+K search, L machine list); (4) AI assistant placeholder (done: chat drawer, scripted answers from real stored numbers, not connected). Tags: showroom-v2.2.0 / v2.3.0 / v2.4.0 / v2.5.0.
- Saved versions: **showroom v1** = git tag `showroom-v1` (2026-11-26): studio with all 36 machine kinds, own plant and dashboard modes. **showroom v2** = git tag `showroom-v2` (2026-11-26): adds Try it preview on the compressor, green accent, settings menu (rounded/boxy, light/dark). **showroom v2.1** = git tag `showroom-v2.1`: adds the coming-soon look (soft dashed edges, thin side stripes, solid body).
