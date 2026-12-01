"use client";

import { CheckCircle2, Crown, HeartHandshake, MapPin, MessageCircle, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { formatDuration } from "@/lib/timezone";
import type { BridalConsultationRecord, ServiceItem } from "@/lib/types";

interface BridalSectionProps {
  bridalServices: ServiceItem[];
  preselectedBridalType?: string;
  colomboToday: string;
}

export function BridalSection({
  bridalServices,
  preselectedBridalType,
  colomboToday,
}: BridalSectionProps) {
  const [bridalServiceType, setBridalServiceType] = useState(
    preselectedBridalType || bridalServices[0]?.name || "Kandyan bridal dressing"
  );
  const [weddingDate, setWeddingDate] = useState("");
  const [eventLocation, setEventLocation] = useState("");
  const [preferredConsultationDate, setPreferredConsultationDate] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerMobile, setCustomerMobile] = useState("");
  const [customerWhatsapp, setCustomerWhatsapp] = useState("");
  const [sameAsMobile, setSameAsMobile] = useState(true);
  const [customerEmail, setCustomerEmail] = useState("");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{
    consultation: BridalConsultationRecord;
    salonWhatsappUrl: string;
  } | null>(null);

  useEffect(() => {
    if (preselectedBridalType) {
      setBridalServiceType(preselectedBridalType);
      setSubmitted(null);
    }
  }, [preselectedBridalType]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/bridal-consultations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bridal_service_type: bridalServiceType,
          wedding_date: weddingDate,
          event_location: eventLocation,
          preferred_consultation_date: preferredConsultationDate,
          customer_name: customerName,
          customer_mobile: customerMobile,
          customer_whatsapp: sameAsMobile ? customerMobile : customerWhatsapp,
          customer_email: customerEmail,
          notes,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Unable to submit consultation request.");
        return;
      }
      setSubmitted(data);
    } catch {
      setError("Network error while sending your bridal request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      id="bridal"
      className="relative overflow-hidden bg-[#f8eceb] py-20 lg:py-28"
    >
      <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#c79a4b]/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-[#c47b7e]/15 blur-3xl" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#c79a4b]/40 bg-white/80 px-4 py-1.5 text-xs font-medium uppercase tracking-[0.2em] text-[#5b3034]">
            <Crown className="h-3.5 w-3.5 text-[#c79a4b]" />
            Bespoke Sri Lankan Bridal Studio
          </div>
          <h2 className="font-display text-4xl font-semibold text-[#5b3034] sm:text-5xl">
            Bridal Dressing &amp; Private Consultations
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[#4b403e]">
            Every bride deserves unhurried artistry. From timeless Kandyan Osariya
            and Tamil Kanjeevaram draping to homecoming &amp; engagement looks, bridal
            bookings begin with a personal consultation with Imalka to tailor outfits,
            jewelry, trials, and exact timelines.
          </p>
        </div>

        <div className="mt-14 grid gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left: Bridal Showcase & Services List */}
          <div className="space-y-6 lg:col-span-6">
            <div className="overflow-hidden rounded-3xl border border-[#ead9d6] bg-white shadow-sm">
              <div className="relative aspect-[4/3] w-full overflow-hidden">
                <img
                  src="/images/portfolio-bridal.jpg"
                  alt="Kandyan Bridal Dressing at Salon Ima & Bridal"
                  className="h-full w-full object-cover object-top"
                  loading="lazy"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#432125]/85 via-[#432125]/40 to-transparent p-6 text-white">
                  <span className="inline-block rounded-full bg-[#c79a4b] px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-white">
                    Consultation-Based Pricing
                  </span>
                  <h3 className="font-display mt-2 text-2xl font-semibold">
                    Crafted Around Your Wedding Vision
                  </h3>
                  <p className="mt-1 text-xs text-white/90">
                    Poruwa auspicious times, hotel or home dressing in Avissawella &amp; island-wide travel available by consultation.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {bridalServices.map((svc) => {
                const isSelected = bridalServiceType === svc.name;
                return (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => {
                      setBridalServiceType(svc.name);
                      setSubmitted(null);
                    }}
                    className={`rounded-2xl border p-4 text-left transition-all ${
                      isSelected
                        ? "border-[#c47b7e] bg-white shadow-md ring-1 ring-[#c47b7e]/40"
                        : "border-[#ead9d6] bg-white/80 hover:border-[#c47b7e]/60 hover:bg-white"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-display text-lg font-semibold text-[#5b3034]">
                        {svc.name}
                      </span>
                      <span className="shrink-0 rounded-full bg-[#f8eceb] px-2.5 py-0.5 text-[11px] font-medium text-[#5b3034]">
                        Consultation
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#7a6a67]">
                      {svc.description}
                    </p>
                    <div className="mt-2.5 flex items-center justify-between text-[11px] font-medium text-[#c79a4b]">
                      <span>Est. {formatDuration(svc.duration_minutes)}</span>
                      <span className="text-[#c47b7e]">
                        {isSelected ? "Selected ✓" : "Select →"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Dedicated Bridal Consultation Request Form */}
          <div className="rounded-3xl border border-[#ead9d6] bg-white p-6 shadow-md sm:p-8 lg:col-span-6">
            {submitted ? (
              <div className="py-4 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-9 w-9" />
                </div>
                <span className="mt-4 inline-block rounded-full bg-[#f8eceb] px-3 py-1 text-xs font-medium text-[#5b3034]">
                  Consultation Request Received
                </span>
                <h3 className="font-display mt-3 text-3xl font-semibold text-[#5b3034]">
                  Thank You, {submitted.consultation.customer_name}
                </h3>
                <p className="mt-2 text-sm text-[#4b403e]">
                  Reference:{" "}
                  <strong className="font-semibold text-[#5b3034]">
                    {submitted.consultation.consultation_ref}
                  </strong>
                </p>
                <p className="mt-3 text-sm leading-relaxed text-[#7a6a67]">
                  Bridal consultation requests are handled personally by Imalka
                  rather than automatic salon slot bookings. Final bridal pricing,
                  trial dates, and auspicious-time dressing schedules will be
                  confirmed directly with you.
                </p>

                <div className="mt-6 rounded-2xl border border-[#ead9d6] bg-[#fbf8f4] p-4 text-left text-sm">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <span className="text-xs text-[#7a6a67]">Bridal Service</span>
                      <p className="font-medium text-[#5b3034]">
                        {submitted.consultation.bridal_service_type}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-[#7a6a67]">Wedding Date</span>
                      <p className="font-medium text-[#5b3034]">
                        {submitted.consultation.wedding_date}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-[#7a6a67]">Event Location</span>
                      <p className="font-medium text-[#5b3034]">
                        {submitted.consultation.event_location}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-[#7a6a67]">Preferred Consultation</span>
                      <p className="font-medium text-[#5b3034]">
                        {submitted.consultation.preferred_consultation_date}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
                  <a
                    href={submitted.salonWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-[#25D366] px-6 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-[#1fb857]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Send Enquiry via WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() => setSubmitted(null)}
                    className="rounded-full border border-[#ead9d6] px-6 py-3 text-sm font-medium text-[#5b3034] transition hover:bg-[#f8eceb]"
                  >
                    Submit Another Enquiry
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-4 border-b border-[#ead9d6] pb-5">
                  <div>
                    <span className="text-xs font-medium uppercase tracking-[0.2em] text-[#c79a4b]">
                      Separate Bridal Workflow
                    </span>
                    <h3 className="font-display mt-1 text-3xl font-semibold text-[#5b3034]">
                      Request a Bridal Consultation
                    </h3>
                  </div>
                  <HeartHandshake className="h-8 w-8 shrink-0 text-[#c47b7e]" />
                </div>

                <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#5b3034]">
                      Bridal Service Type *
                    </label>
                    <select
                      value={bridalServiceType}
                      onChange={(e) => setBridalServiceType(e.target.value)}
                      className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-4 py-2.5 text-sm text-[#4b403e] focus:border-[#c47b7e] focus:outline-none"
                      required
                    >
                      {bridalServices.map((svc) => (
                        <option key={svc.id} value={svc.name}>
                          {svc.name} (Consultation)
                        </option>
                      ))}
                      <option value="Full Bridal + Homecoming Package">
                        Full Bridal + Homecoming Package
                      </option>
                    </select>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#5b3034]">
                        Wedding / Event Date *
                      </label>
                      <input
                        type="date"
                        min={colomboToday}
                        value={weddingDate}
                        onChange={(e) => setWeddingDate(e.target.value)}
                        className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-4 py-2.5 text-sm text-[#4b403e] focus:border-[#c47b7e] focus:outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#5b3034]">
                        Preferred Consultation Date *
                      </label>
                      <input
                        type="date"
                        min={colomboToday}
                        value={preferredConsultationDate}
                        onChange={(e) => setPreferredConsultationDate(e.target.value)}
                        className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-4 py-2.5 text-sm text-[#4b403e] focus:border-[#c47b7e] focus:outline-none"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#5b3034]">
                      Event Location / Hotel *
                    </label>
                    <div className="relative">
                      <MapPin className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#c47b7e]" />
                      <input
                        type="text"
                        placeholder="e.g., Avissawella, Seethawaka Regency, or Home Dressing"
                        value={eventLocation}
                        onChange={(e) => setEventLocation(e.target.value)}
                        className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] py-2.5 pl-10 pr-4 text-sm text-[#4b403e] focus:border-[#c47b7e] focus:outline-none"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#5b3034]">
                        Bride / Client Name *
                      </label>
                      <input
                        type="text"
                        placeholder="Your full name"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-4 py-2.5 text-sm text-[#4b403e] focus:border-[#c47b7e] focus:outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#5b3034]">
                        Email (Optional)
                      </label>
                      <input
                        type="email"
                        placeholder="you@example.com"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-4 py-2.5 text-sm text-[#4b403e] focus:border-[#c47b7e] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#5b3034]">
                        Mobile Number *
                      </label>
                      <input
                        type="tel"
                        placeholder="077 123 4567"
                        value={customerMobile}
                        onChange={(e) => setCustomerMobile(e.target.value)}
                        className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-4 py-2.5 text-sm text-[#4b403e] focus:border-[#c47b7e] focus:outline-none"
                        required
                      />
                    </div>
                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <label className="text-xs font-medium uppercase tracking-wider text-[#5b3034]">
                          WhatsApp Number *
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[#7a6a67]">
                          <input
                            type="checkbox"
                            checked={sameAsMobile}
                            onChange={(e) => setSameAsMobile(e.target.checked)}
                            className="accent-[#c47b7e]"
                          />
                          Same
                        </label>
                      </div>
                      <input
                        type="tel"
                        placeholder="077 123 4567"
                        value={sameAsMobile ? customerMobile : customerWhatsapp}
                        onChange={(e) => setCustomerWhatsapp(e.target.value)}
                        disabled={sameAsMobile}
                        className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-4 py-2.5 text-sm text-[#4b403e] focus:border-[#c47b7e] focus:outline-none disabled:opacity-65"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#5b3034]">
                      Notes (Outfit style, bridesmaid count, dressing time)
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Share your Poruwa time, saree style, or retinue needs..."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-4 py-2.5 text-sm text-[#4b403e] focus:border-[#c47b7e] focus:outline-none"
                    />
                  </div>

                  {error && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
                      {error}
                    </div>
                  )}

                  <div className="rounded-xl border border-[#c79a4b]/30 bg-[#fbf8f4] px-4 py-3 text-xs text-[#7a6a67]">
                    <Sparkles className="mr-1.5 inline h-3.5 w-3.5 text-[#c79a4b]" />
                    Consultation requests do not lock a regular salon slot; Imalka
                    will confirm availability and a bespoke quote with you.
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-full bg-[#c47b7e] px-6 py-3.5 text-sm font-medium text-white shadow-sm transition-all hover:bg-[#5b3034] disabled:opacity-60"
                  >
                    {submitting
                      ? "Sending Consultation Request..."
                      : "Request Bridal Consultation"}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
