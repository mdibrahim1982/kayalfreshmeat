import { FREE_DELIVERY_FROM, DELIVERY_CHARGE } from "./App.jsx";
// Policy wording (English + Tamil). Each section: h = heading, p = paragraphs, ul = bullet points.
const F = FREE_DELIVERY_FROM, C = DELIVERY_CHARGE;
export const UPDATED = "December 2026";

export const POLICIES = {
  delivery: {
    en: { title: "Delivery Policy", sections: [
      { h: "Delivery area", p: ["We deliver within Kayalpatnam town only. The streets we cover are listed below (Zone 1, Zone 2 and Zone 3). If your street is not on the list, please call or WhatsApp us before ordering; we may be able to arrange it or you can choose home pickup."] },
      { h: "Delivery schedule", ul: [
        "Orders are taken from Monday to Saturday and delivered on Sunday morning, between 9:30 am and 11:30 am.",
        "The ordering window closes on Saturday at 9 pm. Orders placed after that are delivered on the next delivery date.",
        "On festival or special occasions we may announce a special delivery date. The date is always shown on the website, and you are asked to confirm it before you place the order."] },
      { h: "Delivery charge", ul: [
        `A flat delivery charge of ₹${C} is added to orders below ₹${F}.`,
        `Orders of ₹${F} and above are delivered free.`,
        "If you choose home pickup (collecting from our place), no delivery charge applies."] },
      { h: "Before delivery", ul: [
        "Please give a correct address, street, landmark and a working mobile number. First-time customers are asked to share their location so that the delivery person can find the house.",
        "Someone should be available to receive the order during the delivery time. Fresh meat should be refrigerated or cooked soon after delivery."] },
      { h: "Missed or failed delivery", p: ["If we cannot reach you or find the address, we will try to contact you by phone. If delivery is still not possible, the order may be cancelled and, if you have already paid online, it will be refunded as described in our Cancellation & Refund policy."] },
      { h: "Stock", p: ["Stock is limited each week. If an item sells out it is marked “Sold out” and cannot be ordered until the next week."] },
    ] },
    ta: { title: "டெலிவரி கொள்கை", sections: [
      { h: "டெலிவரி பகுதி", p: ["காயல்பட்டினம் நகருக்குள் மட்டுமே டெலிவரி செய்யப்படும். எங்கள் டெலிவரி தெருக்கள் கீழே பட்டியலிடப்பட்டுள்ளன (மண்டலம் 1, 2, 3). உங்கள் தெரு பட்டியலில் இல்லையெனில், ஆர்டர் செய்யும் முன் எங்களை அழைக்கவும் அல்லது WhatsApp செய்யவும்; அல்லது வீட்டில் வந்து பெற்றுக்கொள்ளும் (Home pickup) முறையைத் தேர்ந்தெடுக்கலாம்."] },
      { h: "டெலிவரி நேரம்", ul: [
        "திங்கள் முதல் சனி வரை முன்பதிவு; ஞாயிறு காலை 9:30 முதல் 11:30 வரை டெலிவரி.",
        "சனிக்கிழமை இரவு 9 மணிக்கு முன்பதிவு நிறைவடையும். அதன் பின் செய்யும் ஆர்டர்கள் அடுத்த டெலிவரி தேதியில் வழங்கப்படும்.",
        "பண்டிகை / சிறப்பு நாட்களில் சிறப்பு டெலிவரி தேதி அறிவிக்கப்படலாம். அந்தத் தேதி இணையதளத்தில் காட்டப்படும்; ஆர்டர் செய்யும் முன் அதை உறுதிசெய்ய வேண்டும்."] },
      { h: "டெலிவரி கட்டணம்", ul: [
        `₹${F}-க்கு குறைவான ஆர்டர்களுக்கு ₹${C} டெலிவரி கட்டணம் சேர்க்கப்படும்.`,
        `₹${F} மற்றும் அதற்கு மேல் உள்ள ஆர்டர்களுக்கு டெலிவரி இலவசம்.`,
        "வீட்டில் வந்து பெற்றுக்கொள்வதாக (Home pickup) தேர்ந்தெடுத்தால் டெலிவரி கட்டணம் இல்லை."] },
      { h: "டெலிவரிக்கு முன்", ul: [
        "சரியான முகவரி, தெரு, அடையாளம் மற்றும் செயல்பாட்டில் உள்ள மொபைல் எண்ணை வழங்கவும். புதிய வாடிக்கையாளர்கள் வீட்டைக் கண்டுபிடிக்க உதவ உங்கள் இருப்பிடத்தைப் பகிர வேண்டும்.",
        "டெலிவரி நேரத்தில் ஆர்டரைப் பெற ஒருவர் இருக்க வேண்டும். இறைச்சியை டெலிவரி ஆனவுடன் குளிர்சாதனப் பெட்டியில் வைக்கவும் அல்லது விரைவில் சமைக்கவும்."] },
      { h: "டெலிவரி செய்ய முடியாத நிலை", p: ["உங்களைத் தொடர்பு கொள்ள முடியாவிட்டால் அல்லது முகவரியைக் கண்டுபிடிக்க முடியாவிட்டால் தொலைபேசியில் தொடர்பு கொள்ள முயற்சிப்போம். அதன் பிறகும் டெலிவரி இயலாவிட்டால் ஆர்டர் ரத்து செய்யப்படலாம்; ஆன்லைனில் பணம் செலுத்தியிருந்தால், ரத்து & பணத்தைத் திரும்பப் பெறுதல் கொள்கைப்படி திருப்பித் தரப்படும்."] },
      { h: "இருப்பு", p: ["ஒவ்வொரு வாரமும் இருப்பு குறைவாகவே இருக்கும். ஒரு பொருள் விற்றுத் தீர்ந்தால் “விற்றுத் தீர்ந்தது” எனக் காட்டப்படும்; அடுத்த வாரம் வரை ஆர்டர் செய்ய இயலாது."] },
    ] },
  },
  refund: {
    en: { title: "Cancellation & Refund Policy", sections: [
      { h: "Why this policy", p: ["Our meat is fresh and prepared only for the orders we receive for each Sunday. Please read the points below before ordering."] },
      { h: "Cancelling an order", ul: [
        "You can cancel free of charge until the ordering window closes (Saturday 9 pm) and before we start preparing your order. To cancel, call or WhatsApp 7601 915355 or email kayalfreshmeat@gmail.com with your name and order ID.",
        "Once preparation has started, or after the window has closed, the order cannot be cancelled because fresh meat is cut and packed specially for you.",
        "We may cancel an order if an item is unavailable, if the address is outside our delivery area, or if we cannot reach you. We will inform you, and any amount you paid will be refunded in full."] },
      { h: "Problems with your order", p: ["If you receive a wrong item, a missing item or meat that is not fresh, please tell us on the day of delivery, within 2 hours of receiving it, by phone or WhatsApp (photos help). After checking, we will replace the item or refund its price."] },
      { h: "How refunds are made", ul: [
        "Refunds go back to the same payment method you used (for example the UPI account or card), unless you agree to another method.",
        "Online refunds usually reach your account within 5–7 working days after approval, depending on your bank.",
        "For Cash on Delivery orders nothing is charged in advance, so there is nothing to refund for a cancelled order."] },
      { h: "Not refundable", ul: [
        "Change of mind after preparation has started.",
        "Wrong address or phone number given by the customer, or nobody available to receive the order.",
        "Problems reported late, after the meat has been stored, cooked or partly used.",
        "Delivery charge once the order has been delivered."] },
    ] },
    ta: { title: "ரத்து & பணத்தைத் திரும்பப் பெறுதல் கொள்கை", sections: [
      { h: "இந்தக் கொள்கை ஏன்", p: ["எங்கள் இறைச்சி புதியது; ஒவ்வொரு ஞாயிறுக்கும் பெறப்பட்ட ஆர்டர்களுக்காக மட்டுமே தயார் செய்யப்படுகிறது. ஆர்டர் செய்யும் முன் கீழ்க்கண்டவற்றைப் படிக்கவும்."] },
      { h: "ஆர்டரை ரத்து செய்தல்", ul: [
        "முன்பதிவு நிறைவடையும் வரை (சனி இரவு 9 மணி) மற்றும் ஆர்டர் தயாரிக்கத் தொடங்கும் முன், கட்டணமின்றி ரத்து செய்யலாம். பெயர் மற்றும் ஆர்டர் எண்ணுடன் 7601 915355 எண்ணை அழைக்கவும் / WhatsApp செய்யவும் அல்லது kayalfreshmeat@gmail.com-க்கு மின்னஞ்சல் அனுப்பவும்.",
        "தயாரிப்பு தொடங்கிய பின் அல்லது முன்பதிவு நிறைவடைந்த பின், ஆர்டரை ரத்து செய்ய இயலாது; ஏனெனில் புதிய இறைச்சி உங்களுக்காகவே வெட்டி பேக் செய்யப்படுகிறது.",
        "பொருள் இல்லாதபோது, முகவரி எங்கள் டெலிவரி பகுதிக்கு வெளியே இருந்தால், அல்லது உங்களைத் தொடர்பு கொள்ள முடியாவிட்டால் நாங்கள் ஆர்டரை ரத்து செய்யலாம். அதை உங்களுக்குத் தெரிவிப்போம்; நீங்கள் செலுத்திய தொகை முழுமையாகத் திருப்பித் தரப்படும்."] },
      { h: "ஆர்டரில் குறை இருந்தால்", p: ["தவறான பொருள், குறைவான பொருள் அல்லது புதிதாக இல்லாத இறைச்சி வந்தால், டெலிவரி ஆன அதே நாளில், பெற்ற 2 மணி நேரத்திற்குள் தொலைபேசி / WhatsApp மூலம் தெரிவிக்கவும் (படங்கள் உதவும்). சரிபார்த்த பின் பொருளை மாற்றித் தருவோம் அல்லது அதன் விலையைத் திருப்பித் தருவோம்."] },
      { h: "பணம் எப்படித் திருப்பித் தரப்படும்", ul: [
        "நீங்கள் பயன்படுத்திய அதே முறைக்கே (எ.கா. UPI கணக்கு அல்லது கார்டு) பணம் திரும்பும்; வேறு முறைக்கு நீங்கள் ஒப்புக்கொண்டால் மட்டும் மாறும்.",
        "ஒப்புதலுக்குப் பிறகு, உங்கள் வங்கியைப் பொறுத்து, பொதுவாக 5–7 வேலை நாட்களில் ஆன்லைன் பணம் உங்கள் கணக்கில் சேரும்.",
        "Cash on Delivery ஆர்டர்களுக்கு முன்கூட்டியே பணம் எடுக்கப்படாததால், ரத்தான ஆர்டருக்குத் திருப்பித் தர ஏதுமில்லை."] },
      { h: "திருப்பித் தரப்படாதவை", ul: [
        "தயாரிப்பு தொடங்கிய பின் மனம் மாறுவது.",
        "வாடிக்கையாளர் தவறான முகவரி / தொலைபேசி எண் கொடுத்தது, அல்லது ஆர்டரைப் பெற யாரும் இல்லாதது.",
        "இறைச்சியை சேமித்த, சமைத்த அல்லது பகுதி பயன்படுத்திய பின் தாமதமாகத் தெரிவிக்கும் குறைகள்.",
        "டெலிவரி ஆன பிறகு டெலிவரி கட்டணம்."] },
    ] },
  },
  privacy: {
    en: { title: "Privacy Policy", sections: [
      { h: "Who we are", p: ["KAYAL FRESH MEAT, Kayalpatnam, Tamil Nadu. This policy explains what information we collect when you use our website to order, and how we use it."] },
      { h: "Information we collect", ul: [
        "Order details you enter: name, mobile number, delivery address, street/area, landmark, the items and quantities you order, and your payment choice.",
        "Your location pin, only if you tap the button to share it.",
        "Anonymous visit data: a random visitor ID, the pages viewed, the referring site, and device / browser type. This site does not read or store your IP address.",
        "We never ask for, see or store your card, UPI PIN or bank passwords. Payments are made through your own UPI app or a payment provider's secure page."] },
      { h: "How we use it", ul: [
        "To receive, prepare, deliver and confirm your order, and to contact you about it.",
        "To keep records of orders and payments, and to improve the website.",
        "We do not sell your information or use it for third-party advertising."] },
      { h: "Who can see it", p: ["Your details are kept in the business’s private Google Sheet and are seen only by our team and delivery staff who need them to fulfil orders. If we add online payments, the payment provider receives only what is needed to process your payment. We may share information if the law requires it."] },
      { h: "On your device", p: ["Your browser stores your language choice, your last-used order details (so you do not have to type them again) and an anonymous visitor ID. You can clear these anytime from your browser settings."] },
      { h: "Keeping it safe, and your choices", ul: [
        "We keep order records only as long as needed for business, accounting and legal reasons.",
        "You can ask us to show, correct or delete your information by calling 7601 915355 or emailing kayalfreshmeat@gmail.com.",
        "Our website is meant for adults placing food orders and is not directed at children."] },
      { h: "Changes", p: ["We may update this policy; the date at the top shows the latest version."] },
    ] },
    ta: { title: "தனியுரிமைக் கொள்கை", sections: [
      { h: "நாங்கள் யார்", p: ["KAYAL FRESH MEAT, காயல்பட்டினம், தமிழ்நாடு. எங்கள் இணையதளத்தில் ஆர்டர் செய்யும்போது நாங்கள் சேகரிக்கும் தகவல்கள் மற்றும் அவற்றை எவ்வாறு பயன்படுத்துகிறோம் என்பதை இந்தக் கொள்கை விளக்குகிறது."] },
      { h: "நாங்கள் சேகரிக்கும் தகவல்", ul: [
        "நீங்கள் உள்ளிடும் ஆர்டர் விவரங்கள்: பெயர், மொபைல் எண், டெலிவரி முகவரி, தெரு/பகுதி, அடையாளம், ஆர்டர் செய்த பொருட்கள் மற்றும் அளவு, பணம் செலுத்தும் முறை.",
        "இருப்பிடப் பகிர்வு பொத்தானை நீங்கள் தொட்டால் மட்டுமே உங்கள் இருப்பிட பின்.",
        "பெயர் குறிப்பிடாத வருகைத் தகவல்: தற்செயலான வருகையாளர் ஐடி, பார்த்த பக்கங்கள், எந்த தளத்திலிருந்து வந்தீர்கள், சாதனம் / உலாவி வகை. இந்த தளத்தில் உங்கள் IP முகவரியை நாங்கள் சேகரிப்பதில்லை.",
        "உங்கள் கார்டு, UPI PIN அல்லது வங்கி கடவுச்சொற்களை நாங்கள் கேட்கவோ, பார்க்கவோ, சேமிக்கவோ மாட்டோம். பணம் உங்கள் சொந்த UPI செயலி அல்லது பணம் செலுத்தும் சேவையின் பாதுகாப்பான பக்கம் மூலம் செலுத்தப்படும்."] },
      { h: "எவ்வாறு பயன்படுத்துகிறோம்", ul: [
        "ஆர்டரைப் பெற, தயாரிக்க, டெலிவரி செய்ய, உறுதிசெய்ய மற்றும் அது தொடர்பாக உங்களைத் தொடர்பு கொள்ள.",
        "ஆர்டர் மற்றும் பணம் செலுத்தல் பதிவுகளை வைத்திருக்க, இணையதளத்தை மேம்படுத்த.",
        "உங்கள் தகவலை நாங்கள் விற்க மாட்டோம்; மூன்றாம் தரப்பு விளம்பரத்திற்கும் பயன்படுத்த மாட்டோம்."] },
      { h: "யார் பார்க்க முடியும்", p: ["உங்கள் விவரங்கள் வணிகத்தின் தனிப்பட்ட Google Sheet-ல் வைக்கப்படும்; ஆர்டரை நிறைவேற்ற தேவைப்படும் எங்கள் குழுவினர் மற்றும் டெலிவரி ஊழியர்கள் மட்டுமே பார்ப்பார்கள். ஆன்லைன் பணம் செலுத்தும் வசதி சேர்த்தால், பணத்தைச் செயலாக்கத் தேவையான தகவலை மட்டுமே அந்த சேவை பெறும். சட்டம் கோரினால் தகவலைப் பகிரலாம்."] },
      { h: "உங்கள் சாதனத்தில்", p: ["உங்கள் உலாவி மொழித் தேர்வு, கடைசியாகப் பயன்படுத்திய ஆர்டர் விவரங்கள் (மீண்டும் தட்டச்சு செய்ய வேண்டாம் என்பதற்காக) மற்றும் பெயர் குறிப்பிடாத வருகையாளர் ஐடியைச் சேமிக்கும். இவற்றை உலாவி அமைப்புகளில் எப்போது வேண்டுமானாலும் அழிக்கலாம்."] },
      { h: "பாதுகாப்பு மற்றும் உங்கள் தேர்வுகள்", ul: [
        "ஆர்டர் பதிவுகள் வணிக, கணக்கு மற்றும் சட்டத் தேவைகளுக்கு அவசியமான காலம் வரை மட்டுமே வைக்கப்படும்.",
        "உங்கள் தகவலைப் பார்க்க, திருத்த அல்லது அழிக்க 7601 915355 எண்ணை அழைக்கவும் அல்லது kayalfreshmeat@gmail.com-க்கு மின்னஞ்சல் அனுப்பவும்.",
        "இந்த இணையதளம் உணவு ஆர்டர் செய்யும் பெரியவர்களுக்கானது; குழந்தைகளுக்காக அல்ல."] },
      { h: "மாற்றங்கள்", p: ["இந்தக் கொள்கையை நாங்கள் புதுப்பிக்கலாம்; மேலே உள்ள தேதி சமீபத்திய பதிப்பைக் காட்டும்."] },
    ] },
  },
  terms: {
    en: { title: "Terms & Conditions", sections: [
      { h: "About these terms", p: ["This website is run by KAYAL FRESH MEAT, Kayalpatnam, Tamil Nadu. By placing an order you agree to these terms, our Delivery Policy, Cancellation & Refund Policy and Privacy Policy."] },
      { h: "Products and prices", ul: [
        "Products, descriptions and prices are shown on the website in Indian Rupees (₹). Prices may change; the price at the time you place the order applies.",
        "Product pictures are for reference only and may differ slightly from the actual product.",
        "Items are limited each week and may sell out."] },
      { h: "Orders", ul: [
        "An order is confirmed when we accept it, which we may do by phone, WhatsApp or by delivering it. We may decline or cancel an order, for example if an item is unavailable or the address is outside our delivery area.",
        "You must give correct name, phone number and address. You confirm the delivery date shown on the site when you order."] },
      { h: "Payment", ul: [
        "You can pay by UPI (QR) or by Cash on Delivery. Other online payment options may be added later.",
        "The total shown at checkout is the amount payable, including any delivery charge."] },
      { h: "Delivery, cancellation and refunds", p: ["These are explained in our Delivery Policy and our Cancellation & Refund Policy, which form part of these terms."] },
      { h: "Food safety", p: ["Fresh meat is perishable. Please refrigerate it soon after delivery and cook it thoroughly before eating."] },
      { h: "Liability", p: ["We take care to supply fresh, good-quality meat. Our liability for any order is limited to the amount you paid for that order. We are not responsible for delays or failures caused by events outside our control, such as bad weather or power or network failure."] },
      { h: "Law", p: ["These terms are governed by the laws of India. Any dispute will be subject to the courts of Tamil Nadu."] },
      { h: "Changes", p: ["We may update these terms from time to time; the date at the top shows the latest version."] },
    ] },
    ta: { title: "விதிமுறைகள் & நிபந்தனைகள்", sections: [
      { h: "இந்த விதிமுறைகள் பற்றி", p: ["இந்த இணையதளத்தை KAYAL FRESH MEAT, காயல்பட்டினம், தமிழ்நாடு நடத்துகிறது. ஆர்டர் செய்வதன் மூலம் இந்த விதிமுறைகள், டெலிவரி கொள்கை, ரத்து & பணத்தைத் திரும்பப் பெறுதல் கொள்கை மற்றும் தனியுரிமைக் கொள்கையை ஏற்றுக்கொள்கிறீர்கள்."] },
      { h: "பொருட்கள் மற்றும் விலை", ul: [
        "பொருட்கள், விளக்கங்கள் மற்றும் விலைகள் இந்திய ரூபாயில் (₹) காட்டப்படும். விலை மாறலாம்; ஆர்டர் செய்யும் நேரத்தில் உள்ள விலையே பொருந்தும்.",
        "பொருட்களின் படங்கள் குறிப்புக்காக மட்டுமே; உண்மையான பொருளிலிருந்து சற்று மாறுபடலாம்.",
        "ஒவ்வொரு வாரமும் இருப்பு குறைவு; பொருட்கள் விற்றுத் தீரலாம்."] },
      { h: "ஆர்டர்கள்", ul: [
        "நாங்கள் ஏற்றுக்கொள்ளும்போது ஆர்டர் உறுதியாகும்; தொலைபேசி, WhatsApp அல்லது டெலிவரி மூலம் ஏற்கலாம். பொருள் இல்லாதபோது அல்லது முகவரி டெலிவரி பகுதிக்கு வெளியே இருந்தால் ஆர்டரை நிராகரிக்க / ரத்து செய்ய எங்களுக்கு உரிமை உண்டு.",
        "சரியான பெயர், தொலைபேசி எண் மற்றும் முகவரியை வழங்க வேண்டும். ஆர்டர் செய்யும்போது இணையதளத்தில் காட்டப்படும் டெலிவரி தேதியை உறுதிசெய்கிறீர்கள்."] },
      { h: "பணம் செலுத்துதல்", ul: [
        "UPI (QR) மூலம் அல்லது Cash on Delivery மூலம் செலுத்தலாம். பிற ஆன்லைன் பணம் செலுத்தும் வசதிகள் பின்னர் சேர்க்கப்படலாம்.",
        "செக்அவுட்டில் காட்டப்படும் மொத்தத் தொகை (டெலிவரி கட்டணம் உட்பட) செலுத்த வேண்டிய தொகை."] },
      { h: "டெலிவரி, ரத்து மற்றும் பணம் திருப்பம்", p: ["இவை எங்கள் டெலிவரி கொள்கை மற்றும் ரத்து & பணத்தைத் திரும்பப் பெறுதல் கொள்கையில் விளக்கப்பட்டுள்ளன; அவை இந்த விதிமுறைகளின் ஒரு பகுதி."] },
      { h: "உணவுப் பாதுகாப்பு", p: ["புதிய இறைச்சி விரைவில் கெடக்கூடியது. டெலிவரி ஆனவுடன் குளிர்சாதனப் பெட்டியில் வைத்து, சாப்பிடும் முன் நன்றாக வேகவைத்து சமைக்கவும்."] },
      { h: "பொறுப்பு", p: ["புதிய, தரமான இறைச்சியை வழங்க கவனம் செலுத்துகிறோம். எந்த ஆர்டருக்கும் எங்கள் பொறுப்பு, அந்த ஆர்டருக்கு நீங்கள் செலுத்திய தொகை வரை மட்டுமே. மோசமான வானிலை, மின்சாரம் அல்லது நெட்வொர்க் தடை போன்ற எங்கள் கட்டுப்பாட்டுக்கு அப்பாற்பட்ட காரணங்களால் ஏற்படும் தாமதம் அல்லது தோல்விக்கு நாங்கள் பொறுப்பல்ல."] },
      { h: "சட்டம்", p: ["இந்த விதிமுறைகள் இந்திய சட்டங்களுக்கு உட்பட்டவை. எந்த தகராறும் தமிழ்நாட்டு நீதிமன்றங்களின் அதிகார வரம்புக்கு உட்பட்டது."] },
      { h: "மாற்றங்கள்", p: ["இந்த விதிமுறைகளை அவ்வப்போது புதுப்பிக்கலாம்; மேலே உள்ள தேதி சமீபத்திய பதிப்பைக் காட்டும்."] },
    ] },
  },
};
