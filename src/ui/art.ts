/** The siege master: hood, eyebrows, moustache, doubts. */
export const PORTRAIT = `
<svg viewBox="0 0 120 120">
  <defs>
    <radialGradient id="p-bg" cx=".5" cy=".35" r=".8"><stop offset="0" stop-color="#d9a45c"/><stop offset="1" stop-color="#5a3420"/></radialGradient>
    <linearGradient id="p-hood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8c3a2c"/><stop offset="1" stop-color="#4b1d1a"/></linearGradient>
    <radialGradient id="p-skin" cx=".42" cy=".35" r=".8"><stop offset="0" stop-color="#f0c39a"/><stop offset="1" stop-color="#c08058"/></radialGradient>
  </defs>
  <circle cx="60" cy="60" r="58" fill="url(#p-bg)"/>
  <clipPath id="p-clip"><circle cx="60" cy="60" r="56"/></clipPath>
  <g clip-path="url(#p-clip)">
    <path d="M8 124C10 92 26 84 40 82h40c14 2 30 10 32 42z" fill="url(#p-hood)"/>
    <path d="M60 12C32 12 22 38 24 62c1 16 10 28 18 32h36c8-4 17-16 18-32C98 38 88 12 60 12z" fill="url(#p-hood)"/>
    <path d="M60 24C42 24 34 42 35 60c1 20 13 36 25 36s24-16 25-36C86 42 78 24 60 24z" fill="#2f1512" opacity=".55"/>
    <path d="M60 30c-15 0-21 14-20 30 1 18 10 32 20 32s19-14 20-32c1-16-5-30-20-30z" fill="url(#p-skin)"/>
    <path class="brow" d="M42 50c4-7 11-7 15-2M63 47c5-5 12-4 15 3" fill="none" stroke="#e9e1d0" stroke-width="5" stroke-linecap="round"/>
    <circle cx="51" cy="57" r="2.8" fill="#2b1a14"/><circle cx="69" cy="57" r="2.8" fill="#2b1a14"/>
    <path d="M45 62q6 3 11 0M64 62q6 3 11 0" stroke="#a5674a" stroke-width="1.6" fill="none"/>
    <path d="M60 56c-2 7-6 10-5 14 2 3 8 3 10 0 1-4-3-7-5-14z" fill="#c98260"/>
    <path d="M60 71c-6-3-14-1-18 4-3 4-9 4-12 1 1 8 10 11 18 8 5-2 9-5 12-8 3 3 7 6 12 8 8 3 17 0 18-8-3 3-9 3-12-1-4-5-12-7-18-4z" fill="#f2ead8" stroke="#b9ab90" stroke-width="1"/>
    <path d="M48 84c3 14 8 22 12 26 4-4 9-12 12-26-4 3-8 3-12 0-4 3-8 3-12 0z" fill="#e6dcc6" stroke="#b9ab90" stroke-width="1"/>
  </g>
  <circle cx="60" cy="60" r="56" fill="none" stroke="#2b1a14" stroke-width="4"/>
</svg>`;

/** A small side view of each machine, differing in build as well as in size. */
export const MACHINE_ART: Readonly<Record<'small' | 'medium' | 'large', string>> = {
  small: `<svg viewBox="0 0 100 70"><g stroke="currentColor" stroke-linecap="round" fill="none"><path stroke-width="4" d="M28 62h46M36 62l16-24 16 24"/><path stroke-width="3" d="M24 58l36-26"/></g><rect x="57" y="34" width="11" height="11" fill="currentColor"/></svg>`,
  medium: `<svg viewBox="0 0 100 70"><g stroke="currentColor" stroke-linecap="round" fill="none"><path stroke-width="5" d="M20 62h60M30 62l22-34 20 34"/><path stroke-width="3" d="M40 48h24M36 56l24-14"/><path stroke-width="4" d="M14 58l48-37"/></g><path d="M56 26h17l-3 16H59z" fill="currentColor"/></svg>`,
  large: `<svg viewBox="0 0 100 70"><g stroke="currentColor" stroke-linecap="round" fill="none"><path stroke-width="6" d="M10 64h78"/><path stroke-width="5" d="M24 62l28-44 26 44"/><path stroke-width="3" d="M34 46h36M28 56l34-24M44 32l28 22"/><path stroke-width="5" d="M6 60l58-50"/><circle cx="30" cy="54" r="8" stroke-width="3"/></g><path d="M58 14h22l-3 24H61z" fill="currentColor"/></svg>`,
};

export const TITLE_ART = `
<svg viewBox="0 0 360 70"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
<path d="M10 40h110M240 40h110"/><path d="M130 40c10-14 20-14 30 0M200 40c10-14 20-14 30 0"/></g>
<circle cx="180" cy="38" r="13" fill="currentColor"/><path d="M125 40l-7-4v8zM235 40l7-4v8z" fill="currentColor"/></svg>`;

/** The road through the ten sieges. Places are in the same units as `MAP_PLACES`. */
export const MAP_ART = `
<svg viewBox="0 0 1000 520" preserveAspectRatio="none">
  <path d="M-10 420Q180 370 330 430T700 440T1010 390V530H-10z" fill="#8fa06b" opacity=".45"/>
  <path d="M-10 300Q240 240 420 310T760 260T1010 300V530H-10z" fill="#b3a878" opacity=".35"/>
  <path d="M255 -5C300 80 210 150 262 235S230 400 280 525" fill="none" stroke="#6f97a0" stroke-width="16" opacity=".5"/>
  <path d="M560 130l46-74 44 74zM620 130l34-52 36 52z" fill="#8b8272" opacity=".55"/>
  <path d="M850 96l44-66q8-6 16 0l46 66z" fill="#8f4a36" opacity=".6"/><path d="M888 34q10-22 0-34M906 32q14-18 6-34" stroke="#8f4a36" stroke-width="4" fill="none" opacity=".5"/>
  <g fill="#5f7a4a" opacity=".7"><path d="M80 300l14-30 14 30zM104 306l12-26 12 26zM470 330l16-34 16 34zM498 336l13-28 13 28zM446 338l13-28 13 28z"/></g>
  <path d="M90 420C160 400 170 330 215 330S300 400 350 395S400 230 450 215S520 300 590 330S720 400 760 340S690 220 740 180S860 190 885 140" fill="none" stroke="#6b4a2f" stroke-width="5" stroke-dasharray="4 13" stroke-linecap="round"/>
</svg>`;

/** Percentages across and down the map, by level. */
export const MAP_PLACES: readonly (readonly [number, number])[] = [
  [9, 80],
  [20.5, 60],
  [35, 76],
  [40.5, 52],
  [47, 36],
  [58, 63],
  [70, 74],
  [77, 58],
  [71, 37],
  [88, 27],
];
