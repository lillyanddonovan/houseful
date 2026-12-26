import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { DM_Sans, Fraunces } from "next/font/google";
import {
  isReducedEmoji,
  REDUCE_EMOJI_COOKIE_KEY,
} from "@/lib/emoji-preference";
import {
  isThemeChoice,
  THEME_COOKIE_KEY,
  themeInitScript,
} from "@/lib/theme";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Houseful — the home you run together",
    template: "%s · Houseful",
  },
  description:
    "Houseful keeps the everyday work of running a home in one shared place: who owns it, what it is worth, and how the work is really spread.",
  applicationName: "Houseful",
  keywords: ["household tasks", "chores", "family organizer", "fair share"],
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    title: "Houseful",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAFBFA" },
    { media: "(prefers-color-scheme: dark)", color: "#0D191B" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const themeCookie = cookieStore.get(THEME_COOKIE_KEY)?.value;
  const initialTheme = isThemeChoice(themeCookie) ? themeCookie : null;
  const reduceEmoji = isReducedEmoji(
    cookieStore.get(REDUCE_EMOJI_COOKIE_KEY)?.value,
  );
  const htmlTheme =
    initialTheme === "dark"
      ? "dark"
      : initialTheme === "light"
        ? "light"
        : undefined;

  return (
    <html
      lang="en"
      data-theme={htmlTheme}
      data-reduce-emoji={reduceEmoji ? "true" : undefined}
      className={`${dmSans.variable} ${fraunces.variable} h-full`}
      suppressHydrationWarning
    >
      <body className="min-h-full bg-canvas text-deep">
        <script
          dangerouslySetInnerHTML={{ __html: themeInitScript(initialTheme) }}
        />
        {children}
      </body>
    </html>
  );
}
