import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'courtage-pilot',
  description: 'Supervision commerciale des réseaux d’intermédiaires d’assurance',
};

// Applique le thème choisi (localStorage) AVANT le premier rendu → pas de clignotement.
const themeInit = `(function(){try{var t=localStorage.getItem('theme');if(t==='dark'||t==='light'){document.documentElement.setAttribute('data-theme',t);}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
