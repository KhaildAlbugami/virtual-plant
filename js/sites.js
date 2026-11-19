// The sites the platform can show. Each site is a set of GROUPS (a building or a fenced yard) that
// hold machines that belong together, the way a real plant is organised.
//
// Group:   id, name, kind ('building' | 'yard'), icon, pos [x, z] (centre, metres), size [w, d],
//          h (building height), fence / bund (yards), description, devices [...]
// Machine: id, type (key of TYPES in catalog.js), name, at [x, z] inside the group (from its centre),
//          rot (degrees), params (override the type's), alarm { level: 'warning' | 'alarm', metric, offset, text },
//          offline: 'reason', label [x, y, z] (where the marker floats, optional)
// Links:   [from group, to group, kind]  kind = power | water | air | oil | gas  (drawn along the roads)

export const LINK_KINDS = {
  power: { name: 'Power cables', color: '#f5a524' },
  water: { name: 'Water', color: '#3b8cff' },
  air:   { name: 'Compressed air', color: '#2fc7b6' },
  oil:   { name: 'Oil', color: '#b98154' },
  gas:   { name: 'Gas', color: '#e5484d' },
};

const industrial = {
  id: 'industrial',
  name: 'Industrial facility',
  subtitle: 'Power, utilities and process machines',
  place: 'Plant 1 · Main site',
  area: 62400,
  bounds: [312, 200],
  // site-wide dummy readings: [label, unit, typical, swing, decimals]
  metrics: [['Power demand', 'MW', 18.6, 1.4, 1], ['Compressed air', 'Nm³/min', 410, 25, 0], ['Water use', 'm³/h', 140, 12, 0]],
  charts: [{ metric: 0, color: 'gen', title: 'Power demand today' }, { metric: 1, color: 'air', title: 'Compressed air today' }],
  roads: { ew: [-2], ns: [-70, 0, 76], gate: 0 },
  groups: [
    {
      id: 'sub', name: '132 kV substation', kind: 'yard', icon: 'bolt', pos: [-115, -52], size: [66, 80], fence: true,
      description: 'Where the grid connects to the site: the incoming line, switch bays and the two main transformers.',
      devices: [
        { id: 'L-1', type: 'overheadLine', name: '132 kV incoming line', at: [0, 0], label: [-90, 31, -88],
          params: { towers: [[-135, -128], [-90, -88], [-50, -52]], end: [-6, -29, 11.6] } },
        { id: 'SB-1', type: 'switchBay', name: 'Switch bays SB-1', at: [-6, -22], params: { bays: 3 } },
        { id: 'T-1', type: 'powerTransformer', name: 'Transformer T-1', at: [-14, 2] },
        { id: 'T-2', type: 'powerTransformer', name: 'Transformer T-2', at: [2, 2],
          alarm: { level: 'warning', metric: 1, offset: 14, text: 'Oil temperature above normal' } },
      ],
    },
    {
      id: 'elec', name: 'Electrical & UPS building', kind: 'building', icon: 'plug', pos: [-37, -52], size: [44, 30], h: 10,
      description: 'Medium-voltage switchgear, indoor transformers, and the UPS systems with their battery banks.',
      devices: [
        { id: 'SG-1', type: 'switchgear', name: 'MV switchgear SG-1', at: [-8, -10] },
        { id: 'SG-2', type: 'switchgear', name: 'MV switchgear SG-2', at: [-8, -5] },
        { id: 'TX-1', type: 'dryTransformer', name: 'Dry transformer TX-1', at: [10, -9] },
        { id: 'TX-2', type: 'dryTransformer', name: 'Dry transformer TX-2', at: [15, -9] },
        { id: 'UPS-1', type: 'ups', name: 'UPS-1', at: [-11, 5] },
        { id: 'UPS-2', type: 'ups', name: 'UPS-2', at: [-11, 10] },
        { id: 'BB-1', type: 'batteryRack', name: 'Battery bank BB-1', at: [6, 5], params: { n: 6 } },
        { id: 'BB-2', type: 'batteryRack', name: 'Battery bank BB-2', at: [6, 10], params: { n: 6 },
          alarm: { level: 'alarm', metric: 2, offset: 11, text: 'Cell temperature high' } },
      ],
    },
    {
      id: 'comp', name: 'Compressor house', kind: 'building', icon: 'fan', pos: [38, -55], size: [50, 32], h: 13,
      description: 'Three axial air compressors with their dryers and receiver tanks. Each compressor has an AI model.',
      devices: [
        { id: 'C-101', type: 'airCompressor', name: 'Compressor C-101', at: [-14, -5], rot: 90 },
        { id: 'C-102', type: 'airCompressor', name: 'Compressor C-102', at: [0, -5], rot: 90 },
        { id: 'C-103', type: 'airCompressor', name: 'Compressor C-103', at: [14, -5], rot: 90 },
        { id: 'D-1', type: 'airDryer', name: 'Air dryer D-1', at: [-12, 9] },
        { id: 'D-2', type: 'airDryer', name: 'Air dryer D-2', at: [-6, 9] },
        { id: 'R-1', type: 'airReceiver', name: 'Air receiver R-1', at: [8, 9] },
        { id: 'R-2', type: 'airReceiver', name: 'Air receiver R-2', at: [15, 9] },
      ],
    },
    {
      id: 'cool', name: 'Cooling plant', kind: 'yard', icon: 'snow', pos: [118, -52], size: [60, 80], fence: true,
      description: 'Cooling towers and chillers that take the heat away from the machines and buildings.',
      devices: [
        { id: 'CT-1', type: 'coolingTower', name: 'Cooling tower CT-1', at: [-6, -26] },
        { id: 'CT-2', type: 'coolingTower', name: 'Cooling tower CT-2', at: [-6, -12] },
        { id: 'P-301', type: 'pump', name: 'Cooling water pump P-301', at: [19, -25], rot: 90 },
        { id: 'P-302', type: 'pump', name: 'Cooling water pump P-302', at: [19, -15], rot: 90 },
        { id: 'CH-1', type: 'chiller', name: 'Chiller CH-1', at: [-10, 8] },
        { id: 'CH-2', type: 'chiller', name: 'Chiller CH-2', at: [6, 8] },
        { id: 'CH-3', type: 'chiller', name: 'Chiller CH-3', at: [-10, 18] },
      ],
    },
    {
      id: 'bess', name: 'Battery storage yard', kind: 'yard', icon: 'battery', pos: [-115, 50], size: [66, 80], fence: true,
      description: 'Six battery containers with their inverters, fed by a 33 kV overhead line from the substation.',
      devices: [
        { id: 'BS-1', type: 'bess', name: 'Battery container BS-1', at: [-14, -24] },
        { id: 'BS-2', type: 'bess', name: 'Battery container BS-2', at: [-14, -14] },
        { id: 'BS-3', type: 'bess', name: 'Battery container BS-3', at: [-14, -4] },
        { id: 'BS-4', type: 'bess', name: 'Battery container BS-4', at: [6, -24] },
        { id: 'BS-5', type: 'bess', name: 'Battery container BS-5', at: [6, -14] },
        { id: 'BS-6', type: 'bess', name: 'Battery container BS-6', at: [6, -4] },
        { id: 'PCS-1', type: 'pcs', name: 'Inverter skid PCS-1', at: [-14, 10] },
        { id: 'PCS-2', type: 'pcs', name: 'Inverter skid PCS-2', at: [6, 10] },
        { id: 'T-3', type: 'powerTransformer', name: 'Battery transformer T-3', at: [6, 26], params: { scale: 0.8 } },
        { id: 'L-2', type: 'overheadLine', name: '33 kV line to batteries', at: [0, 0], label: [23, 13, -40],
          params: { light: true, towers: [[23, -66], [23, -40], [23, -12], [23, 14]], end: [6, 26.4, 5.4] } },
      ],
    },
    {
      id: 'admin', name: 'Control & admin building', kind: 'building', icon: 'monitor', pos: [-37, 40], size: [44, 28], h: 12,
      description: 'The main control room, offices and the control room’s own UPS.',
      devices: [
        { id: 'CR-1', type: 'controlRoom', name: 'Main control room', at: [-4, -2] },
        { id: 'UPS-3', type: 'ups', name: 'Control room UPS', at: [13, -8], params: { n: 3 } },
      ],
    },
    {
      id: 'carport', name: 'Solar carport', kind: 'yard', icon: 'sun', pos: [-37, 80], size: [44, 16],
      description: 'Staff car park with solar panels on the roof.',
      devices: [{ id: 'PV-1', type: 'solarCarport', name: 'Solar carport PV-1', at: [0, 0] }],
    },
    {
      id: 'pumps', name: 'Pump station', kind: 'building', icon: 'drop', pos: [38, 38], size: [40, 24], h: 10,
      description: 'Four centrifugal pumps that move process and cooling water around the site. Each pump has an AI model.',
      devices: [
        { id: 'P-101', type: 'pump', name: 'Pump P-101', at: [-13, -3], rot: 90 },
        { id: 'P-102', type: 'pump', name: 'Pump P-102', at: [-4.5, -3], rot: 90 },
        { id: 'P-103', type: 'pump', name: 'Pump P-103', at: [4.5, -3], rot: 90,
          alarm: { level: 'warning', metric: 3, offset: 2.4, text: 'Vibration rising' } },
        { id: 'P-104', type: 'pump', name: 'Pump P-104', at: [13, -3], rot: 90 },
        { id: 'MCC-1', type: 'mcc', name: 'Pump MCC', at: [0, 7] },
      ],
    },
    {
      id: 'tanks', name: 'Water tanks', kind: 'yard', icon: 'drop', pos: [38, 78], size: [44, 22],
      description: 'Process and fire-water storage.',
      devices: [
        { id: 'TK-1', type: 'waterTank', name: 'Water tank TK-1', at: [-11, 0] },
        { id: 'TK-2', type: 'waterTank', name: 'Water tank TK-2', at: [11, 0] },
      ],
    },
    {
      id: 'backup', name: 'Backup power', kind: 'yard', icon: 'engine', pos: [118, 30], size: [60, 40], fence: true,
      description: 'Standby diesel generators and their fuel tank, for when the grid is lost.',
      devices: [
        { id: 'G-1', type: 'dieselGen', name: 'Diesel generator G-1', at: [-10, -12] },
        { id: 'G-2', type: 'dieselGen', name: 'Diesel generator G-2', at: [-10, -3] },
        { id: 'G-3', type: 'dieselGen', name: 'Diesel generator G-3', at: [-10, 6], offline: 'Planned maintenance' },
        { id: 'FT-1', type: 'fuelTank', name: 'Fuel tank FT-1', at: [15, -5], rot: 90 },
      ],
    },
    {
      id: 'workshop', name: 'Maintenance workshop', kind: 'building', icon: 'wrench', pos: [118, 76], size: [44, 20], h: 11,
      description: 'Where machines are repaired, with an overhead crane and machine tools.',
      devices: [
        { id: 'CR-2', type: 'crane', name: 'Overhead crane', at: [0, 0], params: { span: 16, length: 40 }, label: [0, 10, -6] },
        { id: 'MT-1', type: 'machineTool', name: 'Machining centre MT-1', at: [-10, 2] },
        { id: 'MT-2', type: 'machineTool', name: 'Machining centre MT-2', at: [4, 2], offline: 'Waiting for parts' },
      ],
    },
  ],
  links: [
    ['sub', 'elec', 'power'], ['elec', 'comp', 'power'], ['elec', 'pumps', 'power'], ['elec', 'admin', 'power'],
    ['elec', 'cool', 'power'], ['elec', 'workshop', 'power'], ['backup', 'elec', 'power'],
    ['cool', 'comp', 'water'], ['pumps', 'tanks', 'water'], ['pumps', 'cool', 'water'], ['comp', 'workshop', 'air'],
  ],
  trucks: [[-5, -30, 90], [5, 30, -90], [70, -24, 0], [82, 60, 180], [-62, 66, 0]],
};

const oilgas = {
  id: 'oilgas',
  name: 'Oil & gas facility',
  subtitle: 'Wells, processing, storage and power',
  place: 'Field A · Central processing',
  area: 62400,
  bounds: [312, 200],
  metrics: [['Power generated', 'MW', 38, 2, 1], ['Oil output', 'bbl/d', 18400, 600, 0], ['Gas export', 'MMscf/d', 42, 2, 1]],
  charts: [{ metric: 1, color: 'oil', title: 'Oil output today' }, { metric: 0, color: 'gen', title: 'Power generated today' }],
  roads: { ew: [-2], ns: [-70, 0, 76], gate: 0 },
  groups: [
    {
      id: 'wells', name: 'Wellpad', kind: 'yard', icon: 'oil', pos: [-115, -52], size: [66, 80], fence: true,
      description: 'Four flowing wells, two wells on beam pumps, and a test separator to measure each well.',
      devices: [
        { id: 'W-1', type: 'wellhead', name: 'Well W-1', at: [-21, -26] },
        { id: 'W-2', type: 'wellhead', name: 'Well W-2', at: [-7, -26] },
        { id: 'W-3', type: 'wellhead', name: 'Well W-3', at: [7, -26],
          alarm: { level: 'alarm', metric: 0, offset: 34, text: 'Tubing pressure high' } },
        { id: 'W-4', type: 'wellhead', name: 'Well W-4', at: [21, -26] },
        { id: 'PJ-1', type: 'pumpjack', name: 'Beam pump PJ-1', at: [-12, -2] },
        { id: 'PJ-2', type: 'pumpjack', name: 'Beam pump PJ-2', at: [12, -2], offline: 'Rod replacement' },
        { id: 'V-100', type: 'separator', name: 'Test separator V-100', at: [0, 22] },
      ],
    },
    {
      id: 'sep', name: 'Separation unit', kind: 'yard', icon: 'layers', pos: [-37, -52], size: [44, 80],
      description: 'The well stream is split into oil, gas and water here, then the gas is cooled.',
      devices: [
        { id: 'V-101', type: 'separator', name: 'Separator V-101', at: [-4, -26] },
        { id: 'V-102', type: 'separator', name: 'Separator V-102', at: [-4, -12] },
        { id: 'E-101', type: 'finFan', name: 'Gas cooler E-101', at: [0, 6] },
        { id: 'PR-1', type: 'pipeRack', name: 'Main pipe rack', at: [0, 27], params: { length: 36 } },
      ],
    },
    {
      id: 'gascomp', name: 'Gas compression building', kind: 'building', icon: 'fan', pos: [38, -55], size: [50, 32], h: 13,
      description: 'Two axial gas compressors push the gas into the export pipeline. Each has an AI model.',
      devices: [
        { id: 'K-101', type: 'gasCompressor', name: 'Gas compressor K-101', at: [-11, -4], rot: 90 },
        { id: 'K-102', type: 'gasCompressor', name: 'Gas compressor K-102', at: [11, -4], rot: 90,
          alarm: { level: 'warning', metric: 2, offset: -3.5, text: 'Efficiency dropping' } },
        { id: 'V-201', type: 'scrubber', name: 'Scrubber V-201', at: [-11, 9] },
        { id: 'V-202', type: 'scrubber', name: 'Scrubber V-202', at: [11, 9] },
        { id: 'MCC-2', type: 'mcc', name: 'Compressor MCC', at: [0, 10] },
      ],
    },
    {
      id: 'flare', name: 'Flare & LPG storage', kind: 'yard', icon: 'flame', pos: [118, -52], size: [60, 80], fence: true,
      description: 'The flare burns gas that cannot be used. Two spheres hold liquefied gas.',
      devices: [
        { id: 'FL-1', type: 'flare', name: 'Flare stack FL-1', at: [14, -20] },
        { id: 'V-301', type: 'koDrum', name: 'Knock-out drum V-301', at: [-12, -24] },
        { id: 'SP-1', type: 'sphere', name: 'LPG sphere SP-1', at: [-12, 16] },
        { id: 'SP-2', type: 'sphere', name: 'LPG sphere SP-2', at: [12, 18] },
      ],
    },
    {
      id: 'tankfarm', name: 'Tank farm', kind: 'yard', icon: 'tank', pos: [-115, 50], size: [66, 80], bund: true,
      description: 'Four floating-roof crude tanks inside a bund wall that would hold a spill.',
      devices: [
        { id: 'TK-101', type: 'storageTank', name: 'Crude tank TK-101', at: [-15, -19] },
        { id: 'TK-102', type: 'storageTank', name: 'Crude tank TK-102', at: [15, -19] },
        { id: 'TK-103', type: 'storageTank', name: 'Crude tank TK-103', at: [-15, 19] },
        { id: 'TK-104', type: 'storageTank', name: 'Crude tank TK-104', at: [15, 19] },
      ],
    },
    {
      id: 'crude', name: 'Crude pump station', kind: 'building', icon: 'drop', pos: [-37, 40], size: [44, 28], h: 10,
      description: 'Pumps that send crude from the tanks to the export line and the truck loading bay. Each pump has an AI model.',
      devices: [
        { id: 'P-201', type: 'pump', name: 'Crude pump P-201', at: [-14, -4], rot: 90 },
        { id: 'P-202', type: 'pump', name: 'Crude pump P-202', at: [-5, -4], rot: 90 },
        { id: 'P-203', type: 'pump', name: 'Crude pump P-203', at: [4, -4], rot: 90 },
        { id: 'P-204', type: 'pump', name: 'Crude pump P-204', at: [13, -4], rot: 90 },
        { id: 'MCC-3', type: 'mcc', name: 'Pump MCC', at: [0, 8] },
      ],
    },
    {
      id: 'power', name: 'Power plant', kind: 'yard', icon: 'bolt', pos: [38, 42], size: [50, 44], fence: true,
      description: 'Two gas turbine generators run on the field’s own gas. The surplus goes out on a 132 kV line.',
      devices: [
        { id: 'GT-1', type: 'gasTurbine', name: 'Gas turbine GT-1', at: [0, -13] },
        { id: 'GT-2', type: 'gasTurbine', name: 'Gas turbine GT-2', at: [0, 1] },
        { id: 'T-11', type: 'powerTransformer', name: 'Generator transformer T-11', at: [-14, 15] },
        { id: 'T-12', type: 'powerTransformer', name: 'Generator transformer T-12', at: [2, 15] },
        { id: 'L-3', type: 'overheadLine', name: '132 kV export line', at: [0, 0], label: [18, 31, 70],
          params: { towers: [[18, 112], [18, 72], [18, 34]], end: [2, 15.5, 6.6] } },
      ],
    },
    {
      id: 'elecog', name: 'Electrical & control building', kind: 'building', icon: 'monitor', pos: [118, 30], size: [44, 30], h: 11,
      description: 'Switchgear, UPS with batteries, and the field control room.',
      devices: [
        { id: 'SG-3', type: 'switchgear', name: 'MV switchgear SG-3', at: [-8, -10] },
        { id: 'UPS-4', type: 'ups', name: 'UPS-4', at: [-14, -1] },
        { id: 'BB-3', type: 'batteryRack', name: 'Battery bank BB-3', at: [-13, 5] },
        { id: 'CR-3', type: 'controlRoom', name: 'Field control room', at: [8, 5] },
      ],
    },
    {
      id: 'loading', name: 'Truck loading', kind: 'yard', icon: 'truck', pos: [118, 78], size: [44, 20],
      description: 'Two loading bays that fill road tankers with crude.',
      devices: [
        { id: 'LB-1', type: 'loadingBay', name: 'Loading bay LB-1', at: [-11, 0] },
        { id: 'LB-2', type: 'loadingBay', name: 'Loading bay LB-2', at: [11, 0], offline: 'Bay closed today' },
      ],
    },
  ],
  links: [
    ['wells', 'sep', 'oil'], ['sep', 'tankfarm', 'oil'], ['tankfarm', 'crude', 'oil'], ['crude', 'loading', 'oil'],
    ['sep', 'gascomp', 'gas'], ['gascomp', 'power', 'gas'], ['gascomp', 'flare', 'gas'],
    ['power', 'elecog', 'power'], ['elecog', 'gascomp', 'power'], ['elecog', 'crude', 'power'], ['elecog', 'sep', 'power'],
  ],
  trucks: [[-5, -30, 90], [5, 40, -90], [70, -20, 0], [-62, 66, 0]],
};

export const SITES = { industrial, oilgas };
export const SITE_ORDER = ['industrial', 'oilgas'];
