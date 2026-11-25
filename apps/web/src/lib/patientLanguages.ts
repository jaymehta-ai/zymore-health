export const patientLanguages = [
  { code: 'en', name: 'English' }, { code: 'hi', name: 'Hindi' }, { code: 'mr', name: 'Marathi' }, { code: 'gu', name: 'Gujarati' },
  { code: 'ta', name: 'Tamil' }, { code: 'te', name: 'Telugu' }, { code: 'bn', name: 'Bengali' }, { code: 'kn', name: 'Kannada' },
  { code: 'ml', name: 'Malayalam' }, { code: 'pa', name: 'Punjabi' }, { code: 'ur', name: 'Urdu' }, { code: 'as', name: 'Assamese' },
  { code: 'or', name: 'Odia' }, { code: 'kok', name: 'Konkani' }, { code: 'ne', name: 'Nepali' }, { code: 'sa', name: 'Sanskrit' },
  { code: 'es', name: 'Spanish' }, { code: 'fr', name: 'French' }, { code: 'ar', name: 'Arabic' }, { code: 'pt', name: 'Portuguese' },
  { code: 'zh-CN', name: 'Chinese (Simplified)' }, { code: 'ja', name: 'Japanese' }, { code: 'de', name: 'German' }, { code: 'ru', name: 'Russian' },
] as const;

export function languageName(code: string) {
  return patientLanguages.find(language => language.code === code)?.name || 'English';
}
