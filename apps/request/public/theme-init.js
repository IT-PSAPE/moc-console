// Runs synchronously in <head> before CSS and the app bundle so a dark-OS user
// never sees a light frame. Mirrors `useSystemTheme` in @moc/ui (which keeps the
// attribute in sync afterwards); a same-origin file keeps `script-src 'self'` valid.
(function applyInitialTheme() {
  try {
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    document.documentElement.dataset.theme = prefersDark ? 'dark' : 'light'
  } catch (error) {
    document.documentElement.dataset.theme = 'light'
  }
})()
