# Put GIMT.Store on a server

Written for one Ubuntu server with Nginx, PHP-FPM, MariaDB and Node.js. The commands follow the documentation of these programs, but have not been run on a live server yet: do a full test on a staging address first.

Shared hosting works only if it can run a Node.js 22 application next to PHP. For Hostinger every step is in [HOSTINGER.md](HOSTINGER.md).

## 1. Before launch: decide and check

**Must be done by the owner**

- [ ] GST rates and HSN codes of every product, checked by an accountant. Also whether delivery and COD charges carry GST; the store does not add it to them.
- [ ] Seller name, address, state and GSTIN in *Admin → Settings → Orders & invoice*. Invoices need them, and the state decides between CGST/SGST and IGST.
- [ ] Real products, prices, stock, ISBNs and pictures. Everything from the seeder is demo data. Several demo books carry the names of real books and authors with **invented covers**: do not sell under them.
- [ ] Terms, privacy policy, return and shipping policy, read by someone who knows the law.
- [ ] The claims in the footer and on the homepage: "100% Genuine Products", "PCI DSS Compliant", delivery times, free delivery limit.
- [ ] Support phone, e-mail, opening hours, social links, app links.

**Technical**

- [ ] Remove demo data: `php bin/console.php demo:clear` (shows the counts and asks first).
- [ ] Your own staff accounts through `php bin/console.php create-admin`; no demo accounts left.
- [ ] Cashfree sandbox test: successful, failed and cancelled payment, webhook, full and partial refund. The points marked **unconfirmed** in `INTEGRATIONS.md` need an answer from this test.
- [ ] A real e-mail arrives (*Admin → Settings → E-mail server → test e-mail*), and SPF and DKIM are set for the domain.
- [ ] One order with real money, refunded afterwards.

## 2. Server

Packages: Nginx, MariaDB 10.11 or MySQL 8, Node.js 22, PHP 8.2+ FPM with `curl`, `exif`, `gd` (with WebP), `mbstring`, `mysql`, `opcache`, `xml`.

The database needs no settings of its own. A shop from before 29 December 2026 needs `php bin/console.php search:reindex` once: since then short words such as "10" or "GK" are found on servers that index only longer ones, too.

PHP limits (`php.ini` of FPM), for e-books up to 100 MB:

```ini
upload_max_filesize=110M
post_max_size=112M
max_execution_time=120
```

## 3. Backend

```bash
cd /var/www/gimtstore/backend
cp .env.example .env && chmod 640 .env    # then fill it in; APP_ENV=production, https:// in APP_URL
php bin/console.php key:generate          # put the printed APP_KEY line into .env
php bin/console.php migrate
php bin/console.php create-admin
```

- **`APP_KEY` must be kept safe.** It encrypts the keys and passwords entered in the admin panel and signs the links in marketing mails. Store a copy outside the server, for example in a password manager. Never make a new one for a running shop: without the old key the stored keys cannot be read and have to be entered again, and the unsubscribe links in mails already sent stop working.
- The PHP user needs write access to `backend/storage` and `backend/public/media`, and to nothing else.
- `backend/storage` must never be reachable from the web: paid e-books are in it. Only `backend/public` is served.
- One cron line for the PHP user, every minute. Without it, no e-mail or WhatsApp message is sent, e-mail flows and campaigns stand still, and unpaid orders keep their stock:

```cron
* * * * * php /var/www/gimtstore/backend/bin/console.php cron >/dev/null
```

When frontend and API are not on one server, or the API has an address of its own, set these in `backend/.env` too:

| Setting | What for |
|---|---|
| `PROXY_SECRET` | the same random text (32 characters or more) as in the environment of the frontend. The API then believes the frontend, wherever it is, when it says which visitor a request is for. Search engines are told to leave out what is asked for at the API directly |
| `WEBHOOK_URL` | address of the API, for the messages of Cashfree, Snapkio and the shipping partners. Blank: `APP_URL` |
| `PUBLIC_DIR` | the web root, when it is not `backend/public`. `index.php` finds the private part around it, or in a folder `backend` beside it |
| `SHARED_HOSTING` | `1`: the panel does not judge the free room on the disk |

`cron` starts the periodic commands itself, so they need no lines of their own. A run that finds the one before still busy ends at once.

| Command | How often `cron` runs it | What it does |
|---|---|---|
| `orders:expire` | every minute | cancels unpaid online orders whose time is up and frees their stock; asks Cashfree again about payments that had no final answer |
| `parcels:follow` | every minute, about 25 seconds | asks the shipping partners about booked parcels that are due: usually every 3 hours, on the day of delivery every hour. What became of a booking without an answer is asked after 1, 5, 15 and 60 minutes, then every 6 hours |
| `flows:run` | every minute | moves people through the e-mail flows, sends the next portion of campaigns |
| `mail:send` | every minute | delivers waiting e-mails |
| `whatsapp:send` | every minute | queues reminders that are due, delivers waiting WhatsApp messages |
| `indexnow:send` | every minute | tells search engines about changed pages |
| `refunds:sync` | every 15 minutes | asks Cashfree about refunds that are still pending |
| `clarity:fetch` | once a day between 05:35 and 09:30 Indian time, when a Clarity token is saved | fetches the numbers of the day before from Microsoft Clarity. If the server is off at that time, the day has no numbers of its own |
| `migrate` | in the first minute after an update that changed `database/*.sql` | creates the new tables |
| `cleanup` | once a day | deletes expired sessions and links, old guest carts, logs, statistics, and parcel labels 60 days after the parcel came to its end |
| `seo:audit` | every minute a piece of a check that is running; a new check every 7 days, unless switched off in *Admin → SEO → Site audit* | checks the pages of the shop. While no check runs, `cron` does one waiting speed test instead |
| `security:check` | once a day | runs the checks of *Admin → Security* and reports what is wrong. New entries of the audit log are sealed every minute |
| `backup:make` | as often as chosen in *Admin → Security → Backups*, every day at first | makes an encrypted backup of the database in `backend/storage/backups` and reads it back |
| `seo:work` | every minute, about 12 seconds | fetches the places of followed words (twice a day), asks Google which pages are in its index, looks whether links on other websites still exist, fetches links from Bing (once a week) and what visitors measured (once a day). Each part runs only when its account is connected |

To run only when needed: `mail:retry` (after the mail server was repaired), `search:reindex`, `db:export` (the database as one .sql file for the first import elsewhere; to move a shop with its history, use a backup), `backup:restore` (section 8), `security:accept-code` (section 9) and `security:reseal` (section 10).

## 4. Frontend

```bash
cd /var/www/gimtstore/frontend
export NEXT_PUBLIC_SITE_URL=https://gimt.store API_ORIGIN=http://127.0.0.1:8095
npm ci && npm run build
cp -r public .next/standalone/ && cp -r .next/static .next/standalone/.next/
```

Both variables are needed for the build **and** for the running server. Service file `/etc/systemd/system/gimtstore.service`:

```ini
[Service]
WorkingDirectory=/var/www/gimtstore/frontend/.next/standalone
Environment=NODE_ENV=production HOSTNAME=127.0.0.1 PORT=3100
Environment=NEXT_PUBLIC_SITE_URL=https://gimt.store API_ORIGIN=http://127.0.0.1:8095
ExecStart=/usr/bin/node server.js
Restart=always
User=www-data
[Install]
WantedBy=multi-user.target
```

## 5. Nginx

Nginx sends the API and media straight to PHP and the rest to Next.js. Next.js itself also reads the API while it builds pages, through a second, internal server on port 8095. Both share this file, `/etc/nginx/snippets/gimtstore-php.conf`:

```nginx
root /var/www/gimtstore/backend/public;
client_max_body_size 112m;

location /media/ {
    location ~* \.(php\d?|phtml|phar)(/|$) { return 403; }
    location ~ ^/media/w(\d+)/(.+)$ { try_files /media/cache/w$1/$2.webp @php; expires 30d; }
    try_files $uri @php;
    expires 30d;
}
location /api/v1/ { try_files /dev/null @php; }
location /feeds/  { try_files /dev/null @php; }
location @php {
    include fastcgi_params;
    fastcgi_param SCRIPT_FILENAME $document_root/index.php;
    fastcgi_param SCRIPT_NAME /index.php;
    fastcgi_read_timeout 120s;
    fastcgi_pass unix:/run/php/php-fpm.sock;
}
```

The site:

```nginx
server {
    listen 443 ssl http2;
    server_name gimt.store;
    # certbot adds ssl_certificate and ssl_certificate_key
    include snippets/gimtstore-php.conf;
    location / {
        proxy_pass http://127.0.0.1:3100;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto https;
    }
}
server {
    listen 127.0.0.1:8095;
    include snippets/gimtstore-php.conf;
}
server { listen 80; server_name gimt.store www.gimt.store; return 301 https://gimt.store$request_uri; }
```

Behind Cloudflare or another proxy, set Nginx's `real_ip_header` (Cloudflare: `CF-Connecting-IP`, with one `set_real_ip_from` for each of its address ranges); otherwise all shoppers share one address and block each other through the rate limits. The same goes for the addresses under *Security → IP rules*: before you block or allow one, look whether that page shows your own address and not the one of the proxy. Allow direct connections to the server only from the proxy, or anybody can walk around it. *Admin → Security → Connections* shows whether it is right.

### When nobody gets into the admin panel

These commands work on the server only, as the PHP user in `backend/`:

| Command | When |
|---|---|
| `php bin/console.php security:open` | your address is blocked or not allowed, the account is locked, the panel is locked down, or the codes by e-mail do not arrive. Removes address rules, locks and the lockdown and switches codes by e-mail off; passwords and apps stay |
| `php bin/console.php security:reset-two-factor name@example.com` | the phone and the recovery codes are lost, or `APP_KEY` was changed. The password alone is enough until a new app is set up |
| `php bin/console.php create-admin` | the password is lost and no e-mail arrives. With the address of an existing account it gets a new password and becomes active again |

## 6. Payments, e-mail and WhatsApp

The keys are entered in the admin panel by a super admin and stored encrypted. Each page has a button that checks them.

| Service | Page | Without an entry there |
|---|---|---|
| Cashfree | *Admin → Settings → Payment gateway* | `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY` and `CASHFREE_MODE` in `backend/.env` |
| E-mail server | *Admin → Settings → E-mail server* | `MAIL_*` and `SMTP_*` in `backend/.env` |
| WhatsApp (Snapkio) | *Admin → Settings → WhatsApp* | off: there is no `.env` value |

The values in `.env` are only a fallback: an entry in the panel wins. Leave them empty on a new server.

1. Enter the Cashfree test keys in *test mode* and test everything in section 1. In test mode everybody can order without paying, e-books included, so do this before the shop is public. Such orders are marked and are in no report.
2. In the Cashfree dashboard: allow the domain, and add the webhook `https://gimt.store/api/v1/webhooks/cashfree`.
3. Enter the live keys, choose *live mode*, and tick the ways to pay that Cashfree has approved. The checkout names exactly these. The test keys stay stored for the payments made with them.
4. In Snapkio (Developer → Webhooks): add the webhook address shown on the WhatsApp page and enter its signing secret there.

Refunds are always started by staff in the admin panel; cancelling a paid order does not refund it.

## 7. Search engines and tracking

- *Admin → Settings → SEO integrations*: IndexNow key, and the verification codes of Google Search Console and Bing Webmaster Tools.
- Submit `https://gimt.store/sitemap.xml` in both, and the product feed in Google Merchant Center.
- *Admin → Settings → SEO integrations*: GA4, Tag Manager and Clarity IDs. *E-commerce integrations*: Meta Pixel. If GA4 or the pixel also run inside Tag Manager, enter them in one place only, or every visit counts twice.
- *Admin → Analytics → Clarity*: the API token, if the numbers of Clarity should appear in the panel. Read the note about visitors under 18 there first.

## 8. Backups

`cron` makes a backup of the database every day: encrypted, in `backend/storage/backups`, the newest 14 are kept (*Admin → Security → Backups*). They lie on the same server, so they help after a mistake, not after a broken disk or a break-in. **Copy to another machine every day**: `backend/storage/backups`, `backend/storage/ebooks` and `backend/public/media` (without `cache/`).

**Keep a copy of `backend/.env` apart from the backups.** It holds `APP_KEY`: without it no backup can be read, and with it everybody can read them.

Putting one back: the button on the page Backups, or for a large database `php bin/console.php backup:restore <number>` on the server, because a web server may stop a request that takes minutes. The shop is closed meanwhile. A backup of the state before is made first. If anything fails, nothing is changed. Staff accounts, passwords and roles stay as they are; orders and changes since the backup are gone from the shop and are only in the backup made before.

On a new server: copy the code of the **same version**, the old `.env`, media and e-books, then

```bash
php bin/console.php migrate
php bin/console.php backup:restore /path/to/file.gimtbackup
```

Staff sign in as before. The sign-in policy, address rules, alerts and the backup schedule are not taken over: set them again under *Admin → Security*.

A backup fits only the version of the shop it was made with: after an update that brings new tables, make a new one. The database needs InnoDB tables without triggers, and room for the undo log of one full copy. Try a restore once before launch.

## 9. Updates

Back up (`backup:make`), copy the new code (keep `backend/.env` with its `APP_KEY`), run `migrate` (it only adds missing tables; `cron` does the same within a minute), build the frontend, restart `gimtstore` and reload PHP-FPM. Then:

```bash
php bin/console.php security:accept-code   # the daily check compares the server code with this state
php bin/console.php backup:make            # older backups do not fit new tables
```

## 10. Security

- **Database account**: one for this shop alone, never `root`: `GRANT ALL ON gimtstore.* TO 'gimtstore'@'localhost'`.
- **Virus scanner** (optional, needs about 1.5 GB of memory): install `clamav-daemon`, set `StreamMaxLength 110M` in `clamd.conf` (at least `EBOOK_MAX_MB`), and `CLAMAV=unix:///run/clamav/clamd.ctl` in `backend/.env`. PHP needs access to this socket. While it is set but the scanner does not answer, no file can be uploaded.
- **"Server code is changed"** without an update: somebody was on the server. Take it off the net, look at the files that are named, and change all passwords and keys.
- **"Audit log: the seals do not fit"**: entries were changed or removed in the database, or `APP_KEY` was changed. Compare with an older backup first. `php bin/console.php security:reseal` starts a new chain; what was changed before can then no longer be seen.
