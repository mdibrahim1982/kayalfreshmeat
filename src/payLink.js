// Payment request sent to the customer on WhatsApp when the delivery person marks an order delivered
// while its payment is still pending (GPAY-PENDING / CASH-PENDING).
// The message carries the raw upi://pay link (payee, amount and order id filled in) so GPay opens directly.
// Some phones do not make upi:// text tappable in WhatsApp; payPageLink() (https .../#pay=amount_order) is kept as an alternative.
// Same payee as the QR on the order page (App.jsx).
export const UPI_ID = "fathma.ibrahm-1@okicici";            // change here if the payee ever changes
export const UPI_NAME = "Fathima Farzana s.j";
export const UPI_AID = "uGICAgIDNwczzAQ";
const BIZ = "KAYAL FRESH MEAT";

const cleanRef = s => String(s || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 30);
const cleanAmt = n => { const v = Math.round((Number(n) || 0) * 100) / 100; return v > 0 ? v : 0; };

// upi://pay link that opens GPay / PhonePe / Paytm with payee and amount filled in
export const upiUrl = (amount, ref) =>
  `upi://pay?pa=${UPI_ID}&pn=${encodeURIComponent(UPI_NAME)}&aid=${UPI_AID}&am=${cleanAmt(amount).toFixed(2)}&cu=INR` +
  (cleanRef(ref) ? `&tr=${cleanRef(ref)}&tn=${encodeURIComponent("Order ID " + cleanRef(ref))}` : "");

// https link of this site that WhatsApp makes tappable; the page opens the UPI app
export const payPageLink = (amount, ref) =>
  `${window.location.origin}${window.location.pathname}#pay=${cleanAmt(amount)}_${cleanRef(ref)}`;

// reads "#pay=450_W26122701" -> { amount, ref } (null if it is not a valid pay link)
export function parsePayHash(hash) {
  const m = /^#pay=(\d+(?:\.\d+)?)_([A-Za-z0-9]{0,30})$/.exec(hash || "");
  return m && Number(m[1]) > 0 ? { amount: Number(m[1]), ref: m[2] } : null;
}

const rupee = n => `₹${Number(n || 0).toLocaleString("en-IN")}`;
export const orderRef = en => en.orderId || en.id;

// Thank-you + payment request (Tamil, with an Arabic greeting and thanks)
export function payMessage(en) {
  const amt = rupee(en.total), link = upiUrl(en.total, orderRef(en));   // raw upi://pay link: opens GPay straight away, amount and order id filled in
  return [
    `السلام عليكم ورحمة الله وبركته`,
    `${en.name},`,
    `உங்கள் ${BIZ} ஆர்டர் டெலிவரி செய்யப்பட்டது. جزاك الله خيرا`,
    ``,
    `💰 செலுத்த வேண்டிய தொகை: *${amt}*`,
    `👇 ஜிபே (GPay) மூலம் செலுத்த இந்த இணைப்பைத் தொடுங்கள்:`,
    link,
    ``,
    `ஏற்கனவே செலுத்தியிருந்தால் இந்தச் செய்தியைப் புறக்கணிக்கவும்.`,
    `மீண்டும் ஆர்டர் செய்ய: ${window.location.origin}`,
  ].join("\n");
}
// Thank-you note for a customer who has already paid: thanks, a link to write a review, and the site link for more orders
export function thanksMessage(en) {
  const site = window.location.origin;
  return [
    `السلام عليكم ورحمة الله وبركته`,
    `${en.name},`,
    `உங்கள் ${BIZ} ஆர்டர் டெலிவரி செய்யப்பட்டது. جزاك الله خيرا`,
    ``,
    `✅ உங்கள் கட்டணம் பெறப்பட்டது.`,
    ``,
    `⭐ எங்கள் இறைச்சி, சேவை பிடித்திருந்தால் உங்கள் கருத்தை எழுதுங்கள்:`,
    `${site}/#write-review`,
    ``,
    `🥩 மீண்டும் ஆர்டர் செய்ய:`,
    site,
  ].join("\n");
}
const waTo = (en, text) => `https://wa.me/91${String(en.mobile || "").replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(text)}`;
export const waThanksUrl = en => waTo(en, thanksMessage(en));
export const canThank = en => /^\d{10}$/.test(String(en.mobile || "").replace(/\D/g, "").slice(-10));
export const waPayUrl = en => `https://wa.me/91${String(en.mobile || "").replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(payMessage(en))}`;
export const canRequestPay = en => /^\d{10}$/.test(String(en.mobile || "").replace(/\D/g, "").slice(-10)) && Number(en.total) > 0;
