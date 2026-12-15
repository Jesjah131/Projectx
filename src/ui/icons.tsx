export const paths = {
  toilet: 'M7 3h4v8H7z M6 11h13c0 4-2.5 6-5.5 6.3V21H8v-4.2',
  urinal: 'M7 4h10v9a5 5 0 0 1-10 0z M12 9v.01 M12 18v3',
  outdoor: 'M12 21v-8 M12 3c4 0 6.5 3 6.5 6s-2.5 5-6.5 5-6.5-2-6.5-5S8 3 12 3z',
  drop: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z',
  up: 'M7 11v9H4v-9z M7 11l4-8c2 0 3 1 2.5 3L13 9h6c1.5 0 2 1 1.7 2l-2 7.5c-.3 1-1 1.5-2 1.5H7',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M16 16l5 5',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  locate: 'M12 3v3M12 18v3M3 12h3M18 12h3M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z',
};
export const PIN = 'M22 53C10 38 3 30 3 20a19 19 0 0 1 38 0c0 10-7 18-19 33z';

export const Icon = ({ name, size = 22, flip = false }: { name: keyof typeof paths; size?: number; flip?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={flip ? { transform: 'rotate(180deg)' } : undefined}>
    <path d={paths[name]} />
  </svg>
);
