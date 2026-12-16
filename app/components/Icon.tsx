const paths = {
  money: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM15 9c-1-2-6-2-6 1s6 1 6 4-5 3-6 1M12 6v2m0 8v2",
  compare: "M3 4h7v16H3zM14 4h7v16h-7z",
  preview: "M2 12q10-16 20 0-10 16-20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  inbox: "M3 13 6 4h12l3 9v7H3zM3 13h5l2 3h4l2-3h5",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  down: "m5 9 7 7 7-7",
  document: "M5 3h9l5 5v13H5zM14 3v5h5M9 12h6m-6 4h4",
  chat: "M6 4h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H9l-6 3V7a3 3 0 0 1 3-3ZM8 9h8m-8 4h5",
  filters: "M4 7h6m5 0h5M4 17h3m5 0h8M15 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM12 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z",
  building: "M4 21V3h11v18M15 9h5v12H3M8 7h3m-3 4h3m-3 4h3",
  plus: "M12 4v16M4 12h16",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  edit: "m15 5 4 4M4 20l4-1L21 6l-3-3-13 13Z",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 5v2",

  search: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5",
  pin: "M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  bookmark: "M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z",
  briefcase: "M3 7h18a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1ZM9 7V4h6v3M2 12q10 4 20 0M12 13v2",
  sparkle: "M10 4q1 9 8 9-7 0-8 9-1-9-8-9 7 0 8-9ZM19 2v6M16 5h6M19 18v4M17 20h4",
  bell: "M5 9a7 7 0 0 1 14 0c0 6 2 6 2 8H3c0-2 2-2 2-8ZM10 20q2 3 4 0",
  cap: "m2 9 10-5 10 5-10 5L2 9ZM6 12v5q6 4 12 0v-5M22 9v7",
  home: "M3 10 12 3l9 7v10H15v-7H9v7H3Z",
  laptop: "M4 17V5h16v12M2 17h20l-1 2H3Z",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  outbound: "M5 19 19 5M6 5h13v13",
  calendar: "M3 5h18v16H3V5ZM7 3v4m10-4v4M3 10h18m-14 5h2m4 0h2",
  close: "M6 6l12 12M6 18 18 6",
  check: "m4 12 5 5 11-11",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  plane: "M2 11 21 3 15 21 10 14 17 7 8 13Z",
  clock: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  play: "M8 5v14l11-7Z",
  pause: "M8 5v14M16 5v14",
  refresh: "M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5",
  copy: "M9 9h10v11H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
};

export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}
