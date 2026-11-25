'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { onAuthStateChanged } from '@firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase';

export const appLanguages = [
  { code: 'en', name: 'English', native: 'English' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी' },
  { code: 'mr', name: 'Marathi', native: 'मराठी' },
  { code: 'bn', name: 'Bengali', native: 'বাংলা' },
  { code: 'te', name: 'Telugu', native: 'తెలుగు' },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்' },
  { code: 'gu', name: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'ml', name: 'Malayalam', native: 'മലയാളം' },
  { code: 'pa', name: 'Punjabi', native: 'ਪੰਜਾਬੀ' },
  { code: 'ur', name: 'Urdu', native: 'اردو' },
  { code: 'or', name: 'Odia', native: 'ଓଡ଼ିଆ' },
  { code: 'as', name: 'Assamese', native: 'অসমীয়া' },
  { code: 'kok', name: 'Konkani', native: 'कोंकणी' },
  { code: 'ne', name: 'Nepali', native: 'नेपाली' },
  { code: 'mni', name: 'Manipuri (Meitei)', native: 'মৈতৈলোন্' },
] as const;
export type PatientLanguage = typeof appLanguages[number]['code'];

export const indianStates = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand',
  'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan',
  'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
] as const;

const stateLanguage: Record<string, PatientLanguage> = {
  'Andhra Pradesh': 'te', 'Arunachal Pradesh': 'as', Assam: 'as', Bihar: 'hi', Chhattisgarh: 'hi', Goa: 'kok', Gujarat: 'gu', Haryana: 'pa',
  'Himachal Pradesh': 'hi', Jharkhand: 'hi', Karnataka: 'kn', Kerala: 'ml', 'Madhya Pradesh': 'hi', Maharashtra: 'mr', Manipur: 'mni',
  Meghalaya: 'bn', Mizoram: 'bn', Nagaland: 'as', Odisha: 'or', Punjab: 'pa', Rajasthan: 'hi', Sikkim: 'ne', 'Tamil Nadu': 'ta', Telangana: 'te',
  Tripura: 'bn', 'Uttar Pradesh': 'hi', Uttarakhand: 'hi', 'West Bengal': 'bn', 'Andaman and Nicobar Islands': 'bn', Chandigarh: 'pa',
  'Dadra and Nagar Haveli and Daman and Diu': 'gu', Delhi: 'hi', 'Jammu and Kashmir': 'ur', Ladakh: 'ur', Lakshadweep: 'ml', Puducherry: 'ta',
};

export function regionalLanguageFor(state: string) {
  const regional = stateLanguage[state] || 'mr';
  return regional === 'hi' ? 'mr' : regional;
}

const translations: Partial<Record<PatientLanguage, Record<string, string>>> = {
  hi: { Home: 'होम', Vault: 'स्वास्थ्य रिकॉर्ड', Share: 'साझा करें', Privacy: 'गोपनीयता', 'Your health, organized around you': 'आपका स्वास्थ्य, आपकी सुविधा के अनुसार', 'Your records and care, in one place.': 'आपके रिकॉर्ड और देखभाल, एक ही जगह।', 'Health ID status': 'हेल्थ आईडी की स्थिति', 'Private vault': 'निजी रिकॉर्ड', 'Add a record': 'रिकॉर्ड जोड़ें', 'Share access': 'पहुंच साझा करें', 'Saved AI summary': 'सहेजा गया AI सारांश', 'Recent records': 'हाल के रिकॉर्ड', 'View all': 'सभी देखें', 'Load ABDM Records': 'ABDM रिकॉर्ड लोड करें', 'Syncing ABDM records…': 'ABDM रिकॉर्ड सिंक हो रहे हैं…', 'Not connected': 'कनेक्ट नहीं है', 'Reported by you': 'आपके द्वारा बताया गया', 'Linked · demo': 'लिंक किया गया · डेमो', 'Your profile and records stay in your Zymore account.': 'आपकी प्रोफ़ाइल और रिकॉर्ड आपके Zymore खाते में रहते हैं।', 'No records yet. Upload your first health record in Vault.': 'अभी कोई रिकॉर्ड नहीं है। अपना पहला स्वास्थ्य रिकॉर्ड जोड़ें।', 'Choose your state or union territory': 'अपना राज्य या केंद्र शासित प्रदेश चुनें', 'Preferred language': 'पसंदीदा भाषा' },
  mr: { Home: 'मुख्यपृष्ठ', Vault: 'आरोग्य नोंदी', Share: 'शेअर करा', Privacy: 'गोपनीयता', 'Your health, organized around you': 'तुमचे आरोग्य, तुमच्या सोयीनुसार', 'Your records and care, in one place.': 'तुमच्या आरोग्याच्या नोंदी आणि काळजी, एकाच ठिकाणी.', 'Health ID status': 'हेल्थ आयडी स्थिती', 'Private vault': 'खाजगी नोंदी', 'Add a record': 'नोंद जोडा', 'Share access': 'प्रवेश शेअर करा', 'Saved AI summary': 'जतन केलेला AI सारांश', 'Recent records': 'अलीकडील नोंदी', 'View all': 'सर्व पहा', 'Load ABDM Records': 'ABDM नोंदी लोड करा', 'Syncing ABDM records…': 'ABDM नोंदी सिंक होत आहेत…', 'Not connected': 'जोडलेले नाही', 'Reported by you': 'तुम्ही दिलेली माहिती', 'Linked · demo': 'जोडलेले · डेमो', 'Your profile and records stay in your Zymore account.': 'तुमची प्रोफाइल आणि नोंदी तुमच्या Zymore खात्यात राहतात.', 'No records yet. Upload your first health record in Vault.': 'अजून नोंदी नाहीत. तुमची पहिली आरोग्य नोंद जोडा.', 'Choose your state or union territory': 'तुमचे राज्य किंवा केंद्रशासित प्रदेश निवडा', 'Preferred language': 'पसंतीची भाषा' },
  ta: { Home: 'முகப்பு', Vault: 'மருத்துவப் பதிவுகள்', Share: 'பகிர்வு', Privacy: 'தனியுரிமை', 'Your health, organized around you': 'உங்கள் வசதிக்கேற்ப உங்கள் ஆரோக்கியம்', 'Your records and care, in one place.': 'உங்கள் பதிவுகளும் பராமரிப்பும் ஒரே இடத்தில்.', 'Health ID status': 'சுகாதார ID நிலை', 'Private vault': 'தனிப்பட்ட பதிவுகள்', 'Add a record': 'பதிவைச் சேர்க்கவும்', 'Share access': 'அணுகலைப் பகிரவும்', 'Saved AI summary': 'சேமித்த AI சுருக்கம்', 'Recent records': 'சமீபத்திய பதிவுகள்', 'View all': 'அனைத்தையும் காண்க', 'Load ABDM Records': 'ABDM பதிவுகளை ஏற்றவும்', 'Not connected': 'இணைக்கப்படவில்லை', 'Preferred language': 'விருப்ப மொழி' },
  te: { Home: 'హోమ్', Vault: 'ఆరోగ్య రికార్డులు', Share: 'షేర్', Privacy: 'గోప్యత', 'Your health, organized around you': 'మీ సౌలభ్యం కోసం మీ ఆరోగ్యం', 'Your records and care, in one place.': 'మీ రికార్డులు, సంరక్షణ ఒకే చోట.', 'Health ID status': 'హెల్త్ ID స్థితి', 'Private vault': 'వ్యక్తిగత రికార్డులు', 'Add a record': 'రికార్డును జోడించండి', 'Share access': 'యాక్సెస్‌ను షేర్ చేయండి', 'Saved AI summary': 'సేవ్ చేసిన AI సారాంశం', 'Recent records': 'ఇటీవలి రికార్డులు', 'View all': 'అన్నీ చూడండి', 'Load ABDM Records': 'ABDM రికార్డులను లోడ్ చేయండి', 'Not connected': 'కనెక్ట్ కాలేదు', 'Preferred language': 'ప్రాధాన్య భాష' },
  bn: { Home: 'হোম', Vault: 'স্বাস্থ্য নথি', Share: 'শেয়ার', Privacy: 'গোপনীয়তা', 'Your health, organized around you': 'আপনার সুবিধামতো সাজানো স্বাস্থ্য', 'Your records and care, in one place.': 'আপনার নথি ও পরিচর্যা, এক জায়গায়।', 'Health ID status': 'হেলথ আইডির অবস্থা', 'Private vault': 'ব্যক্তিগত নথি', 'Add a record': 'নথি যোগ করুন', 'Share access': 'অ্যাক্সেস শেয়ার করুন', 'Saved AI summary': 'সংরক্ষিত AI সারাংশ', 'Recent records': 'সাম্প্রতিক নথি', 'View all': 'সব দেখুন', 'Load ABDM Records': 'ABDM নথি লোড করুন', 'Not connected': 'সংযুক্ত নয়', 'Preferred language': 'পছন্দের ভাষা' },
  gu: { Home: 'હોમ', Vault: 'આરોગ્ય રેકોર્ડ', Share: 'શેર કરો', Privacy: 'ગોપનીયતા', 'Your health, organized around you': 'તમારી સુવિધા મુજબ ગોઠવાયેલું આરોગ્ય', 'Your records and care, in one place.': 'તમારા રેકોર્ડ અને સંભાળ, એક જ જગ્યાએ.', 'Health ID status': 'હેલ્થ ID સ્થિતિ', 'Private vault': 'ખાનગી રેકોર્ડ', 'Add a record': 'રેકોર્ડ ઉમેરો', 'Share access': 'ઍક્સેસ શેર કરો', 'Saved AI summary': 'સાચવેલો AI સારાંશ', 'Recent records': 'તાજેતરના રેકોર્ડ', 'View all': 'બધા જુઓ', 'Load ABDM Records': 'ABDM રેકોર્ડ લોડ કરો', 'Not connected': 'જોડાયેલ નથી', 'Preferred language': 'પસંદગીની ભાષા' },
  kn: { Home: 'ಮುಖಪುಟ', Vault: 'ಆರೋಗ್ಯ ದಾಖಲೆಗಳು', Share: 'ಹಂಚಿಕೊಳ್ಳಿ', Privacy: 'ಗೌಪ್ಯತೆ', 'Your health, organized around you': 'ನಿಮ್ಮ ಅನುಕೂಲಕ್ಕೆ ತಕ್ಕಂತೆ ಆರೋಗ್ಯ', 'Your records and care, in one place.': 'ನಿಮ್ಮ ದಾಖಲೆಗಳು ಮತ್ತು ಆರೈಕೆ ಒಂದೇ ಸ್ಥಳದಲ್ಲಿ.', 'Health ID status': 'ಹೆಲ್ತ್ ID ಸ್ಥಿತಿ', 'Private vault': 'ಖಾಸಗಿ ದಾಖಲೆಗಳು', 'Add a record': 'ದಾಖಲೆ ಸೇರಿಸಿ', 'Share access': 'ಪ್ರವೇಶ ಹಂಚಿಕೊಳ್ಳಿ', 'Saved AI summary': 'ಉಳಿಸಿದ AI ಸಾರಾಂಶ', 'Recent records': 'ಇತ್ತೀಚಿನ ದಾಖಲೆಗಳು', 'View all': 'ಎಲ್ಲವನ್ನೂ ನೋಡಿ', 'Load ABDM Records': 'ABDM ದಾಖಲೆಗಳನ್ನು ಲೋಡ್ ಮಾಡಿ', 'Not connected': 'ಸಂಪರ್ಕಗೊಂಡಿಲ್ಲ', 'Preferred language': 'ಆದ್ಯತೆಯ ಭಾಷೆ' },
  ml: { Home: 'ഹോം', Vault: 'ആരോഗ്യ രേഖകൾ', Share: 'പങ്കിടുക', Privacy: 'സ്വകാര്യത', 'Your health, organized around you': 'നിങ്ങളുടെ സൗകര്യത്തിനനുസരിച്ചുള്ള ആരോഗ്യം', 'Your records and care, in one place.': 'നിങ്ങളുടെ രേഖകളും പരിചരണവും ഒരിടത്ത്.', 'Health ID status': 'ഹെൽത്ത് ID നില', 'Private vault': 'സ്വകാര്യ രേഖകൾ', 'Add a record': 'രേഖ ചേർക്കുക', 'Share access': 'ആക്‌സസ് പങ്കിടുക', 'Saved AI summary': 'സംരക്ഷിച്ച AI സംഗ്രഹം', 'Recent records': 'സമീപകാല രേഖകൾ', 'View all': 'എല്ലാം കാണുക', 'Load ABDM Records': 'ABDM രേഖകൾ ലോഡ് ചെയ്യുക', 'Not connected': 'ബന്ധിപ്പിച്ചിട്ടില്ല', 'Preferred language': 'തിരഞ്ഞെടുത്ത ഭാഷ' },
  pa: { Home: 'ਮੁੱਖ ਪੰਨਾ', Vault: 'ਸਿਹਤ ਰਿਕਾਰਡ', Share: 'ਸਾਂਝਾ ਕਰੋ', Privacy: 'ਪਰਦੇਦਾਰੀ', 'Your health, organized around you': 'ਤੁਹਾਡੀ ਸਹੂਲਤ ਅਨੁਸਾਰ ਤੁਹਾਡੀ ਸਿਹਤ', 'Your records and care, in one place.': 'ਤੁਹਾਡੇ ਰਿਕਾਰਡ ਅਤੇ ਦੇਖਭਾਲ, ਇੱਕ ਥਾਂ ਤੇ।', 'Health ID status': 'ਹੈਲਥ ID ਸਥਿਤੀ', 'Private vault': 'ਨਿੱਜੀ ਰਿਕਾਰਡ', 'Add a record': 'ਰਿਕਾਰਡ ਜੋੜੋ', 'Share access': 'ਪਹੁੰਚ ਸਾਂਝੀ ਕਰੋ', 'Saved AI summary': 'ਸੰਭਾਲਿਆ AI ਸਾਰ', 'Recent records': 'ਹਾਲੀਆ ਰਿਕਾਰਡ', 'View all': 'ਸਭ ਵੇਖੋ', 'Load ABDM Records': 'ABDM ਰਿਕਾਰਡ ਲੋਡ ਕਰੋ', 'Not connected': 'ਕਨੈਕਟ ਨਹੀਂ', 'Preferred language': 'ਪਸੰਦੀਦਾ ਭਾਸ਼ਾ' },
  ur: { Home: 'صفحہ اول', Vault: 'صحت کے ریکارڈ', Share: 'شیئر کریں', Privacy: 'رازداری', 'Your health, organized around you': 'آپ کی سہولت کے مطابق آپ کی صحت', 'Your records and care, in one place.': 'آپ کے ریکارڈ اور نگہداشت، ایک جگہ۔', 'Health ID status': 'ہیلتھ ID کی حالت', 'Private vault': 'نجی ریکارڈ', 'Add a record': 'ریکارڈ شامل کریں', 'Share access': 'رسائی شیئر کریں', 'Saved AI summary': 'محفوظ AI خلاصہ', 'Recent records': 'حالیہ ریکارڈ', 'View all': 'سب دیکھیں', 'Load ABDM Records': 'ABDM ریکارڈ لوڈ کریں', 'Not connected': 'منسلک نہیں', 'Preferred language': 'پسندیدہ زبان' },
};

export function t(language: string, text: string) { return translations[language as PatientLanguage]?.[text] || text; }

type LanguageContextValue = { language: PatientLanguage; state: string; regional: PatientLanguage; setLanguage: (language: PatientLanguage) => Promise<void>; setState: (state: string) => void };
const LanguageContext = createContext<LanguageContextValue>({ language: 'en', state: '', regional: 'mr', setLanguage: async () => {}, setState: () => {} });

export function PatientLanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageValue] = useState<PatientLanguage>('en');
  const [state, setStateValue] = useState('');

  useEffect(() => {
    const stored = localStorage.getItem('zymore.patient.language');
    const storedState = localStorage.getItem('zymore.patient.state');
    if (appLanguages.some(item => item.code === stored)) setLanguageValue(stored as PatientLanguage);
    if (storedState) setStateValue(storedState);
    const unsubscribe = onAuthStateChanged(getFirebaseAuth(), async user => {
      if (!user) return;
      try {
        const token = await user.getIdToken();
        const response = await fetch('/api/profile', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
        if (!response.ok) return;
        const profile = await response.json();
        if (typeof profile.state === 'string') { setStateValue(profile.state); localStorage.setItem('zymore.patient.state', profile.state); }
        const loginChoice = localStorage.getItem('zymore.patient.loginLanguage');
        const preferred = appLanguages.some(item => item.code === loginChoice) ? loginChoice : profile.preferredLanguage;
        if (appLanguages.some(item => item.code === preferred)) {
          setLanguageValue(preferred as PatientLanguage);
          localStorage.setItem('zymore.patient.language', preferred as string);
          if (preferred === loginChoice) {
            await fetch('/api/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ preferredLanguage: preferred }) });
            localStorage.removeItem('zymore.patient.loginLanguage');
          }
        }
      } catch { /* Keep the locally saved language if the profile is temporarily unavailable. */ }
    });
    return unsubscribe;
  }, []);

  useEffect(() => { document.documentElement.lang = language; }, [language]);
  const setState = useCallback((next: string) => {
    setStateValue(next);
    if (next) localStorage.setItem('zymore.patient.state', next);
  }, []);
  const setLanguage = useCallback(async (next: PatientLanguage) => {
    try {
      const user = getFirebaseAuth().currentUser;
      if (user) {
        const token = await user.getIdToken();
        await fetch('/api/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ preferredLanguage: next }) });
      } else localStorage.setItem('zymore.patient.loginLanguage', next);
    } catch { /* Keep the local language available if the profile save is unavailable. */ }
    setLanguageValue(next);
    localStorage.setItem('zymore.patient.language', next);
  }, []);
  const value = useMemo(() => ({ language, state, regional: regionalLanguageFor(state), setLanguage, setState }), [language, state, setLanguage, setState]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function usePatientLanguage() { return useContext(LanguageContext); }
