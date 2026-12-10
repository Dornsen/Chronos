// Mood tracker: 5 levels. The level is how closed the ensō ring is,
// so shape carries the meaning, never color alone.

export const LEVELS = [
  { level: 1, word: 'heavy', arc: 16 },
  { level: 2, word: 'low', arc: 36 },
  { level: 3, word: 'steady', arc: 56 },
  { level: 4, word: 'good', arc: 76 },
  { level: 5, word: 'bright', arc: 93 },
];

export const levelInfo = (level) => LEVELS[Math.round(level) - 1] || null;
export const levelWord = (level) => levelInfo(level)?.word || '';

export const DEFAULT_MOOD_SETTINGS = {
  enabled: true,
  showOnMonth: true,
  yearMap: true,
  checkIn: true,
  checkInTime: '21:00',
  feelings: ['calm', 'focused', 'tired', 'anxious', 'proud', 'grateful', 'social'],
};

export function moodSettings(user) {
  return { ...DEFAULT_MOOD_SETTINGS, ...(user?.settings?.mood || {}) };
}
