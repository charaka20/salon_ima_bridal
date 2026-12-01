"use client";

import { motion } from "framer-motion";
import {
  Award,
  CalendarHeart,
  Check,
  ChevronDown,
  Clock,
  Crown,
  ExternalLink,
  Facebook,
  Heart,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { PublicSalonData } from "@/lib/salon-queries";
import { formatDuration, formatLkr, formatTime12h } from "@/lib/timezone";
import type { GalleryImageRecord, SpecialOfferRecord } from "@/lib/types";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { BookingWizard } from "./BookingWizard";
import { BridalSection } from "./BridalSection";
import { Navbar } from "./Navbar";

interface SalonLandingClientProps {
  data: PublicSalonData;
  colomboToday: string;
}

const FAQS = [
  {
    q: "How does the online appointment request and confirmation work?",
    a: "When you submit an appointment request, your chosen time slot is temporarily reserved for 30 minutes while Imalka reviews your booking. Once she confirms it, you will receive a confirmation message via WhatsApp. Appointments are not final until approved by the salon.",
  },
  {
    q: "Do I need to pay online or pay a deposit when booking?",
    a: "No online card payment or deposit is required for standard hair, beauty, or makeup appointments. You pay directly at the salon after your treatment is completed.",
  },
  {
    q: "How are Bridal Services priced and booked?",
    a: "Bridal dressing, Kandyan/Tamil bridal looks, homecoming, and engagement packages are tailored to your outfit, jewelry, Poruwa time, and travel requirements. Use our Bridal Consultation form to share your wedding date and preferred consultation day so Imalka can prepare a custom quote.",
  },
  {
    q: "Can I book multiple services in one appointment?",
    a: "Yes! Select as many hair, beauty, and makeup treatments as you like in Step 1 of our booking tool. Our calendar automatically calculates your combined treatment duration and only shows time slots with enough uninterrupted room before closing.",
  },
  {
    q: "What if I need to reschedule or cancel my appointment?",
    a: "Simply message us on WhatsApp with your booking reference (e.g., IMA-...) as early as possible so Imalka can update your time slot or release it for another guest.",
  },
  {
    q: "What hygiene and product standards do you follow?",
    a: "All threading tools, manicure/pedicure instruments, makeup brushes, and facial applicators are thoroughly sanitised between every single guest, using single-use disposables wherever appropriate.",
  },
];

export function SalonLandingClient({
  data,
  colomboToday,
}: SalonLandingClientProps) {
  const [activeServiceCat, setActiveServiceCat] = useState<string>("all");
  const [selectedServiceIds, setSelectedServiceIds] = useState<number[]>([]);
  const [preselectedBridalType, setPreselectedBridalType] = useState<
    string | undefined
  >(undefined);
  const [activeGalleryCat, setActiveGalleryCat] = useState<string>("All");
  const [lightboxImage, setLightboxImage] = useState<GalleryImageRecord | null>(
    null
  );
  const [offerPreview, setOfferPreview] = useState<SpecialOfferRecord | null>(
    null
  );
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const bridalServices = useMemo(
    () =>
      data.services.filter(
        (s) => s.category_slug === "bridal" || s.is_consultation === 1
      ),
    [data.services]
  );

  const visibleServices = useMemo(() => {
    if (activeServiceCat === "all") return data.services;
    return data.services.filter((s) => s.category_slug === activeServiceCat);
  }, [data.services, activeServiceCat]);

  const galleryCategories = useMemo(() => {
    const cats = Array.from(new Set(data.gallery.map((g) => g.category)));
    return ["All", ...cats];
  }, [data.gallery]);

  const filteredGallery = useMemo(() => {
    if (activeGalleryCat === "All") return data.gallery;
    return data.gallery.filter((g) => g.category === activeGalleryCat);
  }, [data.gallery, activeGalleryCat]);

  function toggleServiceSelection(serviceId: number) {
    setSelectedServiceIds((prev) =>
      prev.includes(serviceId)
        ? prev.filter((id) => id !== serviceId)
        : [...prev, serviceId]
    );
  }

  function handleSelectServiceFromMenu(serviceId: number, isBridal: boolean, name: string) {
    if (isBridal) {
      setPreselectedBridalType(name);
      document.getElementById("bridal")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    setSelectedServiceIds((prev) =>
      prev.includes(serviceId) ? prev : [...prev, serviceId]
    );
    document.getElementById("booking")?.scrollIntoView({ behavior: "smooth" });
  }

  function handleBookOffer(offer: SpecialOfferRecord) {
    const lower = offer.title.toLowerCase();
    if (lower.includes("bridal")) {
      document.getElementById("bridal")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    // Pre-select matching services if available
    const matched = data.services.filter(
      (s) =>
        !s.is_consultation &&
        s.is_available &&
        ((lower.includes("facial") && s.name.toLowerCase().includes("facial")) ||
          (lower.includes("hair") &&
            (s.name.toLowerCase().includes("hair spa") ||
              s.name.toLowerCase().includes("conditioner") ||
              s.name.toLowerCase().includes("oil"))))
    );
    if (matched.length > 0) {
      setSelectedServiceIds(matched.map((m) => m.id));
    }
    document.getElementById("booking")?.scrollIntoView({ behavior: "smooth" });
  }

  const salonWhatsappHref = buildWhatsAppUrl(
    data.settings.whatsapp_number || "94771234567",
    `Hello ${data.settings.owner_name || "Imalka"}, I would like to enquire about an appointment at ${data.settings.salon_name}.`
  );

  return (
    <div className="min-h-screen bg-[#fbf8f4] text-[#4b403e]">
      {/* 01. NAVIGATION */}
      <Navbar salonName={data.settings.salon_name} />

      <main>
        {/* 02. HERO SECTION */}
        <section
          id="home"
          className="relative flex min-h-[92vh] items-center overflow-hidden pt-20"
        >
          <div className="absolute inset-0">
            <img
              src="/images/hero-salon.jpg"
              alt="Salon Ima & Bridal luxury beauty studio in Avissawella"
              className="h-full w-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#fbf8f4] via-[#fbf8f4]/88 to-[#fbf8f4]/25 lg:to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#fbf8f4] via-transparent to-transparent" />
          </div>

          <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7 }}
              className="max-w-2xl"
            >
              <div className="mb-6 inline-flex items-center gap-3 rounded-full border border-[#c79a4b]/45 bg-white/90 px-4 py-2 shadow-sm backdrop-blur-sm">
                <img
                  src="/images/salon-logo.jpg"
                  alt="Salon Ima & Bridal emblem"
                  className="h-8 w-8 rounded-full object-cover"
                />
                <span className="text-xs font-medium uppercase tracking-[0.2em] text-[#5b3034]">
                  Avissawella · By Imalka
                </span>
              </div>

              <h1 className="font-display text-5xl font-semibold leading-[1.08] text-[#5b3034] sm:text-6xl lg:text-7xl">
                Where Timeless{" "}
                <span className="italic text-[#c47b7e]">Beauty</span> Meets
                Bridal Grace
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-[#4b403e] sm:text-lg">
                Welcome to <strong>{data.settings.salon_name}</strong> —{" "}
                {data.settings.tagline}. Experience personalised hair care,
                luminous facials, soft-glam makeup, and bespoke Sri Lankan bridal
                dressing in a serene private sanctuary.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <a
                  href="#booking"
                  className="inline-flex items-center gap-2.5 rounded-full bg-[#c47b7e] px-8 py-4 text-sm font-medium text-white shadow-md transition-all hover:bg-[#5b3034]"
                >
                  <CalendarHeart className="h-4 w-4" />
                  Book Appointment
                </a>
                <a
                  href="#bridal"
                  className="inline-flex items-center gap-2 rounded-full border border-[#5b3034]/30 bg-white/90 px-7 py-4 text-sm font-medium text-[#5b3034] backdrop-blur-sm transition hover:border-[#5b3034] hover:bg-[#f8eceb]"
                >
                  <Crown className="h-4 w-4 text-[#c79a4b]" />
                  Bridal Consultation
                </a>
              </div>

              <div className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-[#ead9d6] pt-6 text-xs">
                <div>
                  <p className="font-display text-2xl font-semibold text-[#5b3034]">
                    9:00 AM
                  </p>
                  <p className="text-[#7a6a67]">Open Daily in Avissawella</p>
                </div>
                <div>
                  <p className="font-display text-2xl font-semibold text-[#5b3034]">
                    Pay at Salon
                  </p>
                  <p className="text-[#7a6a67]">No Online Card Needed</p>
                </div>
                <div>
                  <p className="font-display text-2xl font-semibold text-[#5b3034]">
                    1-on-1 Care
                  </p>
                  <p className="text-[#7a6a67]">Conflict-Free Scheduling</p>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 03. ABOUT IMALKA */}
        <section id="about" className="bg-white py-20 lg:py-28">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="relative lg:col-span-5"
            >
              <div className="overflow-hidden rounded-3xl border border-[#ead9d6] bg-[#f8eceb] p-3 shadow-md">
                <img
                  src="/images/portfolio-makeup-nails.jpg"
                  alt="Imalka's signature soft glam makeup and nail artistry"
                  className="aspect-[4/5] w-full rounded-2xl object-cover"
                  loading="lazy"
                />
              </div>
              <div className="absolute -bottom-6 -right-4 hidden rounded-2xl border border-[#c79a4b]/40 bg-white p-4 shadow-lg sm:block">
                <div className="flex items-center gap-3">
                  <img
                    src="/images/salon-logo.jpg"
                    alt="Salon Ima & Bridal badge"
                    className="h-12 w-12 rounded-full object-cover"
                  />
                  <div>
                    <p className="font-display text-lg font-semibold text-[#5b3034]">
                      Led by Imalka
                    </p>
                    <p className="text-xs text-[#7a6a67]">
                      Certified Bridal &amp; Beauty Artist
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, x: 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="lg:col-span-7"
            >
              <span className="text-xs font-medium uppercase tracking-[0.22em] text-[#c79a4b]">
                About Imalka &amp; Our Philosophy
              </span>
              <h2 className="font-display mt-2 text-4xl font-semibold text-[#5b3034] sm:text-5xl">
                Enhancing Your Natural Radiance With Unhurried Care
              </h2>
              <div className="mt-4 h-0.5 w-20 bg-[#c79a4b]" />

              <p className="mt-6 text-base leading-relaxed text-[#4b403e]">
                Founded by <strong>{data.settings.owner_name}</strong> in the
                heart of Avissawella,{" "}
                <strong>{data.settings.salon_name}</strong> was created as a
                calm, refined sanctuary where every woman feels welcomed, heard,
                and cherished.
              </p>
              <p className="mt-4 text-base leading-relaxed text-[#4b403e]">
                Whether you are preparing for your Poruwa ceremony in an
                authentic Kandyan Osariya, refreshing your hair with a botanical
                spa ritual, or stopping by for precision brow threading before an
                evening event, we never rush an appointment. Every skin tone,
                hair texture, and personal style receives dedicated 1-on-1
                attention.
              </p>

              <div className="mt-8 grid gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-[#ead9d6] bg-[#fbf8f4] p-4">
                  <p className="font-display text-2xl font-semibold text-[#5b3034]">
                    Bespoke
                  </p>
                  <p className="mt-1 text-xs text-[#7a6a67]">
                    Tailored formulas for Sri Lankan hair &amp; skin tones
                  </p>
                </div>
                <div className="rounded-2xl border border-[#ead9d6] bg-[#fbf8f4] p-4">
                  <p className="font-display text-2xl font-semibold text-[#5b3034]">
                    Sanitised
                  </p>
                  <p className="mt-1 text-xs text-[#7a6a67]">
                    Hospital-grade tool care between every guest
                  </p>
                </div>
                <div className="rounded-2xl border border-[#ead9d6] bg-[#fbf8f4] p-4">
                  <p className="font-display text-2xl font-semibold text-[#5b3034]">
                    Transparent
                  </p>
                  <p className="mt-1 text-xs text-[#7a6a67]">
                    Clear LKR pricing &amp; live duration estimates
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 04. WHY CHOOSE US */}
        <section className="bg-[#f8eceb] py-16 lg:py-22">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="text-xs font-medium uppercase tracking-[0.22em] text-[#c79a4b]">
                The Salon Ima Standard
              </span>
              <h2 className="font-display mt-2 text-4xl font-semibold text-[#5b3034]">
                Why Guests Trust Us
              </h2>
            </div>

            <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  icon: Heart,
                  title: "Personalised Service",
                  desc: "Every appointment begins with a thoughtful consultation to match your skin, hair health, and occasion.",
                },
                {
                  icon: Sparkles,
                  title: "Attention to Detail",
                  desc: "From crisp saree pleats and jasmine placement to symmetrical brow arches, nothing is overlooked.",
                },
                {
                  icon: ShieldCheck,
                  title: "Strict Hygiene",
                  desc: "Clean linens, sterilised implements, and gentle salon-grade products keep your skin and scalp protected.",
                },
                {
                  icon: Award,
                  title: "Warm Customer Care",
                  desc: "Real-time WhatsApp updates, honest LKR pricing, and dedicated time slots with zero double-booking stress.",
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="rounded-3xl border border-[#ead9d6] bg-white p-6 shadow-2xs transition hover:-translate-y-1 hover:shadow-md"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f8eceb] text-[#c47b7e]">
                    <item.icon className="h-6 w-6" />
                  </div>
                  <h3 className="font-display mt-4 text-2xl font-semibold text-[#5b3034]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#7a6a67]">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 05. SERVICES AND PRICING */}
        <section id="services" className="bg-[#fbf8f4] py-20 lg:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-3xl text-center">
              <span className="text-xs font-medium uppercase tracking-[0.22em] text-[#c79a4b]">
                Curated Treatment Menu
              </span>
              <h2 className="font-display mt-2 text-4xl font-semibold text-[#5b3034] sm:text-5xl">
                Services &amp; LKR Pricing
              </h2>
              <p className="mt-3 text-base text-[#4b403e]">
                Browse our hair, bridal, beauty, and makeup treatments. Tap any
                service to add it directly to your appointment request.
              </p>
            </div>

            {/* Category Tabs */}
            <div className="mt-10 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveServiceCat("all")}
                className={`rounded-full px-5 py-2.5 text-xs font-medium uppercase tracking-wider transition ${
                  activeServiceCat === "all"
                    ? "bg-[#5b3034] text-white shadow-sm"
                    : "border border-[#ead9d6] bg-white text-[#4b403e] hover:border-[#c47b7e]"
                }`}
              >
                All Categories ({data.services.length})
              </button>
              {data.categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveServiceCat(cat.slug)}
                  className={`rounded-full px-5 py-2.5 text-xs font-medium uppercase tracking-wider transition ${
                    activeServiceCat === cat.slug
                      ? "bg-[#5b3034] text-white shadow-sm"
                      : "border border-[#ead9d6] bg-white text-[#4b403e] hover:border-[#c47b7e]"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {/* Service Cards Grid */}
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {visibleServices.map((svc) => {
                const isBridal = Boolean(svc.is_consultation);
                const isSelected = selectedServiceIds.includes(svc.id);
                const isAvailable = Boolean(svc.is_available);

                return (
                  <div
                    key={svc.id}
                    className={`flex flex-col justify-between rounded-3xl border bg-white p-6 transition-all ${
                      !isAvailable
                        ? "border-[#ead9d6] opacity-65"
                        : isSelected
                          ? "border-[#c47b7e] shadow-md ring-1 ring-[#c47b7e]/40"
                          : "border-[#ead9d6] hover:-translate-y-0.5 hover:border-[#c47b7e]/70 hover:shadow-md"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <span className="rounded-full bg-[#f8eceb] px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#5b3034]">
                          {svc.category_name}
                        </span>
                        <span
                          className={`font-display text-xl font-semibold ${
                            isBridal ? "text-[#c79a4b]" : "text-[#5b3034]"
                          }`}
                        >
                          {isBridal ? "Consultation" : formatLkr(svc.price_lkr)}
                        </span>
                      </div>

                      <h3 className="font-display mt-3 text-2xl font-semibold text-[#5b3034]">
                        {svc.name}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-[#7a6a67]">
                        {svc.description}
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-[#ead9d6] pt-4">
                      <span className="inline-flex items-center gap-1.5 text-xs text-[#7a6a67]">
                        <Clock className="h-3.5 w-3.5 text-[#c79a4b]" />
                        {isBridal ? "Est. " : ""}
                        {formatDuration(svc.duration_minutes)}
                      </span>

                      {!isAvailable ? (
                        <span className="rounded-full bg-stone-100 px-3 py-1 text-[11px] font-medium text-stone-500">
                          Unavailable
                        </span>
                      ) : isBridal ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleSelectServiceFromMenu(svc.id, true, svc.name)
                          }
                          className="rounded-full border border-[#c79a4b]/70 px-4 py-1.5 text-xs font-medium text-[#5b3034] transition hover:bg-[#f8eceb]"
                        >
                          Enquire →
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            handleSelectServiceFromMenu(svc.id, false, svc.name)
                          }
                          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition ${
                            isSelected
                              ? "bg-[#5b3034] text-white"
                              : "bg-[#c47b7e] text-white hover:bg-[#5b3034]"
                          }`}
                        >
                          {isSelected ? (
                            <>
                              <Check className="h-3.5 w-3.5" /> Selected
                            </>
                          ) : (
                            "Select to Book"
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 06. BRIDAL SERVICES */}
        <BridalSection
          bridalServices={bridalServices}
          preselectedBridalType={preselectedBridalType}
          colomboToday={colomboToday}
        />

        {/* 07. PORTFOLIO AND GALLERY */}
        <section id="gallery" className="bg-white py-20 lg:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
              <div>
                <span className="text-xs font-medium uppercase tracking-[0.22em] text-[#c79a4b]">
                  Portfolio &amp; Real Transformations
                </span>
                <h2 className="font-display mt-2 text-4xl font-semibold text-[#5b3034] sm:text-5xl">
                  Our Signature Gallery
                </h2>
              </div>

              <div className="flex flex-wrap gap-2">
                {galleryCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveGalleryCat(cat)}
                    className={`rounded-full px-4 py-2 text-xs font-medium transition ${
                      activeGalleryCat === cat
                        ? "bg-[#5b3034] text-white"
                        : "border border-[#ead9d6] bg-[#fbf8f4] text-[#4b403e] hover:border-[#c47b7e]"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {filteredGallery.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLightboxImage(item)}
                  className="group relative overflow-hidden rounded-3xl border border-[#ead9d6] bg-[#fbf8f4] text-left shadow-2xs transition hover:shadow-lg"
                >
                  <div className="aspect-[3/4] w-full overflow-hidden">
                    <img
                      src={item.image_url}
                      alt={item.alt_text}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="inset-x-0 bottom-0 bg-gradient-to-t from-[#432125]/85 via-[#432125]/35 to-transparent p-5 text-white sm:absolute">
                    <span className="inline-block rounded-full bg-[#c79a4b]/90 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider">
                      {item.category}
                    </span>
                    <h3 className="font-display mt-1.5 text-xl font-semibold text-white">
                      {item.title}
                    </h3>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 08. TESTIMONIALS */}
        <section id="reviews" className="bg-[#f8eceb] py-20 lg:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="text-xs font-medium uppercase tracking-[0.22em] text-[#c79a4b]">
                Client Love Stories
              </span>
              <h2 className="font-display mt-2 text-4xl font-semibold text-[#5b3034] sm:text-5xl">
                Words From Our Guests &amp; Brides
              </h2>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
              {data.testimonials.map((t) => (
                <article
                  key={t.id}
                  className="flex flex-col justify-between rounded-3xl border border-[#ead9d6] bg-white p-6 shadow-2xs"
                >
                  <div>
                    <div className="flex items-center gap-1 text-[#c79a4b]">
                      {Array.from({ length: t.rating }).map((_, idx) => (
                        <Star
                          key={idx}
                          className="h-4 w-4 fill-[#c79a4b] text-[#c79a4b]"
                        />
                      ))}
                    </div>
                    <p className="mt-4 text-sm leading-relaxed text-[#4b403e]">
                      &ldquo;{t.quote}&rdquo;
                    </p>
                  </div>
                  <div className="mt-5 border-t border-[#ead9d6] pt-4">
                    <p className="font-display text-lg font-semibold text-[#5b3034]">
                      {t.customer_name}
                    </p>
                    <p className="text-xs text-[#c47b7e]">{t.service_tag}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 09. SPECIAL OFFERS */}
        {data.offers.length > 0 && (
          <section id="offers" className="bg-white py-20 lg:py-24">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="mx-auto max-w-2xl text-center">
                <span className="text-xs font-medium uppercase tracking-[0.22em] text-[#c79a4b]">
                  Limited-Time Salon Promotions
                </span>
                <h2 className="font-display mt-2 text-4xl font-semibold text-[#5b3034] sm:text-5xl">
                  Special Packages &amp; Offers
                </h2>
              </div>

              <div className="mt-12 grid gap-8 lg:grid-cols-3">
                {data.offers.map((offer) => (
                  <div
                    key={offer.id}
                    className="flex flex-col justify-between overflow-hidden rounded-3xl border border-[#ead9d6] bg-[#fbf8f4] shadow-sm transition hover:shadow-md"
                  >
                    <div>
                      {offer.image_url && (
                        <button
                          type="button"
                          onClick={() => setOfferPreview(offer)}
                          className="group relative block aspect-[4/3] w-full overflow-hidden bg-[#f8eceb]"
                        >
                          <img
                            src={offer.image_url}
                            alt={offer.title}
                            loading="lazy"
                            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                          />
                          <span className="absolute left-4 top-4 inline-flex items-center gap-1 rounded-full bg-[#5b3034] px-3 py-1 text-[11px] font-medium text-white shadow">
                            <Tag className="h-3 w-3 text-[#e5c98d]" />
                            {offer.badge_text}
                          </span>
                          <span className="absolute bottom-3 right-3 rounded-full bg-white/90 px-3 py-1 text-[11px] font-medium text-[#5b3034]">
                            View Flyer
                          </span>
                        </button>
                      )}

                      <div className="p-6">
                        <h3 className="font-display text-2xl font-semibold text-[#5b3034]">
                          {offer.title}
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#7a6a67]">
                          {offer.subtitle}
                        </p>

                        {(offer.offer_price_lkr !== null ||
                          offer.original_price_lkr !== null) && (
                          <div className="mt-4 flex items-baseline gap-3">
                            {offer.offer_price_lkr !== null && (
                              <span className="font-display text-3xl font-bold text-[#c47b7e]">
                                {formatLkr(offer.offer_price_lkr)}
                              </span>
                            )}
                            {offer.original_price_lkr !== null && (
                              <span className="text-sm text-[#7a6a67] line-through">
                                {formatLkr(offer.original_price_lkr)}
                              </span>
                            )}
                          </div>
                        )}

                        {offer.benefits.length > 0 && (
                          <ul className="mt-4 space-y-2">
                            {offer.benefits.map((b, i) => (
                              <li
                                key={i}
                                className="flex items-start gap-2 text-xs text-[#4b403e]"
                              >
                                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#c79a4b]" />
                                <span>{b}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>

                    <div className="border-t border-[#ead9d6] bg-white px-6 py-4">
                      <button
                        type="button"
                        onClick={() => handleBookOffer(offer)}
                        className="w-full rounded-full bg-[#c47b7e] px-5 py-2.5 text-xs font-medium uppercase tracking-wider text-white transition hover:bg-[#5b3034]"
                      >
                        Claim &amp; Book Now
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 10. INTERACTIVE APPOINTMENT BOOKING */}
        <BookingWizard
          categories={data.categories}
          services={data.services}
          businessHours={data.businessHours}
          blockedDates={data.blockedDates}
          settings={data.settings}
          colomboToday={colomboToday}
          selectedServiceIds={selectedServiceIds}
          onToggleServiceId={toggleServiceSelection}
          onClearServices={() => setSelectedServiceIds([])}
        />

        {/* 11. FAQ */}
        <section id="faq" className="bg-white py-20 lg:py-24">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            <div className="text-center">
              <span className="text-xs font-medium uppercase tracking-[0.22em] text-[#c79a4b]">
                Helpful Answers
              </span>
              <h2 className="font-display mt-2 text-4xl font-semibold text-[#5b3034]">
                Frequently Asked Questions
              </h2>
            </div>

            <div className="mt-10 space-y-3">
              {FAQS.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={item.q}
                    className="overflow-hidden rounded-2xl border border-[#ead9d6] bg-[#fbf8f4]"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left"
                    >
                      <span className="font-medium text-[#5b3034]">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[#c47b7e] transition-transform ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="border-t border-[#ead9d6] bg-white px-6 py-4 text-sm leading-relaxed text-[#7a6a67]">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 12. CONTACT & LOCATION */}
        <section id="contact" className="bg-[#f8eceb] py-20 lg:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-10 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <span className="text-xs font-medium uppercase tracking-[0.22em] text-[#c79a4b]">
                  Visit Our Studio
                </span>
                <h2 className="font-display mt-2 text-4xl font-semibold text-[#5b3034]">
                  Contact &amp; Avissawella Location
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#4b403e]">
                  Have a quick question before booking? Message Imalka directly
                  on WhatsApp or visit us during salon hours.
                </p>

                <div className="mt-6 space-y-4 text-sm">
                  <div className="flex items-start gap-3">
                    <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#c47b7e]" />
                    <div>
                      <p className="font-medium text-[#5b3034]">Address</p>
                      <p className="text-[#7a6a67]">{data.settings.address}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Phone className="mt-0.5 h-5 w-5 shrink-0 text-[#c47b7e]" />
                    <div>
                      <p className="font-medium text-[#5b3034]">
                        Phone &amp; WhatsApp
                      </p>
                      <p className="text-[#7a6a67]">
                        {data.settings.phone_display}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[#c47b7e]" />
                    <div>
                      <p className="font-medium text-[#5b3034]">Email</p>
                      <p className="text-[#7a6a67]">{data.settings.email}</p>
                    </div>
                  </div>
                </div>

                <div className="mt-7 flex flex-wrap gap-3">
                  <a
                    href={salonWhatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-full bg-[#25D366] px-6 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-[#1fb857]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Chat on WhatsApp
                  </a>
                  <a
                    href={data.settings.google_maps_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-full border border-[#ead9d6] bg-white px-5 py-3 text-sm font-medium text-[#5b3034] hover:border-[#c47b7e]"
                  >
                    Open Google Maps
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>

              <div className="grid gap-6 sm:grid-cols-2 lg:col-span-7">
                {/* Opening Hours Card */}
                <div className="rounded-3xl border border-[#ead9d6] bg-white p-6 shadow-2xs">
                  <h3 className="font-display text-2xl font-semibold text-[#5b3034]">
                    Opening Hours
                  </h3>
                  <p className="text-xs text-[#7a6a67]">
                    Sri Lanka Standard Time (Asia/Colombo)
                  </p>
                  <ul className="mt-4 divide-y divide-[#ead9d6]/70 text-xs">
                    {data.businessHours.map((bh) => (
                      <li
                        key={bh.day_of_week}
                        className="flex items-center justify-between py-2.5"
                      >
                        <span className="font-medium text-[#5b3034]">
                          {bh.day_name}
                        </span>
                        <span className="text-[#7a6a67]">
                          {bh.is_open
                            ? `${formatTime12h(bh.open_time)} – ${formatTime12h(bh.close_time)}`
                            : "Closed"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Embedded Map Card */}
                <div className="overflow-hidden rounded-3xl border border-[#ead9d6] bg-white shadow-2xs">
                  <iframe
                    title="Salon Ima & Bridal Avissawella Map"
                    src="https://www.google.com/maps?q=Avissawella,Sri%20Lanka&output=embed"
                    className="h-full min-h-[280px] w-full border-0"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 13. FOOTER */}
      <footer className="border-t border-[#ead9d6] bg-[#432125] py-14 text-white/90">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-10 md:grid-cols-3">
            <div>
              <div className="flex items-center gap-3">
                <img
                  src="/images/salon-logo.jpg"
                  alt="Salon Ima & Bridal"
                  className="h-12 w-12 rounded-full border border-[#c79a4b]/60 object-cover"
                />
                <div>
                  <p className="font-display text-2xl font-semibold text-white">
                    {data.settings.salon_name}
                  </p>
                  <p className="text-[10px] uppercase tracking-[0.22em] text-[#e5c98d]">
                    {data.settings.tagline}
                  </p>
                </div>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-white/75">
                Premium hair treatments, facials, party makeup, nail artistry,
                and traditional &amp; modern bridal dressing in Avissawella.
              </p>
            </div>

            <div>
              <h4 className="font-display text-lg font-semibold text-[#e5c98d]">
                Quick Links
              </h4>
              <ul className="mt-3 grid grid-cols-2 gap-2 text-xs text-white/80">
                <li>
                  <a href="#home" className="hover:text-white">
                    Home
                  </a>
                </li>
                <li>
                  <a href="#about" className="hover:text-white">
                    About Imalka
                  </a>
                </li>
                <li>
                  <a href="#services" className="hover:text-white">
                    Services &amp; LKR Menu
                  </a>
                </li>
                <li>
                  <a href="#bridal" className="hover:text-white">
                    Bridal Consultations
                  </a>
                </li>
                <li>
                  <a href="#gallery" className="hover:text-white">
                    Portfolio Gallery
                  </a>
                </li>
                <li>
                  <a href="#booking" className="hover:text-white">
                    Book Appointment
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-display text-lg font-semibold text-[#e5c98d]">
                Connect With Us
              </h4>
              <p className="mt-3 text-xs text-white/80">
                {data.settings.address}
              </p>
              <p className="mt-1 text-xs text-white/80">
                WhatsApp: {data.settings.phone_display}
              </p>
              <div className="mt-4 flex items-center gap-3">
                <a
                  href={data.settings.instagram_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className="rounded-full border border-white/20 p-2 text-white/80 transition hover:border-[#e5c98d] hover:text-white"
                >
                  <Instagram className="h-4 w-4" />
                </a>
                <a
                  href={data.settings.facebook_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                  className="rounded-full border border-white/20 p-2 text-white/80 transition hover:border-[#e5c98d] hover:text-white"
                >
                  <Facebook className="h-4 w-4" />
                </a>
                <a
                  href={salonWhatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="WhatsApp"
                  className="rounded-full border border-white/20 p-2 text-white/80 transition hover:border-[#25D366] hover:text-[#25D366]"
                >
                  <MessageCircle className="h-4 w-4" />
                </a>
              </div>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/15 pt-6 text-xs text-white/60 sm:flex-row">
            <p>
              © {new Date().getFullYear()} {data.settings.salon_name}. All
              rights reserved.
            </p>
            <a
              href="/admin"
              className="text-white/50 underline-offset-4 transition hover:text-[#e5c98d] hover:underline"
            >
              Owner Portal
            </a>
          </div>
        </div>
      </footer>

      {/* Floating WhatsApp Quick-Chat */}
      <a
        href={salonWhatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat with Salon Ima & Bridal on WhatsApp"
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-3 text-xs font-medium text-white shadow-lg transition hover:scale-105 hover:bg-[#1fb857]"
      >
        <MessageCircle className="h-5 w-5" />
        <span className="hidden sm:inline">WhatsApp Imalka</span>
      </a>

      {/* Lightbox Modal for Gallery */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-2xl overflow-hidden rounded-3xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="absolute right-4 top-4 z-10 rounded-full bg-white/90 p-2 text-[#5b3034] shadow"
              aria-label="Close preview"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightboxImage.image_url}
              alt={lightboxImage.alt_text}
              className="max-h-[75vh] w-full object-contain bg-stone-950"
            />
            <div className="p-5">
              <span className="rounded-full bg-[#f8eceb] px-3 py-1 text-[11px] font-medium text-[#5b3034]">
                {lightboxImage.category}
              </span>
              <h3 className="font-display mt-2 text-2xl font-semibold text-[#5b3034]">
                {lightboxImage.title}
              </h3>
              <p className="mt-1 text-xs text-[#7a6a67]">
                {lightboxImage.alt_text}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Promotional Flyer Preview Modal */}
      {offerPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setOfferPreview(null)}
        >
          <div
            className="relative max-w-xl overflow-hidden rounded-3xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setOfferPreview(null)}
              className="absolute right-4 top-4 z-10 rounded-full bg-white/90 p-2 text-[#5b3034] shadow"
              aria-label="Close flyer"
            >
              <X className="h-5 w-5" />
            </button>
            {offerPreview.image_url && (
              <img
                src={offerPreview.image_url}
                alt={offerPreview.title}
                className="max-h-[75vh] w-full object-contain bg-[#fdf5f4]"
              />
            )}
            <div className="flex items-center justify-between gap-4 p-5">
              <div>
                <h3 className="font-display text-2xl font-semibold text-[#5b3034]">
                  {offerPreview.title}
                </h3>
                <p className="text-xs text-[#7a6a67]">
                  {offerPreview.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const chosen = offerPreview;
                  setOfferPreview(null);
                  handleBookOffer(chosen);
                }}
                className="shrink-0 rounded-full bg-[#c47b7e] px-5 py-2.5 text-xs font-medium text-white hover:bg-[#5b3034]"
              >
                Book Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
