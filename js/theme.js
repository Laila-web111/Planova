/* Apply saved appearance before the first paint. */
(function () {
  try {
    var theme = localStorage.getItem('planova.theme') || 'dark';
    if (theme === 'system') {
      theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    }
    document.documentElement.setAttribute('data-theme', theme === 'light' ? 'light' : 'dark');
    if (localStorage.getItem('planova.reduceMotion') === 'true') {
      document.documentElement.classList.add('reduce-motion');
    }
  } catch (error) {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
})();
