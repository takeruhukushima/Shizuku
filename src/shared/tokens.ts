// MAGI
// Single source of truth for Shizuku's design tokens.
// Consumed by BOTH the Vue SPA (injected in src/app/main.ts) and the
// Worker SSR pages (concatenated into the <style> in src/ssr/render.ts).
// Keep this the only place brand colors, radii and type are defined.
export const tokenCss = `:root{
  --paper:#f5f4ec;
  --surface:#fffdf7;
  --surface-2:#f1efe3;
  --ink:#163332;
  --ink-soft:#314e4a;
  --muted:#536966;
  --teal-900:#082c2b;
  --teal-800:#103b39;
  --teal:#0f5552;
  --teal-400:#19846c;
  --accent:#d96442;
  --accent-strong:#c94f2e;
  --accent-hover:#bb4c2d;
  --accent-soft:#efa65f;
  --border:#ccd5c9;
  --danger:#c0392b;
  --danger-hover:#a12d20;
  --radius:1rem;
  --radius-lg:1.25rem;
  --radius-sm:.65rem;
  --radius-pill:999px;
  --font-serif:Georgia,serif;
  --font-sans:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
  --shadow:0 18px 55px rgba(20,52,49,.07);
}`
// /MAGI
