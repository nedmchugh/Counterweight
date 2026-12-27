import type { Theme } from '../levels/schema';

export type Skyline =
  | 'hills'
  | 'peaks'
  | 'mesas'
  | 'dunes'
  | 'pines'
  | 'poplars'
  | 'cliffs'
  | 'sea'
  | 'deadwood'
  | 'cone'
  | 'crags';

export interface Layer {
  readonly shape: Skyline;
  readonly color: number;
  /** Height above the horizon as a share of the texture, 0 to 1. */
  readonly height: number;
  /** 0 for the far distance, 1 for as near as the castle. */
  readonly depth: number;
}

export type Prop =
  | 'tuft'
  | 'flower'
  | 'tree'
  | 'cypress'
  | 'pine'
  | 'snowpine'
  | 'cactus'
  | 'rock'
  | 'reed'
  | 'deadtree'
  | 'bale'
  | 'ember';

export type Weather =
  'pollen' | 'leaves' | 'spray' | 'sand' | 'mist' | 'fireflies' | 'snow' | 'embers' | 'none';

export interface Look {
  /** Top to horizon. */
  readonly sky: readonly number[];
  readonly sun: {
    readonly color: number;
    readonly x: number;
    readonly y: number;
    readonly r: number;
  };
  readonly stars: boolean;
  readonly cloud: { readonly color: number; readonly count: number; readonly alpha: number };
  /** Far to near. */
  readonly layers: readonly Layer[];
  /** Turf first, then the sheets of paper beneath it. */
  readonly ground: readonly number[];
  readonly water: readonly [number, number];
  /** What grows along the ground, with how many meters apart. */
  readonly props: readonly (readonly [Prop, number])[];
  readonly weather: Weather;
  readonly wall: number;
  readonly moss: number;
  readonly banner: number;
  /** Laid over machine and castle, so that they stand in the same light. */
  readonly light: number;
  readonly dust: number;
}

export const LOOKS: Readonly<Record<Theme, Look>> = {
  meadow: {
    sky: [0x5fa8d8, 0x9fd0e2, 0xe9f0d2, 0xfbe9b8],
    sun: { color: 0xfff6c8, x: 0.76, y: 0.2, r: 46 },
    stars: false,
    cloud: { color: 0xffffff, count: 5, alpha: 0.95 },
    layers: [
      { shape: 'hills', color: 0xa9cfc0, height: 0.5, depth: 0.08 },
      { shape: 'hills', color: 0x8cbf8c, height: 0.38, depth: 0.2 },
      { shape: 'poplars', color: 0x6ea566, height: 0.32, depth: 0.38 },
      { shape: 'hills', color: 0x5b9450, height: 0.16, depth: 0.6 },
    ],
    ground: [0x7fb048, 0x5c8a3a, 0x7a5a38, 0x5d4230, 0x443026],
    water: [0x79c2cf, 0x2f6f8c],
    props: [
      ['tuft', 1.3],
      ['flower', 2.4],
      ['tree', 34],
    ],
    weather: 'pollen',
    wall: 0xb9a98d,
    moss: 0.7,
    banner: 0xc23b2e,
    light: 0xffffff,
    dust: 0xe0d0aa,
  },
  hills: {
    sky: [0xe0934e, 0xf0b566, 0xf9d68c, 0xfdeab6],
    sun: { color: 0xfff0b0, x: 0.7, y: 0.42, r: 58 },
    stars: false,
    cloud: { color: 0xffe3b4, count: 4, alpha: 0.85 },
    layers: [
      { shape: 'hills', color: 0xe2ae72, height: 0.62, depth: 0.08 },
      { shape: 'hills', color: 0xcf9152, height: 0.5, depth: 0.2 },
      { shape: 'hills', color: 0xb27a3c, height: 0.38, depth: 0.36 },
      { shape: 'poplars', color: 0x8c6531, height: 0.3, depth: 0.56 },
    ],
    ground: [0xc79a3c, 0x9c7430, 0x7d5330, 0x5e3c28, 0x432b22],
    water: [0x8bb0a0, 0x3f665c],
    props: [
      ['tuft', 1.5],
      ['bale', 17],
      ['tree', 41],
    ],
    weather: 'leaves',
    wall: 0xc4a57c,
    moss: 0.3,
    banner: 0x355f8c,
    light: 0xfff0d2,
    dust: 0xecd09a,
  },
  river: {
    sky: [0x3f93b8, 0x72bcc9, 0xb9e0d2, 0xe9f2d8],
    sun: { color: 0xffffff, x: 0.3, y: 0.15, r: 38 },
    stars: false,
    cloud: { color: 0xf4fffb, count: 6, alpha: 0.9 },
    layers: [
      { shape: 'peaks', color: 0x9ccbcb, height: 0.72, depth: 0.06 },
      { shape: 'hills', color: 0x6fb0a8, height: 0.52, depth: 0.18 },
      { shape: 'poplars', color: 0x48907f, height: 0.46, depth: 0.36 },
      { shape: 'poplars', color: 0x2f7566, height: 0.28, depth: 0.58 },
    ],
    ground: [0x5fa35c, 0x3f7c4a, 0x64706a, 0x48545a, 0x343d48],
    water: [0x6fd0d6, 0x1c6b86],
    props: [
      ['tuft', 1.4],
      ['cypress', 21],
      ['rock', 19],
    ],
    weather: 'none',
    wall: 0xa9aca0,
    moss: 1,
    banner: 0xe0a92f,
    light: 0xf2fdf8,
    dust: 0xcfd6c0,
  },
  hilltop: {
    sky: [0x43356f, 0x9a4f80, 0xe67d6c, 0xffc27a],
    sun: { color: 0xffe09a, x: 0.24, y: 0.55, r: 64 },
    stars: false,
    cloud: { color: 0xf39a8e, count: 5, alpha: 0.75 },
    layers: [
      { shape: 'hills', color: 0xc26d7e, height: 0.6, depth: 0.07 },
      { shape: 'hills', color: 0x94517a, height: 0.5, depth: 0.2 },
      { shape: 'poplars', color: 0x6c3f6e, height: 0.4, depth: 0.38 },
      { shape: 'hills', color: 0x4e3160, height: 0.2, depth: 0.6 },
    ],
    ground: [0x7c5a78, 0x5c4168, 0x4b3154, 0x392644, 0x291c35],
    water: [0xb46f8a, 0x4b3164],
    props: [
      ['tuft', 1.6],
      ['cypress', 13],
      ['rock', 27],
    ],
    weather: 'pollen',
    wall: 0xb28f8c,
    moss: 0.3,
    banner: 0xf0c04a,
    light: 0xffd9c8,
    dust: 0xe8b7a4,
  },
  coast: {
    sky: [0x47586a, 0x74889a, 0xa8b8bd, 0xd8dccf],
    sun: { color: 0xf2f3e4, x: 0.62, y: 0.26, r: 34 },
    stars: false,
    cloud: { color: 0x8c9aa5, count: 9, alpha: 0.9 },
    layers: [
      { shape: 'cliffs', color: 0xbcc6c4, height: 0.42, depth: 0.05 },
      { shape: 'sea', color: 0x6b8f9c, height: 0.24, depth: 0.14 },
      { shape: 'sea', color: 0x4e7686, height: 0.18, depth: 0.32 },
      { shape: 'sea', color: 0x3a6072, height: 0.12, depth: 0.55 },
    ],
    ground: [0x8a9c70, 0x6a7d5e, 0xd9d6c6, 0xb7b7ac, 0x8a8f8e],
    water: [0x7fb2b8, 0x24485c],
    props: [
      ['tuft', 1.2],
      ['rock', 13],
    ],
    weather: 'spray',
    wall: 0x9fa3a4,
    moss: 0.9,
    banner: 0x2f6fa8,
    light: 0xe6eef2,
    dust: 0xd5d8d2,
  },
  forest: {
    sky: [0x2e5a4d, 0x6d9a73, 0xc5cf92, 0xf4e6a6],
    sun: { color: 0xfffbd0, x: 0.82, y: 0.34, r: 44 },
    stars: false,
    cloud: { color: 0xe4eec2, count: 2, alpha: 0.5 },
    layers: [
      { shape: 'pines', color: 0x9dba86, height: 0.72, depth: 0.08 },
      { shape: 'pines', color: 0x6b9868, height: 0.62, depth: 0.2 },
      { shape: 'pines', color: 0x43754f, height: 0.5, depth: 0.36 },
      { shape: 'pines', color: 0x28563f, height: 0.36, depth: 0.58 },
    ],
    ground: [0x3f6d3a, 0x2c5133, 0x4a3827, 0x36291f, 0x261e1a],
    water: [0x5e9a80, 0x1f4c44],
    props: [
      ['tuft', 1.7],
      ['pine', 6.5],
      ['rock', 31],
    ],
    weather: 'pollen',
    wall: 0x98a08a,
    moss: 1.4,
    banner: 0xd8662c,
    light: 0xf2f8d8,
    dust: 0xc9c79a,
  },
  desert: {
    sky: [0x1f8a9c, 0x63bcb4, 0xf3d9a0, 0xffb56a],
    sun: { color: 0xffffe6, x: 0.52, y: 0.14, r: 52 },
    stars: false,
    cloud: { color: 0xffe9c4, count: 1, alpha: 0.5 },
    layers: [
      { shape: 'mesas', color: 0xe9a06a, height: 0.62, depth: 0.07 },
      { shape: 'mesas', color: 0xd27a47, height: 0.52, depth: 0.2 },
      { shape: 'dunes', color: 0xe2a458, height: 0.32, depth: 0.38 },
      { shape: 'dunes', color: 0xc9823e, height: 0.2, depth: 0.6 },
    ],
    ground: [0xeab565, 0xd18a45, 0xb9603a, 0x97462f, 0x6f3226],
    water: [0x6fc0b8, 0x2a7c80],
    props: [
      ['cactus', 21],
      ['rock', 11],
    ],
    weather: 'sand',
    wall: 0xd9a670,
    moss: 0,
    banner: 0x1f7f8c,
    light: 0xfff3dc,
    dust: 0xf3cf94,
  },
  swamp: {
    sky: [0x26352f, 0x4b6350, 0x8a9a68, 0xc2c088],
    sun: { color: 0xe9efb4, x: 0.42, y: 0.4, r: 40 },
    stars: false,
    cloud: { color: 0x9aa884, count: 5, alpha: 0.4 },
    layers: [
      { shape: 'deadwood', color: 0x8d9c78, height: 0.62, depth: 0.08 },
      { shape: 'deadwood', color: 0x697d60, height: 0.56, depth: 0.2 },
      { shape: 'deadwood', color: 0x465a48, height: 0.46, depth: 0.38 },
      { shape: 'hills', color: 0x33453a, height: 0.12, depth: 0.6 },
    ],
    ground: [0x5a6a38, 0x414d2e, 0x3a3428, 0x2b2822, 0x1f1e1c],
    water: [0x7d8f58, 0x25352c],
    props: [
      ['reed', 1.8],
      ['deadtree', 19],
    ],
    weather: 'fireflies',
    wall: 0x87896f,
    moss: 2,
    banner: 0x7b3f7a,
    light: 0xdfe8c0,
    dust: 0xb9b88e,
  },
  mountain: {
    sky: [0x101a3c, 0x24386a, 0x5272a2, 0xa3bdd4],
    sun: { color: 0xf5f8ff, x: 0.2, y: 0.18, r: 34 },
    stars: true,
    cloud: { color: 0x7f97bd, count: 4, alpha: 0.55 },
    layers: [
      { shape: 'peaks', color: 0x7f9cc4, height: 0.92, depth: 0.05 },
      { shape: 'peaks', color: 0x587aa8, height: 0.74, depth: 0.16 },
      { shape: 'pines', color: 0x36557f, height: 0.42, depth: 0.36 },
      { shape: 'pines', color: 0x233c60, height: 0.28, depth: 0.58 },
    ],
    ground: [0xe6eef8, 0xa9bcd8, 0x5b6c8c, 0x43506e, 0x2f3852],
    water: [0x9cc4dc, 0x3a5f86],
    props: [
      ['snowpine', 8],
      ['rock', 21],
    ],
    weather: 'snow',
    wall: 0x8b97ae,
    moss: 0,
    banner: 0xd2483e,
    light: 0xc4d4f2,
    dust: 0xe4ecf6,
  },
  volcano: {
    sky: [0x120c14, 0x3a141c, 0x8c2a1e, 0xf0702a],
    sun: { color: 0xff8a3a, x: 0.66, y: 0.62, r: 10 },
    stars: false,
    cloud: { color: 0x2c1a20, count: 9, alpha: 0.85 },
    layers: [
      { shape: 'cone', color: 0x5a2226, height: 0.95, depth: 0.05 },
      { shape: 'crags', color: 0x44191f, height: 0.52, depth: 0.18 },
      { shape: 'crags', color: 0x311319, height: 0.4, depth: 0.36 },
      { shape: 'crags', color: 0x220e14, height: 0.24, depth: 0.58 },
    ],
    ground: [0x4a3436, 0x35242a, 0xb8401c, 0x2c1c22, 0x1b1218],
    water: [0xffa53c, 0xb52a12],
    props: [
      ['rock', 7],
      ['ember', 15],
      ['deadtree', 37],
    ],
    weather: 'embers',
    wall: 0x7d6a6a,
    moss: 0,
    banner: 0xf2a02c,
    light: 0xffb898,
    dust: 0x9c7a70,
  },
};
