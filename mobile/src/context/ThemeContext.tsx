import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { Appearance, useColorScheme } from 'react-native';
import { Theme, themeFor, ThemeScheme } from '../theme';
import { useApp } from './AppContext';

const ThemeContext = createContext<Theme>(themeFor('light'));

/**
 * Resolves the active theme from the saved preference ("system", "light" or "dark")
 * and the device setting. Must sit inside AppProvider because the preference lives there.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { prefs } = useApp();
  const system = useColorScheme();
  const mode = prefs.themeMode ?? 'system';

  const scheme: ThemeScheme =
    mode === 'dark' ? 'dark' : mode === 'light' ? 'light' : system === 'dark' ? 'dark' : 'light';

  // Make native pieces (switches, keyboards, dialogs, status bar) follow the in-app choice.
  useEffect(() => {
    try {
      Appearance.setColorScheme?.(mode === 'system' ? 'unspecified' : mode);
    } catch {
      // Not supported on every platform (for example some web builds); the tokens still switch.
    }
  }, [mode]);

  const theme = useMemo(() => themeFor(scheme), [scheme]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}
