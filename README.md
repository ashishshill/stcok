# Velora Steps BD — Business Management (ERP / POS)

A free, local, single-computer web app for a shoe business: products, size/colour stock, purchases, suppliers,
POS, orders, customers, expenses, returns/exchange, finance, reports, marketing, staff, settings and backups.

* **Stack:** Nuxt 4 (Vue 3 + Nitro) · SQLite (Node's built-in `node:sqlite`) · no subscriptions, no cloud, no paid services.
* **Needs:** Node.js **22.13 or newer** (you have 24).
* **Data:** everything lives in the `data/` folder (`velora.db`, `uploads/` images, `backups/`). Copy that folder = full copy of your business.

## Run

```bash
npm install            # first time only
npm run dev            # development, http://localhost:3000
# or production (faster):
npm run build && npm start      # http://localhost:3000   (or ./start.sh)
```
First login: **admin / admin123** (you will be asked to change it — do it on the *My Account* page).
Change the port with `PORT=4000 npm start`. Use another data folder (e.g. a second business) with `VELORA_DATA_DIR=/path/to/folder`.
To use it from your phone on the same Wi-Fi: `HOST=0.0.0.0 PORT=3000 node .output/server/index.mjs` then open `http://<computer-ip>:3000`.

## How the numbers work
* **Sales and Orders share one table.** POS sales are delivered at once. Orders move: Pending → Confirmed → Processing → Ready → Shipped → Delivered (or Cancelled / Returned).
  * Pending…Ready = stock is **reserved** (available = stock − reserved). Shipped/Delivered = stock leaves. Cancel/Return puts it back.
* **Revenue / profit count only *Delivered* sales.** Revenue = sales − tax − returns. COGS = purchase cost of items sold. Gross profit = revenue − COGS.
  Net profit = gross profit − expenses − damaged/lost stock.
* **Purchase cost** is a weighted average of landed cost (price + share of shipping/extra costs).
* **Account balances** (Cash/bKash/Nagad/Bank) = opening balance (Settings) + payments received − refunds − supplier payments − expenses ± manual transactions.
* "Stock Insights" (prediction, reorder, sales analysis) are computed locally from your own sales history — no AI subscription.
* Marked "future" in the spec and **not** included because they need paid/external services or a large redesign: courier API booking, auto WhatsApp/Messenger sending (click-to-send WhatsApp links are included), multi-branch inside one database. For a second business run a second copy with its own `VELORA_DATA_DIR`.
* "Excel" export is an `.xls` file that Excel/Numbers/Google Sheets open directly; "PDF" uses the browser's *Print → Save as PDF*.

## Backups
Automatic backup runs while the app is open (default every 24 h, keeps 30; change in Settings). Manual backup, restore, download and export are in **Backup & System**.
Regularly copy `data/backups` to a USB drive/cloud folder — a backup on the same disk doesn't protect against disk failure.
