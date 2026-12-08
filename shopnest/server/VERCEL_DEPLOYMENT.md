# ShopNest backend on Vercel

Set the Vercel project root to `shopnest/server`. The project uses the existing
Express application in `server.js` as one serverless function; `/api/*` paths
are routed to that function. The health check is `/api/health`.

## Environment variables

Configure these in the Vercel project settings for each environment that needs
them. Use your own production values; do not commit secrets.

### Required for production API operation

- `MONGO_URI` — MongoDB connection string. Use a production database and allow
  Vercel's outbound connections in its network access settings.
- `JWT_SECRET` — long, random secret used to sign and verify existing tokens
  and hash login OTPs.
- `CLIENT_URL` — exact production frontend origin, including scheme, such as
  `https://shop.example.com`; it is also used in email links.

### Email (needed for OTP and email notifications)

- `EMAIL_HOST` — SMTP host.
- `EMAIL_PORT` — SMTP port; defaults to `587`.
- `EMAIL_USER` — SMTP username.
- `EMAIL_PASS` — SMTP password or provider token.
- `EMAIL_FROM` — optional sender address; defaults to `EMAIL_USER`.

### WhatsApp (optional; configure to enable the existing integration)

- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_BUSINESS_ACCOUNT_ID` — present in the example configuration; no
  runtime reference was found in the backend source.
- `WHATSAPP_API_VERSION`
- `WHATSAPP_VERIFY_TOKEN` — webhook verification.
- `WHATSAPP_APP_SECRET` — webhook signature verification.
- `WHATSAPP_ADMIN_NUMBER`
- `WHATSAPP_TEMPLATE_LANGUAGE` — defaults to `en`.
- `WHATSAPP_TEMPLATE_ORDER_CONFIRMATION`
- `WHATSAPP_TEMPLATE_ORDER_STATUS`
- `WHATSAPP_TEMPLATE_ADMIN_NEW_ORDER`

### Other referenced variables

- `RETURN_WINDOW_DAYS` — optional return eligibility window; defaults to `7`.
- `PORT` — local development port; Vercel supplies its own listener.
- `ADMIN_PROMOTION_CONFIRM_EMAIL` — used only by the `seed:admin` maintenance
  script, not by production request handling.

No Cloudinary environment variables are referenced by the current backend
source. `cloudinary` is listed as a dependency, but this backend does not read
Cloudinary configuration at runtime.

## Local development

Continue to run `npm run dev` or `npm start` from this directory. Both use the
same Express app and begin listening while MongoDB connects. Database-dependent
`/api` requests wait for the shared connection; `/api/health` does not require
MongoDB, and database requests return `503` if the connection is unavailable.
