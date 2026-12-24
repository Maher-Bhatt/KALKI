// Runs synchronously before first paint under CSP `script-src 'self'` so the
// boot splash matches the user's saved theme, accent, and motion preferences cleanly.
(() => {
  try {
    const q = new URLSearchParams(location.search);
    const root = document.documentElement;
    const mode = q.get('mode') === 'light' ? 'light' : 'dark';
    root.dataset.theme = mode;
    if (q.get('lowEnd') === '1') root.dataset.lowEnd = 'true';
    const bg = q.get('bg');
    if (bg && /^#[0-9a-f]{6}$/i.test(bg)) {
      root.style.setProperty('--boot-bg', bg);
      root.style.setProperty('--color-void', bg);
    } else if (mode === 'light') {
      root.style.setProperty('--boot-bg', '#faf6f0');
      root.style.setProperty('--boot-fg', '#1c1917');
    }
    const accent = q.get('accent');
    if (accent && /^#[0-9a-f]{6}$/i.test(accent)) {
      root.style.setProperty('--boot-accent', accent);
    }
    if (q.get('win') === 'auth') root.dataset.bootCompact = '1';
  } catch {
    // defaults remain active
  }
})();
