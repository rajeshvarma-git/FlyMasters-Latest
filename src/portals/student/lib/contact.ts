/**
 * The Fly Masters phone number, once, for every call and WhatsApp button on the website and in the app.
 * If WhatsApp ever uses another line, change only the two WHATSAPP values.
 */
export const PHONE_DISPLAY = '+91 95021 27788';
export const PHONE_LINK = 'tel:+919502127788';
export const WHATSAPP_NUMBER = '919502127788';
export const WHATSAPP_DISPLAY = PHONE_DISPLAY;
export const whatsappLink = (text?: string) =>
  `https://wa.me/${WHATSAPP_NUMBER}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
