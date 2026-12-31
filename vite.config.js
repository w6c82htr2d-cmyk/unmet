import { build, defineConfig, loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { readConfig } from './src/lib/supabaseConfig.js';

// Build-time guard for accounts. When Supabase settings are present, refuse to build if:
//  - the key looks like a secret (service-role / sb_secret_), so it can never be shipped, or
//  - the project isn't allowed by the Content-Security-Policy in vercel.json (sign-in would be
//    blocked in production; add exactly that origin to connect-src).
function supabaseGuard(mode) {
  return {
    name: 'unmet-supabase-guard',
    buildStart() {
      const env = loadEnv(mode, process.cwd(), 'VITE_');
      if (!env.VITE_SUPABASE_URL && !env.VITE_SUPABASE_PUBLISHABLE_KEY) return; // guest-only build
      const cfg = readConfig(env);
      if (!cfg.enabled) this.error(`Supabase settings rejected (${cfg.reason}). Use the project URL and its publishable/anon key — never a secret key.`);
      // vercel.json headers only apply to deployed builds; local test builds and the dev server skip this.
      if (mode === 'test' || mode === 'development' || mode === 'ios') return; // the app has its own policy (iosHtml)
      const csp = JSON.parse(readFileSync('vercel.json', 'utf8')).headers
        .flatMap((h) => h.headers).find((h) => h.key === 'Content-Security-Policy')?.value || '';
      const connect = (csp.match(/connect-src ([^;]*)/) || [])[1]?.split(/\s+/) || [];
      if (!connect.includes(cfg.url)) this.error(`vercel.json connect-src must include ${cfg.url} for sign-in to work.`);
    },
  };
}

// The Friends screens only have sample people until accounts and sync exist. They are built for the
// dev server, test builds and Vercel previews, never for production or a plain `vite build`.
const friendsPreview = (mode) => mode !== 'trial' && mode !== 'ios' && (mode === 'development' || mode === 'test' || process.env.VERCEL_ENV === 'preview');

// The app works offline and contacts no third party on launch: fonts are bundled (native/setup.js)
// instead of loaded from Google, and the page carries its own security policy, since vercel.json's
// headers only exist on the website.
function iosHtml() {
  return {
    name: 'unmet-ios-html',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const supabase = loadEnv('ios', process.cwd(), 'VITE_').VITE_SUPABASE_URL?.replace(/\/+$/, '') || '';
        const csp = `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self' ${supabase}; object-src 'none'; base-uri 'self'; form-action 'self'`;
        return html
          .replace(/\s*<link[^>]+fonts\.g(oogleapis|static)\.com[^>]*>/g, '')
          .replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n  <meta http-equiv="Content-Security-Policy" content="${csp}" />`);
      },
    },
  };
}

// Website builds: everything in src/native is swapped for empty exports, so none of the app's code,
// plugins or bundled fonts reach the site. The website never calls them (lib/platform.js).
function withoutNative() {
  return {
    name: 'unmet-without-native',
    enforce: 'pre',
    load(id) {
      if (!id.includes('/src/native/')) return null;
      const names = [...readFileSync(id, 'utf8').matchAll(/^export (?:async )?(?:function|const) (\w+)/gm)].map((m) => m[1]);
      return `export {};${names.map((n) => `export const ${n} = undefined;`).join('')}`;
    },
  };
}

// Vercel previews also carry the iPhone app's screens at /app/, to try them without a phone build
// ("trial" mode: the app's code with a pretend store). Never in production or a plain `vite build`.
function appTrial() {
  return {
    name: 'unmet-app-trial',
    async closeBundle() {
      if (process.env.VERCEL_ENV === 'preview') await build({ mode: 'trial' });
    },
  };
}

const isApp = (mode) => mode === 'ios' || mode === 'trial';

export default defineConfig(({ mode }) => ({
  define: {
    __FRIENDS_PREVIEW__: JSON.stringify(friendsPreview(mode)),
    __APP_TRIAL__: JSON.stringify(mode === 'trial'),
    __IOS_APP__: JSON.stringify(isApp(mode)), // `npm run build:ios`: the web part of the iPhone app
  },
  base: mode === 'trial' ? '/app/' : '/',
  build: mode === 'ios' ? { outDir: 'dist-ios' } : mode === 'trial' ? { outDir: 'dist/app', assetsInlineLimit: 0 } : {},
  resolve: mode === 'trial' ? { alias: { '@capgo/native-purchases': fileURLToPath(new URL('./src/native/trialPurchases.js', import.meta.url)) } } : {},
  server: {
    port: 5173,
  },
  plugins: [supabaseGuard(mode), ...(isApp(mode) ? [iosHtml()] : [withoutNative(), appTrial()])],
}));
