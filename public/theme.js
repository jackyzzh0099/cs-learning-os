(() => {
  const root = document.documentElement;
  try {
    const choice = localStorage.getItem('learning-theme');
    root.dataset.theme = ['light', 'dark'].includes(choice) ? choice : 'system';
  } catch {
    root.dataset.theme = 'system';
  }
})();
