// Runs before the page is drawn, so the chosen colours do not flash.
try { if (localStorage.getItem('aarogya.site.theme') === 'dark') document.documentElement.dataset.theme = 'dark'; } catch { /* storage blocked: stay light */ }
document.documentElement.classList.add('js'); // shows one tab at a time; without scripts, all of them
