# Price Checker (starter)

A bare-bones Chrome extension for Shop-Ware. When you add or edit a part on a repair order, it puts a **Check Prices** box under the part number. Click it and the extension searches your supplier sites in background tabs, lists what it finds, and fills the one you click into the part form: description, cost, list price, brand and vendor.

It ships with **one example supplier (FCP Euro)** so you can see how a supplier is wired in. Adding your own suppliers is up to you.

## What it does not do

- **No logins.** Sign in to each supplier site yourself, in the same Chrome profile. The extension uses the session you already have and never sees a password.
- **No tires, images or price rules.** It's the core idea only, built to be changed.
- **No support or updates.** Supplier sites and Shop-Ware change their pages, and when they do you'll need to update the selectors.

## Install it

1. Download this repo (green **Code** button, then **Download ZIP**) and unzip it.
2. In Chrome, go to `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the `price-checker` folder.
4. Open a repair order in Shop-Ware, add a part, type a part number and click **Check Prices**.

After you change any file, click the reload icon on the extension's card in `chrome://extensions`, then refresh your Shop-Ware tab.

## Add your own supplier

Everything you need to change is at the top of `background.js`.

1. **Copy the FCP Euro block** in `SUPPLIERS` and fill in:
   - `name`: what shows in the results list.
   - `shopwareVendorName`: the vendor exactly as it's spelled in *your* Shop-Ware vendor list.
   - `tabMatch`: which tabs count as that site, for example `https://*.example.com/*`.
   - `searchUrl`: the address of the site's search results page for a part number. Search for a part on the site and look at the address bar to find it.
2. **Write a scrape function** for the site, using `scrapeFcpEuro` as the model. It runs inside the supplier's page and reads each result's brand, description, cost, list price and stock. To find the selectors, right-click a result on the supplier's site and choose **Inspect**.
3. **Add the site to `host_permissions`** in `manifest.json`, for example `"https://*.example.com/*"`.
4. Reload the extension.

Some supplier sites don't have a search page you can open by address. For those, the scrape step has to type into the site's search box and click Search first. Ask an AI assistant like Claude to help: paste in the scraper you have and the HTML of the supplier's search box and results.

## If something breaks

- **The box doesn't show up:** Shop-Ware may have renamed its form fields. Update the IDs in `FIELDS` at the top of `content.js`.
- **A supplier always says "No results (or not signed in)":** open that supplier's tab and check you're signed in. If you are, their page layout changed and the scrape function needs new selectors.
- **The vendor doesn't fill in:** check that `shopwareVendorName` matches your Shop-Ware vendor list exactly.

## Before you automate a supplier's site

Read that supplier's terms of use. Some don't allow automated searching of their site, even with your own account.
