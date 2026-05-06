import type { Metadata } from "next";
import { cookies } from "next/headers";
import { JetBrains_Mono, Newsreader, Noto_Sans } from "next/font/google";
import { InviteTabSessionGuard } from "@/components/access/InviteTabSessionGuard";
import { PublicSiteTelemetry } from "@/components/analytics/PublicSiteTelemetry";
import { ACCESS_GATE_COOKIE, ACCESS_GATE_INVITE_COOKIE, isAccessGateCookieValid } from "@/lib/access-gate";
import { normalizeTheme, THEME_COOKIE_NAME } from "@/lib/theme";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://example.com";
const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
});
const notoSans = Noto_Sans({
  subsets: ["latin"],
  variable: "--font-noto-sans",
});
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "PP@SS",
    template: "%s · PP@SS",
  },
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/icons/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
    shortcut: ["/favicon.ico"],
  },
  description: "A curated photography portfolio featuring landscapes, portraits, street moments, and EXIF-rich photo details.",
  openGraph: {
    title: "PP@SS",
    description: "A curated photography portfolio featuring landscapes, portraits, street moments, and EXIF-rich photo details.",
    type: "website",
    url: siteUrl,
  },
  twitter: {
    card: "summary_large_image",
    title: "PP@SS",
    description: "A curated photography portfolio featuring landscapes, portraits, street moments, and EXIF-rich photo details.",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const serverTheme = normalizeTheme(cookieStore.get(THEME_COOKIE_NAME)?.value) ?? "light";
  const primaryGateCookie = cookieStore.get(ACCESS_GATE_COOKIE)?.value;
  const inviteGateCookie = cookieStore.get(ACCESS_GATE_INVITE_COOKIE)?.value;
  const hasPrimaryGateAccess = await isAccessGateCookieValid(primaryGateCookie);
  const hasInviteGateAccess = hasPrimaryGateAccess ? false : await isAccessGateCookieValid(inviteGateCookie);

  const themeInitScript = `
    (function() {
      try {
        var key = '${THEME_COOKIE_NAME}';
        var cookieMatch = document.cookie.match(new RegExp('(?:^|; )' + key + '=([^;]+)'));
        var cookieTheme = cookieMatch ? decodeURIComponent(cookieMatch[1]) : null;
        var saved = localStorage.getItem(key);
        var systemDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        var next = (cookieTheme === 'dark' || cookieTheme === 'light')
          ? cookieTheme
          : ((saved === 'dark' || saved === 'light') ? saved : (systemDark ? 'dark' : 'light'));
        var root = document.documentElement;
        root.classList.toggle('dark', next === 'dark');
        root.style.colorScheme = next;
        localStorage.setItem(key, next);
        document.cookie = key + '=' + next + '; path=/; max-age=31536000; samesite=lax';
      } catch (_) {}
    })();
  `;

  return (
    <html
      lang="en"
      className={serverTheme === "dark" ? "dark" : undefined}
      style={{ colorScheme: serverTheme }}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        {/* eslint-disable-next-line @next/next/google-font-display, @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block"
          rel="stylesheet"
        />
      </head>
      <body
        className={`${newsreader.variable} ${notoSans.variable} ${jetbrainsMono.variable} antialiased grain-overlay`}
      >
        <InviteTabSessionGuard inviteAccessActive={hasInviteGateAccess} />
        <PublicSiteTelemetry />
        {children}
      </body>
    </html>
  );
}
