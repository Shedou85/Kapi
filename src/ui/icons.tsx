const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const NAV_ICONS = {
  home: 'M3 12 13 3l10 9M6 10v13h5v-7h4v7h5V10',
  history: 'M3 3v20h20M7 17l5-5 4 3 7-9M18 6h5v5',
  plants: 'M5 21C2 10 9 4 23 3c0 14-6 20-16 17M5 23c2-7 6-10 11-13',
  settings: 'M3 7h9M18 7h5M3 19h5M14 19h9M12 7a3 3 0 1 0 6 0a3 3 0 1 0-6 0M8 19a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
};
export const NavIcon = ({ d }: { d: string }) => <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" {...line}><path d={d} /></svg>;

export const Drop = () => (
  <svg width="22" height="28" viewBox="0 0 22 28" role="img" aria-label="Dirvos drėgmė">
    <path d="M11 1c7 9 10 13 10 17a10 9.500 0 0 1-20 0C1 14 4 10 11 1Z" fill="#6CC4FF" />
    <path d="M6 18a5 5 0 0 0 4 5" stroke="#E9F8FF" strokeWidth="2.2" fill="none" strokeLinecap="round" />
  </svg>
);
export const Thermometer = () => (
  <svg width="22" height="28" viewBox="0 0 22 28" role="img" aria-label="Temperatūra">
    <path d="M7 5a4 4 0 0 1 8 0v11a6.500 6.500 0 1 1-8 0Z" fill="#FFF3DC" />
    <circle cx="11" cy="21" r="4" fill="#E4572E" /><path d="M11 20V9" stroke="#E4572E" strokeWidth="3" strokeLinecap="round" />
  </svg>
);
export const Badge = ({ ok }: { ok: boolean }) => (
  <svg className="badge" width="42" height="42" viewBox="0 0 42 42" aria-hidden="true">
    <circle cx="21" cy="21" r="21" fill="var(--tone)" />
    <path d={ok ? 'M12 22l6 6 12-14' : 'M21 10v13M21 31v.1'} fill="none" stroke="#1B2B12" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
export const Leaf = () => (
  <svg width="58" height="52" viewBox="0 0 58 52" aria-hidden="true">
    <path d="M28 46C10 46 5 34 3 24c14-1 23 5 25 22Z" fill="#3E8A2B" /><path d="M28 46C22 24 32 8 52 3c4 22-4 38-24 43Z" fill="#83D63B" />
    <path d="M28 46C31 32 37 21 46 12M28 46C24 38 18 32 11 29" stroke="#1F4A14" strokeWidth="2" fill="none" strokeLinecap="round" />
  </svg>
);
