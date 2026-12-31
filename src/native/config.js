// Switches for the iPhone app. See docs/ios-app.md before changing them.
export const APP_BETA = true; // shows the "test purchases" note on the Unmet+ screen; false for the App Store
// The browser trial of the app on Vercel previews (see vite.config.js).
export const APP_TRIAL = typeof __APP_TRIAL__ !== 'undefined' && __APP_TRIAL__ === true;
export const MIN_AGE = 18; // suggested, not decided yet
export const TERMS_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/'; // Apple's standard terms
export const PRIVACY_URL = ''; // TODO before outside testers: the published privacy policy. Empty = no link shown.
