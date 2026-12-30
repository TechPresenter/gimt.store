# Integration facts (read from the official docs on 27 Dec 2026)

Points marked **unconfirmed** were contradictory or missing in the docs: check them in the Cashfree sandbox before going live.

## Cashfree Payment Gateway

- `x-api-version: 2026-01-01`. Sandbox `https://sandbox.cashfree.com/pg`, production `https://api.cashfree.com/pg`.
- Headers: `x-client-id`, `x-client-secret`, `x-api-version`; optional `x-request-id`, `x-idempotency-key` (UUID; same key + different body = 422).
- **Create order** `POST /orders`: `order_id` (3–45 chars, `[A-Za-z0-9_-]`, unique; duplicate = 409), `order_amount` (≥ 1, two decimals), `order_currency`, `customer_details` {`customer_id` (3–50, alphanumeric), `customer_phone` (10 digits for India; other countries with `+` and code, as stored. **Unconfirmed** with a real account: try one in the sandbox), `customer_name`, `customer_email`}, `order_meta` {`return_url` (≤ 250), `notify_url` (https, ≤ 250)}, `order_expiry_time` (ISO 8601; minimum **unconfirmed**), `order_note`.
  Response: `cf_order_id` (string), `payment_session_id`, `order_status` ∈ ACTIVE, PAID, EXPIRED, TERMINATED, TERMINATION_REQUESTED.
- No placeholder syntax is documented for `return_url`: put our own order number in the URL.
- **Get order** `GET /orders/{order_id}`; paid only when `order_status = PAID`.
- **Payments** `GET /orders/{order_id}/payments` → array with `cf_payment_id` (string or number: compare as string), `payment_status` ∈ SUCCESS, NOT_ATTEMPTED, FAILED, USER_DROPPED, VOID, CANCELLED, PENDING; `payment_amount`, `payment_currency`, `payment_group`, `payment_method`, `payment_message`, `payment_time`, `payment_completion_time`.
- **Refund** `POST /orders/{order_id}/refunds`: `refund_amount`, `refund_id` (3–40; use letters and digits only), `refund_note` (3–100), `refund_speed` STANDARD. Within six months. Response `cf_refund_id`, `refund_status` ∈ SUCCESS, PENDING, PENDING_APPROVAL, CANCELLED, ONHOLD, REJECTED. `GET /orders/{order_id}/refunds/{refund_id}`.
- **Browser SDK** `https://sdk.cashfree.com/js/v3/cashfree.js` → `const cashfree = Cashfree({ mode: 'sandbox' | 'production' }); cashfree.checkout({ paymentSessionId, redirectTarget: '_self' | '_modal' })`. `_modal` resolves with `error`, `redirect` or `paymentDetails`; `_self` leaves the page. Always confirm the result on the server.
- **Webhook**: headers `x-webhook-signature`, `x-webhook-timestamp`, `x-webhook-version`. Signature = `base64(HMAC-SHA256(timestamp + rawBody, client_secret))`, no separator (one pseudo-code line shows a dot, all code samples do not: **confirm in sandbox**). Use the raw body. Non-2xx is retried, so handling must be idempotent.
  Types: PAYMENT_SUCCESS_WEBHOOK, PAYMENT_FAILED_WEBHOOK, PAYMENT_USER_DROPPED_WEBHOOK, REFUND_STATUS_WEBHOOK, AUTO_REFUND_STATUS_WEBHOOK, PAYMENT_CHARGES_WEBHOOK. Paths: `type`, `event_time`, `data.order.{order_id,order_amount,order_currency}`, `data.payment.{cf_payment_id,payment_status,payment_amount,payment_currency,payment_message,payment_group,payment_method}`, `data.refund.{refund_id,cf_refund_id,refund_status,refund_amount}`.
- **Ways to pay**: `order_meta.payment_methods` of the order, comma-separated: `upi`, `cc`, `dc`, `ccc`, `ppc`, `nb`, `app` (wallets), `paylater`, `ccemi`, `dcemi`, `cardlessemi`. Left out = everything the account has.
- **Refunds made in the dashboard**: the store expects a REFUND_STATUS_WEBHOOK with `data.refund.order_id` for them too, and then records them. **Unconfirmed**: try one in the sandbox.
- **Harmless key check**: `GET /orders/{an id that does not exist}` answers 404 with good keys and 401 with wrong ones. Nothing is created.
- **Keys** (owner): Merchant Dashboard → Payment Gateway → Developers → API Keys. Test and live keys are separate pairs. `notify_url` of every order carries the webhook address, so nothing has to be entered by hand; it must be https.
- Sandbox: UPI `testsuccess@gocash`, `testfailure@gocash`; card Visa 4706131211212123, 03/2028, CVV 123, OTP 111000.

## Snapkio (WhatsApp)

Read from the public documentation on snapkio.com. Nothing here was tried with a real account.

- Base `https://snapkio.com/api/v1`, `Authorization: Bearer sk_live_…`. `sk_test_…` keys read but never send (403 `sandbox_read_only`). Keys are created in the app under Developer → API keys, need a plan with API access, and are shown once.
- **Send** `POST /whatsapp/messages` (scope `inbox.reply`): `{phoneNumberId, to (E.164), type: "template", name, language, params: {body: [...]}}`. `phoneNumberId` is the id Snapkio gives the number, not the number. 2xx = queued by Snapkio, **not** delivered; message states are not reported back, so the log says “Sent”, never “Delivered”.
- `Idempotency-Key` header: the same key does not send twice within 24 hours. Every queued message keeps its own key over all retries.
- **Templates** `GET /whatsapp/templates?limit&cursor` (scope `templates.view`) → `{items, nextCursor}`. The fields of an entry are **not documented**: the shop needs `name` and `language` and shows status, category and text only when they are there.
- **Contacts** `POST /contacts` (scope `contacts.create`): `{phoneE164, name?, optIn: {status: "opted_in", source}}`. A failure never stops a message.
- **Errors** `{error: {code, message, details, requestId}}`: 401 key, 402 `INSUFFICIENT_BALANCE` or plan, 403 scope (`details.missing`), `ip_not_allowed`, `sandbox_read_only`, 409 `idempotency_in_progress`, 422 values, 429 with `Retry-After` (seconds).
- **Webhook** (owner: Developer → Webhooks, https only): `X-Webhook-Signature: t=<unix>,v1=<hex>`, HMAC-SHA256 of `t.rawBody` with the `whsec_…` secret; several `v1` while a secret is replaced. The shop accepts five minutes, remembers every event id, and only reacts to `message.received`.

## Shipping partners

Read from the public documentation, help pages and panels of the three companies on 30 Dec 2026. Nothing here was tried with a real account; **unconfirmed** marks what they leave open. For all three:

- The shop asks for the state of every open parcel itself. Messages (webhooks) only make it faster, and none of the companies promises to repeat one.
- The first real parcel should go to the owner's own address: book it, read the **cash amount on the label**, cancel it before the pickup, and look whether the money is back in the wallet.
- From ₹50,000 on the law asks for an e-way bill. The shop does not make one, so it does not book such parcels.

### Shiprocket

- `https://apiv2.shiprocket.in/v1/external`. No test system: an AWB takes money from the wallet, a pickup sends somebody.
- **Login** `POST /auth/login` with the e-mail and password of an **API user**. A wrong login answers 400; three within 30 minutes close the login, so the shop rests 30 minutes after one. The token lives 10 days; the shop keeps it encrypted for 8 and renews it once after a 401.
- **HTTP 200 is no success**: AWB, pickup, label, cancelling and tracking report failures inside a 200. The answer to the AWB request may even be plain text.
- **Booking**: `POST /orders/create/adhoc` → `POST /courier/assign/awb` (costs money) → `POST /courier/generate/pickup` → `POST /courier/generate/label`, in this order because some couriers give the label only after the pickup is booked. Creating an order may already assign an AWB. A cancelled `order_id` cannot be used again, so every attempt has its own number. For cash orders the shop compares the total Shiprocket has worked out with its own **before** the AWB. Names and addresses need English letters.
- **Cancel** before the pickup: `POST /orders/cancel` with Shiprocket's own order number and nothing else, because the field `tab_type` can cancel every new order of the account. It is only asked for: tracking tells when it is done, and then the money comes back (3 to 4 working days). Too late, the parcel turns round and costs the way back.
- **Track** `POST /courier/track/awbs`, 50 at once. Only the numbers of the *shipment* status count; the *order* status uses other numbers for the same things. Limit 360 requests a minute.
- **Webhook**: one address per account; `x-api-key` holds the token. The address must not contain `shiprocket`, `kartrocket`, `localhost`, and better not `sr` or `kr`. It is saved only when the shop answers a test within 30 seconds. Events are never repeated.
- Shiprocket plans a pickup at most one week ahead. When it refuses a day, the parcel stays booked and the shop says that the pickup is not confirmed.
- **Unconfirmed**: that the courier collects exactly the total of the order (check the first label); the least balance for an AWB and the text when it is too low; the answer to a wrong pickup address in a new order; whether an unconfirmed phone number of the pickup address or an unfinished KYC stops the order, the AWB or only the pickup; the host of the label (the shop takes only `*.s3.ap-south-1.amazonaws.com` and `*.shiprocket.in`/`.co`) and how long its link lives. Status numbers without an explanation: 11, 43, 55, 68, 73, 75, 91 and 94 to 96. By their names 75 and 91 count as coming back and 68 as booked; the others change nothing.
- **Owner**: account and KYC → bank account for the cash money → *Settings → Pickup Address* (confirm the phone) → recharge the wallet (₹500 or more) → *Settings → API → Add New API User* with an e-mail address that is **not** the login, modules Orders, Shipments, Courier and Settings. Then e-mail and password into the shop, *Check connection*, choose the pickup address. Webhook: *Settings → API → Webhooks*, address and token from the shop, type `x-api-key`.

### Shipway

- `https://app.shipway.com/api`, `Authorization: Basic base64(e-mail:license key)`. No test system. `shipway.in` is another product that only tracks.
- **HTTP status does not tell success**: most failures are a 200 with `success: false`, in many spellings. An order can be created while its AWB failed.
- **Booking** `POST /v2orders` with warehouse and courier makes order, AWB and label in one step. The label comes **only then**; later it can be printed in the panel of Shipway only. Then `POST /Createmanifest/` and `POST /createpickup/`. Weight in grams there, in kilograms for `GET /getshipwaycarrierrates`; prices are without GST. After an unclear answer the shop looks the order up with `GET /getorders`.
- **Cancel** `POST /Cancel/`: for many couriers only inside Shipway, **not at the courier**. The parcel then must not be handed over. A second request for the same AWB is refused, so after a refusal the shop looks whether the order still has its AWB. When the money comes back is **unconfirmed**.
- **Track** `GET /tracking`. `RTO` = on its way back, only `RTD` = back at the shop; `PCAN` = the visit was cancelled, the parcel is still booked.
- **Webhook** only with the paid plan "Shipway Delight". It is not signed and has no field for a token, so the address holds it; own headers are possible.
- **Unconfirmed**: that `order_total` is what the courier collects (check the first label); sentences for an empty wallet, an unserved pincode and an order number used before, and whether a cancelled number can be used again; when the wallet is charged; whether the prices contain the cash fee, and that GST is missing in them (only the rate card says so); what `/createpickup/` answers on success and whether it is needed after the manifest, so everything but a clear yes becomes a note for the staff; its date (described as yyyy-dd-mm, but the example is yyyy-mm-dd, which the shop sends); the host of the label (the shop takes only `*.shipway.com`) and how long its link lives; the greatest length of names and addresses (the shop keeps to the form of the panel); limits of requests; status codes outside the lists, which change nothing and are logged.
- **Owner**: account → *Settings → KYC* and *Bank Details* → *Settings → Pickup Address* → *Settings → Courier Selection* → leave *Auto Assignment* off → recharge the wallet → *Settings → Profile → API license key*; under *Data Privacy Settings* the switch "API" must be on. Then the e-mail address of the account and the key into the shop, *Check connection*, choose the warehouse.

### Shadowfax

- Live `https://dale.shadowfax.in/api`, test `https://dale.staging.shadowfax.in/api`, each with its own token: `Authorization: Token <token>`. It does not expire. In test mode nobody comes and nothing is charged; a test parcel does not move by itself.
- A refused order answers **200** with `"message": "Failure"`.
- **Booking** `POST /v3/clients/orders/` also orders the pickup, at the address sent with it: there is no list of addresses and no pickup request. So the dispatch address of the shop must be complete, with a 10-digit phone number. The same order number is refused for 5 minutes only, later it makes a second paid parcel; the shop therefore takes an AWB first and books with it.
- **Label** as a link to a PDF, valid for 2 days; the shop stores the file at once. **Cancel** before the pickup: the money comes back. **Track** up to 50 at once.
- **Webhook** with `Authorization: Token <token>` or the bare token, best effort, answer within 10 seconds. Shadowfax has to switch it on.
- **Unconfirmed**: price and permission above 2 kg; whether the account is Regular or Surface; the price for accounts that pay by invoice (the shop then shows none); whether cash is possible at every PIN code; what a used AWB answers; the refund after the pickup; until what hour a parcel is collected on the same day; the host of the label (the shop takes only `storage.googleapis.com` and `*.shadowfax.in`); numbers of the request limits; how many orders are allowed while the KYC is pending; whether the panel puts "Token " before what is typed, and what its integration types are called. Tracking marks its times as UTC, but they may be Indian time: then the shop shows them 5½ hours too late.
- **Owner**: `shadowfax360.in` → GST and KYC (until it is finished the number of orders is limited) → *Finance → Wallet → Add Gems* → bank account under *Profile* → *Integrations → API Integration → Get Testing Token / Get Production Token*. The token and its mode into the shop. Webhook: *Integrations → Webhooks → Add New Webhook*, address and token from the shop, kind "Token", integration type for deliveries.

## Microsoft Clarity

Read from Microsoft Learn on 28 Dec 2026. Nothing here was tried with a real project; **unconfirmed** marks what the documentation leaves open or what only others report.

- **Data Export** `GET https://www.clarity.ms/export-data/api/v1/project-live-insights?numOfDays=1|2|3&dimension1=…`, `Authorization: Bearer <token>`. The last 24, 48 or 72 hours before the request, in UTC. Ten requests per project and day, at most 1,000 rows, no further pages. Dimensions: `Browser`, `Device`, `Country/Region`, `OS`, `Source`, `Medium`, `Campaign`, `Channel`, `URL`. **Unconfirmed**: some examples say `Country`, so the shop tries both; when the ten begin again (the shop assumes 00:00 UTC) and whether failed requests count (it assumes yes).
- **Answer**: a list of `{metricName, information: [rows]}`, counts as text. The documentation shows only `Traffic` (`totalSessionCount`, `totalBotSessionCount`, `distantUserCount`, `PagesPerSessionPercentage`, which is a number of pages and no percentage). **Unconfirmed**, reported by others: `distinctUserCount`; metric names without spaces; `ScrollDepth` `{averageScrollDepth}`; `EngagementTime` `{totalTime, activeTime}`, unit (read as seconds) and sum or average unknown; `RageClickCount`, `DeadClickCount`, `QuickbackClick`, `ExcessiveScroll`, `ScriptErrorCount`, `ErrorClickCount`, each `{sessionsCount, sessionsWithMetricPercentage, subTotal}`. Whether sessions include those of bots is not said.
- **Errors**: 400 parameters, 401 token wrong or expired, 403 no right, 429 the ten are used up.
- **Token** (owner): Clarity → Settings → Data Export → Generate new API token; only admins of the project. How long it is valid is not documented.
- **Only links**: recordings and heatmap pictures have no interface, and Clarity forbids being shown inside another website (`X-Frame-Options: SAMEORIGIN`). The panel therefore opens Clarity in a new tab: `https://clarity.microsoft.com/projects/view/{id}/` with `dashboard`, `impressions` (recordings; `rageClickCount=1`, `deadClickCount=1`, `QuickbackClickPresent=1`, `ExcessiveScrollPresent=1`) or `heatmaps` (`url_h` = a page). **Unconfirmed**: these filters were seen in the public demo, not in a document; only `Last 3 days` is known as a period. If a filter is ignored, the list opens without it.
- **Age**: Microsoft says Clarity should not be used on websites made for people under 18 ([source](https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-api)). The shop sells school books, so the panel shows this before Clarity is switched on; the owner decides.
- Clarity itself keeps numbers and heatmaps for nine months and recordings for 30 days.

## Google Search Console, Chrome report and Bing links

Read from the official pages on 28 Dec 2026. Nothing here was tried with a real account; **unconfirmed** marks what the documentation leaves open or what only others report.

- **Search numbers** `searchAnalytics/query`: at most 25,000 rows a request, about 16 months back. Finished after two to three days; with `dataState: all` the answer names the first unfinished day (`metadata.first_incomplete_date`, Pacific Time). Rare searches are left out of the rows but counted in the totals.
- **Index check** `POST https://searchconsole.googleapis.com/v1/urlInspection/index:inspect`: 2,000 a day and 600 a minute for each website. It tells what is in the index, not how the page is now. `coverageState` is free text without a list of values, so the shop decides by the other fields.
- **Links to the shop**: Search Console has no interface for them. The owner exports them with the button of the "Links" report, choosing "Latest links" (CSV or Google Sheet, at most 100,000 rows; the shop takes 20,000 a file). **Unconfirmed**: the names of the columns. The shop recognises them loosely and lets staff choose; try it with a real file.
- **Chrome UX Report** `POST https://chromeuxreport.googleapis.com/v1/records:queryRecord` and `:queryHistoryRecord`: 28 days, new once a day, 150 requests a minute, free. 404 = too few visitors. The key of the speed tests works when "Chrome UX Report API" is switched on in the same Google Cloud project and the key is allowed to use it (**unconfirmed**: no page names both services together). Google plans to take these numbers out of the PageSpeed interface.
- **Bing** `GET https://ssl.bing.com/webmaster/api.svc/json/{GetUserSites|GetLinkCounts|GetUrlLinks}?apikey=…`: the key is part of the address, so addresses are never logged. Errors are status 400 with `ErrorCode` (3 key, 4 and 5 too many requests, 7 and 11 unknown address). **Unconfirmed**: in 2026 users report empty answers although Bing shows links on its website; the panel then says that Bing returned no link data. Bing gives no limits in numbers.
- **Key** (owner): Bing Webmaster Tools → Settings → API access → API key. One key for all websites of the account.

## Google structured data

- Product: `name`, `image`, `offers{price, priceCurrency}` required; add `description`, `sku`, `brand`, `gtin13`, and for books `"@type": ["Product","Book"]` with `isbn`. Offer: `availability`, `itemCondition`, `url`, `priceValidUntil` (deals only), `shippingDetails`, `hasMerchantReturnPolicy`.
- `OfferShippingDetails`: `shippingRate` MonetaryAmount, `shippingDestination` DefinedRegion `addressCountry: IN`, `deliveryTime` with `handlingTime` and `transitTime` QuantitativeValue (`minValue`, `maxValue`, `unitCode: DAY`).
- `MerchantReturnPolicy`: `applicableCountry`, `returnPolicyCategory` (`MerchantReturnFiniteReturnWindow` + `merchantReturnDays`, or `MerchantReturnNotPermitted` for e-books), `returnMethod`, `returnFees`. Declare the standard policy once on Organization with an `@id` and reference it.
- Ratings: only genuine reviews that are visible on the page; never fake, never copied from other sites.

## Google Merchant feed (India)

Price format `299.00 INR`, GST included; `sale_price` for discounts. Books: `gtin` = ISBN-13 without hyphens. Without a GTIN and MPN+brand: `identifier_exists: no`. `shipping_weight` like `0.4 kg`. Shipping is required for India.

## IndexNow

`POST https://api.indexnow.org/indexnow`, `Content-Type: application/json; charset=utf-8`, body `{host, key, keyLocation?, urlList}`; up to 10,000 URLs. Key: 8–128 characters (use hexadecimal). Key file `https://host/{key}.txt` contains the key. 200 = received, 202 = key check pending, 400, 403 key invalid, 422 URL/host mismatch, 429 too many.
