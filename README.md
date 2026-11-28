# Velora Steps BD — Shoe Business Management (ERP / POS)

A free, local, single-computer web app to run a shoe business: products with size/colour stock, purchases, suppliers,
POS, orders, customers, expenses, returns/exchange, finance, reports, marketing, staff accounts, settings and backups.

* **Stack:** Nuxt 4 (Vue 3 + Nitro) · SQLite via Node's built-in `node:sqlite`
* **Cost:** nothing. No subscriptions, no cloud, no paid services. Works offline.
* **Data:** everything is stored in the `data/` folder on your computer (`velora.db`, `uploads/`, `backups/`).

---

## 1. Requirements

| Needed | Version | Check with |
|---|---|---|
| Node.js | **22.13 or newer** (24 recommended) | `node -v` |
| npm | comes with Node | `npm -v` |
| Git (only to download the code) | any | `git --version` |

Install Node from <https://nodejs.org> (choose the LTS or Current version) if `node -v` shows an older version.
Works on macOS, Windows and Linux.

## 2. Install

```bash
git clone https://github.com/ashishshill/stcok.git
cd stcok
npm install
```

## 3. Run

**Development mode** (easiest, auto-reloads when code changes):

```bash
npm run dev
```
Open **http://localhost:3000**

**Production mode** (faster, recommended for daily use):

```bash
npm run build
npm start
```
Open **http://localhost:3000**. On macOS/Linux you can also run `./start.sh` (builds if needed and opens the browser).

Change the port: `PORT=4000 npm start` (Windows PowerShell: `$env:PORT=4000; npm start`).

## 4. First login

| Username | Password |
|---|---|
| `admin` | `admin123` |

The app asks you to change the password — open **My Account** (bottom of the left menu) and set a new one **before** entering real data.

## 5. First steps after login (about 10 minutes)

1. **Settings** → set business name, phone, address, logo, delivery charge, tax, payment methods (cash / bKash / Nagad / bank) and **opening balances**.
2. **Settings → Categories & brands** → add yours (a few shoe categories are pre-filled).
3. **Suppliers** → add your suppliers.
4. **Products → Add product** → name, prices, then type your sizes (e.g. `36, 37, 38, 39, 40`) and colours and click **Generate grid**. Each size is its own row with its own stock.
5. **Purchases → New purchase** → buy stock from a supplier. This adds stock and calculates your real cost per pair (including shipping).
   *(Or use Inventory → Stock In for opening stock you already own.)*
6. **POS / New Sale** → sell. Search a product or scan a barcode. Pick payment method(s). Print the invoice.
7. **Orders** → for Facebook / Instagram / WhatsApp orders with courier tracking and advance payment.
8. **Staff & Users** → add staff accounts (sales staff, inventory staff) and choose what each role can open.

## 6. Where is my data? Backups

* Everything lives in the **`data/`** folder next to the code (never uploaded to GitHub). Copy that folder = a full copy of your business.
* **Automatic backup** runs while the app is open (every 24 hours by default, keeps the last 30). Change it in Settings.
* **Backup & System** page: back up now, download, restore, export all data (JSON), database health, error and activity logs.
* **Copy `data/backups` to a USB drive or cloud folder regularly.** A backup on the same disk won't protect you if the disk fails.
* Keep your data elsewhere: `VELORA_DATA_DIR=/path/to/folder npm start`. A second copy of the app with its own data folder works as a second business.

## 7. Use it from your phone (same Wi-Fi)

```bash
npm run build
HOST=0.0.0.0 PORT=3000 node .output/server/index.mjs
```
Open `http://<your-computer-IP>:3000` on the phone. It is installable as an app (PWA). Use a strong password if you do this.

## 8. Update to a newer version

```bash
git pull
npm install
npm run build   # production mode only
```
Your `data/` folder is never touched by updates.

## 9. Modules

Dashboard · Products (variants, images, CSV import/export) · Inventory (size/colour stock, stock in/out/adjust, damaged, lost,
returns, physical verification, valuation) · Purchases & purchase returns · Suppliers (ledger, payments) · POS · Sales history ·
Orders (Facebook/Instagram/WhatsApp/Direct, pre-orders, status flow, courier tracking, WhatsApp click-to-send messages) ·
Invoices (A4 or 80 mm thermal, print / save as PDF) · Customers (ledger, due collection) · Returns & Exchange ·
Expenses · Finance (accounts, ledger, P&L, daily/monthly summary) · Reports (17 reports, CSV / Excel / PDF) ·
Marketing (campaigns & ROI, coupons, offers, repeat customers) · Stock Insights (prediction, reorder suggestions, sales analysis) ·
Barcode label printing · Staff & role permissions · Settings · Backup & System.

## 10. How the numbers work

* **Sales and Orders share one table.** POS sales are delivered at once. Orders move
  Pending → Confirmed → Processing → Ready → Shipped → Delivered (or Cancelled / Returned).
  * Pending…Ready = stock is **reserved** (available = stock − reserved).
  * Shipped / Delivered = stock leaves. Cancel / Return puts it back.
* **Revenue and profit count only *Delivered* sales.** Revenue = sales − tax − returns. COGS = purchase cost of items sold.
  Gross profit = revenue − COGS. Net profit = gross profit − expenses − damaged/lost stock.
* **Purchase cost** is a weighted average of landed cost (price + share of shipping/extra costs).
* **Account balances** (Cash / bKash / Nagad / Bank) = opening balance + payments received − refunds − supplier payments − expenses ± manual transactions.
* **Stock Insights** are calculated locally from your own sales history — no paid AI service.
* **Excel export** is an `.xls` file that Excel, Numbers and Google Sheets open directly. **PDF** uses the browser's *Print → Save as PDF*.

## 11. Troubleshooting

| Problem | Fix |
|---|---|
| `node:sqlite` / "No such built-in module" | Your Node is too old. Install Node 22.13+ (`node -v`). |
| "Port 3000 already in use" | Stop the other copy, or use `PORT=4000`. |
| Page doesn't load after `git pull` | Run `npm install`, and `npm run build` for production mode. |
| Forgot admin password | Stop the app, then run: `node -e "const {DatabaseSync}=require('node:sqlite');const c=require('node:crypto');const s=c.randomBytes(16).toString('hex');new DatabaseSync('data/velora.db').prepare('UPDATE users SET password_hash=?,must_change_password=1 WHERE username=\'admin\'').run(s+':'+c.scryptSync('admin123',s,64).toString('hex'))"` — the password becomes `admin123` again. |
| Something looks wrong with stock numbers | Backup & System → Database health, then Inventory → Physical verification. |
| Server errors | Backup & System → Error log shows the details. |

## 12. Not included

Needs paid or external services, so left out: courier API booking, automatic WhatsApp/Messenger sending
(click-to-send WhatsApp links *are* included), multi-branch inside one database (run a second copy with its own `VELORA_DATA_DIR`).
