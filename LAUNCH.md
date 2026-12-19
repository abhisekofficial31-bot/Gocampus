# GoCampus launch guide

## 0. What you need
| Item | Cost | Notes |
|---|---|---|
| GitHub (you have it) | free | code and Android build |
| MongoDB Atlas | free tier | database |
| Vercel (you have it) | Hobby is free, non-commercial use only | website and API |
| Support email | free | shown in the app and both stores |
| Google Play Console | 25 USD once | |
| Apple Developer Program | 99 USD a year | plus a Mac with Xcode 26 or later |

## 1. Database (10 minutes)
1. cloud.mongodb.com → create a free cluster → create a database user.
2. Network Access → allow 0.0.0.0/0 (Vercel has no fixed IP, so use a long password).
3. Copy the connection string and add `/gocampus` before the `?`.

## 2. Website and API on Vercel
1. Copy these files over your repository, commit and push.
2. vercel.com → Add New Project → import the repo. Root directory: repository root (not `client`).
   If you already have a project pointing at `client`, change its Root Directory to the root.
3. Environment variables:
   - `MONGO_URI`, `JWT_SECRET` (40+ random characters)
   - `ADMIN_EMAILS` (your email), `CLIENT_URL` (your site address)
   - `VITE_SUPPORT_EMAIL`. Leave `VITE_API_URL` unset on Vercel.
4. Deploy, then open `/api/health`, `/privacy` and `/delete-account`.
5. Register with your admin email first, so nobody else can claim it.
6. Test with real data: `API=https://YOUR-DOMAIN/api node server/scripts/demo.test.js`

## 3. Android
1. Make a signing key once, and back it up:
   `keytool -genkeypair -v -keystore upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload`
2. GitHub → Settings → Secrets and variables → Actions:
   - Variables: `VITE_API_URL` = `https://YOUR-DOMAIN/api`, `VITE_SUPPORT_EMAIL`
   - Secrets: `KEYSTORE_BASE64` (`base64 -w0 upload.jks`), `KEYSTORE_PASSWORD`, `KEY_ALIAS` = `upload`
3. Actions → Android release → Run workflow → download `gocampus-aab`.
4. Play Console → create app → fill listing from `store/listing.md`, upload the images in `store/`.
5. New personal accounts must run a closed test with at least 12 testers, opted in for 14 days in a row,
   before applying for production. Start this early.

## 4. iPhone (needs a Mac)
1. `cd client`, create `.env` from `.env.example`, then `npm ci && npm run build && npx cap sync ios && npx cap open ios`
2. Xcode → App target → Signing & Capabilities → choose your team.
3. Product → Archive → Distribute → App Store Connect.
4. Test in TestFlight, fill the listing, submit for review.

Apple can reject apps that feel like a website in a wrapper (guideline 4.2). If it does, adding
push notifications is the usual next step.

## Before you submit
- App ID is `com.abhisekofficial.gocampus`. Change it now if you want another; it is permanent after publishing.
  It appears in `client/capacitor.config.json`, `android/app/build.gradle` and the Xcode project.
- Read the Privacy Policy and Terms (`client/src/pages/Legal.jsx`). They are a starting draft, not legal advice.
- Check the Moderation page (Profile, admin account) every day. Reports are promised a 24 hour response.

## Bazaar (buy and sell)
- Posts last at most 1 hour. The "5 minutes left" reminder is a notification on the seller's own phone, so it
  works only in the installed app. Android may deliver it a little late. The website shows a pop-up instead.
- A new order does not send a notification; the seller sees it in Activity → Selling, or the buyer calls.
- Photos are stored in the database (shrunk on the phone first, removed when the post is removed).
  The free Atlas tier is about 512 MB, so watch the storage graph.
- Store forms: declare **Photos** as collected data (Play Data safety and Apple privacy labels), along with
  hostel/room number under personal info. The app asks for notification, camera and photo access.

## Money (read before submitting to the stores)
- The in-app balance is real money held by GoCampus, and withdrawals are paid by hand. Fill in the **Financial features**
  declaration in Play Console, and the payments/finance questions in App Store Connect. Holding user money can need a
  licence in India, so before a public launch either connect a payment company (Razorpay and similar) that holds the
  money, or limit balance to a small amount. Take legal advice.
- A UPI payment is not checked by GoCampus; the seller confirms in their own UPI app.

## Not built yet
- Forgot password (needs an email service)
- Email or college ID verification, so anyone can sign up
- Push notifications
- In-app payments (users pay each other directly)

## Gigs Premium payment (Razorpay)
- Server env on Render: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` (test keys `rzp_test_...` first, live keys after KYC). With neither set, Premium is bought from the in-app balance.
- Flow: `/api/premium/order` makes a Rs 49 order, Razorpay Checkout opens, `/api/premium/verify` checks the signature and turns Premium on.
- Not done yet: a Razorpay webhook (if someone pays and closes the app before it confirms, Premium is not switched on until support fixes it).
- Store rules: Google Play and Apple require their own billing for digital features bought inside the app. Premium unlock can be questioned in review. Decide before submitting.
- Razorpay takes about 2% fee. The money-back goes to the in-app balance.

## Nearby Peers (live helper availability)
- Students open **Helpers near you** (`/nearby`): counts within 500 m / 1 km / 3 km / 5 km and a nearest-first list. No exact positions, phones or emails are returned.
- Helpers with Premium and a UPI ID get a **Go online / Go offline** switch. While online the app sends the position every 25 s; no heartbeat for 60 s means offline (`PEER_HEARTBEAT_SECONDS`). Position is cleared when they go offline.
- Admin: **Moderation → Nearby peers dashboard** (`/admin/peers`): live statistics, filters, suspend / reactivate, flag GPS, history, exact position (needs a written reason) and an audit log.
- Live numbers come from polling every 6–8 s, not WebSockets. Location updates only while the app is open (no background tracking); a partner stays online at their last known spot until they switch off. Stores need the location permission strings already added to `AndroidManifest.xml` and `Info.plist`, and the privacy policy mentions location.

## Chat and Send QR (shop payments)
- Poster and helper of an accepted gig get a private chat (`/chat/:gigId`). The helper's **Send QR** scans the shop's UPI QR (camera or photo, decoded on the phone with jsQR). The server reads the QR text again, validates the UPI ID, currency and amount, and creates a payment card; the customer gets a **Pay** button that opens their UPI app with receiver, amount and name filled in (`upi://pay?...`).
- **Payment verification, important:** a plain shop QR pays the shop directly, so GoCampus gets no bank confirmation. Tapping Pay, opening the UPI app, returning, or a "success" shown by the phone never marks anything PAID. The card stays PENDING until the **helper, who is at the shop, confirms the shop got the money**. PAID therefore means "confirmed by the helper", not "verified by a bank", and the card says so.
- For real server-side verification you need one of: (a) collect the money through a gateway you control (Razorpay / PhonePe / Cashfree payment links or UPI collect) and pay the shop yourselves, which makes you a payment intermediary (RBI/PA rules, KYC, settlement), or (b) a bank/PSP callback for a merchant account you own. Neither can read a random shop's UPI account.
- Requests expire after 30 minutes (`PAYMENT_EXPIRY_MINUTES`), duplicates are refused, a QR's own amount cannot be changed, limits are ₹1 to ₹10,000, and every status change is kept in the request's audit list. No QR image, UPI PIN or bank details are stored.
