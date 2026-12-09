# Core Shop: System Manual

As of 8 December 2026. Live, editable copy: https://claude.ai/artifact/N6cNK36efMs4q4gEe9hQBW

## What Core Shop is

The product is built and tested; what remains before selling is putting it on the server, filling in a few business details, and testing on real phones.

Core Shop, by Coredex Solutions, gives a Lebanese business its own page that customers open from a QR code, a link or Instagram. On that page customers can browse, order, book or reserve, in Arabic or English. Orders reach the owner on WhatsApp and are also saved in the owner's dashboard.

It serves five kinds of business:

- Restaurants
- Cafés and bakeries
- Shops
- Services such as salons and clinics
- Stays such as chalets and guesthouses

The business pays a yearly plan and Core Shop takes no commission on orders.

## What the customer sees

Customers need no app or account. They open the business page on their phone, in Arabic (right to left) or English.

| Feature | What it does | Business types |
| --- | --- | --- |
| Business page | Photos, prices in USD and LBP, categories, search, opening hours, branches, FAQs | All |
| Product pages | Every item has its own link (for example /c/souk/p/…/) showing its photo, price, options and an add-to-cart button. "Share" sends it through the phone's share menu, or copies it. A shared link shows the photo, name and price in WhatsApp and Instagram | All (indexed by Google for shops) |
| Basket and checkout | Pickup, delivery or dine-in. Delivery areas have their own fee, minimum order and free-delivery amount | Restaurant, café, shop |
| Payment choice | Cash, card on delivery, Whish or OMT. Whish shows the owner's number and the amount to send | All that take orders |
| WhatsApp order | The order is sent to the owner's WhatsApp, already written out | All that take orders |
| Order status page | A link where the customer sees whether the order is received, ready or on its way | All that take orders |
| Invoice | Once the order is paid or done, the status page links to an A4 invoice the customer can print or save as a PDF. It shows their name and area, never their phone number or street | All that take orders |
| Booking times | Only free times are shown. The customer can pick a staff member or "Anyone", and no time can be booked twice | Services, table bookings |
| Waiting list | If the chosen day is full, the customer joins a waiting list and is told when a time opens | Services |
| Stays | Check-in and check-out dates, free units only, weekend prices, deposits | Stays |
| Coupons and loyalty | Discount codes, plus a loyalty reward after a set number of finished orders | All that take orders |
| AI assistant | Answers questions about the menu and the business in Arabic or English | Essential plan and above |

## What the business owner gets

The owner signs up, picks a business type and runs everything from a dashboard that works on a phone. The menu adapts to the business type; for example, Calendar shows only for services and stays.

| Dashboard section | What the owner does there |
| --- | --- |
| Home (Today) | How the day is going: sales so far compared with the same weekday last week at the same time, and today's best sellers. Also what is waiting (new orders to confirm, orders in progress, finished orders not marked paid), what is still to come today (bookings, appointments, guests arriving or leaving) and products running low. Each line opens the matching list |
| Orders | Sees every order, changes its status (with undo), marks it paid (table orders too), prints an 80 mm kitchen ticket, opens the order's invoice, and messages the customer on WhatsApp in one tap. Finds any order by customer name, phone, order or invoice number, or dates, and downloads what it found as a CSV |
| Calendar | Services: a day view per staff member, phone bookings, weekly repeat bookings, reminders and the waiting list. Stays: who is in which unit on which night |
| Sales | Sales, orders, average order and customers (new and returning) for any dates, each compared with the period before; profit and margin on items, for restaurants, cafés and shops that enter costs; a sales chart; best sellers; how customers pay and order; top delivery areas; busiest hours and days; coupon results; and a CSV of every order for the accountant |
| Customers | A list built from orders: visits, total spent, last order, the customer's orders, WhatsApp and call buttons, CSV export |
| Offers | Coupons and the loyalty card |
| Items and categories | Adds products, prices, photos, stock, sizes and extras. Restaurants, cafés and shops can enter what each item (or each option) costs them, and see the profit as they type. Stock can be counted for the whole product or for each option (each size or colour). AI can enhance photos, import a menu from a photo or file, and write descriptions in Arabic and English. "Select" changes many products at once: show or hide them, mark them sold out or available, move them to a category, change prices by a percentage, write missing descriptions, or delete them |
| Publish | Edits stay in a draft until published; earlier versions can be restored |
| About, hours, FAQs, branches | Business details shown on the page |
| AI assistant | What the AI assistant knows and how it answers |
| Analytics | Visits and order clicks |
| QR codes | Printable QR codes for tables, the counter or flyers |
| Settings | Delivery areas, payment methods, booking times, staff, deposits, Meta Pixel, Google Analytics, the product feed for Google and Meta (shops), Google review link, invoice details (legal name, tax number, VAT, invoice prefix, footer note) |
| Team | Adds staff logins with roles (owner, editor, viewer) |
| Billing | Current plan and renewal, paid by Whish or OMT |

New-order alerts can sound a chime and send a phone notification, so the owner does not have to keep the dashboard open. For businesses that track stock, the same phones are also told when an order leaves a product (or one of its options) with 5 or fewer units, or sold out. Each product is announced once when it crosses the line, not again on every later order.

**Stock per option.** In a product with options, the owner can tick "Count stock for each option" and enter a number for each size or colour. A sold-out option stays on the page but can't be picked, the cart never holds more of an option than is left, and the product sells out when all its options have. Orders take stock from the chosen option and give it back if cancelled. The product's total is always the sum of its options. Stock changes straight away and is never undone by publishing or restoring an older version. Saving the form only writes stock if the owner changed it. If an order changed the stock while the form was open, nothing is saved: the form shows the new numbers so the owner can check them and save again. The Today panel and the running-low alerts name the option ("Scarf (Red): 2 left"), and the AI assistant only offers options that are in stock.

**Product pages and the product feed.** Each item's page shows the published item with live stock, exactly as its sheet on the business page does, and the add button stays at the bottom of the screen. For shops, the page carries Google's product data (price, stock, sale price) and is listed in the sitemap in both languages. Shops also get a product feed at /c/<slug>/products.xml (add ?lang=ar or ?lang=en for the other language), in the format Google Merchant Center reads and Meta Commerce Manager accepts. Meta uses it for the WhatsApp Business catalog and for product ads on Instagram and Facebook; Google uses it for free product listings and Shopping ads. Instagram's Shop tab itself isn't offered in Lebanon. Settings → Marketing shows the links, where to paste them, and how many products are in the feed. The feed and the product data use the same rules as the page: the price shown first (the cheapest option for products with options, in the main currency when an exchange rate is set), the crossed-out price as the regular price during a sale, and "out of stock" when the product is sold out. Products without a photo are left out because Google and Meta refuse them, and options are not sent as separate variants because an option has no size or colour attribute. The brand is the shop's name and no barcodes are sent. With a Meta Pixel, the page tells Meta which products were looked at, added to the cart and bought, using the feed's product ids, so catalog ads can show people the right products.

**Invoices.** Every order gets an invoice number the first time it is marked paid or done, or when the team taps "Issue invoice" on it. Each business has its own sequence (INV-00001, INV-00002…), and a number is never reused or changed. Cancelled orders and table bookings without prices get no invoice; an order cancelled after its invoice keeps the number and the invoice says "Cancelled". The invoice page prints on A4 and "Save as PDF" in the print window gives a file. It can be sent to the customer on WhatsApp in one tap. If the business's prices include VAT (11% in Lebanon), the invoice shows how much of the total is VAT; prices don't change.

**Today on the home page.** The dashboard home opens with Today once a business has orders; a new business still sees its setup steps first. It refreshes when a new order arrives and every few minutes. "Running low" lists products with 5 or fewer units left, sold-out ones first, and shows only for businesses that track stock.

**Changing many products at once.** On the Products page, "Select" puts a checkbox on every product and a bar at the bottom of the screen. A category's products can be selected together. A price change by a percentage moves every price of a product together (options, the old crossed-out price, the weekend price); dollar prices are rounded to the cent and L.L. prices to the nearest 1,000. Hidden products stay in the list with a "Hidden from page" label. Like every edit, bulk changes stay in the draft until published. "Write descriptions" fills in only missing descriptions, ten products at a time, and never replaces what the owner wrote. In the product form, "Write description with AI" writes both languages from the name, category and options; the owner reads it, and Undo puts back the old text. The AI is told to use only what the name and options say, without inventing ingredients, materials or sizes.

**Finding orders.** The search on the Orders page looks through every order, whatever its status, newest first. A short number (up to 7 digits) finds the order or invoice with that number, and also phone numbers that contain it; a "#" in front means order or invoice number only. Longer numbers are phone numbers, matched however they were typed (03 123 456, +961 3 123 456, Arabic digits). Anything with letters is a customer name. Dates are Beirut days. "Unpaid only" and the order-type filter still apply. The download has the same columns as the Sales CSV, for the orders found. On the Customers page, "Orders" opens that customer's orders.

**Costs and profit.** Restaurants, cafés and shops can enter what an item costs them next to its price; an item with options has a cost for each option, since sizes cost different amounts. The form shows the profit and margin as the cost is typed, and a loss in red. Costs are private: they are kept apart from the menu, so they never reach the published page, customers, the product feed or the AI assistant, and changing one never needs publishing. Each order keeps what its items cost when it was placed, so changing a cost later never rewrites past profit, and orders placed before a cost was entered have no profit. The Sales page shows profit on items (what customers paid for them after coupon discounts, delivery left out, minus their cost), the margin, the cost of items sold and each best seller’s profit. Items without a cost are left out, and the page says what share of item sales the profit covers; profit is only compared with the period before when both periods are almost fully costed. The CSV adds each order’s cost of items and profit when every item in it has a cost. Services and stays don’t have costs. Only the owner sees and changes costs and profit: editors and viewers get the product form without cost fields, the Sales page without the profit section and spreadsheets without the cost and profit columns, and the server leaves costs out of everything it sends them, so an editor saving a product keeps the owner’s costs.
**Sales reports.** The Sales page counts every order that wasn't cancelled, in Beirut time, with delivery included and discounts taken off. Amounts are in dollars (or in L.L. for businesses that price in L.L. and set a rate), using each order's own exchange rate from the day it was placed. Orders priced in L.L. with no rate set are counted but can't be added to the dollar totals, and the page says so. The CSV opens in Excel with Arabic names intact and lists each order's date, number, invoice number, status, customer, area, payment, items and total.

## Plans and prices

Every new business starts on a free 14-day trial with Essential features, then picks a yearly plan. The source of truth is [lib/plans.ts](../lib/plans.ts).

| Plan | Price (USD per year) | Items | Categories | AI photos per month | Orders and bookings | AI assistant |
| --- | --- | --- | --- | --- | --- | --- |
| Free trial | 0, for 14 days | 200 | 20 | 5 | Yes | Yes |
| Starter | 49 | 100 | 15 | 0 | No, menu page only | No |
| Essential | 99 | 200 | 20 | 5 | Yes | Yes |
| Pro | 299 | 1,000 | 50 | 20 | Yes | Yes |
| Enterprise | 399 | 10,000 | 200 | 100 | Yes | Yes |

If a plan runs out and is not renewed, the page goes offline after 7 days. Owners pay by Whish or OMT, and you switch on their plan from the staff dashboard.

## Demo pages

Five demo businesses show prospects what Core Shop does, one for each business type. Orders sent from them go to the Coredex sales WhatsApp number, and Whish payments name the same number.

| Demo | Address | What to try |
| --- | --- | --- |
| Sofra, restaurant | /c/demo | Delivery to five Beirut areas, each with its own fee, minimum order and time; free delivery over $40; table bookings; code **WELCOME10** (10% off $15 or more) |
| Fincan, café | /c/demo-cafe | Delivery near Hamra, free over $25; sizes on coffees; code **FINCAN15** (15% off $8 or more) |
| Souk Box, shop | /c/demo-shop | Delivery across Lebanon by region, free over $60; stock counts and a sale price; code **SOUK5** ($5 off $40 or more) |
| Lina Beauty Studio, services | /c/demo-services | Pick a staff member or "Anyone" and a free time; waiting list on full days; code **FIRSTVISIT** (15% off) |
| Beit Sama, stays | /c/demo-stays | Check-in and check-out dates, weekend prices, a 30% deposit; code **SAMA20** ($20 off stays of $200 or more) |

Every demo takes cash and Whish; the restaurant, shop and salon also take card. Each code is named on the demo's About page and typed at checkout under "Have a discount code?". The demos have no loyalty card or OMT yet.

Each demo has an owner login (demo@example.com, demo-cafe@example.com and so on), with the password printed when the demos are reloaded ([scripts/seed-demo.ts](../scripts/seed-demo.ts) and [scripts/seed-demo-modules.ts](../scripts/seed-demo-modules.ts)). Reloading replaces the demo pages, including any orders placed on them.

## Behind the scenes

The app runs on one rented server. The data and photos are stored with outside services, so the server can be rebuilt at any time without losing anything.

| Part | Service | What it holds or does | Needed to launch? |
| --- | --- | --- | --- |
| App server | Ubuntu server (VPS, 2 GB RAM) with Node.js, PM2, nginx and a free HTTPS certificate | Runs the website and dashboards | Yes |
| Database | Turso | Businesses, items, orders, bookings, customers | Yes |
| Photos | Cloudflare R2 | Item and cover photos | Yes |
| Email | Any SMTP mailbox | Signup codes and plan reminder emails | Yes |
| Daily job | Server crontab | Sends plan-ending reminder emails every morning | Yes |
| Phone alerts | Web Push (free, needs two keys) | New-order, waiting-list and running-low alerts on the owner's phone | Strongly recommended |
| AI photos and menu import | Google Gemini | Enhances photos, reads printed menus | Optional |
| AI assistant | Google Gemini (same key as AI photos); voice questions use Groq | Chats with customers on the business page | Optional |
| AI product descriptions | Google Gemini, or Groq when there is no Gemini key | Writes product descriptions in Arabic and English | Optional |

**Security:**

- Logins use signed tokens.
- Every dashboard request checks the owner's role.
- Prices, fees, stock and booking times are checked on the server, never trusted from the customer's phone.
- Order, booking, waiting-list and login forms are rate limited against spam and password guessing. Every page sends standard browser security headers.

**Quality:**

- 170 automatic tests cover orders, delivery, payments, bookings, staff, the waiting list, coupons, invoices, sales reports, the Today panel, order search, bulk product changes, AI descriptions, running-low alerts, stock per option, product pages and the product feed, costs and profit, plans and Arabic wording.
- A full launch test on 19 November 2026 opened 255 pages in both languages at phone width, ran 51 order and booking checks and 14 email checks on a production build, and found no known security problems in the packages.
- On 8 December 2026 a production build passed 35 end-to-end checks of invoices and the latest fixes (in Arabic and English, at phone and desktop width, including the printed PDF). Google Lighthouse on the public pages: accessibility 99–100, best practices 100, SEO 100; speed 77–95 on this office PC, to be measured again on the live site with PageSpeed Insights.

## What is missing before production

No features are missing for launch. What is missing is the live setup, a few business details, and real-phone testing. The latest code on GitHub is not yet on the live site.

**Must do before the first paying customer:**

| What is missing | Why it matters | Who |
| --- | --- | --- |
| Server and domain: rent a 2 GB VPS and point the domain at it | Nothing is live until this is done | You |
| Server settings file (.env.local): Turso, R2, JWT secret, site address, email (SMTP) | Without these the app does not start, or signups get no email code | You |
| Daily-job secret and crontab line | Plan-ending reminder emails are not sent | You |
| Phone-alert keys (VAPID) | Owners only get alerts while the dashboard is open | You |
| Lebanese (+961) sales WhatsApp number | The site and the demo pages, including Whish on the demos, still use the old +966 number | You |
| Whish and OMT payment details | The billing page cannot tell owners where to pay | You |
| Run the update script (deploy/update.sh) | Creates the new database parts: delivery, payments, bookings, staff, waiting list, stays, marketing, invoices | You |
| Reload the demo pages | The demo salon gets its staff, the demos get the right phone number, and they show delivery areas, Whish and a coupon code | You |
| Test on a real iPhone and a real Android phone | Phone alerts have never reached a real device; WhatsApp ordering and Arabic need checking on real phones | You, with Claude's test list |
| Backups and uptime alert: confirm Turso backups and add a free uptime monitor | You learn about an outage from a monitor, not from a customer | You |

**Should do in the first weeks:**

| What is missing | Why it matters | Who |
| --- | --- | --- |
| AI keys (Google Gemini, Groq) | Without Gemini, AI photos, menu import and the AI assistant are off; without Groq, About-page writing and voice questions are off; without either, AI product descriptions are off | You |
| Demo pages have no loyalty card or OMT yet (delivery areas, Whish and coupons are set up) | Businesses trying the demos see most, not all, of what sets Core Shop apart | Claude, if wanted |
| Subscription receipts | Owners paying by Whish or OMT will ask for a receipt; today this is manual | You decide, Claude can build |
| 5 to 10 pilot businesses | Real quotes and photos for the landing page, which has no testimonials yet | You |
| Sales materials: the pitch decks and launch checklist were deleted | Needed for meetings with businesses | Claude can rebuild |
| Review the privacy and terms pages | They should name the company, a Lebanese contact and how orders are stored | You |

## After launch: features competitors have that we don't

None of these block launch. Pilot businesses should decide which comes first.

| Feature | Who has it | Effort |
| --- | --- | --- |
| Owner's own web address (for example, order.mycafe.com) | Zyda, Shopify | Medium |
| Card payments online (Areeba or Tap) | Zyda, Foodics | Needs a merchant account first |
| Airbnb calendar link for stays | Booking tools | Small |
| AI that takes orders inside WhatsApp chats | Zyda | Large |
| Pay at the table | Restbits, BIM POS | Medium |
| Links to cashier systems and delivery apps | Foodics, Restbits | Large |
| Gulf currencies (SAR, AED, JOD) | Zyda, Salla, Zid | Small to medium |

Where we already lead: we are the only product with USD and LBP side by side and Whish, OMT and cash on delivery at checkout. We cover five business types, with Arabic and WhatsApp built in, from $49 a year with no commission.

## Launch steps, in order

Tick each step as you go. The full server instructions are in [deploy/README.md](../deploy/README.md).

- [ ] Send Claude the +961 WhatsApp number, the site address and the Whish/OMT details
- [ ] Rent the server and point the domain at it (deploy/README.md, steps 1 to 3)
- [ ] Create the settings file with all the keys (step 4)
- [ ] Build and start the app, then add HTTPS (steps 5 and 6)
- [ ] Run deploy/update.sh so the database is up to date
- [ ] Reload the demo pages once the +961 number is set, and create the staff login (step 7)
- [ ] Add the daily reminder job (step 8)
- [ ] Add an uptime monitor and confirm Turso backups
- [ ] Test on a real iPhone and Android: sign up, add items, order, book, join a waiting list, get the phone alert
- [ ] Sign the first pilot business
