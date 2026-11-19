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

## Phases

### 1. Decide and set up
- Users: companies we sell to (managers see the overview, engineers run the models).
- Model card template for every model: name, machine, inputs, outputs, typical error, known weak spots.
- Agree the pump model's inputs and outputs with the coworker.
- Separate GitHub repository for the plant project.

### 2. The main screen (started)
- 3D plant in the centre, left panel (site summary, machine list), right panel (selected machine, or site highlights when nothing is selected).
- Layer bar at the bottom: Overview, AI models (AI machines in colour, the rest greyed), Energy (power network and loads), Alarms.
- Plant / Dashboard switch; the Dashboard is a full executive view: site numbers, then a card per machine grouped by area.
- Settings: dark / light theme, labels, network lines, auto tour.
- Placeholder Assistant button.
- Done when: one screen shows the plant and the numbers together, the switch works both ways, and anyone can tell AI machines from placeholders at a glance.

### 3. The compressor comes alive
- Machine view: the compressor comes apart (exploded view) and the inside shows the model's predicted airflow.
- Sliders for the inputs (inlet angle, exit pressure) and a "Run model" button that calls the real model.
- Decide where models run: in the browser (simple, offline) or on a server (better for many models and customers).
- Done when: you can open the compressor, change an input and see a real prediction.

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
