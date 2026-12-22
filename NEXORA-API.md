# NEXORA REST integration

The current Vite application uses a Node.js/Express API with MySQL, mounted on the storefront origin under `/api/nexora` (or reverse-proxied at that prefix). `VITE_API_BASE_URL` must be the full API prefix, including `/api/nexora`, when the API is mounted elsewhere. Requests include credentials for session-cookie authentication; cross-origin deployments must enable credentials for the exact storefront origin. Set `VITE_USE_MOCK=true` only for local UI previews; mock data is isolated behind `src/services/apiClient.ts` and saved in the current tab's `sessionStorage`.

The frontend remains React/Vite. If the API is unavailable, real requests surface an error rather than succeeding with mock data.

## REST contract

Use JSON for successful responses and errors. Successful writes may return `204`. JSON fields use the frontend's camelCase model.

| Method and path | Contract |
| --- | --- |
| `GET /auth/session` | `{ user: { id, name, email, role, whatsapp?, address? } }`; `401` when anonymous |
| `POST /auth/register` | `{ name, email, password }`; customer role only; `409` for duplicate email |
| `POST /auth/login` | `{ email, password }`; returns `{ user }` and sets an HttpOnly session cookie |
| `POST /auth/logout` | Invalidates the session |
| `POST /auth/forgot-password` | `{ email }`; respond generically and send a link to `/reset-password?token=…` when eligible |
| `POST /auth/reset-password` | `{ token, password }`; consumes a one-time token and revokes existing sessions |
| `GET /catalog` | `{ categories, products }`, including package prices and availability |
| `GET /cart`, `PUT /cart` | Account-scoped `CartItem[]`; write payload `{ items }` |
| `GET /promotions` | `{ multiPercent, multiMinimum, paidOrderCount }`; count is `null` when anonymous |
| `POST /orders` | `{ items, customer, key, source }`; validates selections, creates a pending order once per idempotency key, returns `CheckoutOrder` |
| `POST /orders/:id/payments` | `{ paymentRef, amount, proofReference? }`; stores a unique QRIS reference as a pending verification |
| `GET /orders`, `GET /orders/:id` | Account-scoped history and current status, including authoritative totals and verified paid cart IDs |
| `GET /admin/customers` | Registered customers with order counts and verified payment totals for an authenticated admin |
| `GET /admin/orders` | Customer orders and payment records for an authenticated admin |
| `PATCH /admin/orders/:orderNumber/status` | Updates an order status after validating allowed transitions and payment completion |
| `GET /admin/payments?status=pending_verification` | Pending payment proofs for an authenticated admin |
| `PATCH /admin/payments/:paymentRef/verify` | `{ approve, note? }`; verifies/rejects payment and updates the order in one DB transaction |
| `GET /admin/finance/summary?from=YYYY-MM-DD&to=YYYY-MM-DD` | Verified payment income/refunds combined with `financial_entries` totals |

`CheckoutOrder` contains `{ id, status, totals, paidCartItemIds }`. Its `status` is one of `pending`, `verification`, `paid`, `processing`, `shipped`, `completed`, `cancelled`, or `rejected`. Cart items and nested options use the camelCase names in `src/app/commerce.ts`. Order history is returned as an array.

## Authentication and authorization

- The customer/admin sign-in page is shared. The backend authenticates the submitted email and password and returns the role from `users`; the frontend routes admins to `/admin/dashboard` and customers to the storefront/account flow.
- Public registration always creates a customer. Do not expose admin registration; provision the first admin through a trusted operator-only process.
- Use an opaque server-side session with an HttpOnly, Secure-in-production, SameSite cookie. For cross-origin requests, configure exact CORS origins, credentials, and appropriate same-site cookie settings. Use CSRF protection for cookie-authenticated writes when required by the deployment.
- Protect every admin endpoint and scope customer cart/order reads and writes to the authenticated user on the server. Client-side route guards are only presentation and are not authorization.
- Rate limit login and password recovery. Store only a hash of an expiring, one-use reset token in `password_reset_tokens`; do not reveal account existence in recovery responses.

## Server responsibilities

- **Accounts:** enforce a case-normalized unique email; validate names, email, and password length (12–128 characters); hash passwords server-side with Argon2id or a suitable password hashing algorithm. Never store plaintext or log credentials.
- **Cart and orders:** validate ownership, selections, quantity, package, and service options. Ignore prices sent by the browser and derive prices from the server catalog (including design counts, account type, package, and rush fees). Store immutable order lines and prices at checkout. Treat `key` as an idempotency key per authenticated user. Direct orders must not modify account carts. The existing schema has no inventory columns, so this API does not reserve or decrement stock.
- **Promotions and totals:** calculate discounts, DP, due, and remaining amounts on the server. Determine first-purchase eligibility from verified paid orders and apply eligibility transactionally. Return authoritative totals for the QRIS screen. Frontend calculations in mock mode are estimates for display only.
- **QRIS verification:** opening WhatsApp or recording that the customer sent a proof is not payment verification. Only an authenticated admin, after matching funds, may mark a payment verified or transition the order to paid/processing/completed. The mock frontend must never produce a final verified payment. The QRIS screen is informational and is not a payment-gateway integration.
- **Database contract:** this backend uses the existing `nexora` tables and does not recreate the schema. Its idempotent migration adds only `cart_items.variant_key`. The unique `payments.payment_ref` column stores the API's `paymentRef`. Cart/order item options and checkout totals that have no dedicated columns are retained in `audit_logs.payload_json` snapshots.
- **Reset flow:** create the link from a trusted storefront base URL. Store only the token hash, enforce expiry and one-time use, then revoke existing sessions on successful reset.

The Express scaffold, implementation notes, environment variables, and curl examples are in `backend/README.md`.

## Scope and known mock behavior

- `VITE_USE_MOCK=true` enables tab-local demonstration data for login, cart, checkout and the existing admin dashboard. Demo prices/totals are provisional UI estimates, not amounts to charge.
- Mock proof submission may display `verification` as a simulated pending review; it cannot verify funds or create a real payment. With mock mode disabled, the “Saya sudah mengirim bukti” action only refreshes the order from the API; payment verification must come from the backend.
- The admin dashboard, Finance page, QRIS UI, and `.xlsx` export remain frontend features. Admin mock data is for demonstration and does not replace persisted or authorized backend records.
