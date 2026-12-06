import { useLayoutEffect } from 'react'

type ColorScheme = 'light' | 'dark'
const systemSchemeQuery = '(prefers-color-scheme: dark)'

export function useSystemTheme(): void {
  useLayoutEffect(() => {
    const mediaQuery = window.matchMedia(systemSchemeQuery)
    const { dataset } = document.documentElement

    function applySystemTheme(): void {
      if (!dataset.themeOverride) dataset.theme = mediaQuery.matches ? 'dark' : 'light'
    }

    applySystemTheme()
    mediaQuery.addEventListener('change', applySystemTheme)

    return function stopObservingSystemTheme() {
      mediaQuery.removeEventListener('change', applySystemTheme)
    }
  }, [])
}

export function useDocumentThemeOverride(colorScheme: ColorScheme | undefined): void {
  useLayoutEffect(() => {
    if (!colorScheme) return
    const { dataset } = document.documentElement
    dataset.themeOverride = colorScheme
    dataset.theme = colorScheme

    return () => {
      delete dataset.themeOverride
      dataset.theme = window.matchMedia(systemSchemeQuery).matches ? 'dark' : 'light'
    }
  }, [colorScheme])
}
