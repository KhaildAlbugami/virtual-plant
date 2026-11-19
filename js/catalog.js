// Machine TYPES: one entry per kind of machine.
//
//   name        shown in the panels
//   category    key of CATEGORIES
//   builder     key in BUILDERS (equipment.js). Unknown or missing -> 'placeholder' box,
//               so a new type shows up in the plant before anyone draws its 3D shape.
//   gltf        optional path to a .glb file; replaces the built shape once it loads
//   params      default parameters passed to the builder (a machine can override them)
//   model       AI model status: 'ready' | 'dev' | 'planned'
//   description one or two plain sentences
//   metrics     dummy readings: [label, unit, typical value, swing, decimals]

export const CATEGORIES = {
  electrical: 'Power and electrical',
  storage:    'Batteries and backup',
  process:    'Process machines',
  utility:    'Utilities',
  oilgas:     'Oil and gas',
};

export const MODEL_STATUS = {
  ready:   { label: 'AI model ready',    text: 'Physics-based AI model built by the team. Running it from this view is the next step.' },
  dev:     { label: 'Model in progress', text: 'A physics-based AI model for this machine is being built.' },
  planned: { label: 'Placeholder',       text: 'No model yet. This machine is here to show how the platform will grow.' },
};

// Machine states shown by the coloured markers (same idea as the reference: normal, warning, alarm, offline).
export const STATES = {
  normal:  'Running normally',
  warning: 'Warning',
  alarm:   'Alarm',
  offline: 'Offline',
};

export const TYPES = {
  // ---------------------------------------------------------------- power and electrical
  overheadLine: {
    name: 'Overhead power line', category: 'electrical', builder: 'overheadLine', model: 'planned',
    description: 'High-voltage conductors carried on steel lattice towers.',
    metrics: [['Power flow', 'MW', 24, 2, 1], ['Current', 'A', 105, 9, 0], ['Conductor temperature', '°C', 38, 2, 0]],
  },
  switchBay: {
    name: 'HV switch bays', category: 'electrical', builder: 'switchBay', model: 'planned',
    description: 'Outdoor circuit breakers and disconnectors that connect lines and transformers.',
    metrics: [['Bus voltage', 'kV', 132, 0.6, 1], ['Power through', 'MW', 24, 2, 1], ['SF6 gas pressure', 'bar', 6.2, 0.05, 2]],
  },
  powerTransformer: {
    name: 'Power transformer', category: 'electrical', builder: 'powerTransformer', model: 'planned',
    description: 'Oil-cooled transformer that steps the voltage down from the grid (or up for export).',
    metrics: [['Load', '%', 62, 5, 0], ['Oil temperature', '°C', 58, 2, 0], ['Winding temperature', '°C', 74, 3, 0], ['HV voltage', 'kV', 132, 0.8, 1]],
  },
  switchgear: {
    name: 'MV switchgear', category: 'electrical', builder: 'cabinets', model: 'planned',
    params: { n: 9, color: 'light', screen: true },
    description: 'Line of medium-voltage panels that split power into feeders for each building.',
    metrics: [['Bus voltage', 'kV', 11, 0.05, 2], ['Total load', 'MW', 9.4, 0.8, 1], ['Busbar temperature', '°C', 46, 1.5, 0]],
  },
  mcc: {
    name: 'Motor control centre', category: 'electrical', builder: 'cabinets', model: 'planned',
    params: { n: 6, color: 'grey', screen: false },
    description: 'Starters and drives for the motors in this building.',
    metrics: [['Load', 'kW', 820, 60, 0], ['Drives running', '', 3, 0, 0], ['Panel temperature', '°C', 34, 1, 0]],
  },
  dryTransformer: {
    name: 'Dry-type transformer', category: 'electrical', builder: 'dryTransformer', model: 'planned',
    description: 'Indoor transformer (no oil) that feeds the low-voltage boards.',
    metrics: [['Load', '%', 55, 6, 0], ['Winding temperature', '°C', 82, 3, 0], ['LV voltage', 'V', 400, 3, 0]],
  },
  ups: {
    name: 'UPS system', category: 'storage', builder: 'cabinets', model: 'planned',
    params: { n: 4, color: 'dark', screen: true },
    description: 'Uninterruptible power supply: keeps critical loads running the moment the grid fails.',
    metrics: [['Load', '%', 46, 4, 0], ['Battery autonomy', 'min', 24, 1, 0], ['Input voltage', 'V', 401, 2, 0], ['Output voltage', 'V', 400, 0.4, 0]],
  },
  batteryRack: {
    name: 'UPS battery bank', category: 'storage', builder: 'batteryRack', model: 'planned',
    params: { n: 5 },
    description: 'Racks of batteries behind the UPS.',
    metrics: [['State of charge', '%', 100, 0, 0], ['String voltage', 'V', 540, 2, 0], ['Cell temperature', '°C', 24, 0.6, 1]],
  },
  bess: {
    name: 'Battery storage container', category: 'storage', builder: 'bess', model: 'planned',
    description: 'A 40-foot container of lithium batteries. Charges off-peak, supports the site at peaks.',
    metrics: [['State of charge', '%', 71, 5, 0], ['Power', 'MW', 1.2, 0.9, 2], ['Cell temperature', '°C', 27, 1, 1], ['State of health', '%', 96, 0.2, 1]],
  },
  pcs: {
    name: 'Power conversion system', category: 'storage', builder: 'pcs', model: 'planned',
    description: 'Inverters that turn the batteries’ DC into AC for the grid, and back.',
    metrics: [['Power', 'MW', 2.4, 1.5, 2], ['Efficiency', '%', 97.6, 0.3, 1], ['DC voltage', 'V', 1180, 15, 0]],
  },
  dieselGen: {
    name: 'Diesel generator', category: 'storage', builder: 'dieselGen', model: 'planned',
    description: 'Standby generator that starts within seconds when the grid is lost.',
    metrics: [['Output', 'kW', 0, 0, 0], ['Fuel level', '%', 88, 1, 0], ['Coolant temperature', '°C', 41, 1.5, 0], ['Starter battery', 'V', 24.6, 0.2, 1]],
  },
  fuelTank: {
    name: 'Diesel fuel tank', category: 'storage', builder: 'hVessel', model: 'planned',
    params: { L: 10, r: 1.7, color: 'white', band: 'yellow' },
    description: 'Day tank that feeds the standby generators.',
    metrics: [['Level', '%', 82, 1, 0], ['Temperature', '°C', 29, 0.6, 1]],
  },
  solarCarport: {
    name: 'Solar carport', category: 'electrical', builder: 'solarCarport', model: 'planned',
    params: { cols: 8, rows: 2 },
    description: 'Solar panels on a canopy over the car park.',
    metrics: [['Output', 'kW', 410, 50, 0], ['Irradiance', 'W/m²', 780, 60, 0], ['Panel temperature', '°C', 44, 2, 0]],
  },
  gasTurbine: {
    name: 'Gas turbine generator', category: 'electrical', builder: 'gasTurbine', model: 'planned',
    description: 'Burns the site’s own gas to make electricity. Its compressor is the same kind of machine as our AI model’s.',
    metrics: [['Power output', 'MW', 21, 1.5, 1], ['Exhaust temperature', '°C', 535, 8, 0], ['Shaft speed', 'rpm', 3000, 4, 0], ['Fuel gas flow', 'kg/s', 1.4, 0.1, 2]],
  },

  // ---------------------------------------------------------------- process machines
  airCompressor: {
    name: 'Axial air compressor', category: 'process', builder: 'axialCompressor', model: 'ready',
    description: 'Transonic axial compressor. Its AI model predicts the airflow around the blades (BladeNet).',
    metrics: [['Pressure ratio', '', 1.9, 0.04, 2], ['Mass flow', 'kg/s', 20.2, 0.5, 1], ['Efficiency', '%', 86, 0.8, 1], ['Exit Mach', '', 0.52, 0.01, 2]],
  },
  gasCompressor: {
    name: 'Axial gas compressor', category: 'process', builder: 'axialCompressor', model: 'ready',
    params: { color: 'yellow' },
    description: 'Axial compressor that raises the gas pressure for export. Same AI model as the air compressor (BladeNet).',
    metrics: [['Pressure ratio', '', 1.8, 0.04, 2], ['Mass flow', 'kg/s', 34, 0.8, 1], ['Efficiency', '%', 84, 0.8, 1], ['Exit Mach', '', 0.55, 0.01, 2]],
  },
  pump: {
    name: 'Centrifugal pump', category: 'process', builder: 'pump', model: 'ready',
    description: 'Motor-driven pump that moves liquid with a spinning impeller. Physics-based model built by a coworker.',
    metrics: [['Flow', 'm³/h', 240, 12, 0], ['Head', 'm', 58, 2, 1], ['Efficiency', '%', 78, 1.5, 1], ['Vibration', 'mm/s', 2.1, 0.3, 1]],
  },
  airDryer: {
    name: 'Air dryer', category: 'process', builder: 'airDryer', model: 'planned',
    description: 'Two towers that take the moisture out of the compressed air, one drying while the other regenerates.',
    metrics: [['Dew point', '°C', -40, 1.5, 0], ['Pressure drop', 'bar', 0.18, 0.02, 2]],
  },
  airReceiver: {
    name: 'Air receiver tank', category: 'process', builder: 'vVessel', model: 'planned',
    params: { r: 1.3, h: 6, color: 'white' },
    description: 'Buffer tank that evens out the compressed-air demand.',
    metrics: [['Pressure', 'bar', 7.6, 0.15, 1], ['Temperature', '°C', 31, 1, 0]],
  },
  waterTank: {
    name: 'Water tank', category: 'utility', builder: 'tank', model: 'planned',
    params: { r: 6, h: 9, color: 'teal' },
    description: 'Storage for process and fire water.',
    metrics: [['Level', '%', 68, 3, 0], ['Temperature', '°C', 27, 0.6, 1], ['Inflow', 'm³/h', 110, 10, 0]],
  },
  coolingTower: {
    name: 'Cooling tower', category: 'utility', builder: 'coolingTower', model: 'planned',
    params: { cells: 3 },
    description: 'Fans pull air through falling water to cool the plant’s cooling-water loop.',
    metrics: [['Water out temperature', '°C', 28, 0.8, 1], ['Water in temperature', '°C', 37, 0.8, 1], ['Fan speed', '%', 72, 6, 0]],
  },
  chiller: {
    name: 'Air-cooled chiller', category: 'utility', builder: 'chiller', model: 'planned',
    description: 'Makes chilled water for the buildings and the control room.',
    metrics: [['Chilled water out', '°C', 7, 0.3, 1], ['Cooling load', 'kW', 780, 40, 0], ['COP', '', 3.3, 0.15, 2]],
  },
  controlRoom: {
    name: 'Control room', category: 'utility', builder: 'controlRoom', model: 'planned',
    description: 'Where operators watch and run the whole site.',
    metrics: [['Machines online', '', 0, 0, 0], ['Operators on shift', '', 4, 0, 0], ['Open work orders', '', 7, 0, 0]],
  },
  crane: {
    name: 'Overhead crane', category: 'utility', builder: 'crane', model: 'planned',
    params: { span: 18, length: 40 },
    description: 'Bridge crane for lifting machines in and out for repair.',
    metrics: [['Load on hook', 't', 2.4, 1.2, 1], ['Lifts today', '', 6, 0, 0]],
  },
  machineTool: {
    name: 'Machining centre', category: 'utility', builder: 'machineTool', model: 'planned',
    description: 'CNC machine used to repair and make spare parts.',
    metrics: [['Spindle load', '%', 42, 10, 0], ['Spindle speed', 'rpm', 6400, 300, 0]],
  },

  // ---------------------------------------------------------------- oil and gas
  wellhead: {
    name: 'Wellhead', category: 'oilgas', builder: 'wellhead', model: 'planned',
    description: 'The valves on top of an oil well (a “Christmas tree”) that control what comes out.',
    metrics: [['Tubing pressure', 'bar', 92, 3, 0], ['Oil rate', 'bbl/d', 2300, 120, 0], ['Temperature', '°C', 64, 1.5, 0]],
  },
  pumpjack: {
    name: 'Beam pump (pumpjack)', category: 'oilgas', builder: 'pumpjack', model: 'planned',
    description: 'Lifts oil from a well that no longer flows by itself.',
    metrics: [['Strokes per minute', 'spm', 8, 0.3, 1], ['Rod load', 'kN', 64, 5, 0], ['Oil rate', 'bbl/d', 380, 30, 0]],
  },
  separator: {
    name: 'Three-phase separator', category: 'oilgas', builder: 'hVessel', model: 'planned',
    params: { L: 13, r: 1.8, color: 'white', band: 'orange', nozzles: true },
    description: 'Large vessel where the well stream settles into gas, oil and water.',
    metrics: [['Pressure', 'bar', 18, 0.6, 1], ['Oil level', '%', 52, 3, 0], ['Water cut', '%', 21, 1.5, 0]],
  },
  scrubber: {
    name: 'Gas scrubber', category: 'oilgas', builder: 'vVessel', model: 'planned',
    params: { r: 1.1, h: 7, color: 'white', band: 'orange' },
    description: 'Removes liquid drops from the gas before the compressor.',
    metrics: [['Pressure', 'bar', 17, 0.5, 1], ['Liquid level', '%', 18, 3, 0]],
  },
  finFan: {
    name: 'Fin-fan air cooler', category: 'oilgas', builder: 'finFan', model: 'planned',
    description: 'Big fans blow air over finned tubes to cool the compressed gas.',
    metrics: [['Gas out temperature', '°C', 46, 1.5, 0], ['Fan speed', '%', 68, 6, 0]],
  },
  storageTank: {
    name: 'Crude storage tank', category: 'oilgas', builder: 'tank', model: 'planned',
    params: { r: 11, h: 12, color: 'white', roof: 'floating' },
    description: 'Floating-roof tank: the roof rides on the oil so no vapour space forms.',
    metrics: [['Level', '%', 61, 3, 0], ['Temperature', '°C', 38, 0.8, 1], ['Volume', 'm³', 27400, 1300, 0]],
  },
  sphere: {
    name: 'LPG sphere', category: 'oilgas', builder: 'sphereTank', model: 'planned',
    description: 'Ball-shaped tank for liquefied gas under pressure.',
    metrics: [['Pressure', 'bar', 8.4, 0.2, 1], ['Level', '%', 57, 2, 0]],
  },
  flare: {
    name: 'Flare stack', category: 'oilgas', builder: 'flare', model: 'planned',
    description: 'Burns off gas safely when it cannot be used or exported.',
    metrics: [['Flare gas flow', 't/h', 1.2, 0.4, 1], ['Pilot flames lit', '', 3, 0, 0]],
  },
  koDrum: {
    name: 'Flare knock-out drum', category: 'oilgas', builder: 'hVessel', model: 'planned',
    params: { L: 9, r: 1.6, color: 'grey' },
    description: 'Catches liquid before the gas goes up the flare.',
    metrics: [['Liquid level', '%', 12, 2, 0], ['Pressure', 'bar', 1.2, 0.05, 2]],
  },
  pipeRack: {
    name: 'Pipe rack', category: 'oilgas', builder: 'pipeRack', model: 'planned',
    params: { length: 40 },
    description: 'Steel frame that carries the pipes and cables between units.',
    metrics: [['Oil header pressure', 'bar', 14, 0.4, 1], ['Gas header pressure', 'bar', 17, 0.4, 1]],
  },
  loadingBay: {
    name: 'Truck loading bay', category: 'oilgas', builder: 'loadingBay', model: 'planned',
    description: 'Canopy with loading arms that fill road tankers.',
    metrics: [['Loading flow', 'm³/h', 90, 15, 0], ['Trucks today', '', 23, 0, 0]],
  },
};
