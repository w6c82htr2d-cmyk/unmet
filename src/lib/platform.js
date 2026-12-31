// True only in the iPhone app build (`vite build --mode ios`). It is a build-time constant, so the
// website bundle contains none of the app-only code behind it.
/* global __IOS_APP__ */
export const iosApp = typeof __IOS_APP__ !== 'undefined' && __IOS_APP__ === true;
