import { createContext, useContext } from 'react'

// ─── 主题色板
export const DARK_TOKEN = {
  bgPrimary:   '#1a1a2e',
  bgCard:      '#0f3460',
  bgSurface:   '#16213e',
  border:      'rgba(255,255,255,0.1)',
  textPrimary: '#e0e0e0',
  textMuted:   '#9ca3af',
  accent:      '#4fc3f7',
}

export const LIGHT_TOKEN = {
  bgPrimary:   '#f5f5f5',
  bgCard:      '#ffffff',
  bgSurface:   '#ffffff',
  border:      'rgba(0,0,0,0.1)',
  textPrimary: '#333333',
  textMuted:   '#999999',
  accent:      '#1976d2',
}

export const ThemeContext = createContext<{ isDark: boolean; toggleTheme: () => void }>({
  isDark: true,
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  toggleTheme: () => {},
})

export function useTheme() {
  return useContext(ThemeContext)
}

export function useThemeToken() {
  const { isDark } = useTheme()
  return isDark ? DARK_TOKEN : LIGHT_TOKEN
}