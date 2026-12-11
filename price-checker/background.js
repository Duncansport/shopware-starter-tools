// Shop-Ware Price Checker (starter) - background service worker
//
// When you click "Check Prices" in Shop-Ware, content.js sends the part number here.
// For each supplier in SUPPLIERS below, this opens (or reuses) a background tab on the
// supplier's site, runs a search, and reads the results off the page. You stay signed in
// to each supplier site the normal way, in the same Chrome profile; this code never
// handles passwords.

// ---------------------------------------------------------------------------
// 1. YOUR SUPPLIERS: one entry per supplier site.
// ---------------------------------------------------------------------------
// To add a supplier:
//   - copy the FCP Euro block and change each field,
//   - write a scrape function for that site (see scrapeFcpEuro below),
//   - add the site to "host_permissions" in manifest.json, then reload the extension.
const SUPPLIERS = [
  {
    name: "FCP Euro",
    // Exactly how this supplier is spelled in YOUR Shop-Ware vendor list.
    // It is typed into the Vendor dropdown when you pick a result.
    shopwareVendorName: "FCP Euro",
    // Which open tabs count as this supplier's site.
    tabMatch: "https://*.fcpeuro.com/*",
    // The supplier's search page for a part number.
    searchUrl: (part) => `https://www.fcpeuro.com/products?keywords=${encodeURIComponent(part)}`,
    // Function that runs INSIDE the supplier page and reads the results.
    scrape: scrapeFcpEuro
  }
  // , { name: "My Other Supplier", shopwareVendorName: "...", tabMatch: "https://*.example.com/*",
  //     searchUrl: (part) => `https://www.example.com/search?q=${encodeURIComponent(part)}`,
  //     scrape: scrapeMyOtherSupplier }
];

const SUPPLIER_TIMEOUT_MS = 20000; // give up on a slow supplier after this long

// ---------------------------------------------------------------------------
// 2. SCRAPERS: these run inside the supplier's web page.
// ---------------------------------------------------------------------------
// A scraper must be self-contained (it can't use anything outside its own body) and
// return one of:
//   { status: "FOUND",   quotes: [ { brand, description, sku, cost, list, stock } ] }
//   { status: "NONE",    quotes: [] }   -> the site says there are no results
//   { status: "WAITING", quotes: [] }   -> results haven't loaded yet; we'll ask again
//
// Supplier sites change their layout from time to time. When a supplier stops returning
// results, right-click a result on their site, choose Inspect, and update the selectors.

function scrapeFcpEuro() {
  const money = (text) => {
    const m = String(text || "").match(/[0-9][0-9,]*(?:\.[0-9]{2})?/);
    return m ? m[0].replace(/,/g, "") : "";
  };

  const hits = document.querySelectorAll(".grid-x.hit, div.hit[data-sku]");
  if (hits.length) {
    const quotes = Array.from(hits).slice(0, 8).map((hit) => {
      const name = hit.getAttribute("data-name") || hit.querySelector(".hit__name")?.innerText.trim() || "Part";
      const brand = hit.getAttribute("data-brand") || hit.querySelector(".hit__brand img")?.getAttribute("alt") || "";
      const sku = hit.getAttribute("data-sku") || "";
      const list = money(
        hit.getAttribute("data-price") ||
        hit.querySelector("[data-cart-price-value]")?.getAttribute("data-cart-price-value") ||
        hit.querySelector(".hit__priceValue")?.innerText
      );
      // A wholesale account shows "Wholesale: $xx.xx" on each result. Use it as cost when it's there.
      const wholesale = money((hit.innerText.match(/Wholesale:\s*\$\s*([0-9,]+(?:\.[0-9]{2})?)/i) || [])[1]);
      const stock = hit.querySelector(".hit__fulfill")?.innerText.replace(/\s+/g, " ").trim() || "";
      return {
        brand,
        description: name.split(" - ")[0].trim(),
        sku,
        cost: wholesale || list || "0.00",
        list: list || "0.00",
        stock
      };
    });
    return { status: "FOUND", quotes };
  }

  if (/no results|0 results|couldn['’]t find|no products found/i.test(document.body?.innerText || "")) {
    return { status: "NONE", quotes: [] };
  }
  return { status: "WAITING", quotes: [] };
}

// ---------------------------------------------------------------------------
// 3. PLUMBING: you shouldn't need to change anything below to add a supplier.
// ---------------------------------------------------------------------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForTabComplete(tabId, maxWaitMs) {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (!tab) return false;
    if (tab.status === "complete") return true;
    await sleep(250);
  }
  return false;
}

// Reuse a supplier tab that's already open (so you stay signed in), or open one in the background.
async function openSupplierTab(supplier, url) {
  const [existing] = await chrome.tabs.query({ url: supplier.tabMatch });
  if (existing) {
    await chrome.tabs.update(existing.id, { url });
    await sleep(300); // let the new page start loading before we check its status
    await waitForTabComplete(existing.id, 10000);
    return existing.id;
  }
  const tab = await chrome.tabs.create({ url, active: false });
  await waitForTabComplete(tab.id, 10000);
  return tab.id;
}

async function lookUpOneSupplier(supplier, partNumber) {
  const note = (stock) => [{ supplier: supplier.name, vendor: supplier.shopwareVendorName, brand: "", description: "", sku: "", cost: "", list: "", stock }];
  try {
    const tabId = await openSupplierTab(supplier, supplier.searchUrl(partNumber));
    // Ask the page for results a few times a second until they show up.
    for (let attempt = 0; attempt < 40; attempt++) {
      const [injection] = await chrome.scripting
        .executeScript({ target: { tabId }, func: supplier.scrape })
        .catch(() => [null]);
      const result = injection?.result;
      if (result?.status === "FOUND" && result.quotes?.length) {
        return result.quotes.map((q) => ({ ...q, supplier: supplier.name, vendor: supplier.shopwareVendorName }));
      }
      if (result?.status === "NONE") return note("No results");
      await sleep(300);
    }
    return note("No results (or not signed in)");
  } catch (e) {
    return note(`Error: ${e.message}`);
  }
}

function withTimeout(promise, ms, fallback) {
  return Promise.race([promise, sleep(ms).then(() => fallback)]);
}

async function checkAllSuppliers(partNumber) {
  const perSupplier = await Promise.all(
    SUPPLIERS.map((s) =>
      withTimeout(lookUpOneSupplier(s, partNumber), SUPPLIER_TIMEOUT_MS, [
        { supplier: s.name, vendor: s.shopwareVendorName, brand: "", description: "", sku: "", cost: "", list: "", stock: "Timed out, try again" }
      ])
    )
  );
  return perSupplier.flat();
}

// Shop-Ware's Brand and Vendor fields are Ant Design dropdowns. Setting them means typing into
// the dropdown and clicking the matching option, which has to run in the page's own JavaScript
// world (MAIN), so content.js asks the background to do it.
async function pickShopWareDropdown(inputId, text) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const byId = (id, root = document) => {
    const found = root.querySelector(`#${id}`);
    if (found) return found;
    for (const el of root.querySelectorAll("*")) {
      const inner = el.shadowRoot && byId(id, el.shadowRoot);
      if (inner) return inner;
    }
    return null;
  };
  const input = byId(inputId);
  if (!input || !text) return false;

  const selector = input.closest(".ant-select-selector");
  if (selector) {
    selector.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window }));
    selector.click();
  }
  input.focus();
  await sleep(150);

  // Type the text the way React expects
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  input._valueTracker?.setValue("");
  setValue.call(input, String(text));
  input.dispatchEvent(new InputEvent("input", { data: String(text), inputType: "insertText", bubbles: true }));
  await sleep(450);

  const listId = input.getAttribute("aria-controls") || input.getAttribute("aria-owns") || `${inputId}_list`;
  const dropdown = byId(listId)?.closest(".ant-select-dropdown") || document;
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const want = norm(text);
  const options = Array.from(dropdown.querySelectorAll(".ant-select-item-option"));
  const match =
    options.find((o) => norm(o.getAttribute("title") || o.innerText) === want) ||
    options.find((o) => norm(o.getAttribute("title") || o.innerText).startsWith(want));

  if (!match) {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    return false;
  }
  match.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window }));
  match.click();
  return true;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.action === "CHECK_PRICES" && msg.partNumber) {
    checkAllSuppliers(msg.partNumber).then((quotes) => sendResponse({ quotes }));
    return true; // keep the message open for the async reply
  }
  if (msg?.action === "PICK_DROPDOWN" && sender.tab?.id) {
    chrome.scripting
      .executeScript({ target: { tabId: sender.tab.id }, world: "MAIN", func: pickShopWareDropdown, args: [msg.inputId, msg.text] })
      .then(([r]) => sendResponse({ ok: Boolean(r?.result) }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
});
