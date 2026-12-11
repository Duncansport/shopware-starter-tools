// Shop-Ware Price Checker (starter) - runs on Shop-Ware pages.
//
// Watches for the part form (editing a part, or "Add part"), adds a "Check Prices" box
// under the part number, shows what the suppliers return, and fills in the one you click.
//
// The IDs below are Shop-Ware's own form fields. If Shop-Ware changes its forms and the box
// stops appearing or filling, right-click the field in Shop-Ware, choose Inspect, and update them.
(() => {
  const FIELDS = {
    // "Edit part" form
    edit: { number: "part_number", brand: "part_brand", description: "part_description", cost: "part_cost" },
    // "Add part" form
    create: {
      number: "CreatePartForm_number",
      brand: "CreatePartForm_brand", // a dropdown
      description: "CreatePartForm_description",
      cost: "CreatePartForm_cost",
      list: "CreatePartForm_list_price",
      vendor: "CreatePartForm_primary_vendor_id" // a dropdown
    }
  };
  const BOX_ID = "starter-price-checker";

  // Find an element by id, also looking inside any shadow DOM parts of the page.
  function byId(id, root = document) {
    const found = root.querySelector(`#${id}`);
    if (found) return found;
    for (const el of root.querySelectorAll("*")) {
      if (el.shadowRoot) {
        const inner = byId(id, el.shadowRoot);
        if (inner) return inner;
      }
    }
    return null;
  }

  // React (which Shop-Ware is built with) ignores plain `input.value = x`,
  // so set the value through the native setter and fire the events React listens for.
  function setReactInput(el, value) {
    if (!el || value === undefined || value === null || value === "") return;
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, String(value));
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function pickDropdown(inputId, text) {
    if (!text || !byId(inputId)) return Promise.resolve();
    return new Promise((resolve) => chrome.runtime.sendMessage({ action: "PICK_DROPDOWN", inputId, text }, () => resolve()));
  }

  async function fillPart(quote, isCreateForm) {
    if (isCreateForm) {
      const f = FIELDS.create;
      setReactInput(byId(f.description), quote.description);
      setReactInput(byId(f.cost), quote.cost);
      setReactInput(byId(f.list), quote.list);
      await pickDropdown(f.brand, quote.brand);
      await pickDropdown(f.vendor, quote.vendor);
    } else {
      const f = FIELDS.edit;
      setReactInput(byId(f.brand), quote.brand);
      setReactInput(byId(f.description), quote.description);
      setReactInput(byId(f.cost), quote.cost);
    }
  }

  function makeEl(tag, styles, text) {
    const el = document.createElement(tag);
    if (styles) el.style.cssText = styles;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function addBox(partInput, isCreateForm) {
    const box = makeEl("div", "margin-top:8px;padding:10px;background:#f0f9ff;border:1px solid #bae6fd;border-radius:6px;font:12px sans-serif;");
    box.id = BOX_ID;
    const button = makeEl("button", "background:#0284c7;color:#fff;border:0;padding:6px 12px;border-radius:4px;cursor:pointer;font-weight:bold;", "Check Prices");
    button.type = "button";
    const results = makeEl("div", "margin-top:6px;max-height:320px;overflow-y:auto;");
    box.append(button, results);
    partInput.parentElement.appendChild(box);

    button.addEventListener("click", () => {
      const partNumber = partInput.value.replace(/[^a-zA-Z0-9]/g, "");
      results.replaceChildren();
      if (!partNumber) {
        results.append(makeEl("div", "color:#dc2626;", "Type a part number above first."));
        return;
      }
      results.append(makeEl("em", "", `Checking suppliers for ${partNumber}...`));

      chrome.runtime.sendMessage({ action: "CHECK_PRICES", partNumber }, (response) => {
        results.replaceChildren();
        if (chrome.runtime.lastError || !response) {
          results.append(makeEl("div", "color:#dc2626;", "Lost touch with the extension. Refresh this Shop-Ware tab (F5) and try again."));
          return;
        }
        for (const q of response.quotes) {
          if (!q.cost) {
            // A status line, like "No results" or "Timed out"
            results.append(makeEl("div", "padding:4px 8px;color:#64748b;", `[${q.supplier}] ${q.stock}`));
            continue;
          }
          const row = makeEl("div", "display:flex;justify-content:space-between;gap:8px;padding:6px 8px;margin-top:4px;background:#fff;border:1px solid #cbd5e1;border-radius:4px;cursor:pointer;");
          const label = [q.brand, q.description, q.sku && `(${q.sku})`, q.stock && `- ${q.stock}`].filter(Boolean).join(" ");
          row.append(makeEl("span", "", `[${q.supplier}] ${label}`), makeEl("strong", "white-space:nowrap;", `$${q.cost}`));
          row.title = "Click to fill this part into Shop-Ware";
          row.addEventListener("click", () => fillPart(q, isCreateForm));
          results.append(row);
        }
      });
    });
  }

  // Shop-Ware opens its forms without reloading the page, so keep looking for them.
  const timer = setInterval(() => {
    if (!chrome.runtime?.id) return clearInterval(timer); // extension was reloaded or removed
    const createInput = byId(FIELDS.create.number);
    const partInput = createInput || byId(FIELDS.edit.number);
    if (partInput && !partInput.parentElement.querySelector(`#${BOX_ID}`)) addBox(partInput, Boolean(createInput));
  }, 500);
})();
