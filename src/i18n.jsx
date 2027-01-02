import React, { createContext, useContext, useEffect, useState } from "react";

// ---------------------------------------------------------------------------------------------
// Site translations (Tamil = default, English).
// To change a sentence, edit it here. To add a language, add another block with the same keys.
// Placeholders such as {name} or {total} are filled in by t("key", { name: "..." }).
// NOTE: the WhatsApp order message, the Google-Sheet order data and the stock matching stay in
// Tamil on purpose (that is what the shop owner reads), so they are NOT part of this file.
// ---------------------------------------------------------------------------------------------
export const DICT = {
  ta: {
    langName: "தமிழ்",
    shop: "காயல் ஃப்ரெஷ் மீட்",
    pageTitle: "காயல் ஃப்ரெஷ் மீட்",
    metaDesc: "ஆட்டு இறைச்சி போன்ற பதத்தில் – காயல் ஃப்ரெஷ் மீட். திங்கள் முதல் சனி வரை முன்பதிவு, ஞாயிறு காலை டெலிவரி.",
    heroAlt: "காயல் ஃப்ரெஷ் மீட் – ஆட்டு இறைச்சி போன்ற பதத்தில்",
    langSwitchAria: "மொழியை மாற்று",

    // closed page
    closedTitle: "டெலிவரி நேரம் முடிவடைந்தது",
    closedMsg: "சனிக்கிழமை இரவு 9 மணி முதல் ஞாயிறு காலை 11.59 வரை டெலிவரி நேரம் மூடப்பட்டுள்ளது.",
    closedMsgEn: "Delivery window closed from 9 pm on Saturday night till Sunday morning 11.59",

    // notice + banner
    notice: "📅 திங்கள் முதல் சனி வரை முன்பதிவு · 🛵 ஞாயிறு காலை 8 – 10.30 டெலிவரி",
    nextDelivery: "அடுத்த டெலிவரி தேதி:",
    whatsappBtn: "💬 வாட்ஸ்அப்",
    footBulk1: "கல்யாண ஆடர், கேட்டரிங் ஆடர்",
    footBulk2: "மற்றும் அனைத்து நிகழ்ச்சிக்கு மொத்த ஆடர்கள் எடுக்கப்படும்.",
    footDelivery: "Delivery Charges Applicable",
    fabChat: "வாட்ஸ்அப்",
    slot: "காலை 8 – 10.30",
    deliveryLbl: "டெலிவரி:",

    // product menu / cards
    menuAria: "பொருட்கள் பட்டியல்",
    prevItems: "முந்தையவை",
    moreItems: "மேலும் பொருட்கள்",
    perKg: "கிலோ",
    qtyDec: "குறை",
    qtyInc: "கூட்டு",
    unitPcs: "பீஸ்",
    unitBtl: "பாட்டில்", unitBtls: "பாட்டில்", wasPrice: "பழைய விலை",
    newTag: "புதியது", pickleNewText: "புதிய எலும்பில்லா பீஃப் ஊறுகாய் வந்துவிட்டது! 100 கிராம் ₹90 • 250 கிராம் ₹225 • 500 கிராம் ₹450 – இப்போதே ஆர்டர் செய்யுங்கள்",
    unitPc: "பீஸ்",
    unitKg: "கிலோ",
    unitG: "கிராம்",
    toTopAria: "முதல் பொருளுக்குச் செல்ல",

    // disclaimers + footer
    discDeliveryHead: "டெலிவரி கட்டணம்:",
    discDelivery: "₹{limit} மதிப்பிற்கு குறைவான ஆர்டர்களுக்கு, ₹{fee} டெலிவரி சார்ஜ் சேர்க்கப்படும்.",
    discNoteHead: "குறிப்பு:",
    discNote: "பொருட்களின் படங்கள் குறிப்புக்காக மட்டுமே. அவை உண்மையான பொருட்கள் அல்ல.",
    footAlt: "தொடர்பு கொள்ள 7601 915355 – கல்யாண, கேட்டரிங் ஆடர்கள் மற்றும் டெலிவரி கட்டணம் பொருந்தும்",
    contact: "தொடர்புக்கு",
    street: "சிவன்கோவில் தெரு",
    street2: "(அரூஸிய்யா பள்ளி சமீபம்),",
    soldOut: "இந்த வாரம் விற்றுத் தீர்ந்தது",
    town: "காயல்பட்டினம்.",

    // cart bar + dialogs
    itemsCount: "{n} பொருட்கள்",
    itemsCountOne: "{n} பொருள்",
    total: "மொத்தம்",
    clearBtn: "🗑 அழிக்க",
    orderNow: "ஆர்டர் செய்ய →",
    dateAgreeLbl: "என் ஆர்டர் {date} அன்று மட்டுமே டெலிவரி செய்யப்படும் என்பதை அறிந்து ஒப்புக்கொள்கிறேன்",
    errDateAgree: "{date} அன்று டெலிவரி என்பதை ஒப்புக்கொண்டு பெட்டியைத் தேர்வு செய்யவும்.",
    dateChecking: "டெலிவரி தேதியைச் சரிபார்க்கிறோம்… ஒரு நொடியில் மீண்டும் முயற்சிக்கவும்.",
    dateBannerTitle: "இப்போதைய ஆர்டர்கள் {date} அன்று டெலிவரி செய்யப்படும்",
    dateAskTitle: "டெலிவரி தேதி குறித்த அறிவிப்பு",
    dateAskText: "இப்போது செய்யப்படும் ஆர்டர்கள் {date} அன்று மட்டுமே டெலிவரி செய்யப்படும். இந்த தேதி உங்களுக்கு சரிதானா?",
    dateOk: "சரி, தொடர்கிறேன்",
    dateWait: "வேண்டாம், காத்திருக்கிறேன்",
    storeClosedTitle: "கடை தற்காலிகமாக மூடப்பட்டுள்ளது",
    storeClosedMsg: "எதிர்பாராத சூழ்நிலை காரணமாக, எங்கள் சேவை அடுத்த வாரம் மீண்டும் தொடங்கும்.",
    askClearTitle: "எல்லா பொருட்களையும் நீக்கவா?",
    askClearText: "தேர்ந்தெடுத்த பொருட்கள் அனைத்தும் கூடையிலிருந்து நீக்கப்படும்.",
    no: "வேண்டாம்",
    yesRemove: "ஆம், நீக்கு",

    // calm loaders
    waitTitle: "காத்திருக்கவும், உங்கள் ஆர்டர் உறுதிசெய்யப்படுகிறது…",
    waitSub: "வாட்ஸ்அப் திறக்கும் வரை இந்தப் பக்கத்தை மூட வேண்டாம்.",
    stepSaved: "ஆர்டர் பதிவு",
    stepOpening: "வாட்ஸ்அப் திறக்கிறது",
    stepConfirm: "உறுதிசெய்தல்",
    waitNote: "கவலை வேண்டாம், உங்கள் ஆர்டர் பாதுகாப்பாக உள்ளது 💚",
    homeTitle: "முகப்புப் பக்கம் ஏற்றப்படுகிறது…",
    homeSub: "நன்றி! மீண்டும் சந்திப்போம்.",
    homeNote: "ஒரு நிமிடம் காத்திருக்கவும் 💚",
    payLoadTitle: "பணம் செலுத்தும் பக்கம் தயாராகிறது…",
    payLoadSub: "சற்று காத்திருக்கவும், விரைவில் தயாராகிவிடும்.",

    // checkout popup
    sheetDelivery: "🛵 டெலிவரி விவரங்கள்",
    sheetPay: "💳 பணம் செலுத்தி ஆர்டர் செய்ய",
    close: "மூடு",
    itemsValue: "பொருட்கள் மதிப்பு",
    deliveryCharge: "டெலிவரி கட்டணம்",
    removeBtn: "🗑 நீக்கு",
    removeAria: "நீக்கு",
    lblName: "பெயர் *",
    phName: "உங்கள் பெயர்",
    lblMobile: "மொபைல் (வாட்ஸ்அப்) *",
    phMobile: "10 இலக்க எண்",
    lblAddress: "வீட்டு எண் மற்றும் தெரு *",
    phAddress: "வீட்டு எண், தெருவின் பெயர்",
    lblArea: "ஊரு *",
    phArea: "ஊரு",
    areaDefault: "காயல்பட்டணம்",
    lblLandmark: "அடையாளம் *",
    phLandmark: "பள்ளிவாசல், கடை அருகில்",
    shareLoc: "📍 இருப்பிடத்தைப் பகிரவும்",
    locHelp: "டெலிவரி செய்பவர் எளிதாக வர உதவும்",
    locating: "இடம் எடுக்கப்படுகிறது…",
    locShared: "இடம் பகிரப்பட்டது",
    viewMap: "🧭 மேப்பில் பார்க்க",
    retake: "🔄 மீண்டும்",
    locRemove: "✕ நீக்கு",
    taking: "எடுக்கப்படுகிறது…",
    moreDetails: "+ கூடுதல் விவரங்கள் (விருப்பம்)",
    lblAlt: "மாற்று மொபைல் எண்",
    lblNotes: "சிறப்பு குறிப்புகள்",
    phNotes: "பீஸ் அளவு, சுத்தம் போன்றவை",
    payMethod: "பணம் செலுத்தும் முறை *",
    payOptUpi: "📲 ஜிபே / போன்பே",
    payOptCod: "💵 கேஷ் ஆன் டெலிவரி",
    codNote: "டெலிவரியின் போது ₹{total} பணமாகக் கொடுக்கவும்.",
    pickupQ: "ஹோம் பிக்அப்பா? (Is Home pickup?)",
    pickupYes: "🏠 ஆம், நானே எடுத்துக்கொள்கிறேன்",
    pickupNo: "🛵 இல்லை, டெலிவரி வேண்டும்",
    pickupNote: "ஹோம் பிக்அப்: டெலிவரி கட்டணம் இல்லை.",
    deliverChk: "🛵 வீட்டிற்கு டெலிவரி (டெலிவரி கட்டணம் சேர்க்கப்படும்: ₹{charge})",
    loadingBtn: "ஏற்றுகிறது…",
    placeOrder: "ஆர்டர் செய்ய",
    nextPay: "அடுத்து: பணம் செலுத்த →",
    gpayName: "ஜிபே",
    phonepeName: "போன்பே",
    qrAlt: "பணம் செலுத்த க்யூஆர் கோடு",
    payeeName: "பெயர்",
    payeeMobile: "மொபைல்",
    orderNo: "ஆர்டர் எண்",
    lblPayMobile: "பணம் செலுத்திய மொபைல் எண் (ஜிபே / போன்பே) – 10 இலக்கம் *",
    phPayMobile: "எ.கா. 9876543210",
    paidChk: "₹{total} பணம் செலுத்திவிட்டேன்.",
    sendOrder: "📲 ஆர்டர் செய்ய",
    back: "← பின்செல்",

    // thank-you screen
    thanks: "நன்றி, {name}!",
    orderRecorded: "உங்கள் ஆர்டர் பதிவு செய்யப்பட்டது. ",
    thanksBlocked: "கீழே உள்ள “வாட்ஸ்அப் திறக்க” பொத்தானை அழுத்தி செய்தியை அனுப்பவும். ",
    thanksCod: "செய்தியை அனுப்பி ஆர்டரை உறுதிசெய்யவும்.",
    thanksPaid: "செய்தியை அனுப்பி, பணம் செலுத்திய ஸ்கிரீன்ஷாட்டையும் பகிர்ந்து உறுதிசெய்யவும்.",
    newOrder: "புதிய ஆர்டர்",
    openWa: "வாட்ஸ்அப் திறக்க",
    returning: "சில விநாடிகளில் முகப்புப் பக்கத்திற்குத் திரும்புகிறது…",

    // messages / errors
    errName: "பெயர் அவசியம்.",
    errMobile: "சரியான 10 இலக்க மொபைல் எண்ணை உள்ளிடவும்.",
    errAddress: "வீட்டு எண் மற்றும் தெரு அவசியம்.",
    errArea: "ஊரு அவசியம்.",
    errLandmark: "அடையாளம் அவசியம்.",
    errSave: "ஆர்டரைச் சேமிக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.",
    errUpdate: "ஆர்டர் புதுப்பிக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.",
    stockErr: "{name}: இந்த வாரம் மீதமுள்ள அளவு {remaining}. நீங்கள் தேர்ந்தெடுத்த அளவு {qty}. அளவைக் குறைத்து மீண்டும் முயற்சிக்கவும்.",
    locRequired: "📍 முதல் ஆர்டர் – இருப்பிடத்தைப் பகிர்வது கட்டாயம்",
    errLocation: "முதல் ஆர்டருக்கு இருப்பிடத்தைப் பகிரவும் (கட்டாயம்). பிறகு ஆர்டர் செய்யலாம்.",
    geoNo: "இந்த போனில் இடத்தைப் பகிர முடியவில்லை. பரவாயில்லை – முகவரியுடன் ஆர்டரைத் தொடரலாம்.",
    geoDenied: "இடம் பகிரப்படவில்லை. பரவாயில்லை – முகவரியுடன் ஆர்டரைத் தொடரலாம்.",
    geoFail: "இடத்தைக் கண்டுபிடிக்க முடியவில்லை. மீண்டும் முயற்சிக்கலாம் அல்லது முகவரியுடன் ஆர்டரைத் தொடரலாம்.",
  },

  en: {
    langName: "English",
    shop: "Kayal Fresh Meat",
    pageTitle: "Kayal Fresh Meat",
    metaDesc: "Mutton-like tenderness – Kayal Fresh Meat. Pre-book Monday to Saturday, Sunday morning delivery.",
    heroAlt: "Kayal Fresh Meat – mutton-like tenderness",
    langSwitchAria: "Change language",

    closedTitle: "Delivery window closed",
    closedMsg: "Delivery window closed from 9 pm on Saturday night till Sunday morning 11.59",
    closedMsgEn: "",

    notice: "📅 Pre-book Monday to Saturday · 🛵 Sunday delivery 8 – 10.30 am",
    nextDelivery: "Next delivery date:",
    whatsappBtn: "💬 WhatsApp",
    footBulk1: "Wedding & Catering Orders",
    footBulk2: "and Bulk Orders for All Events Accepted.",
    footDelivery: "Delivery Charges Applicable",
    fabChat: "WhatsApp",
    slot: "8 – 10.30 am",
    deliveryLbl: "Delivery:",

    menuAria: "Product list",
    prevItems: "Previous",
    moreItems: "More products",
    perKg: "kg",
    qtyDec: "Decrease",
    qtyInc: "Increase",
    unitPcs: "pcs",
    unitBtl: "bottle", unitBtls: "bottles", wasPrice: "Was",
    newTag: "NEW", pickleNewText: "New! Boneless Beef Pickle is here – 100 g ₹90 • 250 g ₹225 • 500 g ₹450 – order now",
    unitPc: "pc",
    unitKg: "kg",
    unitG: "g",
    toTopAria: "Go to the first product",

    discDeliveryHead: "Delivery charge:",
    discDelivery: "A ₹{fee} delivery charge is added to orders below ₹{limit}.",
    discNoteHead: "Note:",
    discNote: "Product pictures are for reference only. They are not the actual products.",
    footAlt: "Contact 7601 915355 – wedding orders, catering orders and all events accepted. Delivery charges applicable",
    contact: "Contact us",
    street: "Sivankovil Street",
    street2: "(near Aroosiyyah Palli),",
    soldOut: "SOLD OUT FOR THIS WEEK",
    town: "Kayalpattinam.",

    itemsCount: "{n} items",
    itemsCountOne: "{n} item",
    total: "Total",
    clearBtn: "🗑 Clear",
    orderNow: "Place order →",
    dateAgreeLbl: "I understand my order will be delivered only on {date}",
    errDateAgree: "Please tick the box to confirm delivery on {date}.",
    dateChecking: "Checking the delivery date… please try again in a moment.",
    dateBannerTitle: "Orders placed now will be delivered on {date}",
    dateAskTitle: "A note about the delivery date",
    dateAskText: "Orders placed now can only be delivered on {date}. Are you fine with that date?",
    dateOk: "Yes, continue",
    dateWait: "No, I'll wait",
    storeClosedTitle: "We are temporarily closed",
    storeClosedMsg: "Due to unforeseen circumstances, we shall resume operation/service by next week.",
    askClearTitle: "Remove all items?",
    askClearText: "All the selected items will be removed from your basket.",
    no: "No",
    yesRemove: "Yes, remove",

    waitTitle: "Please wait, your order is being confirmed…",
    waitSub: "Please don't close this page until WhatsApp opens.",
    stepSaved: "Order saved",
    stepOpening: "Opening WhatsApp",
    stepConfirm: "Confirmation",
    waitNote: "Don't worry, your order is safe 💚",
    homeTitle: "Loading the home page…",
    homeSub: "Thank you! See you again.",
    homeNote: "Just a moment 💚",
    payLoadTitle: "Getting the payment page ready…",
    payLoadSub: "Please wait, it will be ready in a moment.",

    sheetDelivery: "🛵 Delivery details",
    sheetPay: "💳 Pay & place order",
    close: "Close",
    itemsValue: "Items total",
    deliveryCharge: "Delivery charge",
    removeBtn: "🗑 Remove",
    removeAria: "Remove",
    lblName: "Name *",
    phName: "Your name",
    lblMobile: "Mobile (WhatsApp) *",
    phMobile: "10-digit number",
    lblAddress: "Door number and street *",
    phAddress: "Door number, street name",
    lblArea: "Town *",
    phArea: "Town",
    areaDefault: "Kayalpattinam",
    lblLandmark: "Landmark *",
    phLandmark: "Near the mosque, shop, etc.",
    shareLoc: "📍 Share my location",
    locHelp: "Helps the delivery person find you easily",
    locating: "Getting your location…",
    locShared: "Location shared",
    viewMap: "🧭 View on map",
    retake: "🔄 Retake",
    locRemove: "✕ Remove",
    taking: "Getting…",
    moreDetails: "+ More details (optional)",
    lblAlt: "Alternate mobile number",
    lblNotes: "Special instructions",
    phNotes: "Piece size, cleaning, etc.",
    payMethod: "Payment method *",
    payOptUpi: "📲 GPay / PhonePe",
    payOptCod: "💵 Cash on Delivery",
    codNote: "Please pay ₹{total} in cash at the time of delivery.",
    pickupQ: "Is Home pickup?",
    pickupYes: "🏠 Yes, I will pick it up",
    pickupNo: "🛵 No, deliver it",
    pickupNote: "Home pickup – no delivery charge.",
    deliverChk: "🛵 Deliver to my home (delivery charge added: ₹{charge})",
    loadingBtn: "Loading…",
    placeOrder: "Place order",
    nextPay: "Next: pay →",
    gpayName: "GPay",
    phonepeName: "PhonePe",
    qrAlt: "QR code for payment",
    payeeName: "Name",
    payeeMobile: "Mobile",
    orderNo: "Order no.",
    lblPayMobile: "Mobile number used for payment (GPay / PhonePe) – 10 digits *",
    phPayMobile: "e.g. 9876543210",
    paidChk: "I have paid ₹{total}.",
    sendOrder: "📲 Place order",
    back: "← Back",

    thanks: "Thank you, {name}!",
    orderRecorded: "Your order has been recorded. ",
    thanksBlocked: "Tap the “Open WhatsApp” button below to send the message. ",
    thanksCod: "Send the message to confirm your order.",
    thanksPaid: "Send the message and also share your payment screenshot to confirm.",
    newOrder: "New order",
    openWa: "Open WhatsApp",
    returning: "Returning to the home page in a few seconds…",

    errName: "Name is required.",
    errMobile: "Please enter a valid 10-digit mobile number.",
    errAddress: "Door number and street are required.",
    errArea: "Town is required.",
    errLandmark: "Landmark is required.",
    errSave: "Could not save the order. Please try again.",
    errUpdate: "Could not update the order. Please try again.",
    stockErr: "{name}: only {remaining} left this week. You selected {qty}. Please reduce the quantity and try again.",
    locRequired: "📍 First order – sharing your location is required",
    errLocation: "Please share your location for your first order (required), then place the order.",
    geoNo: "Your phone can't share the location. No problem – you can continue with your address.",
    geoDenied: "Location was not shared. No problem – you can continue with your address.",
    geoFail: "Couldn't find your location. You can try again or continue with your address.",
  },
};

// Product names shown to the customer in English. (The Tamil names stay the source of truth for
// orders, the sheet and the weekly stock, so only the display text is translated here.)
export const PRODUCT_EN = {
  beef: { name: "Beef" },
  thanikari: { name: "Boneless Meat" },
  kottu: { name: "Minced Meat" },
  liver: { name: "Liver" },
  brain: { name: "Brain", variants: { "brain-s": "Small", "brain-l": "Large" } },
  spleen: { name: "Spleen (Palkuthi)", variants: { "spleen-s": "Small (60–80 g)", "spleen-l": "Large (160–190 g)" } },
  kudal: { name: "Intestine" },
  combo: { name: "Combo Pack", sub: "Liver + Maanga + Kidney", ribbon: "New" },
  pickle: { name: "Boneless Beef Pickle", sub: "Homemade · No preservatives", ribbon: "New", variants: { "pickle-100": "100 g", "pickle-250": "250 g", "pickle-500": "500 g" } },
  tail: { name: "Tail", sub: "Best for soup preparation", variants: { "tail-s": "Small", "tail-l": "Large" } },
};

// Customer reviews section texts
export const REV = {
  ta: {
    title: "வாடிக்கையாளர் கருத்துகள்", none: "இன்னும் கருத்துகள் இல்லை. முதல் கருத்தை நீங்கள் எழுதுங்கள்!", loading: "ஏற்றுகிறது…",
    outOf: "5-க்கு", count: n => `${n} கருத்துகள்`, more: "மேலும் காட்டு", anon: "வாடிக்கையாளர்",
    formTitle: "உங்கள் கருத்தை எழுதுங்கள்", rate: "உங்கள் மதிப்பீடு", stars: ["மிகவும் மோசம்", "மோசம்", "சுமார்", "நன்று", "மிக நன்று"],
    name: "உங்கள் பெயர் (விருப்பம்)", namePh: "பெயர்", msg: "உங்கள் கருத்து", msgPh: "எங்கள் இறைச்சி, டெலிவரி பற்றி எழுதுங்கள்…",
    link: "கருத்து எழுத", editLink: n => `என் கருத்தைத் திருத்த (${n} வாய்ப்பு)`, editTitle: "உங்கள் கருத்தைத் திருத்துங்கள்", editNote: n => `இதை இன்னும் ${n} முறை திருத்தலாம். திருத்திய கருத்து மீண்டும் சரிபார்க்கப்பட்ட பின்பே காட்டப்படும்.`, saveEdit: "மாற்றத்தைச் சேமி", thanksEdit: "மாற்றம் சேமிக்கப்பட்டது. சரிபார்த்த பின் கருத்து இங்கு காட்டப்படும்.", errLimit: "இந்தக் கருத்தை ஏற்கெனவே 2 முறை திருத்திவிட்டீர்கள்.", errEditNA: "இந்தக் கருத்தை இனி திருத்த இயலாது (அது நீக்கப்பட்டிருக்கலாம்).",  topTitle: "சிறந்த கருத்துகள்", allTitle: "அனைத்து கருத்துகள்", starTitle: n => `${n} நட்சத்திர கருத்துகள்`, seeAll: "அனைத்து கருத்துகளையும் பார்க்க", trBtn: "தமிழில் மொழிபெயர்", trOrig: "மூலத்தைப் பார்க்க", trBusy: "மொழிபெயர்க்கிறது…", trErr: "முடியவில்லை, மீண்டும் தொட்டுப் பார்க்கவும்", readMore: "மேலும் படிக்க", readLess: "சுருக்கு", prev: "முந்தைய கருத்து", next: "அடுத்த கருத்து", backTop: "சிறந்த கருத்துகள்", byStar: "நட்சத்திரம் வாரியாக", hint: "ஒரு நட்சத்திர வரிசையைத் தொட்டு அந்த மதிப்பீட்டின் கருத்துகளைப் பாருங்கள்", street: "தெரு பெயர் (விருப்பம்)", streetPh: "தெருவின் பெயரைத் தட்டச்சு செய்யவும்", close: "மூடு", thanksTitle: "நன்றி!", send: "கருத்தை அனுப்பு", cancel: "வேண்டாம், மூடு", sending: "அனுப்புகிறது…", open: "✍️ கருத்து எழுத",
    errRate: "நட்சத்திர மதிப்பீட்டைத் தேர்ந்தெடுக்கவும்.", errMsg: "உங்கள் கருத்தை எழுதவும்.", errLinks: "இணைப்புகளைச் சேர்க்க வேண்டாம்.",
    errFast: "சற்று முன்புதான் கருத்து அனுப்பினீர்கள். சில நிமிடம் கழித்து முயற்சிக்கவும்.", errNet: "அனுப்ப முடியவில்லை. இணையத்தைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.",
    thanks: "நன்றி! உங்கள் கருத்து பெறப்பட்டது. சரிபார்த்த பின் இங்கு காட்டப்படும். இந்தப் பக்கத்தைப் புதுப்பிக்கும் / மூடும் வரை 2 முறை திருத்தலாம்.",
  },
  en: {
    title: "Customer Reviews", none: "No reviews yet. Be the first to write one!", loading: "Loading…",
    outOf: "out of 5", count: n => (n === 1 ? "1 review" : `${n} reviews`), more: "Show more", anon: "Customer",
    formTitle: "Write your review", rate: "Your rating", stars: ["Very poor", "Poor", "Okay", "Good", "Excellent"],
    name: "Your name (optional)", namePh: "Name", msg: "Your review", msgPh: "Tell us about our meat and delivery…",
    link: "Write review", editLink: n => `Edit my review (${n} left)`, editTitle: "Edit your review", editNote: n => `You can edit this ${n} more time${n === 1 ? "" : "s"}. An edited review is checked again before it is shown.`, saveEdit: "Save changes", thanksEdit: "Changes saved. Your review will appear here after we check it.", errLimit: "You have already edited this review 2 times.", errEditNA: "This review can no longer be edited (it may have been removed).",  topTitle: "Top reviews", allTitle: "All reviews", starTitle: n => `${n}-star reviews`, seeAll: "See all reviews", trBtn: "Translate to English", trOrig: "Show original", trBusy: "Translating…", trErr: "Could not translate, tap to retry", readMore: "Read more", readLess: "Show less", prev: "Previous review", next: "Next review", backTop: "Top reviews", byStar: "Reviews by star rating", hint: "Tap a star row to see only those reviews", street: "Street name (optional)", streetPh: "Start typing your street…", close: "Close", thanksTitle: "Thank you!", send: "Submit review", cancel: "No thanks, close", sending: "Sending…", open: "✍️ Write a review",
    errRate: "Please choose a star rating.", errMsg: "Please write your review.", errLinks: "Please do not add links.",
    errFast: "You just sent a review. Please try again in a few minutes.", errNet: "Could not send. Please check your internet and try again.",
    thanks: "Thank you! We received your review. It will appear here after we check it. You can edit it up to 2 times until you refresh or leave this page.",
  },
};

// Short product descriptions shown on each product card
export const PROD_DESC = {
  beef: { ta: "புதிய பீஃப் கறி, கிலோ கணக்கில். 250, 350 கிராமும் கிடைக்கும்.", en: "Fresh beef curry cut, sold by the kg. 250 g and 350 g also available." },
  thanikari: { ta: "எலும்பில்லா தனி இறைச்சி, கிலோ கணக்கில். 350 கிராமும் கிடைக்கும்.", en: "Boneless meat only, sold by the kg. 350 g also available." },
  kottu: { ta: "கொத்துக்கறி (கீமா) – புதிதாக அரைத்த இறைச்சி, கிலோ கணக்கில். 350 கிராமும் கிடைக்கும்.", en: "Freshly minced meat (keema), sold by the kg. 350 g also available." },
  liver: { ta: "புதிய ஈரல், கிலோ கணக்கில்.", en: "Fresh liver, sold by the kg." },
  brain: { ta: "புதிய மூளை, எண்ணிக்கையில் (சிறியது / பெரியது).", en: "Fresh brain, sold per piece (small / large)." },
  spleen: { ta: "புதிய பல்குத்தி (மண்ணீரல்), எண்ணிக்கையில் (சிறியது / பெரியது).", en: "Fresh spleen (palkuthi), sold per piece (small / large)." },
  kudal: { ta: "சுத்தம் செய்த புதிய குடல், குறைந்தது 250 கிராம்.", en: "Fresh intestine, minimum 250 g." },
  combo: { ta: "ஈரல், மாங்கா மற்றும் கிட்னி சேர்ந்த காம்போ பேக், கிலோ கணக்கில்.", en: "Combo pack of liver, maanga and kidney, sold by the kg." },
  pickle: { ta: "வீட்டில் தயாரித்த எலும்பில்லா பீஃப் ஊறுகாய், பாதுகாப்புப் பொருள் இல்லை. 100, 250, 500 கிராம் பாட்டில்களில்.", en: "Homemade boneless beef pickle with no preservatives, in 100 g, 250 g and 500 g bottles." },
  tail: { ta: "சூப் தயாரிக்க ஏற்ற வால், எண்ணிக்கையில் (சிறியது / பெரியது).", en: "Tail, ideal for soup, sold per piece (small / large)." },
};

const KEY = "kfm-lang";
const fill = (s, params) => (params ? s.replace(/\{(\w+)\}/g, (m, k) => (params[k] !== undefined ? params[k] : m)) : s);

const LangCtx = createContext({ lang: "ta", setLang: () => {}, t: (k, p) => fill(DICT.ta[k] || k, p) });

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try { const v = localStorage.getItem(KEY); return v === "en" || v === "ta" ? v : "ta"; } catch (e) { return "ta"; }
  });
  const setLang = (l) => {
    setLangState(l);
    try { localStorage.setItem(KEY, l); } catch (e) { /* private mode: keep it for this visit only */ }
  };
  const t = (k, p) => fill((DICT[lang] && DICT[lang][k]) ?? DICT.ta[k] ?? k, p);

  // keep <html lang>, the tab title and the search-engine description in the chosen language
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = t("pageTitle");
    const m = document.querySelector('meta[name="description"]');
    if (m) m.setAttribute("content", t("metaDesc"));
  }, [lang]);

  return <LangCtx.Provider value={{ lang, setLang, t }}>{children}</LangCtx.Provider>;
}

export const useI18n = () => useContext(LangCtx);

// Small "தமிழ் | English" switch
export function LangSwitch({ className = "" }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div className={"langsw " + className} role="group" aria-label={t("langSwitchAria")}>
      {["ta", "en"].map(l => (
        <button key={l} type="button" className={lang === l ? "on" : ""} aria-pressed={lang === l} onClick={() => setLang(l)}>
          {DICT[l].langName}
        </button>
      ))}
    </div>
  );
}
