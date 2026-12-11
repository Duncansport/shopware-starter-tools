# Shop-Ware starter tools

Two small, bare-bones tools for shops that use [Shop-Ware](https://shop-ware.com). They're starting points for you to download, change and make your own, not finished products.

| Folder | What it does | What you set up yourself |
| --- | --- | --- |
| [`price-checker`](price-checker) | Chrome extension. Adds a **Check Prices** box to the Shop-Ware part form, searches your supplier sites and fills in the part you pick. | Your suppliers. One example (FCP Euro) is included. |
| [`six-month-followup`](six-month-followup) | Google Sheet + Apps Script. Turns Shop-Ware's Unfulfilled Recommendations export into a weekly call list of customers from 6 months ago who haven't been back. Optional Chrome button. | **Your own Google Sheet.** You create it and paste in the script. Nothing is hosted for you. |

Each folder has its own README with step-by-step instructions.

## Good to know

- **No support, no updates.** Shop-Ware and supplier websites change their pages, which breaks tools like these. When that happens, you'll need to update the code. An AI assistant like Claude is good at this: paste in the file and describe what stopped working.
- **No logins or passwords in the code.** Keep it that way if you build on this. If a tool needs a key or a login, add a settings screen rather than typing it into the code, especially before sharing your version.
- **Check your suppliers' terms** before automating searches on their sites.
- Not affiliated with or endorsed by Shop-Ware or any supplier.

## License

MIT: use it, change it, share it. See [LICENSE](LICENSE).
