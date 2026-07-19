'use client';

import { useEffect, useState } from 'react';

// Bouton bascule jour / nuit. Écrit le choix dans localStorage et pose data-theme
// sur <html> (prioritaire sur la préférence système). Un script dans le layout
// applique ce choix avant le premier rendu → pas de clignotement.
export function ThemeToggle() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const saved = localStorage.getItem('theme');
    if (saved === 'dark' || saved === 'light') setTheme(saved);
    else setTheme(window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  }, []);

  function toggle() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('theme', next);
    } catch {
      /* stockage indisponible : le thème reste actif pour la session */
    }
  }

  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={toggle}
      aria-label={isDark ? 'Passer en mode jour' : 'Passer en mode nuit'}
      title={isDark ? 'Mode jour' : 'Mode nuit'}
    >
      {isDark ? '☀️' : '🌙'}
    </button>
  );
}
