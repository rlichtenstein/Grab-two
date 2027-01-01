# Turning on the paywall

Until `DATABASE_URL` is set in Vercel, the game stays free for everyone, inside the daily limits. Merging this code changes nothing by itself.

## Settings

In Vercel: the project, Settings, Environment Variables. Use the test values for **Preview** and the real ones for **Production**. Paste secrets only there, never into code or a chat.

| Name | Preview | Production |
| --- | --- | --- |
| `DATABASE_URL` | Neon project "Grab Two and Fight", branch `test`, Connect | same project, main branch |
| `STRIPE_SECRET_KEY` | Stripe test key (`sk_test_`) | live key (`sk_live_`) |
| `STRIPE_WEBHOOK_SECRET` | from the test webhook, optional | from the live webhook |
| `RESEND_API_KEY` | optional | Resend key that may only send |
| `MAIL_FROM` | optional | a sender on a domain verified in Resend, like `Grab Two <game@yourdomain.com>` |

- Set `DATABASE_URL` and the Stripe key together. With only the database, players run out and have nothing to buy.
- **Stripe webhook:** Developers, Webhooks, add `https://grabtwoandfight.com/api/stripe` with the events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `charge.refunded` and `charge.dispute.created`. Purchases still arrive without it when the buyer comes back to the game. Refunds need it.
- **Sales tax:** Stripe is the seller on the website (Managed Payments), so it adds, files and pays the tax. Switch it on at https://dashboard.stripe.com/settings/managed-payments, in the sandbox for Preview and in the live account for Production. Without it, checkout fails. Apple does the same for the app.
- **Without the two email settings,** the shop hides "Move battles I bought to this device".
- **Tables:** already made in both branches. `db/schema.sql` makes them again somewhere new.

## Before real money

- [ ] Vercel on a paid plan. Hobby is for non-commercial use only.
- [x] A real contact address in `public/support.html`.
- [ ] One purchase and one refund on a Preview with Stripe's test card, 4242 4242 4242 4242.
- [ ] Enough AI Gateway credit, with automatic top-up. A battle costs about 4.3 cents.
- [ ] Managed Payments switched on in the live Stripe account, so sales tax is handled.

## How it works

- Every browser or iPhone makes its own secret. The server keeps a scrambled form of it with a count of free and paid battles (`lib/purse.js`).
- A round takes one battle before the judge is asked, and gives it back if the judge doesn't answer. Free battles go first.
- In a two-device game the player who made the room pays.
- Prices and the number of free battles are at the top of `lib/purse.js`. Apple's prices are set in App Store Connect.
- Free play shares 600 AI requests and 100 pictures a day. Paid battles have their own 2,000 of each (`lib/ai.js`).
- One internet address gets free battles for at most 10 new players a day.

## Trying it on your own computer

`npm install`, then `DATABASE_URL=<test branch> npm run dev` and open http://localhost:8734. Stripe, the AI and email are stand-ins there: nothing costs money. `DATABASE_URL=<test branch> npm test` runs the tests. Never use the main branch for either.
