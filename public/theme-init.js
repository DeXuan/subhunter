// 主题初始化：尽早执行，避免首屏主题闪烁
(function () {
  try {
    var m = localStorage.getItem('subhunter_theme') || 'auto';
    var dark =
      m === 'dark' || (m === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
})();
