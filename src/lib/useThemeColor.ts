import { useEffect } from 'react'

export function useThemeColor(color: string) {
  useEffect(() => {
    const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (!theme) return
    const previous = theme.content
    theme.content = color
    return () => {
      theme.content = previous
    }
  }, [color])
}
