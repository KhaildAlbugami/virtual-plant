


You are a creative director and senior 3D / interaction designer who also writes front-end code. I need bold, original ideas, not the obvious ones. Read everything below first. Start with ideas, not code.

## Who I am and what this is

I'm a data scientist on a team that builds **physics-based AI models of industrial machines**. These are neural networks that learned from engineering simulations, so they can answer "what happens to this machine if I change X" in a fraction of a second.

My boss asked me to build **one platform that shows all of the team's models**. It should:
- look and feel like a **digital twin**: a visual, living copy of an industrial plant
- have a **dashboard**
- be the **showroom of the team's portfolio**: people should leave impressed and understand what the models do

It will be presented to senior management and to potential customers. The presenter drives it live in a meeting, and visitors may also try it on their own later.

## What exists today (so you know the starting point, but do NOT feel bound by its design)

A browser prototype, built with three.js and plain JavaScript:
- **3D plant mode:** a whole industrial site seen from above, with roads, fences and buildings that open (walls fade, roof lifts) to show the machines inside. It has two sample sites:
  - an **industrial facility**: substation, electrical and UPS building, battery storage, compressor house, pump station, cooling plant, backup diesel, workshop
  - an **oil and gas facility**: wellpad with pumpjacks, separation, gas compression, tank farm, crude pumps, gas turbine power plant, flare, LPG spheres, truck loading
- **Dashboard mode:** a card per machine with readings and small charts. All readings are dummy data.
- **Machine view (only for the compressor):** the compressor comes apart (casing and rotor lift off), then you fly into one blade passage coloured by the AI's predicted airflow. Sliders change the inputs, and the model reruns live in the browser in about 0.2 s.
- Dark theme by default, with a light theme too.

Honestly, it looks too much like a generic control-room monitoring screen full of fake numbers. The real models are hidden two clicks deep. I'm not convinced by it, and I want a **different approach with a wow factor**.

## The models we have (be accurate about these)

**1. Axial air compressor: blade airflow model (READY, real)**
- **What it predicts:** the airflow through one blade passage (the gap between two neighbouring blades) of the compressor's first blade row, at 32 heights from the bottom wall to the top wall.
- **Inputs (10 numbers):**
  - *Operating conditions:* inlet flow angle (the angle at which the air arrives, about 30–45°) and exit pressure (about 100–170 kPa)
  - *Blade design:* 7 shape numbers (stagger angle = the blade's tilt; maximum thickness and where it sits; maximum camber = the blade's curve, and where it sits; pitch = the gap between blades; solidity)
- **Outputs:**
  - 5 full 3D maps of the air: pressure, temperature, density, speed and Mach number (speed relative to the speed of sound; above 1 is supersonic, and a "shock" forms where the air suddenly slows)
  - 5 performance numbers: energy loss (%), exit flow angle, exit Mach, shock position on the blade, shock strength
- **Runs in the browser:** about 0.2 s on a graphics card (ONNX Runtime Web).
- It has built-in reliability notes, for example "outside the range it was trained on" or "the shock may sit far behind the blade, a rare pattern where errors are higher".
- Five machines in the plant use it, each with a real blade design the model never saw in training.

**2. Centrifugal pump model (IN PROGRESS, by a coworker)**
- Its inputs and outputs aren't settled yet. Treat it as "coming soon" but design a slot that fits it.

**3. Everything else: PLACEHOLDERS (about 35 kinds of machine, no model yet)**
- Overhead power lines, switch bays, power and dry-type transformers, switchgear, motor control centre, UPS and battery bank, battery storage containers, power conversion system, diesel generator and fuel tank, solar carport, gas turbine generator, axial gas compressor, air dryer, air receiver tank, water tank, cooling tower, chiller, control room, overhead crane, machining centre, wellhead, pumpjack, three-phase separator, gas scrubber, fin-fan cooler, crude tank, LPG sphere, flare stack and knock-out drum, pipe rack, truck loading bay.
- They must still be **interesting and honest**:
  - they can be explored and taken apart in 3D
  - they show what a future model *would* take as input and give as output
  - they are clearly marked "model coming" or "placeholder"
  - fake results must never look like real model output

## What I want now

**1. A new main mode: the showroom.** Think product launch or museum, not control room:
- One machine at a time, presented like a hero object. "Next" and "Previous" move through the team's portfolio with animated transitions.
- Each machine can be **opened up, dismantled or explored according to what it is**, for placeholders too. A compressor splits its casing, a transformer could show its core and windings, a tank could cut away to show its level, a pumpjack could run its stroke.
- **Input cards:** the user changes the model's inputs, for example sliders, dials, presets or scenarios.
- **Output cards:** results appear as animated cards, numbers, small charts, and the 3D itself changing colour or motion.
- An animated, dynamic, premium UI, where everything moves with purpose.

**2. Keep the other two modes:** the **3D plant mode** (the whole site, where each machine lives) and the **dashboard mode**. The three modes should feel like one product, with smooth transitions between them. For example, flying from the plant into a machine in the showroom and back.

**3. Storytelling.** This matters most.
- My technical presentation (attached, if possible) tells its story by zooming in step by step inside one continuous 3D scene:
  1. a spinning whole compressor
  2. then the exact blade row we model
  3. then one passage between two blades
  4. then the inputs appear as labels pinned to real places on the blade, and the outputs as coloured maps of the air
  5. then from wall to wall
- Each step answers one question ("What goes in? What comes out?"), and the camera flies between steps, so it never feels like separate slides.
- I want **that same storytelling feeling in the platform**, but lighter and less technical. It's for decision makers, not engineers.
- Think about a guided "story mode" the presenter can step through with the keyboard, which also works as a free-explore app afterwards.

## Hard constraints

- **Never compare the models with CFD** (the engineering simulations they learned from). No "X times faster than simulation", no "AI vs simulation" screens, no accuracy-vs-simulation charts. My boss was explicit. Show value through what the models *do*: instant what-if answers, seeing inside the machine, safe operating ranges, recommended settings, how machines behave across a day.
- **Be honest:** only the compressor has a real model today. Don't invent results for placeholders; show *what kind of* answers they would give, clearly labelled.
- **Runs in a web browser** on a normal laptop and on a big meeting-room screen. Today it's three.js 0.160 with plain ES modules and no build step. You may suggest other web tech if it clearly earns its place, but say why.
- Should eventually work **offline** for demos.
- It is a product for companies: the site, machines, logo and colours come from settings files later, not hard-coded.



Use the images for ideas: layout, motion, mood. Don't copy any of them, or any brand, one to one.

## What I want from you, in this order

1. **Five to seven clearly different concepts** for the whole experience. Each one built on a different idea or metaphor, for example a gallery or museum, a launch event, an exploded technical drawing that comes alive, a model "vault", a turntable stage, a living blueprint, or anything better you can think of. For each concept:
   - the one-line idea
   - **the wow moment** (the single moment people will remember)
   - how the showroom, the 3D plant and the dashboard connect
   - how a placeholder machine is still interesting
   - what the input and output cards look like and how they animate
   - the risk or weakness
2. **Your recommendation:** which concept, or which mix, and why it fits a live management presentation.
3. **A storyboard** of the recommended concept as numbered scenes. For each scene: what is on screen, what the camera does, what animates, what the presenter says in one line, and which key or click moves on. Include the opening, one full compressor story (with real inputs and outputs from the list above), a placeholder machine, the switch to the plant, the dashboard, and the ending.
4. **A design system sketch:**
   - colours and typography mood
   - card styles for inputs, outputs, "model coming" and warnings
   - motion rules (timings, easing, what moves when)
   - sound, if you think it helps
5. **Ideas for each kind of machine:** one creative "open it up" interaction per machine kind (short, one line each).
6. **What a better dashboard looks like** in this concept: what it shows when only one model is real, and how it grows as more models arrive.
7. **Build plan:** the order to build it in small steps that can each be shown, and which parts of the existing three.js prototype to keep.

Be ambitious and specific. Avoid generic "sci-fi HUD with glowing hexagons" clichés unless you can make them feel fresh. Don't write code until I've picked a concept. Then ask me whether to start building, and if so, start with a small but polished first scene.
