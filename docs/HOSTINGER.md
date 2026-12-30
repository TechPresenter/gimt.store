# Put GIMT.Store on Hostinger

**Live there since 29 December 2026.** For a Hostinger plan with PHP **and** Node.js websites. For a server of your own see [DEPLOYMENT.md](DEPLOYMENT.md); its lists "Before launch", "Payments" and "Search engines" count here too.

The shop becomes two websites:

| Address | What it is | Files |
|---|---|---|
| `https://gimt.store` | the shop and the admin panel | Node.js, from `hostinger-web.zip` |
| `https://api.gimt.store` | data and pictures; nobody has to know it | PHP, from `hostinger-api.zip` and `hostinger-media-….zip` |

The shop fetches everything from the second address and proves with a secret text (`PROXY_SECRET`) that it is the shop.

On the server the second website looks like this:

```
domains/api.gimt.store/
  public_html/   open to everybody: index.php, .htaccess, robots.txt, media/
  backend/       closed: code, .env, storage with e-books and backups
```

> **Three things are secret**: the file `.env`, `hostinger-web.zip` and the `.sql` file. Never put them into a mail or a chat, and never into `public_html`.

## 1. On your computer: make the files

Start the three servers ([SETUP.md](SETUP.md)). In PowerShell, in the folder of the project:

1. Get a secret text. Write down what stands behind `APP_KEY=`. Use it **only** as `PROXY_SECRET`, not as a new `APP_KEY`:

   ```powershell
   C:\xampp\php\php.exe backend\bin\console.php key:generate
   ```

2. The database as one file, in a private folder. `--database` names the one that goes live. Its sample orders, customers and staff accounts must be gone:

   ```powershell
   C:\xampp\php\php.exe backend\bin\console.php search:reindex
   C:\xampp\php\php.exe backend\bin\console.php db:export C:\private\shop.sql --database=gimtstore
   ```

   `search:reindex` is for the database in `backend/.env`. For another one, set `$env:DB_NAME = 'its-name'` before and `Remove-Item Env:DB_NAME` after it.

3. The two zips of the server part, and with `--ebooks` the e-book files of that database:

   ```powershell
   node tools/package-backend.mjs --ebooks=gimtstore
   ```

4. The zip of the shop. It takes a few minutes:

   ```powershell
   $env:PROXY_SECRET = 'the text of step 1'
   node tools/package-frontend.mjs https://gimt.store https://api.gimt.store
   Remove-Item Env:PROXY_SECRET
   ```

The zips are in `dist/`. Each is small enough for the upload in a browser.

The `.sql` file has every table. These are empty in it: sign-ins, one-time links, limits, logs, statistics of visits, security history, and mails that wait. Names, addresses and passwords of customers (scrambled) are in it.

## 2. In hPanel: the API

1. **Add a website** for `api.gimt.store`: an empty PHP/HTML website, not WordPress.
2. **PHP**: version **8.3**. These extensions must be on: `curl`, `dom`, `exif`, `gd`, `iconv`, `mbstring`, `nd_pdo_mysql`, `openssl`, `xmlwriter`, `zlib`. Take `nd_pdo_mysql`, not `pdo_mysql`: only one of the two can be on.
3. **SSL**: install the certificate and switch *Force HTTPS* on.
4. **Speed**: leave *automatic cache* **off** for this address. The *CDN* may stay on: it keeps pictures and nothing personal. It also locks out whoever asks too fast; the shop is not hit by that, because it asks the API directly on the same server (section 8).
5. **Database**: make a new MySQL database and a user for it. Write down name, user and password. Open it in *phpMyAdmin* → *Import* → choose `shop.sql`. It works only with an empty database; if it stops in the middle, delete all tables and start again.
6. **Files**: open the folder `domains/api.gimt.store` in the file manager, **one level above** `public_html`. Delete `public_html/default.php`. Upload `hostinger-api.zip` and all `hostinger-media-….zip` and `hostinger-ebooks-….zip`, extract each **here**, then delete the zips.
7. **Settings**: in `backend/`, copy `.env.hostinger.example` to `.env` and fill in the lines marked `<--`:
   - `APP_KEY`: exactly the one from `backend/.env` on your computer. With another one the saved keys of Cashfree and WhatsApp and the codes for signing in cannot be read.
   - `PROXY_SECRET`: the text of step 1.
   - `PUBLIC_DIR`: the real path, with the name of your hosting account.
   - `DB_NAME`, `DB_USER`, `DB_PASS`.
   - `SHARED_HOSTING=1` stays as it is. Without it about 20 visitors a second are enough for errors (section 8).

   Set the rights of `.env` to `600`.
8. **Try it**: `https://api.gimt.store/api/v1/health` shows a short text with `"ok"`. `https://api.gimt.store/` leads to the shop.
9. **Cron job**: every minute (`* * * * *`), with the name of your account:

   ```
   /opt/alt/php83/usr/bin/php /home/u000000000/domains/api.gimt.store/backend/bin/console.php cron >/dev/null 2>&1
   ```

   Without it no mail leaves and no backup is made. If hPanel shows another path for PHP 8.3, take that one.

## 3. In hPanel: the shop

1. **Add a website** for `gimt.store`: a *Node.js web app* from an uploaded file: `hostinger-web.zip`. Framework *Other*, Node.js **22**, package manager npm, entry file `server.js`, **no** build command, no environment variables: address, API and `PROXY_SECRET` are in `settings.json` in the zip.
2. **SSL**: certificate, and *Force HTTPS* on.
3. Open `https://gimt.store`. The very first visit unpacks the shop and can take half a minute. After that the first visit of each page is slow, the next ones are fast.
4. Hostinger ends the app after about 5 minutes without visitors, and the next one waits some seconds. A second cron job keeps it awake: `*/2 * * * *` with `curl -s -o /dev/null https://gimt.store/about`

## 4. Right after that

1. Sign in at `https://gimt.store/admin`. If **no** password works any more, PHP on the server lacks "Argon2". Then make a new password with `create-admin` (section 7).
2. *Settings → E-mail server*: enter the mailbox and send a test mail.
3. *Security → IP rules*: does the page show **your own** address (compare with a page such as "what is my IP")? If it shows one of the server, do not block or allow anything there, and look at `PROXY_SECRET` on both sides. If it shows one of the CDN, add the environment variable `VISITOR_HEADER` = `X-Real-IP` to the web app and restart it.
4. *Security → Site control*: *Buying* stays off until the payment test is done. With test keys everybody who knows Cashfree's test cards could take e-books, so for the test: *Maintenance mode* on, open the shop with *Look at the shop*, then *Buying* on. Afterwards *Buying* off, save the live keys, *Maintenance mode* off, and only then *Buying* on.
5. *Settings → E-commerce integrations → Rebuild search*. After that short words such as "10" and "GK" are found on this server as well.
6. *Security → Overview*: run the checks. "Regular jobs" must be fine two minutes after the cron job was made. When all looks right: *Accept code*. Do this last; hPanel may change `.htaccess` when you switch things there.
7. These addresses must **not** show anything (an error is right):
   `https://api.gimt.store/.env` · `https://api.gimt.store/backend/.env` · `https://api.gimt.store/media/` · `https://api.gimt.store/media/x.php` · `https://gimt.store/settings.json` · `https://gimt.store/app.pack` · `https://gimt.store/hostinger-web.zip`
8. Cashfree, Snapkio and the shipping partners: the address for their messages is shown on their pages under *Settings* and *Shipping → Shipping partners*. It begins with `https://api.gimt.store`.
9. *Security → Backups*: make one, download it and keep it somewhere else. Do this every week. Hostinger's own backups are extra.

## 5. Update later

1. Make a backup (*Security → Backups*) and download it.
2. On your computer: `node tools/package-backend.mjs`, and the zip of the shop with the **same** `PROXY_SECRET`.
3. Upload `hostinger-api.zip` into `domains/api.gimt.store`. In `backend/` delete the folders `bin`, `config`, `database`, `routes` and `src` (**not** `.env` and `storage`), then extract the zip at once: until then the shop shows errors. `.env`, pictures, e-books and backups are not in it, so they stay. **Do not** upload the pictures or the database again: that would undo changes made on the server.
4. New tables: the cron job makes them within a minute. Until then only the new pages say that the database is not up to date.
5. Upload the zip of the shop.
6. *Security → Overview → Accept code*, and make a new backup.

Keep the zips of the version before, and the note which backup belongs to it.

## 6. Going back

- **A bad update**: the same steps with the older `hostinger-api.zip`, and the older zip of the shop. The database can stay: updates only add tables.
- **Wrong data**: *Security → Backups → Restore*. It takes the database back to that day, also the orders.
- **Close the shop at once**: *Security → Site control → Maintenance mode*. You and your team can still look at it.

## 7. Commands

Over SSH (hPanel → *Advanced* → *SSH Access*):

```bash
cd ~/domains/api.gimt.store/backend
/opt/alt/php83/usr/bin/php bin/console.php            # lists all commands
/opt/alt/php83/usr/bin/php bin/console.php create-admin
/opt/alt/php83/usr/bin/php bin/console.php migrate
/opt/alt/php83/usr/bin/php bin/console.php security:open   # nobody gets into the panel
```

`create-admin` shows the password while you type it: nobody should look over your shoulder.

## 8. What is different here

- The panel does not show how much room is left: PHP only sees the disk of the whole machine. Look in hPanel.
- **Connections to the database**: Hostinger refuses more than about 20 new ones a second ("Operation not permitted"). With `SHARED_HOSTING=1` each PHP process keeps its connection for the next request, and a refused one is tried again for two seconds (`backend/src/Core/Db.php`).
- **The way to the API**: the CDN in front of `api.gimt.store` takes a busy shop for an attack and answers 403. So the shop looks for the API on its own server when it starts, and each minute after that. *Runtime logs* of the web app say "The API is on this computer: 127.0.0.1". "… through its public address" means that it was not found: then the shop works, but not for many visitors at once.
- **Sample books**: their 144 ISBNs are invented, so neither visitors nor search engines get to see them (`backend/config/sample_isbns.php`). The panel still shows them. As soon as the real number is entered, it appears in the shop. The files of the 47 digital products are samples as well: replace them before *Buying* is switched on.
- No virus scanner. Uploaded files are checked for their type.
- Pictures under `api.gimt.store/media` are the same as in the shop. `robots.txt` there tells search engines to stay away.
- Two settings of the database server cannot be changed on shared hosting. The shop works around both: words of two letters are stored in a longer form for the search, and locks behave as before on MariaDB 11.8.

## 9. When something is wrong

| You see | Look at |
|---|---|
| Every page of the shop says that it cannot load | does `https://api.gimt.store/api/v1/health` answer? |
| "Something went wrong on our side" | the newest file in `backend/storage/logs`; often the database lines in `.env` |
| "Too many requests" for everybody | `PROXY_SECRET` is not the same in `.env` and in the zip of the shop |
| 403 for you, while others see the shop | you opened very many pages in a short time. The CDN lets you in again after some minutes |
| Many pages fail at busy times | *Runtime logs* of the web app, and section 8 |
| Pictures are missing | was every `hostinger-media-….zip` extracted one level above `public_html`? |
| Changes appear late | *CDN* or *automatic cache* is on |
| No mails | the cron job, then *Settings → E-mail server*, then *Marketing → Delivery log* |
