# Benchly — repair-shop SaaS

Static SPA (no build). Serve the folder and open `index.html`:

    python3 -m http.server 8844   # http://127.0.0.1:8844

Demo login: `demo@benchly.app` / `Demo@1234` (or "Explore the demo workspace").
Sample staff (password `Welcome123`) are created with the sample data.

Data lives in localStorage (`qf:users`, `qf:ws:<id>`, `qf:session`). Passwords are salted SHA-256 hashes.
This is a front-end prototype: swap `LS` + `save()` in `js/core.js` for an API to make it multi-device.

Files: core (utils/icons/store) · ui (modal/drawer/forms/list view) · domain (business rules, analytics, seed) ·
auth · shell (nav, ⌘K, notifications) · dashboard · jobs · customers · stock (inventory/purchases/suppliers) ·
sales (POS/invoices) · finance (expenses/warranty) · admin (staff/settings) · ops (check-in condition, day close, uncollected) · main (router/boot)

## Shop operations (`js/ops.js`)
| Feature | Where | What it does |
|---|---|---|
| Condition at check-in | New repair form, job drawer | Power state, visible damage, screen lock + PIN/pattern (staff only, erased on delivery), customer confirmation. Printed on the job slip with signature lines. |
| Day close | Money → Day close | Expected vs counted per payment method (with opening float, refunds and expenses), difference must be explained, cash carried to the next day, history of closes. |
| Not collected | Jobs → Not collected, job drawer | Days since ready, WhatsApp pickup reminder with balance due, reminder log. |

Website copy (hero, sections, social links) is editable in **Settings → Website → Website content**. The live website is a separate repo: [repair-shop-website](https://github.com/Manjurul-Islam/repair-shop-website).


## Customer website (`/site/`)
Multi-page public site for the demo shop (Dhanmondi Mobile Care) on the same Benchly workspace. Open http://127.0.0.1:8844/site/

| Page | What it does |
|---|---|
| `index.html` | Home: hero composer (assistant), live stats, how-it-works bento with looping card animations, two ways to book, 4 popular repairs, tracking, promises, review marquee, FAQ, branches, CTA |
| `repairs.html` | Repair store: device picker, category tabs, search, sort, all repairs + live-stock add-ons |
| `repair.html?id=…` / `?addon=…` | Product page: price for your model, part grade, included, how it works, FAQs, related, sticky mobile add bar |
| `checkout.html` | 4-step checkout (repair + device → drop-off/courier + saved addresses + time → details → payment at collection + consent), summary, confirmation, .ics, receipt, guest “create account” |
| `signin.html` | Sign in (email or mobile), create account, forgot → 6-digit demo code → reset, demo customer account |
| `account.html#…` | overview, bookings (filters), booking detail (status, reschedule, cancel, rebook, ask), devices, addresses, profile + notification prefs, security (password, sign out, delete) |

JS: `layout.js` (shared header/footer/nav/loops/boot), `shop.js` (catalog, product, bag, checkout), `account.js` (customer accounts + pages), `assistant.js` (conversational booking), `bridge.js` (writes real jobs into Benchly), `home.js`. CSS: `site.css` + `pages.css` (v2 system: mesh gradients, rhythm, pages).
Customer accounts are separate from staff users (`site:accounts`, hashed passwords) and link to repairs by mobile number.


## Owner portal ⇄ customer website contract

`js/shopcfg.js` is loaded by **both** apps and is the single source of truth. The website hardcodes nothing the owner can change.

| Owner edits in the portal | Website shows / does |
|---|---|
| **Settings → Services & prices**: name, time, warranty days, original-part price per phone tier, compatible-part %, on/off website | Catalogue, repair pages, checkout, assistant quotes, "from ৳X to ৳Y", "up to N-day warranty". Counter intake (New Repair → Service) prefills the same price. |
| **Settings → Website**: courier pickup fee, opening hours per weekday, "since" year | Pickup fee in checkout/assistant/job, Visit hours + open/closed state, bookable slots, footer |
| **Settings → Branches**: public name, phone, address, landmark | Visit cards, footer, header call link, drop-off options, receipts |
| **Jobs → Send quote** (status *Awaiting approval*) | Tracking page + account show the quote with **Approve / Decline**; answer moves the job to Repairing or cancels it free of charge |
| **Deliver** | Warranty defaults to the job's service warranty (the one the website promised) |
| **Reviews** page: hide/show | Ratings everywhere (home, catalogue, repair pages) are computed from customer reviews; hidden reviews are excluded |

Website → portal: bookings create jobs (with `job.online`: slot, handoff, address, promised part grade), every job gets a sealed-bag tag (`#A-xxxx`) shown on the slip and tracking page, customers approve/decline quotes and rate collected repairs. The portal shows live toasts for each.

Guard rail: an online job whose total rises above the booked price can't move to Waiting parts / Repairing / Ready until a quote is approved (or staff record the approval).


## AI assistant (`js/ai.js`, `api/ai.js`)

Every AI feature writes a draft. Staff check it before anything is saved or sent.

| Feature | Where |
|---|---|
| Quick Fill: type, dictate or photograph a job and the New Repair form fills itself | New Repair |
| Customer messages: received, quote, delay, ready, pickup reminder, thank you (English, Bangla or both) | Job drawer → Assistant → Draft Message |
| Likely causes: ranked causes, first bench check, suggested service and price | Job drawer → Assistant → Likely Causes |
| Review replies, plus call-back notes for 3★ and below | Reviews → row menu, or the job drawer |
| Ask about your shop: profit by repair, uncollected phones, reorders, overdue, cash, top customers, ratings, expenses | Sparkle button in the top bar, or ⌘K and type a question |

**Modes.** With no key, everything runs on built-in rules and templates (offline mode). Photo reading needs a key; without one, only the IMEI barcode is read, using the browser's BarcodeDetector.

**Turning on AI.** In Vercel → Project → Settings → Environment Variables, add:

- `AI_PROVIDER`: `openai`, `anthropic` or `gemini`
- `AI_API_KEY`: the provider's key. It stays on the server.
- `AI_MODEL` (optional): defaults to `gpt-4o-mini`, `claude-3-5-haiku-latest` or `gemini-1.5-flash`
- `AI_ACCESS_TOKEN` (optional, recommended): enter the same value in Settings → AI Assistant

Redeploy, then press **Check Again** in Settings → AI Assistant. If the AI call fails, each feature falls back to offline mode and says so. Screen-lock PINs and passwords are never sent.


## Android app

The native Android app lives in its own repo: [repair-shop-owner-android](https://github.com/Manjurul-Islam/repair-shop-owner-android).
It includes this portal as a git submodule and builds it into the app. The app layout is part of this codebase
(`css/app.css`, `js/app.js`, active only under `html.is-app`; preview it in a browser with `?app=1`).
