import { formatLkr, formatTime12h } from "./timezone.ts";

export function normalizeSriLankaPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("94")) return digits;
  if (digits.startsWith("0") && digits.length === 10) {
    return `94${digits.slice(1)}`;
  }
  if (digits.length === 9) {
    return `94${digits}`;
  }
  return digits;
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const normalized = normalizeSriLankaPhone(phone);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export interface WhatsAppAppointmentInfo {
  booking_ref: string;
  customer_name: string;
  customer_whatsapp: string;
  appointment_date: string;
  start_time: string;
  total_estimated_lkr: number;
  services: string[];
}

export function buildOwnerBookingNotificationUrl(
  salonWhatsApp: string,
  booking: WhatsAppAppointmentInfo
): string {
  const text = [
    `New Appointment Request — Salon Ima & Bridal`,
    `Ref: ${booking.booking_ref}`,
    `Customer: ${booking.customer_name}`,
    `WhatsApp: ${booking.customer_whatsapp}`,
    `Date: ${booking.appointment_date}`,
    `Time: ${formatTime12h(booking.start_time)}`,
    `Services: ${booking.services.join(", ")}`,
    `Estimated Total: ${formatLkr(booking.total_estimated_lkr)} (Pay at salon)`,
    `Status: Pending Approval`,
  ].join("\n");

  return buildWhatsAppUrl(salonWhatsApp, text);
}

export function buildCustomerStatusWhatsAppUrl(
  template: "confirmed" | "declined" | "rescheduled" | "reminder",
  booking: WhatsAppAppointmentInfo
): string {
  const servicesList = booking.services.join(", ");
  const timeFormatted = formatTime12h(booking.start_time);
  const priceFormatted = formatLkr(booking.total_estimated_lkr);

  if (template === "confirmed") {
    return buildWhatsAppUrl(
      booking.customer_whatsapp,
      [
        `Hello ${booking.customer_name},`,
        `Your appointment at Salon Ima & Bridal has been confirmed!`,
        ``,
        `Appointment details`,
        `Reference: ${booking.booking_ref}`,
        `Date: ${booking.appointment_date}`,
        `Time: ${timeFormatted}`,
        `Services: ${servicesList}`,
        `Estimated price: ${priceFormatted}`,
        ``,
        `We look forward to seeing you!`,
        `Thank you for choosing Salon Ima & Bridal.`,
      ].join("\n")
    );
  }

  if (template === "declined") {
    return buildWhatsAppUrl(
      booking.customer_whatsapp,
      [
        `Hello ${booking.customer_name},`,
        `Thank you for reaching out to Salon Ima & Bridal (Ref: ${booking.booking_ref}).`,
        `Unfortunately, we are unable to accommodate your requested slot on ${booking.appointment_date} at ${timeFormatted}.`,
        `Please reply to this message and we will gladly help find the nearest available time for you.`,
      ].join("\n")
    );
  }

  if (template === "rescheduled") {
    return buildWhatsAppUrl(
      booking.customer_whatsapp,
      [
        `Hello ${booking.customer_name},`,
        `Your appointment at Salon Ima & Bridal has been updated.`,
        ``,
        `Updated Appointment Details`,
        `Reference: ${booking.booking_ref}`,
        `New Date: ${booking.appointment_date}`,
        `New Time: ${timeFormatted}`,
        `Services: ${servicesList}`,
        `Estimated price: ${priceFormatted}`,
        ``,
        `Please let us know if you need any further adjustments!`,
      ].join("\n")
    );
  }

  return buildWhatsAppUrl(
    booking.customer_whatsapp,
    [
      `Hello ${booking.customer_name},`,
      `This is a gentle reminder for your upcoming appointment at Salon Ima & Bridal.`,
      `Date: ${booking.appointment_date}`,
      `Time: ${timeFormatted}`,
      `Services: ${servicesList}`,
      `We look forward to welcoming you in Avissawella!`,
    ].join("\n")
  );
}

export function buildBridalConsultationWhatsAppUrl(
  targetPhone: string,
  details: {
    consultation_ref: string;
    customer_name: string;
    bridal_service_type: string;
    wedding_date: string;
    event_location: string;
    preferred_consultation_date: string;
  },
  direction: "to_salon" | "to_customer"
): string {
  if (direction === "to_salon") {
    return buildWhatsAppUrl(
      targetPhone,
      [
        `New Bridal Consultation Request — Salon Ima & Bridal`,
        `Ref: ${details.consultation_ref}`,
        `Bride / Client: ${details.customer_name}`,
        `Service: ${details.bridal_service_type}`,
        `Wedding Date: ${details.wedding_date}`,
        `Event Location: ${details.event_location}`,
        `Preferred Consultation: ${details.preferred_consultation_date}`,
      ].join("\n")
    );
  }

  return buildWhatsAppUrl(
    targetPhone,
    [
      `Hello ${details.customer_name},`,
      `Thank you for your Bridal Consultation Request (${details.consultation_ref}) with Salon Ima & Bridal.`,
      `We would love to discuss your ${details.bridal_service_type} for ${details.wedding_date} at ${details.event_location}.`,
      `Let's confirm your consultation on ${details.preferred_consultation_date}!`,
    ].join("\n")
  );
}
