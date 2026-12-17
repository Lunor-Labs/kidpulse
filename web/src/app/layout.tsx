import type { Metadata } from 'next';
import localFont from 'next/font/local';
import Script from 'next/script';
import { Toaster } from 'sonner';
import { AnnouncementBar } from '@/components/features/layout/AnnouncementBar';
import { SiteHeader } from '@/components/features/layout/SiteHeader';
import { SiteFooter } from '@/components/features/layout/SiteFooter';
import { WhatsAppButton } from '@/components/features/layout/WhatsAppButton';
import { AuthProvider } from '@/components/providers/AuthProvider';
import './globals.css';

const baloo = localFont({
  src: './fonts/baloo-2-latin-wght-normal.woff2',
  weight: '400 800',
  variable: '--font-baloo',
  display: 'swap',
});
const fredoka = localFont({
  src: './fonts/fredoka-latin-wght-normal.woff2',
  weight: '300 700',
  variable: '--font-fredoka',
  display: 'swap',
});
const chewy = localFont({
  src: './fonts/chewy-latin-400-normal.woff2',
  weight: '400',
  variable: '--font-chewy',
  display: 'swap',
});
const roboto = localFont({
  src: './fonts/roboto-latin-wght-normal.woff2',
  weight: '100 900',
  variable: '--font-roboto',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? 'http://localhost:3000'),
  title: { default: 'KidPulse — Craft Kits for Kids', template: '%s | KidPulse' },
  description:
    'DIY character painting kits and STEM kits that turn screen time into hands-on play. Island-wide delivery in Sri Lanka.',
  openGraph: {
    title: 'KidPulse — Craft Kits for Kids',
    description: 'Craft kits that turn screen time into hands-on play.',
    images: ['/images/hero-graphic.png'],
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${baloo.variable} ${fredoka.variable} ${chewy.variable} ${roboto.variable}`}>
      <body className="flex min-h-screen flex-col font-sans antialiased">
        <AuthProvider>
          <AnnouncementBar />
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <SiteFooter />
          <WhatsAppButton />
          <Toaster position="bottom-center" richColors />
        </AuthProvider>

        {/* Meta Pixel */}
        <Script id="meta-pixel" strategy="afterInteractive">
          {`
            !function(f,b,e,v,n,t,s)
            {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s)}(window,document,'script',
            'https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', '2410610373041770');
            fbq('track', 'PageView');
          `}
        </Script>
        <noscript>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            height="1"
            width="1"
            style={{ display: 'none' }}
            src="https://www.facebook.com/tr?id=2410610373041770&ev=PageView&noscript=1"
            alt=""
          />
        </noscript>
        {/* End Meta Pixel */}

        {/* Google Tag Manager */}
        <Script
          id="gtm-loader"
          src="https://www.googletagmanager.com/gtm.js?id=GTM-NKK6HJK3"
          strategy="afterInteractive"
        />
        <Script id="gtm-init" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
          `}
        </Script>
        {/* End Google Tag Manager */}
      </body>
    </html>
  );
}