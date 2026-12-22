# NEXORA Express API

This folder contains a JavaScript/Express API for the existing MySQL `nexora` database. It does not recreate the database or replace its schema; the one idempotent migration adds `cart_items.variant_key` so UI package variants can be stored.

## Setup

Requirements: Node.js 20+, MySQL, and the existing NEXORA schema applied to the `nexora` database.

1. Apply the project's existing SQL schema export using your normal database workflow. The SQL export is not copied or recreated in this folder.
2. From `backend/`, install dependencies and configure the environment:

   ```sh
   npm install
   cp .env.example .env
   ```

   On PowerShell, use `Copy-Item .env.example .env`. Set `DB_HOST`, `DB_PORT`, `DB_NAME=nexora`, `DB_USER`, and `DB_PASSWORD`. Use a least-privilege MySQL account. Add the exact Vite storefront origin to `FRONTEND_ORIGINS`; configure SMTP so password reset messages can be delivered.
3. Apply the additive migration and seed any missing starter catalog rows:

   ```sh
   npm run migrate
   npm run seed:catalog
   ```

4. Run the API:

   ```sh
   npm run dev
   ```

   The API is mounted at `http://localhost:4000/api/nexora`; `GET /health` checks process readiness without querying MySQL.
5. Create the first admin only through the CLI. In PowerShell:

   ```powershell
   $env:SEED_ADMIN_NAME = "NEXORA Admin"
   $env:SEED_ADMIN_EMAIL = "admin@example.com"
   $secret = Read-Host "Admin password" -AsSecureString
   $env:SEED_ADMIN_PASSWORD = [Net.NetworkCredential]::new("", $secret).Password
   npm run seed:admin
   Remove-Item Env:SEED_ADMIN_NAME, Env:SEED_ADMIN_EMAIL, Env:SEED_ADMIN_PASSWORD
   ```

   The script refuses to create another admin once one exists. Public registration always assigns the customer role.
6. In the Vite frontend, `VITE_USE_MOCK` defaults to `false`; Vite proxies `/api/nexora` to the backend on port `4000`. Set `VITE_API_BASE_URL` to `http://localhost:4000/api/nexora` only if you prefer direct cross-origin requests.

## Routes

The route contract is documented in the root [NEXORA-API.md](../NEXORA-API.md). This scaffold includes auth/session, catalog, promotions, account cart, checkout/order history, QRIS proof submission, admin payment verification, and finance summary routes.

Cookie authentication uses the HttpOnly cookie named by `SESSION_COOKIE_NAME` (default `nexora_session`; local `.env` may override it). Configure `FRONTEND_ORIGINS` exactly; do not use wildcard origins with credentials. Unsafe browser requests with an `Origin` header are checked against the allowlist. Production cookies are Secure automatically when `NODE_ENV=production`; set `SESSION_COOKIE_SAME_SITE` according to the deployment.

Money fields use whole rupiah integers. Checkout prices and promotions are recalculated from database products/packages and promotions; client-provided prices are ignored. Payment references are stored in the schema's unique `payments.payment_ref` column. Verification updates the payment, order, and status history in one transaction.

The existing schema has no product stock columns, so checkout does not reserve or decrement inventory. For design/video services, checkout records the configured DP and remaining balance; other packages require full payment up front.

The schema has no dedicated columns for arbitrary cart options, rush flags, or checkout line details. This implementation keeps those UI-only fields in `audit_logs.payload_json` snapshots and does not add tables or columns. Cart rows with the same product and package must be combined because the existing cart unique key only supports one row per slot.

## Local API smoke test

The backend expects the existing schema to be present. Run `npm run migrate` to add the cart package-variant field, then `npm run seed:catalog` to add any missing initial storefront categories, products, and package rates. The catalog seed is idempotent and does not overwrite existing rows.

Examples use `curl.exe` and the default allowed storefront origin. Replace product/package values with entries returned from `/catalog`.

```powershell
curl.exe http://localhost:4000/health
curl.exe -H "Origin: http://localhost:8443" http://localhost:4000/api/nexora/catalog

curl.exe -i -c cookies.txt -b cookies.txt `
  -H "Origin: http://localhost:8443" -H "Content-Type: application/json" `
  -d '{"email":"customer@example.com","password":"your-password"}' `
  http://localhost:4000/api/nexora/auth/login

curl.exe -b cookies.txt -H "Origin: http://localhost:8443" `
  http://localhost:4000/api/nexora/auth/session

curl.exe -b cookies.txt -H "Origin: http://localhost:8443" `
  -H "Content-Type: application/json" `
  -d '{"items":[{"id":"cart-item-1","productId":"canva","package":"1 bulan","price":1,"quantity":1,"rush":false,"paymentType":"LUNAS"}]}' `
  -X PUT http://localhost:4000/api/nexora/cart

curl.exe -b cookies.txt -H "Origin: http://localhost:8443" `
  http://localhost:4000/api/nexora/cart
```

Checkout expects items with `productId`, `package`, and `quantity`, plus customer fields. The server ignores the submitted `price`:

```powershell
curl.exe -b cookies.txt -H "Origin: http://localhost:8443" `
  -H "Content-Type: application/json" `
  -d '{"key":"postman-order-001","source":"direct","customer":{"name":"Test Customer","whatsapp":"6281234567890","address":""},"items":[{"id":"direct-1","productId":"canva","package":"1 bulan","quantity":1,"rush":false}]}' `
  http://localhost:4000/api/nexora/orders
```

Use the returned order ID and server-calculated `totals.due` when submitting a proof:

```powershell
curl.exe -b cookies.txt -H "Origin: http://localhost:8443" `
  -H "Content-Type: application/json" `
  -d '{"paymentRef":"QRIS-POSTMAN-001","amount":10000,"proofReference":"bank-reference-001"}' `
  http://localhost:4000/api/nexora/orders/NX-ORDER-ID/payments
```

For admin verification, log in with the seeded admin in a separate cookie jar, list pending proofs, then call:

```powershell
curl.exe -b admin-cookies.txt -H "Origin: http://localhost:8443" `
  -H "Content-Type: application/json" `
  -X PATCH -d '{"approve":true,"note":"Dana sudah diterima"}' `
  http://localhost:4000/api/nexora/admin/payments/QRIS-POSTMAN-001/verify

curl.exe -b admin-cookies.txt -H "Origin: http://localhost:8443" `
  "http://localhost:4000/api/nexora/admin/finance/summary?from=2026-01-01&to=2026-12-31"
```

Password reset is asynchronous email-based: request `/auth/forgot-password`, retrieve the emailed token, then POST `{ "token": "...", "password": "..." }` to `/auth/reset-password`. The API returns a generic response for unknown addresses; do not expose tokens in API responses or production logs.

After a test checkout, verify persisted records in MySQL Workbench:

```sql
SELECT id, name, email, role FROM users ORDER BY id DESC;
SELECT order_number, user_id, status, total_amount, paid_amount, remaining_amount
FROM orders ORDER BY id DESC;
SELECT payment_ref, order_id, payment_type, amount, status
FROM payments ORDER BY id DESC;
```

The storefront's QRIS display is still informational; this API records a submitted reference for admin review and is not connected to a payment gateway.

## Tests

```sh
npm test
```

Tests for DB-backed routes require a MySQL instance with the existing schema and valid `.env` credentials.
