/** Bộ icon nét mảnh dùng chung, thay cho emoji để giao diện đồng bộ. Khung 24×24. */
const PATHS = {
  home: 'M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z',
  path: 'M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20',
  cards: 'M4 8h13v12H4zM7.5 4.5H20.5V16',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM20 20l-4.8-4.8',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM12 12h.01',
  gear: 'M4 8h8.5M17.5 8H20M15 10.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM4 16h2.5M11.5 16H20M9 18.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  sun: 'M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM12 2.8v1.7M12 19.5v1.7M2.8 12h1.7M19.5 12h1.7M5.5 5.5l1.2 1.2M17.3 17.3l1.2 1.2M18.5 5.5l-1.2 1.2M6.7 17.3l-1.2 1.2',
  moon: 'M20 14.2A8.2 8.2 0 0 1 9.8 4a8.2 8.2 0 1 0 10.2 10.2Z',
  grid: 'M4.5 4.5h15v15h-15zM12 4.5v15M4.5 12h15',
  more: 'M5.5 12h.01M12 12h.01M18.5 12h.01',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  down: 'M5 9l7 7 7-7',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  sound: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
  slow: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM12 8v4.5l3 1.8M9.5 2h5',
  undo: 'M8.5 5 4 9.5 8.5 14M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3',
  flame: 'M12 3c.6 3.6 5.5 5.6 5.5 11a5.5 5.5 0 0 1-11 0c0-2.2 1-3.7 2.2-5 .3 1.6 1 2.5 1.9 3C11 9 10.4 6 12 3Z',
  quiz: 'M4 6.5l1.6 1.6L8.5 5M4 13l1.6 1.6 2.9-3.1M12 7h8M12 13.5h8M12 19.5h8M5 19.5h2',
  pen: 'M4 20l1-4.2L16.2 4.6a1.8 1.8 0 0 1 2.6 0l.6.6a1.8 1.8 0 0 1 0 2.6L8.2 19zM14 7l3 3',
  puzzle: 'M4 7h6v4H4zM13 7h7v4h-7zM4 14h8v4H4zM15 14h5v4h-5z',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 5.5H4.5C4.5 9 6 10.5 8.3 10.5M16 5.5h3.5c0 3.5-1.5 5-3.8 5M12 13v4M8.5 20.5h7M10 20.5c0-2 .5-3.5 2-3.5s2 1.5 2 3.5',
  mic: 'M12 14.5a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5.5a3 3 0 0 0 3 3ZM6 11.5a6 6 0 0 0 12 0M12 17.5V21M9 21h6',
  note: 'M6 3.5h8.5L19 8v12.5H6zM14 3.5V8.5h5M9 12.5h7M9 16h5',
  book: 'M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5ZM12 6.5V20',
  chat: 'M4 5h12v9H9l-3.5 3v-3H4zM18.5 9H20.5v8.5H19v3l-3.5-3h-5',
  chart: 'M5 20V11M10 20V5M15 20v-7M20 20V8',
  star: 'M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.7 9.6 9z',
  repeat: 'M5 11a7 7 0 0 1 12-4.2L19.5 9M19.5 4.5V9H15M19 13a7 7 0 0 1-12 4.2L4.5 15M4.5 19.5V15H9',
  stack: 'M12 4l9 4.5-9 4.5-9-4.5zM3.5 12.5 12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5',
  plus: 'M12 5v14M5 12h14',
  trash: 'M5 7h14M9.5 7V4.5h5V7M7 7l.8 13h8.4L17 7M10.5 11v5.5M13.5 11v5.5',
  medal: 'M12 21a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM8.5 11 5.5 3.5h4l2.5 6 2.5-6h4l-3 7.5',
  brain: 'M9.5 4.5A2.5 2.5 0 0 0 7 7a3 3 0 0 0-2 5 3 3 0 0 0 2 5 2.5 2.5 0 0 0 5 .5v-11a2.5 2.5 0 0 0-2.5-2ZM14.5 4.5A2.5 2.5 0 0 1 17 7a3 3 0 0 1 2 5 3 3 0 0 1-2 5 2.5 2.5 0 0 1-5 .5',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = 'h-5 w-5', width = 1.7 }: { name: IconName; className?: string; width?: number }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}
