// Opens the follow-up Google Sheet whose link you saved on the extension's options page.
// With no link saved yet, it opens the options page instead.

async function openFollowUpSheet() {
  const { sheetUrl } = await chrome.storage.sync.get("sheetUrl");
  if (sheetUrl) {
    chrome.tabs.create({ url: sheetUrl });
  } else {
    chrome.runtime.openOptionsPage();
  }
}

// Clicking the extension's toolbar icon
chrome.action.onClicked.addListener(openFollowUpSheet);

// The button content.js adds to Shop-Ware
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.action === "OPEN_FOLLOWUP_SHEET") openFollowUpSheet();
});
