import { SalonLandingClient } from "@/components/salon/SalonLandingClient";
import { fetchPublicSalonData } from "@/lib/salon-service";
import { getColomboNow } from "@/lib/timezone";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const data = await fetchPublicSalonData();
  const colomboToday = getColomboNow().dateStr;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BeautySalon",
    name: data.settings.salon_name,
    description:
      "Luxury beauty, hair care, makeup, nail art, and Sri Lankan bridal dressing studio in Avissawella.",
    address: {
      "@type": "PostalAddress",
      streetAddress: data.settings.address,
      addressLocality: "Avissawella",
      addressCountry: "LK",
    },
    telephone: data.settings.phone_display,
    priceRange: "LKR 300 - LKR 8,000+",
    openingHours: data.businessHours
      .filter((h) => h.is_open)
      .map(
        (h) => `${h.day_name.slice(0, 2)} ${h.open_time}-${h.close_time}`
      ),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SalonLandingClient data={data} colomboToday={colomboToday} />
    </>
  );
}
