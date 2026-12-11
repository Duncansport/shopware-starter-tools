const input = document.getElementById("sheetUrl");
const status = document.getElementById("status");

chrome.storage.sync.get("sheetUrl").then(({ sheetUrl }) => {
  input.value = sheetUrl || "";
});

document.getElementById("save").addEventListener("click", async () => {
  const sheetUrl = input.value.trim();
  if (sheetUrl && !/^https:\/\//i.test(sheetUrl)) {
    status.style.color = "#dc2626";
    status.textContent = "Paste the full link, starting with https://";
    return;
  }
  await chrome.storage.sync.set({ sheetUrl });
  status.style.color = "#16a34a";
  status.textContent = "Saved";
});
