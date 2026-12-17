import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "1win Casino & Sport Betting: Play & Bet Online",
  description:
    "1win – Best Online Casino and Betting! Join and get 500% bonus 1win. 11.000+ games, Free money, Fast withdrawal, All Payment Methods, 24/7 Support",
  applicationName: "1win",
  authors: [{ name: "1win" }],
  openGraph: {
    title: "1win Casino & Sport Betting: Play & Bet Online",
    description:
      "1win – Best Online Casino and Betting! Join and get 500% bonus 1win. 11.000+ games, Free money, Fast withdrawal, All Payment Methods, 24/7 Support",
    siteName: "1win",
    type: "website",
  },
  icons: {
    icon: [
      {
        url: "https://d9q4j2.com/xbh0m94ct6eq046zy9f50n2t0/plain/favicons/reskin/favicon-v3.svg",
        type: "image/svg+xml",
      },
      {
        url: "https://d9q4j2.com/xbh0m94ct6eq046zy9f50n2t0/plain/favicons/reskin/favicon-v3.ico",
      },
      {
        url: "https://d9q4j2.com/xbh0m94ct6eq046zy9f50n2t0/plain/favicons/reskin/icon_192x192-v2.png",
        sizes: "192x192",
        type: "image/png",
      },
    ],
    apple: [
      {
        url: "https://d9q4j2.com/xbh0m94ct6eq046zy9f50n2t0/plain/favicons/reskin/apple-touch-icon-v2.png",
        sizes: "180x180",
      },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
