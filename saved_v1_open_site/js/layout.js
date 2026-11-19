// Where everything sits in the plant. This is the file to edit when adding devices.
//
// World units are metres. x = east, z = south (the default camera looks north).
//
// ZONES:   areas of the site. center [x, z], size [width, depth].
// DEVICES: one line per device. Fields:
//   id      unique, short (also shown in the panel)
//   type    key of TYPES in catalog.js
//   zone    key of ZONES
//   name    optional; defaults to "<type name> <ID>"
//   pos     optional [x, z]; leave it out and the device is placed in a free slot of its zone
//   rot     optional rotation in degrees around the vertical axis
//   params  optional; overrides the type's params (size, count, points...)
//   alarm   optional dummy alarm: { metric: <index>, offset: <added to the value>, text }
// LINKS:   lines of the power network / piping drawn between two device ids. kind: 'power' | 'pipe'.

export const ZONES = {
  generation: { name: 'Power generation',    center: [-75, -45], size: [90, 60], color: '#F2B84B' },
  substation: { name: 'Grid and substation', center: [5, -45],   size: [56, 60], color: '#4FC1C9' },
  storage:    { name: 'Storage and backup',  center: [75, -45],  size: [70, 60], color: '#6EA8FE' },
  process:    { name: 'Process area',        center: [-55, 40],  size: [110, 60], color: '#7CC47F' },
  utilities:  { name: 'Utilities',           center: [60, 40],   size: [100, 60], color: '#C9A2FF' },
};

export const DEVICES = [
  // Power generation
  { id: 'gt-1',  type: 'gasTurbine',      zone: 'generation', name: 'Gas turbine GT-1', pos: [-92, -60] },
  { id: 'dg-1',  type: 'dieselGenerator', zone: 'generation', name: 'Standby generator DG-1', pos: [-56, -64] },
  { id: 'dg-2',  type: 'dieselGenerator', zone: 'generation', name: 'Standby generator DG-2', pos: [-56, -56] },
  { id: 'pv-1',  type: 'solarArray',      zone: 'generation', name: 'Solar field PV-1', pos: [-88, -30] },
  { id: 'wt-1',  type: 'windTurbine',     zone: 'generation', name: 'Wind turbine WT-1', pos: [-135, -68] },
  { id: 'wt-2',  type: 'windTurbine',     zone: 'generation', name: 'Wind turbine WT-2', pos: [-135, -28], params: { rpm: 1.1 } },
  { id: 'ohl-2', type: 'overheadLine',    zone: 'generation', name: 'Generation feeder line', pos: [-24, -84],
    params: { points: [[0, 0], [-34, 0], [-70, 0], [-106, 0]] } },

  // Grid and substation
  { id: 'tr-1', type: 'powerTransformer', zone: 'substation', name: 'Main transformer T-1', pos: [-8, -60] },
  { id: 'tr-2', type: 'powerTransformer', zone: 'substation', name: 'Main transformer T-2', pos: [10, -60],
    alarm: { metric: 1, offset: 19, text: 'Oil temperature high (dummy alarm)' } },
  { id: 'sy-1', type: 'switchyard',       zone: 'substation', name: '132 kV switchyard', pos: [0, -38] },
  { id: 'sb-1', type: 'switchboard',      zone: 'substation', name: '11 kV switchboard SB-1', pos: [16, -22] },
  { id: 'ohl-1', type: 'overheadLine',    zone: 'substation', name: 'Grid tie line to national grid', pos: [24, -84],
    params: { points: [[0, 0], [34, 0], [68, 0], [104, 0]] } },

  // Storage and backup
  { id: 'bess-1', type: 'batteryStorage',          zone: 'storage', name: 'Battery storage BESS-1', pos: [70, -58] },
  { id: 'ups-1',  type: 'upsSystem',               zone: 'storage', name: 'UPS room UPS-1', pos: [58, -26] },
  { id: 'ev-1',   type: 'evCharger',               zone: 'storage', name: 'EV charging bay', pos: [92, -26] },
  { id: 'tr-3',   type: 'distributionTransformer', zone: 'storage', name: 'Transformer T-3', pos: [100, -58] },

  // Process area
  { id: 'p-101', type: 'centrifugalPump', zone: 'process', name: 'Pump P-101', pos: [-96, 26] },
  { id: 'p-102', type: 'centrifugalPump', zone: 'process', name: 'Pump P-102', pos: [-96, 34] },
  { id: 'p-103', type: 'centrifugalPump', zone: 'process', name: 'Pump P-103', pos: [-96, 42] },
  { id: 'c-201', type: 'airCompressor',   zone: 'process', name: 'Air compressor C-201', pos: [-72, 26] },
  { id: 'c-202', type: 'airCompressor',   zone: 'process', name: 'Air compressor C-202', pos: [-72, 42] },
  { id: 'he-301', type: 'heatExchanger',  zone: 'process', name: 'Heat exchanger E-301', pos: [-46, 28] },
  { id: 'tk-401', type: 'storageTank',    zone: 'process', name: 'Tank TK-401', pos: [-20, 26] },
  { id: 'tk-402', type: 'storageTank',    zone: 'process', name: 'Tank TK-402', pos: [-20, 50] },
  { id: 'pr-1',  type: 'pipeRack',        zone: 'process', name: 'Main pipe rack', pos: [-60, 62] },
  { id: 'tr-4',  type: 'distributionTransformer', zone: 'process', name: 'Transformer T-4', pos: [-46, 46] },

  // Utilities
  { id: 'ct-1', type: 'coolingTower', zone: 'utilities', name: 'Cooling tower CT-1', pos: [30, 42] },
  { id: 'ch-1', type: 'chiller',      zone: 'utilities', name: 'Chiller CH-1', pos: [58, 22] },
  { id: 'ch-2', type: 'chiller',      zone: 'utilities', name: 'Chiller CH-2', pos: [58, 30] },
  { id: 'bl-1', type: 'boiler',       zone: 'utilities', name: 'Steam boiler B-1', pos: [64, 54] },
  { id: 'tk-403', type: 'storageTank', zone: 'utilities', name: 'Water tank TK-403', pos: [92, 56], params: { radius: 3.5, height: 6 } },
  { id: 'cr-1', type: 'controlRoom',  zone: 'utilities', name: 'Main control room', pos: [90, 24] },
];

export const LINKS = [
  // generation -> switchyard
  ['gt-1', 'sy-1', 'power'], ['dg-1', 'sy-1', 'power'], ['pv-1', 'sy-1', 'power'],
  ['wt-1', 'pv-1', 'power'], ['wt-2', 'pv-1', 'power'],
  // switchyard -> transformers -> switchboard
  ['sy-1', 'tr-1', 'power'], ['sy-1', 'tr-2', 'power'], ['tr-1', 'sb-1', 'power'], ['tr-2', 'sb-1', 'power'],
  // switchboard -> loads
  ['sb-1', 'bess-1', 'power'], ['sb-1', 'ups-1', 'power'], ['sb-1', 'tr-3', 'power'], ['tr-3', 'ev-1', 'power'],
  ['sb-1', 'tr-4', 'power'], ['tr-4', 'c-201', 'power'], ['tr-4', 'c-202', 'power'], ['tr-4', 'p-102', 'power'],
  ['sb-1', 'cr-1', 'power'], ['sb-1', 'ch-1', 'power'], ['sb-1', 'ct-1', 'power'], ['sb-1', 'bl-1', 'power'],
  // piping
  ['tk-401', 'he-301', 'pipe'], ['he-301', 'p-101', 'pipe'], ['p-103', 'tk-402', 'pipe'],
  ['ct-1', 'ch-2', 'pipe'], ['bl-1', 'tk-403', 'pipe'],
];
