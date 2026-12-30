# Run it on your computer (Windows)

## You need

- [XAMPP](https://www.apachefriends.org/) with PHP 8.2 or newer in `C:\xampp`. Elsewhere: set the environment variable `XAMPP_DIR`.
- [Node.js](https://nodejs.org/) 22 or newer.

XAMPP's own Apache and MySQL do not have to run. The project starts its own on ports 8095 and 3311, so other projects stay untouched.

In `C:\xampp\php\php.ini` these extensions must be on (no `;` in front): `curl`, `exif`, `fileinfo`, `gd`, `mbstring`, `openssl`, `pdo_mysql`.

## First time

1. Copy `backend/.env.example` to `backend/.env` and set:

   ```ini
   APP_ENV=local
   APP_URL=http://localhost:3100
   DB_PORT=3311
   DB_USER=gimtstore
   DB_PASS=any-password-you-like
   ```

2. Install the packages:

   ```powershell
   npm --prefix frontend install
   npm --prefix tools install
   ```

3. Start the three servers (next section), then create the tables and the demo data:

   ```powershell
   C:\xampp\php\php.exe backend\bin\console.php migrate
   C:\xampp\php\php.exe backend\bin\console.php seed
   ```

## Every day

Start each in its own window, in this order:

```powershell
node tools/dev-db.mjs
```

```powershell
node tools/dev-api.mjs
```

```powershell
npm --prefix frontend run dev
```

| Address | What |
|---|---|
| http://localhost:3100 | Store |
| http://localhost:3100/admin | Admin panel |

### The finished version instead of the development server

The third window can also run the built shop. Its pages open much faster and it needs about a tenth of the memory, but it does not notice changes in the code. Texts, products, prices and designs from the admin panel appear as usual. Build once, and again after every change of the code (about 5 minutes; database and API must run). To keep the shop on port 3100 open meanwhile, take the name `.next-build-b` for every second build: the newer one is served after a restart.

```powershell
$env:NEXT_DIST_DIR='.next-build'; npm --prefix frontend run build; $env:NEXT_DIST_DIR=$null
```

```powershell
node tools/serve-build.mjs
```

## Accounts and local mode

The seeder prints the e-mail addresses of the demo accounts. It makes up their passwords and writes them into `backend/.env` as the two `SEED_…` values.

Without Cashfree keys, checkout offers a payment simulator (only when `APP_ENV=local`). E-mails are written to `backend/storage/logs/mail` instead of being sent; `console.php cron` or `console.php mail:send` processes them.

## Where things are

- The database lives in `C:\Users\<you>\.gimtstore`, not in the project folder. **Copying the project folder does not copy the database.** Back it up with:

  ```powershell
  C:\xampp\mysql\bin\mysqldump.exe -h127.0.0.1 -P3311 -ugimtstore -p --single-transaction gimtstore --result-file=gimtstore.sql
  ```

- Uploaded images are in `backend/public/media`, e-book files in `backend/storage/ebooks`. Both belong in a backup.
- Do not keep the only copy of the project on a USB stick.

## Checks

```powershell
C:\xampp\php\php.exe backend\tests\run.php
npm --prefix frontend run typecheck
npm --prefix frontend run build
```

`run.php` uses its own database (`gimtstore_test_core`) and never touches the real one. Stop the dev server before `build`, or build into another folder with `NEXT_DIST_DIR=.next-check`.
