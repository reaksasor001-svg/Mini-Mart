# Mini-Mart

Mini-Mart is an inventory and point-of-sale application backed by MongoDB and Express.

## Setup

1. Install Node.js and MongoDB.
2. Install dependencies with `npm install`.
3. Copy `.env.example` to `.env` and configure `MONGO_URI` and a private `JWT_SECRET`.
4. Ensure MongoDB has a user account with the `admin` role. Sign in uses the account's stored bcrypt password hash; this app does not expose public account registration.
5. Start the server with `npm run dev` (or `npm start`).
6. Open `http://localhost:5000/login.html` and sign in as an administrator.

The server connects to MongoDB before it starts listening and serves the static frontend from `public/`. Product images are stored in `uploads/products/` and served from `/uploads/`.

To insert sample users, categories, and products, set `SEED_PASSWORD` to a development password of at least 8 characters and run `npm run seed`. The script creates only missing records; seed accounts use `admin@minimart.test`, `cashier@minimart.test`, `stock@minimart.test`, `owner@minimart.test`, and `customer@minimart.test`. Optional `SEED_ADMIN_PASSWORD`, `SEED_CASHIER_PASSWORD`, `SEED_STOCK_STAFF_PASSWORD`, `SEED_OWNER_PASSWORD`, and `SEED_CUSTOMER_PASSWORD` variables set individual account passwords. Seeding is blocked when `NODE_ENV=production` unless explicitly enabled with `ALLOW_PRODUCTION_SEED=true`.

The seed adds 30 sample products across Drinks, Snacks, Household, Dairy, Instant Noodles & Food, Personal Care, and Fruits & Vegetables. Products are matched by `productName` and existing products are left unchanged. Missing placeholder SVGs are created under `public/images/products/`; existing files are never overwritten. Use the Products page's Add/Edit form to upload a real photo—the product image path is updated and a replaced uploaded image is removed.

Run `npm run seed` after configuring the seed password variables to apply the new data. The command also creates only missing SVG placeholders; it does not overwrite existing image files or product records.

To import real product photos, put files in the project-root `product-photos/` folder using the slug filenames listed in `product-photos/README.txt`. JPG, JPEG, PNG, and WebP inputs are accepted. Install dependencies with `npm install`, then run `npm run import:photos`; Sharp rotates images according to their orientation, resizes them to fit within 800×800, converts them to WebP at quality 80, and updates the matching product image paths. The importer refreshes the README from the current database, preserves old SVGs for products without a photo, and reports unmatched photo files.

## Product management API

Sign in using `POST /api/auth/login` with `{ "identifier": "<username-or-email>", "password": "..." }`; email-only clients may continue sending the `email` field. The returned token is used as `Authorization: Bearer <token>`. `GET /api/auth/me` returns the authenticated user. Login redirects users by role: admin/owner to the dashboard, cashier to POS, stock staff to inventory, and customers to the shop.

All product and category endpoints require an administrator bearer token.

The admin dashboard data is available at `GET /api/dashboard/admin` and requires an administrator bearer token. It returns catalog and staff counts, low-stock and near-expiry counts, up to 10 latest transactions, the 5 lowest-stock products, and daily sales totals for the last 7 UTC calendar days. Near-expiry includes products that expire within 30 days, including products that have already expired.

The owner dashboard data is available at `GET /api/dashboard/owner` and requires an owner bearer token. Revenue excludes cancelled sales; estimated profit is all-time revenue minus the purchase cost recorded on sold items and all recorded expenses. Monthly charts cover the last 12 UTC calendar months, and best sellers are ranked by all-time units sold.

Employee accounts are managed by admins at `/employees.html` and through `/api/users`. The API supports listing, creating, editing, activating/deactivating, password resets, and deletion. Employee passwords are bcrypt-hashed; password resets revoke existing tokens, inactive accounts cannot sign in or use existing tokens, and the last active admin cannot be removed or deactivated.

All signed-in roles can manage their own contact details and avatar at `/profile.html`. Profile updates cannot change the account role; avatar uploads accept JPG, PNG, or WebP files up to 2 MB. Password changes require the current password, use bcrypt, and issue a replacement session token.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/users/me` | Read the signed-in user's safe profile fields |
| PUT | `/api/users/me` | Update the signed-in user's name, email, phone, and optional avatar |
| PUT | `/api/users/me/password` | Verify the current password and change the signed-in user's password |
| GET | `/api/users` | List employee accounts (password hashes are never returned) |
| POST | `/api/users` | Create an employee account |
| PUT | `/api/users/:id` | Update name, email, role, or optionally password |
| PATCH | `/api/users/:id/status` | Activate or deactivate an account |
| PATCH | `/api/users/:id/password` | Reset password and revoke existing tokens |
| DELETE | `/api/users/:id` | Delete an employee account |

Expense management is available to owners at `/expenses.html`. The `/api/expenses` endpoints provide date-filtered listing with a matching total, creation, editing, and deletion. Expense dates use `YYYY-MM-DD`; list filters `startDate` and `endDate` are inclusive.

Owner sales reports are available at `/reports.html` and `GET /api/reports?period=daily|weekly|monthly`. Daily reports cover the last 30 days, weekly reports the last 12 UTC weeks, and monthly reports the last 12 UTC calendar months. Each report includes revenue, purchase cost, expenses, estimated profit, trend data, and best sellers; cancelled sales are excluded.

Inventory is available at `GET /api/inventory` for admins, owners, and stock staff. Admins and stock staff can record stock with `POST /api/inventory/stock-in` (`productId`, positive integer `quantity`, optional `note`) or set an on-hand quantity with `PATCH /api/inventory/:productId/quantity` (`quantity`, optional `note`). These actions create inventory movement records. Low-stock alerts use a strict less-than comparison against each product's threshold; expiry alerts include expired items and items expiring within 30 days. Owners have view-only access.

The point of sale is available to admins and cashiers. `GET /api/sales/products` returns products currently in stock. `POST /api/sales` accepts `{ "items": [{ "productId": "...", "quantity": 1 }], "paymentMethod": "cash", "amountReceived": "10.00" }` or the same item list with `"paymentMethod": "qr"`. Completed sales, sale items, stock reductions, and sale inventory movements are saved together with rollback handling if a step fails. QR mode is a UI placeholder and does not verify payment with a provider.

Sales history is read-only for admins, owners, and cashiers. `GET /api/sales` supports `search`, inclusive `startDate`/`endDate` (`YYYY-MM-DD`), `paymentMethod`, `page`, and `limit` (`10`, `25`, or `50`). `GET /api/sales/:id` returns sale details and its sold items.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/products` | List products; optional `search` and `categoryId` query filters |
| GET | `/api/products/:id` | Read a product |
| POST | `/api/products` | Create a product (`multipart/form-data`; image field is optional) |
| PUT | `/api/products/:id` | Update a product (`multipart/form-data`; image field is optional) |
| DELETE | `/api/products/:id` | Delete a product |
| GET | `/api/categories` | List categories |
| POST | `/api/categories` | Create a category |
| PUT | `/api/categories/:id` | Update a category |
| DELETE | `/api/categories/:id` | Delete an unused category; returns `409` if products still use it |

Product image uploads accept PNG, JPEG, and WebP files up to 5 MB.

## Verification

- Run `npm run build:css` after changing Tailwind classes.
- Sign in as an admin; add, search, filter, edit, and delete products; verify delete confirmation and image preview/upload.
- Add, edit, and delete categories; verify a category assigned to a product is not deleted.
- Sign in as a non-admin account and verify product/category endpoints reject access.
- Run `npm run seed` after configuring `SEED_PASSWORD` (or the per-role seed password variables) to add the sample data and missing SVGs. Re-run it to verify existing products and placeholder files are left unchanged.
- In Products and POS, confirm images display; temporarily use a missing image path to verify the placeholder icon appears. Upload a photo while editing a product and confirm it replaces the previous image.
- Sign in as each role, open My Profile from the account menu, update profile details, and verify the header name/avatar refresh without reloading.
- Upload valid and invalid avatar files; verify only JPG, PNG, and WebP files up to 2 MB are accepted, and replaced avatar files are removed.
- Change a password with both correct and incorrect current passwords; verify the new token remains usable and the old token is rejected.
