import type { BehaviorCategoryId } from '../types/danceBrain';

export interface BehaviorCategoryDef {
  id: BehaviorCategoryId;
  label: string;
  shortLabel: string;
  keywords: string;
  sourceNote: string;
  accentHex: string;
}

export const BEHAVIOR_CATEGORIES: readonly BehaviorCategoryDef[] = [
  {
    id: 'dance',
    label: 'Dance',
    shortLabel: 'Dance',
    keywords: 'dance, aerobics, dance instruction, workout, choreography',
    sourceNote: 'Rhythm, bounce, phrasing, and full-body cardio patterns.',
    accentHex: '#e09f3e',
  },
  {
    id: 'locomotion',
    label: 'Locomotion',
    shortLabel: 'Locomotion',
    keywords: 'walking, running, marching, sprint, physical training, military drill',
    sourceNote: 'Drill footage is the cleanest full-body source: solo, front-on, repetitive.',
    accentHex: '#6ec382',
  },
  {
    id: 'falls',
    label: 'Falls & stunts',
    shortLabel: 'Falls',
    keywords: 'pratfall, slapstick, stunt, falling, physical comedy',
    sourceNote: 'Vintage comedy and PD features: solo falls, recoveries, chases, tumbles.',
    accentHex: '#5e92b8',
  },
  {
    id: 'action',
    label: 'Action & violence (performance reference)',
    shortLabel: 'Action Ref',
    keywords: 'stage combat, sword fight, boxing, wrestling, martial arts demonstration, fight scene',
    sourceNote: 'Acting reference: how a body throws, takes, and sells a hit.',
    accentHex: '#d46262',
  },
  {
    id: 'weapons',
    label: 'Weapons handling',
    shortLabel: 'Weapons',
    keywords: 'marksmanship training, rifle drill, pistol instruction, military training film',
    sourceNote: 'Training films show how a body holds, raises, aims, and carries cleanly.',
    accentHex: '#c88c5e',
  },
  {
    id: 'gestures',
    label: 'Gestures',
    shortLabel: 'Gestures',
    keywords: 'sign language, conducting, preaching, public speaking, etiquette film, classroom film',
    sourceNote: 'Hands, posture, and emphasis for dialogue scenes.',
    accentHex: '#9a82c9',
  },
  {
    id: 'exercise',
    label: 'Exercise',
    shortLabel: 'Exercise',
    keywords: 'calisthenics, stretching, workout, physical fitness, drill',
    sourceNote: 'Structured conditioning, reach, and repeated full-body sets.',
    accentHex: '#d98a5f',
  },
  {
    id: 'everyday',
    label: 'Everyday',
    shortLabel: 'Everyday',
    keywords: 'daily activity, household, posture, office, chores, standing',
    sourceNote: 'Natural everyday motion, weight shifts, and task posture.',
    accentHex: '#8ba4b8',
  },
  {
    id: 'sport',
    label: 'Sport',
    shortLabel: 'Sport',
    keywords: 'boxing training, gymnastics, calisthenics, track and field, weightlifting instruction',
    sourceNote: 'Athletic power, stance, bracing, and explosive reach.',
    accentHex: '#65b3ab',
  },
] as const;

export function getBehaviorCategory(id: BehaviorCategoryId | undefined | null): BehaviorCategoryDef {
  return BEHAVIOR_CATEGORIES.find((c) => c.id === id) ?? BEHAVIOR_CATEGORIES[0];
}
