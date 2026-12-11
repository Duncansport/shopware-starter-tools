// Adds two buttons next to "Export" on Shop-Ware's Customers page:
//   "6-Mo Follow-Up"  opens your follow-up Google Sheet.
//   "Export both"     clicks Shop-Ware's own "Unfulfilled Recommendations" and
//                     "Customer Information" exports, so you can upload them to the Sheet.
//
// If Shop-Ware renames its menu items, update the text in EXPORT_ITEMS.
(() => {
  const GROUP_ID = "starter-6mo-followup-buttons";
  const EXPORT_ITEMS = [
    { selector: "a.unfinished-past-recommendation-report-btn", text: /unfulfilled\s+recommend/i },
    { selector: "a.customer-report-btn", text: /customer\s+information/i }
  ];

  const openSheet = () => chrome.runtime.sendMessage({ action: "OPEN_FOLLOWUP_SHEET" });

  // The menu item itself, not a bigger element that happens to contain its text
  function findExportItem({ selector, text }) {
    const direct = document.querySelector(selector);
    if (direct) return direct;
    const matches = Array.from(document.querySelectorAll("a, button, li")).filter((el) => text.test(el.textContent || ""));
    return matches.sort((a, b) => a.textContent.length - b.textContent.length)[0] || null;
  }

  function clickExports() {
    let delay = 0;
    let found = 0;
    for (const exportItem of EXPORT_ITEMS) {
      const item = findExportItem(exportItem);
      if (!item) continue;
      found++;
      setTimeout(() => item.click(), delay); // space the two downloads out a little
      delay += 800;
    }
    if (!found) alert('Couldn\'t find Shop-Ware\'s export options. Open the "Export" menu once, then try again.');
  }

  function makeButton(text, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.style.cssText = "margin-right:6px;padding:5px 10px;border:1px solid #0284c7;border-radius:4px;background:#0284c7;color:#fff;cursor:pointer;font-weight:bold;";
    b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); onClick(); });
    return b;
  }

  function addButtons() {
    if (!location.pathname.includes("/customers") || document.getElementById(GROUP_ID)) return;
    const exportButton = Array.from(document.querySelectorAll("a, button, .dropdown-toggle")).find((el) => {
      const text = (el.textContent || "").trim();
      return /^export\b/i.test(text) && text.length <= 15;
    });
    if (!exportButton) return;
    const group = document.createElement("span");
    group.id = GROUP_ID;
    group.append(makeButton("6-Mo Follow-Up", openSheet), makeButton("Export both", clickExports));
    exportButton.parentElement.insertBefore(group, exportButton);
  }

  // Shop-Ware changes pages without reloading, so keep checking.
  addButtons();
  new MutationObserver(addButtons).observe(document.documentElement, { childList: true, subtree: true });
})();
