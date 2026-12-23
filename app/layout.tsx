import type { Metadata, Viewport } from 'next';
import './globals.css';
import { ThemeProvider } from '@/components/ThemeProvider';
import { AuthProvider } from '@/components/Auth/AuthProvider';
import { LoginGate } from '@/components/Auth/LoginGate';
import { Sidebar } from '@/components/Sidebar';
import { MobileBottomNav } from '@/components/MobileBottomNav';
import { NextClassTopBar } from '@/components/Dashboard/NextClassTopBar';
import { PwaProvider } from '@/components/PWA/PwaProvider';
import { PomodoroProvider } from '@/components/Pomodoro/PomodoroProvider';
import { WelcomeTourModal } from '@/components/Onboarding/WelcomeTourModal';
import { UniKLNewsPopup } from '@/components/News/UniKLNewsPopup';
import { AiStudyHelperFab } from '@/components/AI/AiStudyHelperFab';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0e1d38',
};

export const metadata: Metadata = {
  metadataBase: new URL('https://unikl-hub.vercel.app'),
  title: 'UniKL Student Dashboard — Academic & Timetable Hub',
  description: 'Personal university student dashboard for timetable, GPA/CGPA results, and achievements.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'UniKL Hub',
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon-192.png', type: 'image/png', sizes: '192x192' },
      { url: '/icon-512.png', type: 'image/png', sizes: '512x512' },
      { url: '/icon.png', type: 'image/png', sizes: '512x512' },
    ],
    apple: [
      { url: '/apple-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  openGraph: {
    title: 'UniKL Student Dashboard — Academic & Timetable Hub',
    description: 'Personal university student dashboard for timetable, GPA/CGPA results, and achievements.',
    url: 'https://unikl-hub.vercel.app',
    siteName: 'UniKL Student Dashboard',
    images: [
      {
        url: '/og-image-v3.jpg',
        secureUrl: 'https://unikl-hub.vercel.app/og-image-v3.jpg',
        type: 'image/jpeg',
        width: 1200,
        height: 630,
        alt: 'UniKL Student Dashboard — Academic & Timetable Hub',
      },
    ],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'UniKL Student Dashboard — Academic & Timetable Hub',
    description: 'Personal university student dashboard for timetable, GPA/CGPA results, and achievements.',
    images: ['/og-image-v3.jpg'],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Anti-flash inline script */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var saved = localStorage.getItem('unikl_dashboard_theme');
                  var theme = saved || 'unikl-navy';
                  document.documentElement.className = theme === 'unikl-cream' ? theme : theme + ' dark';
                } catch(e) {}
              })();
            `,
          }}
        />
      </head>
      <body className="antialiased min-h-screen bg-bg text-fg selection:bg-accent selection:text-accent-fg">
        <ThemeProvider>
          <AuthProvider>
            <PwaProvider>
              <LoginGate>
                <PomodoroProvider>
                  <div className="flex min-h-screen w-full overflow-x-clip">
                    <Sidebar />
                    <main className="flex-1 min-w-0 w-full lg:pl-72 mobile-safe-main lg:pt-0 min-h-screen flex flex-col">
                      <NextClassTopBar variant="desktop" />
                      <div className="flex-1 max-w-7xl w-full min-w-0 mx-auto p-3.5 sm:p-6 lg:p-8">
                        {children}
                      </div>
                      <footer className="pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] px-4 sm:px-8 border-t border-border text-center text-xs text-muted">
                        <p>
                          Universiti Kuala Lumpur Student Dashboard • Supabase Cloud & Local Storage Powered
                        </p>
                      </footer>
                    </main>
                  </div>
                  <MobileBottomNav />
                  <WelcomeTourModal />
                  <UniKLNewsPopup />
                  <AiStudyHelperFab />
                </PomodoroProvider>
              </LoginGate>
            </PwaProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
