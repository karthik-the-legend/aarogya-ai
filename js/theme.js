// Runs before the first picture, so the chosen colours do not flash.
(() => {
  let want = '';
  try { want = JSON.parse(localStorage.getItem('aarogya.v3'))?.theme || ''; } catch { /* first run or blocked storage */ }
  const dark = matchMedia('(prefers-color-scheme: dark)');
  window.paint = (choice) => {
    if (choice !== undefined) want = choice;
    const on = want ? want === 'dark' : dark.matches;
    document.documentElement.dataset.theme = on ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]').content = on ? '#091524' : '#f5f8fa';
  };
  window.paint(); dark.addEventListener('change', () => window.paint());
})();
