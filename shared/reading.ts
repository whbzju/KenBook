import type { PrefsPatch, ReaderPrefs, UserProfile, UserReadingState } from './types.js';

export const defaultProfile: UserProfile = {
  englishLevel: 'upper-intermediate',
  learningDomains: ['investing', 'finance', 'quantitative-trading', 'macroeconomics'],
  familiarDomains: ['software-engineering', 'ai'],
  annotationPreferences: {
    termDensity: 'comprehensive',
    vocabDensity: 'idioms-and-nuance-only',
    useFamiliarAnalogies: true,
    strictAttributionSeparation: true
  },
  masteredKeys: []
};

export const defaultState: UserReadingState = {
  prefs: {
    theme: 'paper',
    font: 'serif',
    size: 'md',
    pureMode: false,
    translationMode: 'hidden',
    layers: { term: true, vocab: true, entity: true, note: true }
  },
  starredItems: [],
  progressByBook: {},
  lastBlockByBook: {}
};

export function patchPrefs(prefs: ReaderPrefs, patch: PrefsPatch): ReaderPrefs {
  return { ...prefs, ...patch, layers: { ...prefs.layers, ...patch.layers } };
}

export function setMembership(keys: string[], key: string, selected: boolean): string[] {
  return selected ? [...new Set([...keys, key])] : keys.filter((item) => item !== key);
}
