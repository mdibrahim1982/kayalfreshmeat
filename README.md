# KAYAL FRESH MEAT - Vite + React

## Run locally
Requires Node.js 18+ (https://nodejs.org).

    npm install
    npm run dev        # opens http://localhost:5173

Windows: double-click `start.bat`. Mac/Linux: run `./start.sh`.

## Build for hosting
    npm run build      # output in dist/ (upload to Netlify, GitHub Pages, Cloudflare Pages)

## Edit shop details
Top of `src/App.jsx`: `SHOP`, `PHONE`, `WA`, `PAYEE` and the `PRODUCTS` list (prices).

## Product photos
Illustrations are shown by default. To use real photos, add files named after the product id into `src/assets/products/`
(`beef`, `kottu`, `liver`, `brain`, `spleen`, `kudal`, `kidney`, `combo`) as .jpg / .png / .webp. They are picked up automatically.

## WhatsApp / social link preview
1. Deploy the built site (`npm run build`, upload `dist/`).
2. Edit `.env` and set `VITE_SITE_URL` to the real address, e.g. `https://kayalfreshmeat.netlify.app`, then build again.
3. The preview image is `public/og-image.png`; the browser icon is `public/favicon.png`.
WhatsApp caches previews, so a link shared earlier may keep the old preview for a while.

## Automatic order capture (no customer action)
WhatsApp cannot be sent automatically from a web page, so each order is also saved silently the moment the customer
taps "அடுத்து: பணம் செலுத்த" (status: பணம் நிலுவை, then updated to பணம் செலுத்தப்பட்டது with the 10-digit paying mobile number). Setup (free):
1. Create a Google Sheet > Extensions > Apps Script, paste `order-capture/google-apps-script.gs`.
2. Deploy > New deployment > Web app (Execute as: Me, Access: Anyone) and copy the URL.
3. Put the URL in `.env` as `VITE_ORDER_ENDPOINT=...`, then rebuild.
Every order then appears as a new row in the sheet (and can email you if you enable the MailApp line).

## Visitor Activity Monitor (website analytics)
Counts page views and unique visitors and keeps an anonymous activity log. Data is stored in your Google Sheet by the
Apps Script backend. **No IP addresses, names or phone numbers are stored.**

**Sheets (created automatically)**
- `Website Analytics` - A:D daily summary (Date, Page Views, Unique Visitors, New Visitors); F:K one row per anonymous Visitor ID; M:N control block (lifetime page views, reset markers).
- `Website Analytics Log` - one row per page view: date, time (IST), visitor ID, source, UTM source/medium/campaign, referrer domain + URL, page, device, browser, OS, city, region, country, new visitor, first visit today.
- `Orders` and `Products` are never touched.

**Counting rules**
- Every page load / refresh / reopen = 1 page view. The admin page is never counted.
- Visitor ID is a random ID kept in the browser (`localStorage`). Same ID = 1 unique per calendar day (Asia/Kolkata) and 1 unique overall. Another browser/device or cleared storage = a new visitor.

**Setup**
1. Paste the updated `order-capture/google-apps-script.gs` into Apps Script.
2. Project Settings > Script properties > add `ANALYTICS_ADMIN_KEY` (a long secret). It lives only there - never in the code, the website bundle, a URL or browser storage.
3. Deploy > Manage deployments > Edit > New version > Deploy (same URL). Redeploy the website.

**Dashboard:** open `https://<your-site>/#admin`, enter the admin key (kept in memory only; re-enter after a refresh). Shows today's / lifetime page views and unique visitors, today's traffic sources, daily history, recent activity, a tagged-link builder, CSV export and the reset buttons.
- **Export** (activity log and daily statistics as CSV) - do this before resetting.
- **Reset today's counts** - today's views/unique go to 0; earlier days, the log and lifetime totals stay.
- **Reset all analytics** - deletes daily history, visitor list, lifetime totals and the log. Must type `RESET ALL ANALYTICS`; checked on the server.
All admin actions are verified on the server with the Script-property key (10 wrong tries block further attempts for 10 minutes).

**Traffic sources**
Order of detection: UTM tag (`utm_source`) > referrer > in-app browser (Instagram / Facebook apps) > Direct. Sources: WhatsApp, Google, Facebook, Instagram, Direct, Other.
WhatsApp, and many apps, open links **without** a referrer, so an untagged WhatsApp visit shows as *Direct*. Use tagged links (Dashboard > Tagged campaign link), e.g.
`https://<your-site>/?utm_source=whatsapp&utm_medium=social&utm_campaign=family-group-1`.
Only a uniquely tagged link (a different `utm_campaign` for each group) can tell groups apart; the exact group or sender cannot be identified otherwise.

**Location (optional, off by default)**
Without an IP address the server cannot know a visitor's place, so city / region / country stay blank unless you add
`VITE_GEO_LOOKUP_URL` to `.env`, e.g. `https://ipwho.is/` or `https://ipapi.co/json/`. The visitor's browser asks that service
(which sees the visitor's IP, as any website would) and only city / region / country are kept; the lookup is cached for a day. Free services have daily limits and give approximate, sometimes wrong, results.

## Delivery charge
A flat ₹20 delivery charge is added when the order value is below ₹500 (change `DELIVERY_CHARGE` / `FREE_DELIVERY_FROM` in `src/App.jsx`). The shop shows a "delivery window closed" page from Saturday 9 pm till Sunday 11.59 am IST (`isDeliveryClosed` in `src/App.jsx`). It is shown in the cart bar, the order summary and the payment amount (QR), and it is included in the `Total` and `Items` columns of the Orders sheet and in the WhatsApp message. Change `DELIVERY_CHARGE` / `SMALL_ORDER_LIMIT` at the top of `src/App.jsx`.

## Orders & Products sheet maintenance
- Orders: `Customer Name` and `Created At` are filled for every order (headers are matched flexibly; a missing column is added). `Created At` is stamped by the server in IST when the order is first saved.
- Products: product rows are matched by name, spelling variants and English names (e.g. குடல் / கொடல் / Kudal). In the Apps Script editor you can run:
  - `checkProducts` - shows which Products row each website product is matched to, and any MISSING / duplicate rows (see View > Logs).
  - `rebuildOrderedThisWeek` - recalculates "Ordered This Week" and "Remaining" from this week's confirmed orders (created since last Sunday). It overwrites the current numbers, so run `checkProducts` first.


## Languages (Tamil / English)

The shop is bilingual. Customers switch with the **தமிழ் | English** pill on the banner (and on the "delivery window closed" page); the choice is remembered on their phone.

* All on-screen text lives in `src/i18n.jsx` – one block per language (`ta`, `en`) with the same keys. Edit a sentence there, or add a new language block and a button in `LangSwitch`.
* English product names / variants / ribbon are in `PRODUCT_EN` in the same file. When you add a product in `src/App.jsx`, add its English name there too (otherwise the Tamil name is shown).
* The WhatsApp order message, the Google-Sheet rows and the weekly-stock matching intentionally stay in **Tamil**, whatever language the customer used. The pre-filled town is also sent to the sheet in Tamil.
* The header and footer pictures have their own English versions: `src/assets/banner-hd-en.webp` and `src/assets/footer-en.png` (Tamil ones: `banner-hd.webp`, `footer.png`). If you change a picture, change both language versions.
* The `#admin` analytics page is for the owner and is not translated.

## Delivery planner (admin) - `/#delivery`
For planning deliveries: enter an order (customer name, mobile, address, street/zone, items with a live total, and a Yes / No "delivery charge applicable?" radio), then print the day's list grouped by zone.
- **Zones:** edit `src/zones.js` (Zone 1 / 2 / 3 and their streets). A street that is not on the list can be entered as "Other (not in list)"; it is kept under **Unassigned** so nothing is lost.
- **Items & prices** come straight from the website (`PRODUCTS` in `src/App.jsx`), so a price change there changes the planner too. The charge radio is pre-selected with the website rule (`DELIVERY_CHARGE` below `FREE_DELIVERY_FROM`) but you can always change it.
- **Storage:** a new `Delivery Plan` sheet (created automatically) through the same Apps Script. It uses the same `ANALYTICS_ADMIN_KEY` as the analytics page and never touches `Orders` / `Products`. Paste the updated `order-capture/google-apps-script.gs` and create a new deployment version.
- **Word export:** "Download Word (.docx)" gives a landscape A4 document: a summary page, then one page per zone (sorted by street) with a tick box per order. Needs `npm install` once (adds the `docx` package; it is only loaded when you press the button).
- Orders are saved per delivery date (default: next Sunday). Pick another date to see / print it.

## Delivery planner: website orders in "Orders by zone"
`/#delivery` now fills **Orders by zone** from the **Orders** sheet (read-only) for the chosen delivery date, together with any hand-entered orders.
- **Which orders:** confirmed orders only (status not "pending"). The delivery date is read from the Orders sheet's `Delivery` column (Tamil or English date text); if it cannot be read, the first Sunday after `Created At` is used.
- **Street / zone:** found from the `Address` column (then `Landmark`, then `Area`) by matching the streets in `src/zones.js`; spelling variants and small typos are tolerated. Add more spellings to `STREET_ALIASES` in `src/zones.js`. An address that is not recognised goes to **Unassigned** ("Street not identified").
- **Address shown/printed:** `Address` + `Landmark` (a Google Maps link becomes a clickable map link) + `Area` when it is not the default town. `Alt Mobile`, `Notes`, the item lines, the delivery charge, the total and **COD / Paid** (from the status) are shown too.
- **Fix a street by hand:** tap **📍 Street** on an order and type the street. It is saved in a small sheet, `Delivery Street Map`; **↺ Auto** goes back to the automatic match. The Orders sheet is never changed.
- **Order inside a zone** follows the street order in `src/zones.js` (Sivankovil street before Kaatuthaika street, ...).
- **Stickers (3.5 × 3.5 cm):** **🏷 Stickers** shows one 35 × 35 mm sticker per order of the selected delivery date (name, items, amount, COD / PAID, 🏠 for home pickup), in list order (Home Pickup first). A long order continues on a second sticker (1/2, 2/2). Choose **A4 sheet** (40 per page, optional cut lines) or **One per page** (35 × 35 mm pages for a label printer), then **Print / Save as PDF** and keep the print scale at **100%**.
- **Item totals:** **📦 Item totals** adds up every item over all orders of the selected date (website, hand-entered, home pickup), e.g. `பீஃப் – 12 கிலோ 750 கிராம்`. **Copy list** or **Share on WhatsApp** sends it to the supplier.
- **Products sheet and hand-entered orders:** a hand-entered order adds its quantities to **Ordered This Week** (and updates Remaining) just like a website order; editing it adds only the difference, and deleting it gives the quantities back. Only orders created since the last Sunday count (same rule as `rebuildOrderedThisWeek`, which now includes them too). A product name that is not found in the Products sheet is shown after saving. Edits of *website* orders in the planner do not change the Products sheet.
- **Home Pickup order:** home pickups are listed by **Created At** (earliest first), whatever their street.
- **Tabs:** the list opens on **🏠 Home Pickup** (always the first group). Tap **Zone 1 / Zone 2 / Zone 3 / Unassigned / All** to see that group only; each tab shows its order count.
- **Payment:** website orders show **COD – collect** or **Paid** from the order's Status. Hand-entered orders have a **Payment** choice (COD – collect / Already paid), saved in a new `Payment` column of the `Delivery Plan` sheet (added automatically; older hand-entered rows without a value count as COD – collect). If a website order's Status is not recognised, the Status text itself is shown instead of hiding the payment.
- **Order inside a street:** orders follow the street list order, and orders from the same street are listed by **Created At** (earlier order first; orders with no time go last, then by name).
- **Tamil addresses:** Tamil text in the address (for example `சிவன்கோவில் தெரு`) is written out in English letters and compared with each street by how it sounds, so spelling differences do not matter. If an address is still not recognised it stays under Unassigned: tap **📍 Street**, and add the spelling to `STREET_ALIASES` in `src/zones.js` so the next one is matched automatically.
- **Saving feedback:** while an order or street is being saved, a "Saving… please wait" banner stays on screen and the buttons are locked until the list has refreshed.
- **Home pickup:** checkout has an **"Is Home pickup?"** radio under the payment method. Yes = no delivery charge. The answer is saved in a new `Home Pickup` column of the Orders sheet (created automatically with the next order; older rows count as "No"). In the planner these orders form their own **Home Pickup** group (after Zone 3, before Unassigned), whatever their street. Hand-entered orders have the same radio, and a street is optional for them.
- **Edit a website order:** tap **✎ Edit** (same form as hand-entered orders: name, mobile, address, street, items, delivery charge, home pickup). The Orders sheet is never changed, so stock counts and payment records stay as they were; the edited version is kept in a small sheet, `Delivery Order Edits`, and shown with an **Edited** tag. **↺ Original** (or deleting that row) goes back to the website order. Items that are no longer in the product list (for example kidney) are kept exactly as ordered.
- **Apps Script:** paste the latest `order-capture/google-apps-script.gs` (it also contains the hand-entered "Delivery Plan" functions) and create a new deployment version. Until then the planner shows "The Apps Script is out of date".


## Customer reviews

- **What it does:** a "Customer Reviews" section above the footer shows **Approved** reviews (stars, name, text, date) and has a simple form (stars required, name optional, message required). No login or OTP.
- **Storage:** a new `Reviews` sheet (created automatically on the first review) through the same Apps Script. Columns: Review No, Created At, Name, Rating, Review, Status, Street (optional; the form suggests street names from the delivery list while the customer types). New reviews are always `Pending`.
- **Approving:** open the admin dashboard (`<site>/#admin`, same admin key), go to **Customer reviews**, and tap Approve / Reject / Delete. (The Status dropdown in the `Reviews` sheet still works too.) The website picks it up within about 2 minutes.
- **Spam protection:** hidden honeypot field, minimum fill-in time (3 s), 1 review per device per 10 minutes, a site-wide limit of 20 per hour, duplicate-text check, links are not accepted, text is cleaned so a sheet cannot run it as a formula.
- **Editing:** after sending, a customer can edit their own review up to **2 times** until they refresh or leave the page (the edit option is kept in memory only; no login: the sheet stores a secret Edit Key and an Edits counter, shown in columns H and I; keep them private). An edited review goes back to `Pending` so you approve it again.
- **Deploy:** paste the updated `order-capture/google-apps-script.gs`, then Deploy > Manage deployments > Edit > New version > Deploy. Then upload the website files and redeploy the site.

## Payment request on "Mark delivered" (Delivery Planner)

When the delivery person taps **✓ Mark delivered** on an order whose payment is still pending (`GPAY-PENDING` / `CASH-PENDING`), WhatsApp opens with a ready message to the customer's mobile number: a thank-you (Tamil + English), the amount to pay and a link. The delivery person only taps **Send**. Paid orders (paid online, `GPAY-PAID`, `CASH-PAID`) send nothing. If the customer has already handed over cash, set the status to `CASH-PAID` first.

- The message contains the amount, the GPay number (9444492854) and the payee name (FATHIMA FARZANA S.J) plus the order ID. The old `upi://` link is no longer sent (it was declined by some banks/apps); `upiUrl()` is still in `src/payLink.js` if it is wanted again.
- Delivered orders that are still unpaid show **💬 Send payment link** (Status tab) / **💬 Pay link** (order card) to send it again.
- The payee UPI ID is in `src/payLink.js` (`UPI_ID`, same as the QR on the order page). No Apps Script change.

**Thank-you note for paid customers.** If the order is already paid (paid online, `GPAY-PAID` or `CASH-PAID`) when it is marked delivered, WhatsApp opens with a thank-you note instead, with a "write a review" link (`<site>/#write-review`, which opens the review popup) and the site link for more orders. When a delivered order's status is later changed from pending to `GPAY-PAID` / `CASH-PAID` in the Status tab, the same thank-you note opens. Paid delivered orders also have a **💬 Send thanks note** button to send it again.

## Salesman logins (Delivery Planner, Orders tab only)

Each salesman has his own password and his own name, shown in the welcome line ("Welcome, Ahmed"). To add one:

1. Apps Script > Project Settings > Script properties > **Add script property**.
2. **Property name:** `SALESMAN_` + his name, e.g. `SALESMAN_Ahmed` (letters, digits and `_` only; `SALESMAN_Basha_K` is shown as "Basha K"). **Value:** his password. Use a different password for each person, and none the same as the admin key.
3. Paste the latest `google-apps-script.gs` and redeploy (Deploy > Manage deployments > Edit > Version: New version > Deploy).
4. He opens `…/#delivery` and logs in with his password.

Optional: add the property `ADMIN_NAME` (e.g. `Ibrahim`) to show your name instead of "Admin". The old single `DELIVERY_KEY` property still works and is shown as "Salesman".

With a salesman password he sees the **Orders tab only**: he can set the payment status, tap **Mark delivered** / **Not delivered** and send the WhatsApp messages. He cannot open the Status, Map, Item totals or Cash flow tabs, the analytics dashboard or reviews, add / edit / delete orders, change streets or pins, or close the store. This is enforced by the Apps Script (not only hidden in the app). To stop one person's access, delete or change his property.

### Giving each salesman his zones

Admin only: open the planner > **👥 Salesman logins**. Under each name, tick the zones he may deliver (Home Pickup, Zone 1, Zone 2, Zone 3, Unassigned) and tap **Save zones**. A salesman with every zone ticked has no limit (this is the starting state for everyone). The choice is kept in the Script property `ZONES_<Name>` (you can leave it; it is written by the app).

When he next logs in (or refreshes), his Orders tab shows only those zones, with "Your zones: …" under his welcome line. Orders of the other zones are not listed or counted, and he cannot change their delivered / payment status.

How strict this is: for **hand-entered orders** the Apps Script itself withholds other zones' orders and refuses changes to them. For **website orders**, the zone is worked out in the app from the customer's address, so the app hides the other zones, but the order data still reaches his phone. If you ever need that closed too, tell me and I will make the server store each website order's zone.

## One device per login

A login (admin, or salesman) can be used on one device at a time. While it is in use, a second device that tries to log in sees "This login is already in use on another device. Ask that person to sign out, or try again in a few minutes."

- The login is **released** when the person taps **Sign out**, when the page is closed or left, or when the device has been silent for **5 minutes** (the planner contacts the server every 30 seconds while it is open and visible). Change `SESSION_IDLE_MIN` in `google-apps-script.gs` for a different time.
- After a **refresh** the same browser tab can log in again at once (it remembers its session id for that tab only; the password is still kept in memory only and typed again).
- The admin and every salesman are separate logins, each usable on one device at a time. If a salesman's phone is lost or switched off, the admin opens **👥 Salesman logins** at the top of the planner, sees who is logged in and taps **🔓 Release** next to his name; he can then log in again immediately.
- If the admin's own login is stuck, wait the 5 minutes, or delete the Script properties `SESSION_admin` and `SEEN_admin` in Apps Script > Project Settings.

**Upload order:** first upload the site files, then paste the latest `google-apps-script.gs` and redeploy (Deploy > Manage deployments > Edit > Version: New version > Deploy). After the redeploy everyone logs in once again.
