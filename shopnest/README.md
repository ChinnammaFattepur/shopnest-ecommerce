# ShopNest — MERN E-commerce Starter

A responsive ShopNest storefront and admin panel built with React + Vite and Express + MongoDB.

## Requirements
- Node.js 20+
- MongoDB Atlas or local MongoDB

## Run locally
1. Copy `server/.env.example` to `server/.env` and set `MONGO_URI` and `JWT_SECRET`.
2. Install dependencies from the project root:
   ```bash
   npm install
   npm run install:all
   ```
3. Start the API and frontend:
   ```bash
   npm run dev
   ```
   Frontend: http://localhost:5173  
   API: http://localhost:5000/api/health

## Demo mode
The frontend includes realistic sample products so the UI can be explored immediately. When the API is connected, product listing and authentication use the backend. Configure the database before using persistent account, order, and admin features.

## Create an admin
Register a user, then update that user's `role` to `admin` in MongoDB. Never expose public admin registration in production.

## Environment
See `server/.env.example`. Razorpay, Cloudinary and SMTP credentials are optional integrations and are not enabled until configured.

## WhatsApp Business Cloud API

The storefront support button and footer link use `client/.env` with `VITE_WHATSAPP_BUSINESS_NUMBER` set to the ShopNest business number as digits including country code (for example, country code plus national number). The client variable is public and contains no API secret.

For transactional messaging, copy `server/.env.example` to `server/.env` and set the Meta Cloud API access token, phone number ID, business account ID, webhook verify token, app secret, admin number and a Graph API version supported by your Meta app. Never put server credentials in a `VITE_` variable or commit `.env` files. Admin number must include country code.

Create and get approval for these WhatsApp message templates in Meta Business Manager before enabling sends:

- `WHATSAPP_TEMPLATE_ORDER_CONFIRMATION`: six body text parameters: customer name, order ID, order date, total, payment method and status.
- `WHATSAPP_TEMPLATE_ORDER_STATUS`: six body text parameters in the same order; status reflects the update.
- `WHATSAPP_TEMPLATE_ADMIN_NEW_ORDER`: seven body text parameters: customer name, phone, order ID, product summary, total, payment method and order date.

Set each environment variable to the approved template's exact name and set `WHATSAPP_TEMPLATE_LANGUAGE` to its approved language code. Messages use the Cloud API template endpoint. Customer order and status messages are sent only when the checkout consent box is selected. Customers can withdraw order update consent from their order detail page. Promotional messaging is not implemented.

Configure a Meta webhook callback at `https://<your-api-host>/api/webhooks/whatsapp`, subscribe it to `messages`, and use the same `WHATSAPP_VERIFY_TOKEN`. Set `WHATSAPP_APP_SECRET` so webhook POST signatures are verified. Delivery updates are stored on the existing order record. Temporary failures are retried up to three times; permanent failures can be retried by an authorized administrator in the order status cell. Order creation does not wait for WhatsApp delivery; delivery failures are recorded separately and do not roll back an order.

Before production, connect a Meta test business/phone number, add allowed recipient test numbers, approve the three templates, then verify successful sends, no-consent behavior, invalid numbers, webhook delivery updates, admin retry, and API outage handling. Production use requires Meta Business verification/permissions and approved templates as required by Meta. Those credentials and approvals must be supplied in the deployment environment; they are not included in this codebase.

## Included
- Customer storefront: home, shop, product detail, cart, checkout, login, register, forgot password, profile, orders, order detail, wishlist, about and contact.
- Admin: dashboard, products, categories, orders, customers, reports and settings.
- Express API, JWT middleware, Mongoose models, CRUD routes, seed script and example environment.
