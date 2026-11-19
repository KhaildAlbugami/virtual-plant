// Small line icons for the building and yard pins (24 x 24, stroke = currentColor).
const svg = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;

export const ICONS = {
  bolt:    svg('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
  plug:    svg('<path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4"/>'),
  fan:     svg('<circle cx="12" cy="12" r="2"/><path d="M12 10c0-4 1-7 4-7 2 0 2 3-1 5M14 12c4 0 7 1 7 4 0 2-3 2-5-1M12 14c0 4-1 7-4 7-2 0-2-3 1-5M10 12c-4 0-7-1-7-4 0-2 3-2 5 1"/>'),
  snow:    svg('<path d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9 4l3 2 3-2M9 20l3-2 3 2"/>'),
  battery: svg('<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M21 10v4M7 10v4M11 10v4"/>'),
  monitor: svg('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
  sun:     svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  drop:    svg('<path d="M12 3s7 7.5 7 12a7 7 0 0 1-14 0c0-4.5 7-12 7-12z"/>'),
  engine:  svg('<path d="M4 9h3l2-3h6v3h3l2 2v5h-2v2h-4l-2-2H7v-2H4z"/>'),
  wrench:  svg('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8 6.2 21l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>'),
  oil:     svg('<path d="M12 2 7 22M12 2l5 20M8.5 15h7M9.8 9.5h4.4M4 22h16"/>'),
  layers:  svg('<path d="m12 3 9 5-9 5-9-5 9-5zM3 13l9 5 9-5"/>'),
  flame:   svg('<path d="M12 22c4 0 7-2.7 7-7 0-5-5-7-5-12-3 2-5 5-5 8-1-1-2-2-2-4-1.5 2-2 4-2 6 0 5 3 9 7 9z"/>'),
  tank:    svg('<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'),
  truck:   svg('<path d="M2 6h12v10H2zM14 10h4l3 3v3h-7z"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>'),
  box:     svg('<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/>'),
};
