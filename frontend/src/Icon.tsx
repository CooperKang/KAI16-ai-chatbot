const PATHS = {
  plus: 'M12 5v14M5 12h14',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 4.5v5M11 14.5v5',
  list: 'M4 6h16M4 12h16M4 18h16',
  gauge: 'M4 18a8 8 0 1 1 16 0M12 18l4-6',
  graph: 'M7 7l10 3M7 7l4 11M17 10l-6 8M4.5 4.5h5v5h-5zM14.5 7.5h5v5h-5zM8.5 15.5h5v5h-5z',
  expand: 'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7',
  close: 'M6 6l12 12M18 6L6 18',
};

export function Icon({name}: {name: keyof typeof PATHS}) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
