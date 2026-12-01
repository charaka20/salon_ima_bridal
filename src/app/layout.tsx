import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"
  ),
  title: "Salon Ima & Bridal | Luxury Beauty & Bridal Salon in Avissawella",
  description:
    "Salon Ima & Bridal by Imalka in Avissawella, Sri Lanka. Book hair treatments, beauty facials, party makeup, nail art, and bespoke Kandyan, Tamil & modern bridal dressing online.",
  keywords: [
    "Salon Ima & Bridal",
    "Imalka Beauty Salon",
    "Avissawella beauty salon",
    "Kandyan bridal dressing Avissawella",
    "bridal makeup Sri Lanka",
    "hair spa Avissawella",
  ],
  openGraph: {
    title: "Salon Ima & Bridal — Beauty Is Our Passion",
    description:
      "Premium hair care, beauty treatments, glam makeup & bespoke Sri Lankan bridal dressing in Avissawella. Book appointments online in LKR.",
    type: "website",
    locale: "en_LK",
    images: [
      {
        url: "/images/hero-salon.jpg",
        width: 1200,
        height: 675,
        alt: "Salon Ima & Bridal — Avissawella",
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
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400;1,600&family=Poppins:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#fbf8f4] text-[#4b403e] antialiased selection:bg-[#c47b7e]/20 selection:text-[#5b3034]">
        {children}
      </body>
    </html>
  );
}
