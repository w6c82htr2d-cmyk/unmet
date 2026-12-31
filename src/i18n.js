import { translations } from './translations.js';
import { iosApp } from './lib/platform.js';
import { appTranslations } from './native/appTranslations.js';

if (iosApp) ['en', 'ar'].forEach((l) => Object.assign(translations[l], appTranslations[l]));

const LANG_KEY = 'unmet_lang';
let currentLang = localStorage.getItem(LANG_KEY) || 'en';

export function getLang() {
  return currentLang;
}

export function setLang(lang) {
  currentLang = lang;
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // Applies for this visit even if it can't be remembered.
  }
  applyDocAttrs();
  globalThis.dispatchEvent?.(new Event('unmet:preference'));
}

export function applyDocAttrs() {
  document.documentElement.lang = currentLang;
  document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
}

export function t(key, vars) {
  const dict = translations[currentLang] || translations.en;
  let str = dict[key] !== undefined ? dict[key] : (translations.en[key] !== undefined ? translations.en[key] : key);
  if (vars) {
    Object.keys(vars).forEach((k) => {
      str = str.split(`{${k}}`).join(vars[k]); // every occurrence
    });
  }
  return str;
}

applyDocAttrs();
