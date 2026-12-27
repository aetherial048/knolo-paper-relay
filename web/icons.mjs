const icons = {
  page: '<path d="M5 3h10l4 4v14H5zM14 3v5h5M9 12h6m-6 4h4"/>',
  scan: '<path d="M3 8V4h5m8 0h5v4m0 8v4h-5m-8 0H3v-4M2 12h20"/>',
  upload: '<path d="M12 15V3M7 8l5-5 5 5M4 14v6h16v-6"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  tick: '<path d="m5 12 5 5 9-10"/>',
  add: '<path d="M12 4v16M4 12h16"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V3H4v12h1"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 3-2.5 2-2.5 4.5M12 17h.01"/>',
  close: '<path d="m5 5 14 14M5 19 19 5"/>',
  box: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5"/>',
  mix: '<path d="M3 5h3c4.5 0 7.5 14 12 14h3M18 16l3 3-3 3M3 19h3c1.5 0 2.5-1.4 4-4m4-6c1.5-2.6 2.6-4 4-4h3M18 2l3 3-3 3"/>',
  reset: '<path d="M3 5v6h6M4 10a8 8 0 1 1 1 7"/>',
  print: '<path d="M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11.5h.5"/>',
  warn: '<path d="M12 3 2 21h20ZM12 10v4m0 3v.5"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  arrowDown: '<path d="m6 9 6 6 6-6"/>',
  image:
    '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9" r="1.4"/><path d="m5 18 5-5 3 3 3-4 4 5"/>',
  flag: '<path d="M5 21V4h14l-3 5 3 5H5"/>',
  globe:
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a16 16 0 0 0 0 18M12 3a16 16 0 0 1 0 18"/>'
};
export function icon(name) {
  return (
    '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    icons[name] +
    '</svg>'
  );
}
export const mark =
  '<svg class="mark" viewBox="0 0 40 40" fill="currentColor" aria-hidden="true"><path d="M2 3h16v16H2zm5 5v6h6V8zM22 3h16v16H22zm5 5v6h6V8zM2 23h16v15H2zm5 5v5h6v-5z" fill-rule="evenodd"/><path d="M22 28h8v-6l9 8-9 9v-6h-8z"/></svg>';
