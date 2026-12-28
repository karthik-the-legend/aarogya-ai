// Runs before the page is drawn, so the chosen colours do not flash.
{
  let want = '';
  try { want = localStorage.getItem('aarogya.site.theme') || ''; } catch { /* storage blocked: follow the device */ }
  document.documentElement.dataset.theme = (want ? want === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
}
document.documentElement.classList.add('js'); // shows one tab at a time; without scripts, all of them
