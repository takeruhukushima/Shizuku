// MAGI
// Primitive styles shared verbatim by the Vue SPA (injected in main.ts) and the
// Worker SSR pages (concatenated in render.ts): the reset, eyebrow, and the 雫
// brand droplet. One definition, used by both — no per-surface copies.
// Page-specific chrome (sidebar, doc forms, SSR cards/search) stays in each
// surface's own stylesheet. Buttons are intentionally NOT shared: the SSR pages
// use a teal-primary scheme and the app uses an orange-primary one.
export const baseCss = `
:root{color:var(--ink);background:var(--paper);font-family:var(--font-sans)}
*{box-sizing:border-box}
body{margin:0;min-width:320px}
button,input,textarea,select{font:inherit}
:focus-visible{outline:3px solid var(--accent-soft);outline-offset:3px}
a{color:inherit}
.eyebrow{margin:0;font-size:.74rem;font-weight:800;letter-spacing:.15em;text-transform:uppercase;color:var(--accent-strong)}
.brand{display:inline-flex;align-items:center;text-decoration:none;font-family:var(--font-serif);font-size:1.2rem;font-weight:700;letter-spacing:.02em;color:inherit}
.brand span,header i{display:inline-grid;place-items:center;width:2.05rem;height:2.05rem;margin-right:.4rem;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:var(--teal);color:#fff;font-style:normal;font-size:.9rem;flex:0 0 auto}
.brand span::first-letter,header i::first-letter{transform:rotate(45deg)}
`
// /MAGI
