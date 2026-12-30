// Features still being built. Set at build time in vite.config.js, so an unfinished screen and its
// sample data are left out of the production build (only its unused styles remain).
/* global __FRIENDS_PREVIEW__ */
export const friendsPreview = typeof __FRIENDS_PREVIEW__ !== 'undefined' && __FRIENDS_PREVIEW__ === true;
