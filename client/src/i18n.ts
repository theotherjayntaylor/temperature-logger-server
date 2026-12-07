import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'

// English is the only language shipped today. To add another, drop its JSON
// file next to en.json (same key structure) and list it in `resources` below
// - every page already reads its strings through useTranslation(), so no
// other code changes are needed.
i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
  },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

export default i18n
