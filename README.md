# Benchly — repair-shop SaaS

Static SPA (no build). Serve the folder and open `index.html`:

    python3 -m http.server 8844   # http://127.0.0.1:8844

Demo login: `demo@benchly.app` / `Demo@1234` (or "Explore the demo workspace").
Sample staff (password `Welcome123`) are created with the sample data.

Data lives in localStorage (`qf:users`, `qf:ws:<id>`, `qf:session`). Passwords are salted SHA-256 hashes.
This is a front-end prototype: swap `LS` + `save()` in `js/core.js` for an API to make it multi-device.

Files: core (utils/icons/store) · ui (modal/drawer/forms/list view) · domain (business rules, analytics, seed) ·
auth · shell (nav, ⌘K, notifications) · dashboard · jobs · customers · stock (inventory/purchases/suppliers) ·
sales (POS/invoices) · finance (expenses/warranty) · admin (staff/settings) · main (router/boot)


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
