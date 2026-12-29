# Nine Inches: shoe inventory and billing

## Setup

1. In your Firebase project, turn on Email/Password login and create a Firestore database.
2. Paste your project's values into `firebase/firebase-config.js`.
3. Copy everything from `firebase/firestore.rules` into Firestore > Rules and publish.
4. In Authentication, add the admin's email and password, then copy the User UID.
5. In Firestore, create the collection `users` with a document whose ID is that UID: `name` (string), `email` (string), `role` (string) = `admin`, `active` (boolean) = `true`.
6. For the owner only, add the field `owner` (boolean) = `true` to your own document in `users`. This shows the Security tab, where you set the history delete password.
7. Upload all files and folders to GitHub, keeping the folders as they are, and turn on GitHub Pages.

The app must run from a web address (GitHub Pages or VS Code Live Server). Opening index.html by double-clicking will not work.

## Which file to edit

| File | What it does |
|---|---|
| `firebase/firebase-config.js` | Your Firebase project values |
| `firebase/firestore.rules` | Who can read and change what |
| `js/config/hidden-logins.js` | Logins hidden from Admin > Staff |
| `css/base.css` | Colours, fonts and page basics. Change the app colours here. |
| `css/layout.css` | Top bar, menu and page width. |
| `css/forms.css` | Buttons, inputs and tabs. |
| `css/pick-list.css` | Search box with suggestions. |
| `css/stock.css` | Inventory cards and size boxes. |
| `css/lists.css` | Record lists, totals and empty-page notes. |
| `css/brand.css` | Nine Inches look: logo in the top bar, category tags, History count. |
| `assets/` | Logo images (top bar, sign-in page, bill PDF, browser icon). |
| `css/dialogs.css` | Dialog windows, pop-up messages and the sign-in page. |
| `js/core/state.js` | What the app remembers while it is open: who is signed in, settings, live stock. |
| `js/core/helpers.js` | Small helpers: rupee and date formatting, name matching, sizes. |
| `js/core/database.js` | Shortcuts for reading and saving in Firestore, and for writing to History. |
| `js/components/messages.js` | Pop-up messages, error wording and button loading state. |
| `js/components/dialog.js` | Dialog windows and the Are-you-sure box. |
| `js/components/fields.js` | Password show/hide button, and number-only typing for pairs and money. |
| `js/components/pick-list.js` | Search box with suggestions. Only listed options can be chosen. |
| `js/components/size-boxes.js` | The row of size boxes used in Purchase and Sale. |
| `js/components/tabs.js` | The tab buttons at the top of Purchase, Sale and Admin. |
| `js/components/money-table.js` | Bill-by-bill table: #, Date and time, Bill no., Bill amount, Paid, Due, with totals. |
| `js/components/accordion.js` | Collapsed rows: tap to open, one open at a time. |
| `js/data/purchase-actions.js` | Saving, editing and deleting purchases, with the stock change. |
| `js/data/discount-actions.js` | Changing the discount on a saved bill (admin only). |
| `js/pages/sale/edit-discount.js` | Admin window to change a bill's discount and remark. |
| `js/data/bill-actions.js` | Bill totals and GST, saving bills, payments, returns and cancelling. |
| `js/pages/login.js` | Sign-in page. |
| `js/pages/layout.js` | Top bar, menu, moving between pages, and live updates. |
| `js/pages/inventory.js` | Inventory page: stock cards, filters and low-stock alert. |
| `js/pages/purchase/purchase.js` | Purchase page: tabs, and the New purchase form (several articles of one manufacturer, bill no., paid now). |
| `js/pages/purchase/mfr-payments.js` | Payments list of one manufacturer: each payment once with its full amount, bills it covered, Delete (admins). |
| `js/pages/purchase/purchased.js` | Purchased tab: numbered purchases, newest/oldest first, collapsed rows with paid and due; Edit and Delete. |
| `js/pages/purchase/mfr-due.js` | Balance due tab: one collapsed row per manufacturer with its unpaid bills. |
| `js/pages/purchase/mfr-payment.js` | Add payment to a manufacturer (oldest bills cleared first). |
| `js/pages/purchase/delete-mfr-payment.js` | Admins only: delete a wrong payment to a manufacturer; its bills are due again. |
| `js/pages/purchase/create-name.js` | Create new brand or colour, with the duplicate check. |
| `js/pages/purchase/edit-purchase.js` | Edit an old purchase (admin only). |
| `js/pages/sale/sale.js` | Sale page: chooses between New bill, Sold and Balance due. |
| `js/pages/sale/new-bill.js` | New bill: pick shoes from stock, client, payment. |
| `js/pages/sale/sold.js` | Sold tab: list of bills and search. |
| `js/pages/sale/balance-due.js` | Balance due tab: unpaid bills for each client. |
| `js/pages/sale/bill-details.js` | One saved bill, with its buttons. |
| `js/pages/sale/payment.js` | Add payment and record refund. |
| `js/pages/sale/return-shoes.js` | Return shoes from a bill (admin only). |
| `js/bill-pdf/bill-pdf.js` | The design of the printed bill. |
| `js/bill-pdf/share-print.js` | Share on WhatsApp and print. |
| `js/pages/admin/admin.js` | Admin page: chooses between Money, History, Staff and Settings. |
| `js/pages/admin/money.js` | Money tab: invested, sold, received, due. |
| `js/pages/admin/history.js` | History tab. |
| `js/data/bin-actions.js` | Recycle bin: moving deleted purchases and bills there, restoring, deleting for good. |
| `js/pages/admin/recycle-bin.js` | Recycle bin tab (admins). |
| `js/data/clean-actions.js` | Clean all data (owner only). |
| `js/components/type-confirm.js` | The box where CLEAN ALL DATA must be typed. |
| `js/data/history-badge.js` | The red count of new History actions on Admin. |
| `js/core/manufacturer.js` | Manufacturer codes (the part before the hyphen) and names. |
| `js/data/ledger-data.js` | Ledger figures: totals, manufacturers and clients bill by bill, whose shoes went to whom, date filter. |
| `js/data/mfr-pay.js` | Money owed to manufacturers: paid and due per purchase, bills by bill no., paying oldest first. |
| `js/pages/ledger/ledger.js` | Ledger page (admins and owner). |
| `js/pages/ledger/manufacturer.js` | One manufacturer in the Ledger: bills with bill amount, paid and due. |
| `js/pages/ledger/mfr-bill.js` | One manufacturer's bill: its shoes and payments. |
| `js/pages/ledger/sold-to.js` | Manufacturer filter in Clients: one client's purchases of that manufacturer's shoes. |
| `js/pages/ledger/client.js` | One client in the Ledger: bills with bill amount, paid and due; tap a bill for its shoes. |
| `js/data/bill-rows.js` | Bill table rows, one per size (used by the bill PDF and the billing screen). |
| `js/pages/ledger/calendar.js` | Day-by-day calendar for Invested, Sold and Discount. |
| `js/backup/excel-export.js` | Download all data: Excel files in Inventory, Purchase, Sale and Ledger folders. |
| `js/core/password.js` | Scrambles the 10-digit history delete password. |
| `js/data/security-actions.js` | Setting the delete password (owner only). |
| `js/data/history-actions.js` | Deleting history records with the password. |
| `js/pages/admin/security.js` | Security tab, only for the owner account. |
| `js/backup/backup.js` | Download backup: zip with inventory, sales, purchases, staff and history CSVs. |
| `js/backup/csv.js` | Builds CSV text that opens in Excel. |
| `js/pages/admin/staff.js` | Staff tab: add logins (staff or admin), change role, remove access, password reset. |
| `js/pages/admin/settings.js` | Settings tab: shop details, bill number, GST, stock. |
| `js/app.js` | Starts the app and decides whether to show sign-in or the pages. |
