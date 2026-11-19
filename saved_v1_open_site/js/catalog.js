// Device TYPES: one entry per kind of machine.
//
//   name        shown in the panel
//   category    key of CATEGORIES
//   builder     key in BUILDERS (builders.js). Unknown or missing -> 'placeholder' box,
//               so a new type shows up in the plant before anyone draws its 3D shape.
//   gltf        optional path to a .glb file; replaces the built shape once it loads
//   params      default parameters passed to the builder (a device can override them)
//   model       AI model status: 'ready' | 'dev' | 'planned'
//   description one or two plain sentences
//   metrics     dummy readings: [label, unit, typical value, swing, decimals]

export const CATEGORIES = {
  power:   'Power generation',
  grid:    'Grid and substation',
  storage: 'Storage and backup',
  process: 'Process equipment',
  utility: 'Utilities',
};

export const MODEL_STATUS = {
  ready:   { label: 'AI model ready',      text: 'Physics-based AI model built by the team. Connecting it to this view is the next step.' },
  dev:     { label: 'Model in progress',   text: 'A physics-based AI model for this device is being built.' },
  planned: { label: 'Placeholder',         text: 'No model yet. This device is here to show how the plant will grow.' },
};

export const TYPES = {
  // ---------- Power generation ----------
  gasTurbine: {
    name: 'Gas turbine', category: 'power', builder: 'gasTurbine', model: 'planned',
    description: 'Burns natural gas to spin a generator. Main power source of the site.',
    metrics: [['Power output', 'MW', 42, 3, 1], ['Exhaust temperature', '°C', 540, 8, 0], ['Shaft speed', 'rpm', 3000, 4, 0], ['Fuel flow', 'kg/s', 2.6, 0.2, 2]],
  },
  dieselGenerator: {
    name: 'Diesel generator', category: 'power', builder: 'dieselGenerator', model: 'planned',
    description: 'Standby generator that starts when grid power is lost.',
    metrics: [['Output', 'kW', 0, 0, 0], ['Fuel level', '%', 86, 1, 0], ['Coolant temperature', '°C', 42, 1.5, 0], ['Battery voltage', 'V', 24.6, 0.2, 1]],
  },
  solarArray: {
    name: 'Solar PV array', category: 'power', builder: 'solarArray', model: 'planned',
    params: { rows: 6, cols: 12 },
    description: 'Rows of solar panels feeding an inverter.',
    metrics: [['Output', 'MW', 3.4, 0.5, 2], ['Irradiance', 'W/m²', 820, 60, 0], ['Panel temperature', '°C', 46, 2, 0], ['Inverter efficiency', '%', 97.8, 0.3, 1]],
  },
  windTurbine: {
    name: 'Wind turbine', category: 'power', builder: 'windTurbine', model: 'planned',
    params: { height: 30, rpm: 0.9 },
    description: 'Three-blade wind turbine with a generator in the nacelle.',
    metrics: [['Output', 'MW', 1.8, 0.4, 2], ['Wind speed', 'm/s', 9.5, 1.5, 1], ['Rotor speed', 'rpm', 14, 1.2, 1], ['Gearbox temperature', '°C', 58, 2, 0]],
  },

  // ---------- Grid and substation ----------
  powerTransformer: {
    name: 'Power transformer', category: 'grid', builder: 'powerTransformer', model: 'planned',
    description: 'Steps voltage up or down between the grid and the plant. Oil-cooled.',
    metrics: [['Load', '%', 68, 6, 0], ['Oil temperature', '°C', 62, 2, 0], ['Winding temperature', '°C', 78, 3, 0], ['HV voltage', 'kV', 132, 0.8, 1]],
  },
  distributionTransformer: {
    name: 'Distribution transformer', category: 'grid', builder: 'powerTransformer', model: 'planned',
    params: { scale: 0.55 },
    description: 'Smaller transformer that feeds a local area at low voltage.',
    metrics: [['Load', '%', 54, 8, 0], ['Oil temperature', '°C', 51, 2, 0], ['LV voltage', 'V', 400, 3, 0]],
  },
  switchyard: {
    name: 'Substation switchyard', category: 'grid', builder: 'switchyard', model: 'planned',
    params: { bays: 3 },
    description: 'Outdoor breakers and disconnectors that route power between lines and transformers.',
    metrics: [['Bus voltage', 'kV', 132, 0.6, 1], ['Power through', 'MW', 48, 4, 1], ['Frequency', 'Hz', 50, 0.02, 2], ['SF6 pressure', 'bar', 6.2, 0.05, 2]],
  },
  overheadLine: {
    name: 'Overhead power line', category: 'grid', builder: 'overheadLine', model: 'planned',
    params: { height: 20 },
    description: 'High-voltage conductors on steel lattice towers.',
    metrics: [['Power flow', 'MW', 46, 4, 1], ['Current', 'A', 210, 15, 0], ['Conductor temperature', '°C', 41, 2, 0], ['Sag at mid-span', 'm', 1.6, 0.05, 2]],
  },
  switchboard: {
    name: 'MV switchboard', category: 'grid', builder: 'switchboard', model: 'planned',
    params: { panels: 8 },
    description: 'Medium-voltage panels that split power into feeders for each area of the plant.',
    metrics: [['Bus voltage', 'kV', 11, 0.05, 2], ['Total load', 'MW', 31, 2, 1], ['Feeders in service', '', 14, 0, 0], ['Busbar temperature', '°C', 48, 1.5, 0]],
  },

  // ---------- Storage and backup ----------
  batteryStorage: {
    name: 'Battery energy storage', category: 'storage', builder: 'batteryStorage', model: 'planned',
    params: { units: 4 },
    description: 'Battery containers that charge when power is cheap and discharge at peaks.',
    metrics: [['State of charge', '%', 72, 6, 0], ['Power', 'MW', 2.5, 2, 2], ['Cell temperature', '°C', 27, 1, 1], ['State of health', '%', 96, 0.2, 1]],
  },
  upsSystem: {
    name: 'UPS system', category: 'storage', builder: 'upsSystem', model: 'planned',
    description: 'Uninterruptible power supply: batteries keep critical loads running during a power cut.',
    metrics: [['Load', '%', 48, 4, 0], ['Battery autonomy', 'min', 22, 1, 0], ['Input voltage', 'V', 401, 2, 0], ['Battery temperature', '°C', 23, 0.6, 1]],
  },
  evCharger: {
    name: 'EV charging station', category: 'storage', builder: 'evCharger', model: 'planned',
    params: { count: 4 },
    description: 'Chargers for site vehicles, with solar panels on the canopy.',
    metrics: [['Chargers in use', '', 2, 1, 0], ['Power', 'kW', 96, 25, 0], ['Energy today', 'kWh', 640, 5, 0]],
  },

  // ---------- Process equipment ----------
  centrifugalPump: {
    name: 'Centrifugal pump', category: 'process', builder: 'centrifugalPump', model: 'ready',
    description: 'Motor-driven pump that moves liquid with a spinning impeller. Physics-based model built by a coworker.',
    metrics: [['Flow', 'm³/h', 240, 12, 0], ['Head', 'm', 58, 2, 1], ['Efficiency', '%', 78, 1.5, 1], ['Vibration', 'mm/s', 2.1, 0.3, 1]],
  },
  airCompressor: {
    name: 'Axial air compressor', category: 'process', builder: 'airCompressor', model: 'ready',
    description: 'Transonic axial compressor. Its AI model predicts the airflow around the blades (BladeNet).',
    metrics: [['Pressure ratio', '', 1.9, 0.04, 2], ['Mass flow', 'kg/s', 20.2, 0.5, 1], ['Efficiency', '%', 86, 0.8, 1], ['Exit Mach', '', 0.52, 0.01, 2]],
  },
  heatExchanger: {
    name: 'Shell-and-tube heat exchanger', category: 'process', builder: 'heatExchanger', model: 'planned',
    description: 'Passes heat from one liquid to another through a bundle of tubes.',
    metrics: [['Heat duty', 'MW', 6.8, 0.4, 1], ['Hot side in / out', '°C', 92, 1.5, 0], ['Cold side out', '°C', 61, 1.2, 0], ['Pressure drop', 'kPa', 38, 2, 0]],
  },
  storageTank: {
    name: 'Storage tank', category: 'process', builder: 'storageTank', model: 'planned',
    params: { radius: 5, height: 8 },
    description: 'Vertical tank for liquids, with a cone roof.',
    metrics: [['Level', '%', 64, 3, 0], ['Temperature', '°C', 31, 0.8, 1], ['Inflow', 'm³/h', 120, 10, 0]],
  },
  pipeRack: {
    name: 'Pipe rack', category: 'process', builder: 'pipeRack', model: 'planned',
    params: { length: 60 },
    description: 'Steel structure that carries pipes and cables between units.',
    metrics: [['Main header pressure', 'bar', 8.4, 0.2, 1], ['Steam flow', 't/h', 18, 1, 1], ['Cooling water flow', 'm³/h', 950, 30, 0]],
  },

  // ---------- Utilities ----------
  coolingTower: {
    name: 'Cooling tower', category: 'utility', builder: 'coolingTower', model: 'planned',
    params: { radius: 7 },
    description: 'Cools the plant’s water by letting it evaporate into rising air.',
    metrics: [['Water out temperature', '°C', 28, 0.8, 1], ['Water in temperature', '°C', 38, 0.8, 1], ['Air humidity', '%', 54, 3, 0], ['Circulation flow', 'm³/h', 2400, 60, 0]],
  },
  chiller: {
    name: 'Air-cooled chiller', category: 'utility', builder: 'chiller', model: 'planned',
    description: 'Makes chilled water for air conditioning and process cooling.',
    metrics: [['Chilled water out', '°C', 7, 0.3, 1], ['Cooling load', 'kW', 820, 40, 0], ['COP', '', 3.4, 0.15, 2], ['Fan speed', '%', 70, 6, 0]],
  },
  boiler: {
    name: 'Steam boiler', category: 'utility', builder: 'boiler', model: 'planned',
    description: 'Burns fuel to make steam for heating and process use.',
    metrics: [['Steam pressure', 'bar', 12, 0.3, 1], ['Steam flow', 't/h', 22, 1.2, 1], ['Flue gas temperature', '°C', 180, 4, 0], ['Efficiency', '%', 89, 0.6, 1]],
  },
  controlRoom: {
    name: 'Control room', category: 'utility', builder: 'controlRoom', model: 'planned',
    description: 'Where operators watch and control the whole plant.',
    metrics: [['Devices online', '', 0, 0, 0], ['Active alarms', '', 1, 0, 0], ['Site load', 'MW', 38, 2, 1]],
  },
};
