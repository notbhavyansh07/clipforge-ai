import type { EyeMode, HairStyle, MouthMode, StickmanPose } from './stickmanRenderer';

export type AnimationStyleId =
  | 'ricks-clips'
  | 'kurzgesagt'
  | 'geo-globe'
  | 'zack-d-films'
  | 'primal-space';

export type StoryPresetId =
  | 'prison-bank'
  | 'space-flush'
  | 'kurzgesagt-blackhole'
  | 'geo-flight-path'
  | 'zack-heart-valve'
  | 'primal-apollo';

export interface StyleMeta {
  id: AnimationStyleId;
  label: string;
  reference: string;
  badgeColor: string;
  description: string;
}

export const ANIMATION_STYLES: StyleMeta[] = [
  {
    id: 'ricks-clips',
    label: "Rick's Clips 2.5D",
    reference: '@ZelvaStudio / Ricks Clips',
    badgeColor: '#F59E0B',
    description: '2D ink-outlined stickmen inside painterly-textured 3D sets & cutaways.',
  },
  {
    id: 'kurzgesagt',
    label: 'Kurzgesagt Style',
    reference: 'Kurzgesagt Documentary',
    badgeColor: '#EC4899',
    description: 'Vibrant flat-shaded cosmic spheres, orbital rings, and crisp infographics.',
  },
  {
    id: 'geo-globe',
    label: 'Geo Globe Map',
    reference: 'Geo Globe / Vox Borders',
    badgeColor: '#10B981',
    description: '3D rotating Earth with glowing trajectory arcs and pulsing location pins.',
  },
  {
    id: 'zack-d-films',
    label: 'Zack D. Films 3D',
    reference: 'Zack D. Films',
    badgeColor: '#EF4444',
    description: 'Glossy X-ray cutaway shells with pulsing internal mechanical/bio cores.',
  },
  {
    id: 'primal-space',
    label: 'Primal Space',
    reference: 'Primal Space',
    badgeColor: '#38BDF8',
    description: 'Moody aerospace blueprint 3D with rim-lit spacecraft & telemetry screens.',
  },
];

export interface CharacterKeyframe {
  x: number;
  y: number;
  z: number;
  pose: StickmanPose;
  eyeMode: EyeMode;
  mouthMode: MouthMode;
  prop?: 'spoon' | 'flashlight' | 'cash' | 'wrench' | 'none';
}

export interface ShotSpec {
  id: string;
  act: string;
  startTime: number;
  endTime: number;
  caption: string;
  narration: string;
  startPos: [number, number, number];
  endPos: [number, number, number];
  startLookAt: [number, number, number];
  endLookAt: [number, number, number];
  rollDeg?: number;
  hero: CharacterKeyframe;
  secondary?: CharacterKeyframe & {
    visible: boolean;
    torsoColor: string;
    hairStyle: HairStyle;
    badge?: string;
  };
}

export interface StoryPreset {
  id: string;
  style: AnimationStyleId;
  title: string;
  subtitle: string;
  durationSec: number;
  shots: ShotSpec[];
}

export const STORY_PRESETS: Record<StoryPresetId, StoryPreset> = {
  'prison-bank': {
    id: 'prison-bank',
    style: 'ricks-clips',
    title: 'The Prisoner Who Tunneled Into a Bank',
    subtitle: 'Prison Cell -> Underground Cutaway -> Bank Vault',
    durationSec: 18,
    shots: [
      {
        id: 'pb-hook',
        act: '01 HOOK',
        startTime: 0,
        endTime: 2.5,
        caption: 'HE DUG FOR 6 MONTHS',
        narration: 'This prisoner spent six months digging out of his cell.',
        startPos: [0.2, 2.2, 5.2],
        endPos: [0.0, 2.0, 3.6],
        startLookAt: [0, 1.4, 0],
        endLookAt: [0, 1.4, 0],
        rollDeg: -2.5,
        hero: { x: -0.2, y: 1.45, z: 0.2, pose: 'dig', eyeMode: 'squint', mouthMode: 'grit', prop: 'spoon' },
      },
      {
        id: 'pb-setup',
        act: '02 SETUP',
        startTime: 2.5,
        endTime: 5.0,
        caption: 'WITH JUST A SPOON',
        narration: 'Every night while the guard walked past, he chipped away.',
        startPos: [-2.4, 2.4, 4.4],
        endPos: [-1.4, 1.9, 3.3],
        startLookAt: [0.2, 1.3, 0],
        endLookAt: [0.2, 1.3, 0],
        rollDeg: 2.0,
        hero: { x: 0.3, y: 1.45, z: 0.1, pose: 'dig', eyeMode: 'smug', mouthMode: 'smirk', prop: 'spoon' },
        secondary: {
          visible: true,
          x: -2.1,
          y: 1.45,
          z: 1.5,
          pose: 'walk',
          eyeMode: 'normal',
          mouthMode: 'smile',
          torsoColor: '#1E3A8A',
          hairStyle: 'cap',
          badge: 'GUARD',
        },
      },
      {
        id: 'pb-twist-alarm',
        act: '03 TWIST',
        startTime: 5.0,
        endTime: 7.5,
        caption: 'WRONG DIRECTION',
        narration: 'There was just one massive problem with his map.',
        startPos: [1.6, 2.1, 3.8],
        endPos: [0.6, 1.9, 2.9],
        startLookAt: [0, 1.4, 0],
        endLookAt: [0, 1.4, 0],
        rollDeg: -3.5,
        hero: { x: 0.1, y: 1.45, z: 0.3, pose: 'panic', eyeMode: 'shock', mouthMode: 'open', prop: 'spoon' },
      },
      {
        id: 'pb-cutaway',
        act: '04 CUTAWAY PROOF',
        startTime: 7.5,
        endTime: 11.5,
        caption: 'UNDERGROUND CROSS-SECTION',
        narration: 'Instead of heading toward freedom, he tunneled straight across the street.',
        startPos: [3.6, 0.2, 11.8],
        endPos: [5.4, -0.4, 10.6],
        startLookAt: [3.2, -0.4, 0],
        endLookAt: [5.4, -0.4, 0],
        rollDeg: 0,
        hero: { x: 4.5, y: -1.65, z: 0.5, pose: 'walk', eyeMode: 'smug', mouthMode: 'smirk', prop: 'spoon' },
      },
      {
        id: 'pb-vault-breach',
        act: '05 VAULT REVEAL',
        startTime: 11.5,
        endTime: 14.8,
        caption: 'STRAIGHT INTO THE VAULT',
        narration: 'And popped up inside a locked bank vault.',
        startPos: [9.4, 2.1, 4.8],
        endPos: [9.8, 1.85, 3.4],
        startLookAt: [10.0, 1.4, 0],
        endLookAt: [10.0, 1.4, 0],
        rollDeg: 3.0,
        hero: { x: 9.7, y: 1.45, z: 0.4, pose: 'point', eyeMode: 'shock', mouthMode: 'open', prop: 'cash' },
      },
      {
        id: 'pb-payoff',
        act: '06 PAYOFF',
        startTime: 14.8,
        endTime: 18.0,
        caption: 'MISSION FAILED SUCCESSFULLY',
        narration: 'He was caught immediately, but became a legend.',
        startPos: [10.4, 1.9, 3.6],
        endPos: [10.0, 2.2, 5.4],
        startLookAt: [10.0, 1.5, 0],
        endLookAt: [9.8, 1.4, 0],
        rollDeg: -2.0,
        hero: { x: 10.0, y: 1.45, z: 0.5, pose: 'panic', eyeMode: 'smug', mouthMode: 'smile', prop: 'cash' },
        secondary: {
          visible: true,
          x: 11.4,
          y: 1.45,
          z: 0.9,
          pose: 'panic',
          eyeMode: 'shock',
          mouthMode: 'open',
          torsoColor: '#1E3A8A',
          hairStyle: 'cap',
          badge: 'GUARD',
        },
      },
    ],
  },
  'space-flush': {
    id: 'space-flush',
    style: 'ricks-clips',
    title: "Why Astronauts Can't Flush in Space",
    subtitle: 'Zero-G Cabin -> Warning Screen -> Vacuum Suction Unit',
    durationSec: 18,
    shots: [
      {
        id: 'sf-hook',
        act: '01 HOOK',
        startTime: 0,
        endTime: 2.8,
        caption: 'NEVER FLUSH IN ZERO-G',
        narration: 'If you flush a normal toilet in space, disaster strikes instantly.',
        startPos: [0.0, 2.1, 5.0],
        endPos: [0.0, 1.9, 3.5],
        startLookAt: [0, 1.5, 0],
        endLookAt: [0, 1.5, 0],
        rollDeg: 3.5,
        hero: { x: -0.2, y: 1.7, z: 0.2, pose: 'float', eyeMode: 'shock', mouthMode: 'open', prop: 'none' },
      },
      {
        id: 'sf-setup',
        act: '02 SETUP',
        startTime: 2.8,
        endTime: 5.8,
        caption: 'WATER DOES NOT FALL',
        narration: 'On Earth, gravity pulls water down. Up here, nothing falls.',
        startPos: [-1.8, 2.2, 4.2],
        endPos: [-0.8, 1.9, 3.1],
        startLookAt: [0.2, 1.6, 0],
        endLookAt: [0.2, 1.6, 0],
        rollDeg: -2.5,
        hero: { x: 0.0, y: 1.75, z: 0.3, pose: 'float', eyeMode: 'normal', mouthMode: 'smile', prop: 'none' },
      },
      {
        id: 'sf-screen',
        act: '03 DIEGETIC PROOF',
        startTime: 5.8,
        endTime: 9.0,
        caption: 'GRAVITY = 0.00 G',
        narration: 'With zero gravity, water turns into floating spheres.',
        startPos: [2.2, 2.2, 3.4],
        endPos: [2.4, 2.1, 2.3],
        startLookAt: [2.4, 2.0, -1.6],
        endLookAt: [2.4, 2.0, -1.6],
        rollDeg: 0,
        hero: { x: 0.6, y: 1.6, z: 0.4, pose: 'point', eyeMode: 'smug', mouthMode: 'smirk', prop: 'none' },
      },
      {
        id: 'sf-twist',
        act: '04 TWIST',
        startTime: 9.0,
        endTime: 12.2,
        caption: 'IT FLOATS EVERYWHERE',
        narration: 'So NASA had to invent a completely different system.',
        startPos: [0.2, 1.8, 3.8],
        endPos: [-0.2, 2.0, 2.8],
        startLookAt: [0, 1.6, 0],
        endLookAt: [0, 1.6, 0],
        rollDeg: 4.0,
        hero: { x: 0.0, y: 1.65, z: 0.4, pose: 'panic', eyeMode: 'shock', mouthMode: 'open', prop: 'none' },
      },
      {
        id: 'sf-vacuum',
        act: '05 VACUUM SYSTEM',
        startTime: 12.2,
        endTime: 15.2,
        caption: 'AIR SUCTION INSTEAD',
        narration: 'High-speed vacuum air pulls everything cleanly into sealed tanks.',
        startPos: [4.2, 1.8, 4.4],
        endPos: [4.8, 1.7, 3.0],
        startLookAt: [5.0, 1.3, 0],
        endLookAt: [5.0, 1.3, 0],
        rollDeg: -2.0,
        hero: { x: 4.3, y: 1.5, z: 0.4, pose: 'point', eyeMode: 'smug', mouthMode: 'smile', prop: 'none' },
      },
      {
        id: 'sf-payoff',
        act: '06 PAYOFF',
        startTime: 15.2,
        endTime: 18.0,
        caption: 'VACUUM TOILET SAVED THEM',
        narration: 'Airflow replaces gravity when you are orbiting Earth.',
        startPos: [3.2, 2.0, 5.2],
        endPos: [2.2, 2.2, 6.2],
        startLookAt: [2.5, 1.5, 0],
        endLookAt: [2.5, 1.5, 0],
        rollDeg: 1.5,
        hero: { x: 2.5, y: 1.6, z: 0.5, pose: 'idle', eyeMode: 'smug', mouthMode: 'smirk', prop: 'none' },
      },
    ],
  },
  'kurzgesagt-blackhole': {
    id: 'kurzgesagt-blackhole',
    style: 'kurzgesagt',
    title: 'What Happens Inside a Black Hole?',
    subtitle: 'Cosmic Vector Spheres & Accretion Ring Documentary',
    durationSec: 15,
    shots: [
      {
        id: 'kz-1',
        act: '01 HOOK',
        startTime: 0,
        endTime: 3.0,
        caption: 'A STAR COLLAPSES',
        narration: 'When a giant star runs out of fuel, gravity crushes it inward.',
        startPos: [0, 1.8, 7.5],
        endPos: [0, 1.2, 5.2],
        startLookAt: [0, 0, 0],
        endLookAt: [0, 0, 0],
        hero: { x: 0, y: 0, z: 0, pose: 'idle', eyeMode: 'normal', mouthMode: 'smile' },
      },
      {
        id: 'kz-2',
        act: '02 SETUP',
        startTime: 3.0,
        endTime: 6.0,
        caption: 'TIME SLOWS DOWN',
        narration: 'Near the event horizon, time ticks slower than anywhere else.',
        startPos: [-4.2, 2.4, 5.5],
        endPos: [-2.4, 1.5, 4.2],
        startLookAt: [0, 0, 0],
        endLookAt: [0, 0, 0],
        rollDeg: -2,
        hero: { x: 0, y: 0, z: 0, pose: 'idle', eyeMode: 'normal', mouthMode: 'smile' },
      },
      {
        id: 'kz-3',
        act: '03 TWIST',
        startTime: 6.0,
        endTime: 9.5,
        caption: 'LIGHT CANNOT ESCAPE',
        narration: 'Not even a photon moving at light speed can climb back out.',
        startPos: [3.6, -0.8, 4.8],
        endPos: [1.8, 0.4, 3.2],
        startLookAt: [0, 0, 0],
        endLookAt: [0, 0, 0],
        rollDeg: 2.5,
        hero: { x: 0, y: 0, z: 0, pose: 'idle', eyeMode: 'normal', mouthMode: 'smile' },
      },
      {
        id: 'kz-4',
        act: '04 PROOF',
        startTime: 9.5,
        endTime: 12.5,
        caption: 'SPAGHETTIFICATION',
        narration: 'Tidal forces stretch matter into a single glowing stream.',
        startPos: [0, 4.2, 4.5],
        endPos: [0, 2.2, 3.8],
        startLookAt: [0, 0, 0],
        endLookAt: [0, 0, 0],
        hero: { x: 0, y: 0, z: 0, pose: 'idle', eyeMode: 'normal', mouthMode: 'smile' },
      },
      {
        id: 'kz-5',
        act: '05 PAYOFF',
        startTime: 12.5,
        endTime: 15.0,
        caption: 'THE SINGULARITY',
        narration: 'At the center lies a point of infinite density.',
        startPos: [0, 1.2, 4.5],
        endPos: [0, 1.8, 7.2],
        startLookAt: [0, 0, 0],
        endLookAt: [0, 0, 0],
        hero: { x: 0, y: 0, z: 0, pose: 'idle', eyeMode: 'normal', mouthMode: 'smile' },
      },
    ],
  },
  'geo-flight-path': {
    id: 'geo-flight-path',
    style: 'geo-globe',
    title: "Why Planes Don't Fly Straight Lines",
    subtitle: '3D Globe Arcs & Great-Circle Route',
    durationSec: 15,
    shots: [
      {
        id: 'gg-1',
        act: '01 HOOK',
        startTime: 0,
        endTime: 3.0,
        caption: 'LOOK AT THIS ROUTE',
        narration: 'Why do flights curve north toward the Arctic instead of flying straight?',
        startPos: [0, 1.8, 6.2],
        endPos: [0.5, 1.4, 4.6],
        startLookAt: [0, 0, 0],
        endLookAt: [0, 0, 0],
        hero: { x: 0, y: 0, z: 0, pose: 'idle', eyeMode: 'normal', mouthMode: 'smile' },
      },
      {
        id: 'gg-2',
        act: '02 SETUP',
        startTime: 3.0,
        endTime: 6.5,
        caption: 'FLAT MAPS LIE',
        narration: 'A flat map stretches the poles, making curved paths look longer.',
        startPos: [-3.5, 2.2, 4.5],
        endPos: [-1.8, 2.6, 4.0],
        startLookAt: [0, 0.3, 0],
        endLookAt: [0, 0.3, 0],
        hero: { x: 0, y: 0, z: 0, pose: 'idle', eyeMode: 'normal', mouthMode: 'smile' },
      },
      {
        id: 'gg-3',
        act: '03 TWIST',
        startTime: 6.5,
        endTime: 10.5,
        caption: 'EARTH IS A SPHERE',
        narration: 'On a 3D globe, that high-latitude arc is actually the shortest distance.',
        startPos: [2.5, 2.8, 4.2],
        endPos: [0.8, 3.2, 3.6],
        startLookAt: [0, 0.4, 0],
        endLookAt: [0, 0.4, 0],
        rollDeg: -2,
        hero: { x: 0, y: 0, z: 0, pose: 'idle', eyeMode: 'normal', mouthMode: 'smile' },
      },
      {
        id: 'gg-4',
        act: '04 PAYOFF',
        startTime: 10.5,
        endTime: 15.0,
        caption: 'GREAT CIRCLE ROUTE',
        narration: 'Saving thousands of gallons of fuel on every single flight.',
        startPos: [0.8, 2.2, 4.0],
        endPos: [0, 1.4, 6.0],
        startLookAt: [0, 0, 0],
        endLookAt: [0, 0, 0],
        hero: { x: 0, y: 0, z: 0, pose: 'idle', eyeMode: 'normal', mouthMode: 'smile' },
      },
    ],
  },
  'zack-heart-valve': {
    id: 'zack-heart-valve',
    style: 'zack-d-films',
    title: 'How a Mechanical Valve Saves Lives',
    subtitle: 'X-Ray Cutaway & Pulsing Core Explainer',
    durationSec: 15,
    shots: [
      {
        id: 'zd-1',
        act: '01 HOOK',
        startTime: 0,
        endTime: 3.2,
        caption: 'INSIDE THE CHAMBER',
        narration: 'Every heartbeat pushes pressure against a razor-thin valve.',
        startPos: [0, 1.5, 5.4],
        endPos: [0, 1.0, 3.8],
        startLookAt: [0, 0.5, 0],
        endLookAt: [0, 0.5, 0],
        hero: { x: 0, y: 0, z: 0, pose: 'idle', eyeMode: 'normal', mouthMode: 'smile' },
      },
      {
        id: 'zd-2',
        act: '02 CUTAWAY',
        startTime: 3.2,
        endTime: 7.5,
        caption: 'X-RAY CROSS-SECTION',
        narration: 'When it fails, blood leaks backward instead of moving forward.',
        startPos: [3.0, 1.6, 4.2],
        endPos: [1.8, 0.9, 3.0],
        startLookAt: [0, 0.4, 0],
        endLookAt: [0, 0.4, 0],
        rollDeg: 2.5,
        hero: { x: 0, y: 0, z: 0, pose: 'idle', eyeMode: 'normal', mouthMode: 'smile' },
      },
      {
        id: 'zd-3',
        act: '03 MECHANISM',
        startTime: 7.5,
        endTime: 11.5,
        caption: 'ONE-WAY TITANIUM GATE',
        narration: 'A carbon-titanium ring snaps shut between beats with zero backflow.',
        startPos: [-2.6, 1.4, 3.4],
        endPos: [-1.4, 1.0, 2.8],
        startLookAt: [0, 0.4, 0],
        endLookAt: [0, 0.4, 0],
        hero: { x: 0, y: 0, z: 0, pose: 'idle', eyeMode: 'normal', mouthMode: 'smile' },
      },
      {
        id: 'zd-4',
        act: '04 PAYOFF',
        startTime: 11.5,
        endTime: 15.0,
        caption: 'BUILT FOR 40M BEATS/YR',
        narration: 'Engineering that keeps ticking forty million times a year.',
        startPos: [0, 1.0, 3.2],
        endPos: [0, 1.4, 5.2],
        startLookAt: [0, 0.4, 0],
        endLookAt: [0, 0.4, 0],
        hero: { x: 0, y: 0, z: 0, pose: 'idle', eyeMode: 'normal', mouthMode: 'smile' },
      },
    ],
  },
  'primal-apollo': {
    id: 'primal-apollo',
    style: 'primal-space',
    title: 'How Apollo Landed With 4KB of RAM',
    subtitle: 'Aerospace Blueprint & Lunar Module',
    durationSec: 15,
    shots: [
      {
        id: 'ps-1',
        act: '01 HOOK',
        startTime: 0,
        endTime: 3.5,
        caption: '4 KILOBYTES OF MEMORY',
        narration: 'Your phone charger has more computing power than the Apollo guidance computer.',
        startPos: [-2.2, 2.2, 5.8],
        endPos: [-0.8, 1.7, 4.2],
        startLookAt: [0, 1.1, 0],
        endLookAt: [0, 1.1, 0],
        hero: { x: 0, y: 0, z: 0, pose: 'idle', eyeMode: 'normal', mouthMode: 'smile' },
      },
      {
        id: 'ps-2',
        act: '02 BLUEPRINT',
        startTime: 3.5,
        endTime: 7.5,
        caption: 'ROPE CORE MEMORY',
        narration: 'Engineers literally wove copper wires by hand through magnetic cores.',
        startPos: [2.8, 1.8, 4.6],
        endPos: [1.5, 1.4, 3.2],
        startLookAt: [0, 1.1, 0],
        endLookAt: [0, 1.1, 0],
        rollDeg: -2,
        hero: { x: 0, y: 0, z: 0, pose: 'idle', eyeMode: 'normal', mouthMode: 'smile' },
      },
      {
        id: 'ps-3',
        act: '03 ALARM 1202',
        startTime: 7.5,
        endTime: 11.5,
        caption: 'PRIORITY SCHEDULING',
        narration: 'When radar overloaded it, the OS dropped low-priority tasks instantly.',
        startPos: [0, 2.8, 4.2],
        endPos: [0, 1.8, 3.1],
        startLookAt: [0, 1.2, 0],
        endLookAt: [0, 1.2, 0],
        hero: { x: 0, y: 0, z: 0, pose: 'idle', eyeMode: 'normal', mouthMode: 'smile' },
      },
      {
        id: 'ps-4',
        act: '04 PAYOFF',
        startTime: 11.5,
        endTime: 15.0,
        caption: 'TOUCHDOWN ACHIEVED',
        narration: 'Smart software architecture beat raw hardware.',
        startPos: [0, 1.5, 3.8],
        endPos: [1.8, 2.2, 6.2],
        startLookAt: [0, 1.0, 0],
        endLookAt: [0, 1.0, 0],
        hero: { x: 0, y: 0, z: 0, pose: 'idle', eyeMode: 'normal', mouthMode: 'smile' },
      },
    ],
  },
};

/**
 * Generates a deterministic 5-act Short storyboard for any custom user topic in any of the 5 channel styles.
 */
export function buildCustomStoryPreset(
  rawTopic: string,
  style: AnimationStyleId,
  hookOverride?: string
): StoryPreset {
  const topic = rawTopic.trim() || 'How Deep Sea Submarines Survive Pressure';
  const shortLabel = topic.toUpperCase().slice(0, 26);
  const hookCaption = (hookOverride || shortLabel).toUpperCase().slice(0, 28);

  const isPrisonSet = style === 'ricks-clips';
  const shots: ShotSpec[] = [
    {
      id: 'custom-1',
      act: '01 HOOK',
      startTime: 0,
      endTime: 3.0,
      caption: hookCaption,
      narration: `${topic}. Most people get this completely wrong.`,
      startPos: [0.4, 2.2, 5.4],
      endPos: [0.0, 1.8, 3.8],
      startLookAt: [0, 1.2, 0],
      endLookAt: [0, 1.2, 0],
      rollDeg: -2.5,
      hero: { x: -0.1, y: 1.45, z: 0.2, pose: 'point', eyeMode: 'shock', mouthMode: 'open', prop: 'none' },
    },
    {
      id: 'custom-2',
      act: '02 SETUP',
      startTime: 3.0,
      endTime: 6.0,
      caption: 'HERE IS WHY',
      narration: `To understand ${topic}, look at what happens under the surface.`,
      startPos: [-2.6, 2.3, 4.4],
      endPos: [-1.3, 1.8, 3.3],
      startLookAt: [0, 1.1, 0],
      endLookAt: [0, 1.1, 0],
      rollDeg: 2.0,
      hero: { x: 0.2, y: 1.45, z: 0.2, pose: 'walk', eyeMode: 'normal', mouthMode: 'smile', prop: 'none' },
    },
    {
      id: 'custom-3',
      act: '03 TWIST',
      startTime: 6.0,
      endTime: 9.5,
      caption: 'THE HIDDEN TWIST',
      narration: `One small change flips the entire outcome of ${topic}.`,
      startPos: [2.4, 2.0, 4.2],
      endPos: [1.1, 1.7, 3.0],
      startLookAt: [0, 1.0, 0],
      endLookAt: [0, 1.0, 0],
      rollDeg: -3.0,
      hero: { x: 0.0, y: 1.45, z: 0.3, pose: 'panic', eyeMode: 'shock', mouthMode: 'open', prop: 'none' },
    },
    {
      id: 'custom-4',
      act: '04 VISUAL PROOF',
      startTime: 9.5,
      endTime: 13.0,
      caption: 'CROSS-SECTION PROOF',
      narration: `When we slice open the system, the physics become obvious.`,
      startPos: isPrisonSet ? [3.6, 0.2, 11.4] : [0.0, 3.2, 4.8],
      endPos: isPrisonSet ? [5.2, -0.3, 10.2] : [0.0, 1.6, 3.6],
      startLookAt: isPrisonSet ? [4.2, -0.4, 0] : [0, 0.6, 0],
      endLookAt: isPrisonSet ? [5.2, -0.4, 0] : [0, 0.6, 0],
      rollDeg: 0,
      hero: {
        x: isPrisonSet ? 4.5 : 0.2,
        y: isPrisonSet ? -1.65 : 1.45,
        z: 0.4,
        pose: 'point',
        eyeMode: 'smug',
        mouthMode: 'smirk',
        prop: 'none',
      },
    },
    {
      id: 'custom-5',
      act: '05 PAYOFF',
      startTime: 13.0,
      endTime: 16.0,
      caption: 'NOW YOU KNOW',
      narration: `And that is the real secret behind ${topic}.`,
      startPos: [0.5, 1.8, 3.6],
      endPos: [0.0, 2.2, 5.8],
      startLookAt: [0, 1.1, 0],
      endLookAt: [0, 1.1, 0],
      rollDeg: 1.5,
      hero: { x: 0.0, y: 1.45, z: 0.4, pose: 'idle', eyeMode: 'smug', mouthMode: 'smile', prop: 'none' },
    },
  ];

  return {
    id: `custom-${Date.now()}`,
    style,
    title: topic,
    subtitle: `AI Generated 5-Act Short (${style})`,
    durationSec: 16,
    shots,
  };
}
