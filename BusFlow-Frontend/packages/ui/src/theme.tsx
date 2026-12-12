import React from 'react';
import { tokens } from './tokens';

export const ThemeContext = React.createContext(tokens);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return <ThemeContext.Provider value={tokens}>{children}</ThemeContext.Provider>;
}
