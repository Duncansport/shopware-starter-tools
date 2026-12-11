# 6-Month Follow-Up (starter)

Turns Shop-Ware's **Unfulfilled Recommendations** export into a weekly call list: customers whose repair order closed about six months ago, who haven't been back since, with the work they declined and what it was worth. Advisors work the list in a Google Sheet, picking a status and adding notes, and each change is time-stamped.

## ⚠️ You have to build the Google Sheet part yourself

This tool runs on **your own Google Sheet**, with an Apps Script you paste into it. Nothing here is hosted for you, and nothing connects to anyone else's Sheet. You need:

- a Google account (a Google Workspace account works best for a shop, so everyone signs in with their work email),
- a new Google Sheet that you create and own,
- about 15 minutes to paste in the script and authorize it.

Your customer list lives only in your Sheet. Share it only with your own staff.

## Part 1: Set up the Sheet (required)

1. Create a new Google Sheet and name it something like "6-Month Follow-Up".
2. In the Sheet, go to **Extensions > Apps Script**.
3. Delete what's in `Code.gs` and paste in [`apps-script/Code.gs`](apps-script/Code.gs).
4. Click the **+** next to **Files**, choose **HTML**, name it `Upload` (just `Upload`, no `.html`), and paste in [`apps-script/Upload.html`](apps-script/Upload.html).
5. Click **Save**, then go back to the Sheet and reload the page. A **6-Mo Follow-Up** menu appears.
6. The first time you use the menu, Google asks you to authorize the script. Go through the prompts. The script can only read and write this one Sheet, and see the email address of whoever edits it, for the **Updated By** column.

## Part 2: Each week

1. In Shop-Ware, go to **Customers > Export** and download:
   - **Unfulfilled Recommendations** (required)
   - **Customer Information** (optional, but it helps leave out customers who've been back)
2. In the Sheet, choose **6-Mo Follow-Up > Upload Shop-Ware exports...**, pick both files and click **Upload and build call list**.
3. New customers are added to the bottom of the **Call List** tab. Rows already on it are left alone, so advisors' notes are kept.
4. Advisors pick a **Status** and type **Notes**. **Last Updated** and **Updated By** fill in automatically.

The script also makes **Recs Export** and **Customer Export** tabs, which hold the raw exports it reads from. If the upload ever fails on a very large export, use **File > Import** to load each CSV into those two tabs, and run **6-Mo Follow-Up > Build call list from the export tabs**.

## Part 3: The Shop-Ware button (optional)

The `chrome-extension` folder adds two buttons next to **Export** on Shop-Ware's Customers page: **6-Mo Follow-Up**, which opens your Sheet, and **Export both**, which starts both downloads.

1. In Chrome, go to `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick the `chrome-extension` folder.
3. Click **Details** on the extension, then **Extension options**, paste your Sheet's link and click **Save**.

## Changing how it works

The settings are at the top of `Code.gs`:

- `MONTHS_BACK`: how long ago the visit was (default 6).
- `WINDOW_DAYS`: how many days of repair orders each list covers (default 7, one week).
- `STATUSES`: the choices in the Status dropdown.

Ideas to build on, with an AI assistant like Claude helping: a weekly email summary using a time-driven trigger, leaving out customers who've opted out of marketing, or a simpler call screen as an Apps Script web app.

## How it decides who to call

- It takes repair orders **closed in the 7 days ending exactly 6 months ago**, so running it on the same day each week covers every week once.
- It adds up the declined jobs on each repair order.
- It **leaves a customer out** if they have a later repair order in the Unfulfilled Recommendations export, or if their **Recent contact** date in the Customer Information export is after that repair order.

Shop-Ware can rename export columns. If the upload says a file isn't recognised, or columns come out blank, compare the column names in your CSV with the ones `Code.gs` uses (`RO ID`, `RO #`, `Date Closed`, `Customer ID`, `Recommendation Title`, `Grand Total` and so on) and update them.
