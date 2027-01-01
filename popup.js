// ABOUTME: Popup script to handle user interaction
// ABOUTME: Toggles state and sends messages to background script

const store = "https://chromewebstore.google.com/detail/lightreader/gcofnphohffgcljifiejikcdbnbfjlad";
const byId = id => document.getElementById(id);

document.addEventListener('DOMContentLoaded', async () => {
  const alwaysToggleSwitch = byId("alwaysToggleSwitch");
  const toggleCurrentPageBtn = byId("toggleCurrentPageBtn");
  const site = byId("site");
  const theme = byId("theme");
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const host = tab?.url ? new URL(tab.url).hostname : "";
  const key = "site:" + host;
  const prefs = await chrome.storage.local.get({
    isAlwaysEnabled: false, preset: "bright", theme: "system", [key]: "default",
    showUpdate: false, reviewShown: false, uses: 0
  });

  async function update(action, value) {
    const result = await chrome.runtime.sendMessage({ action, value, host, tabId: tab?.id });
    toggleCurrentPageBtn.disabled = !!result.unavailable;
    site.disabled = result.unavailable || !host;
    toggleCurrentPageBtn.checked = !!result.active;
    byId("pageName").textContent = result.unavailable ? "Unavailable on this page" : host || "Local file";
  }

  function applyTheme() {
    document.documentElement.style.colorScheme = theme.value === "system" ? "light dark" : theme.value;
  }

  theme.value = prefs.theme;
  applyTheme();
  theme.addEventListener("change", () => {
    applyTheme();
    chrome.storage.local.set({ theme: theme.value });
  });
  alwaysToggleSwitch.checked = prefs.isAlwaysEnabled;
  alwaysToggleSwitch.addEventListener("change", () => update("alwaysToggle", alwaysToggleSwitch.checked));
  toggleCurrentPageBtn.addEventListener("change", () => update("toggleCurrentPage"));
  site.value = prefs[key];
  site.addEventListener("change", () => update("site", site.value));
  for (const radio of document.querySelectorAll('[name="preset"]')) {
    radio.checked = radio.value === prefs.preset;
    radio.addEventListener("change", () => update("preset", radio.value));
  }

  for (const link of document.querySelectorAll(".review")) link.href = store + "/reviews";
  if (prefs.showUpdate) {
    byId("announcement").textContent = "New in 2.1 — choose a reading style and set auto-conversion for individual sites.";
    byId("notice").hidden = false;
  } else if (prefs.uses >= 5 && !prefs.reviewShown) {
    byId("announcement").textContent = "How is LightReader working for you? ";
    document.querySelector("aside .review").hidden = false;
    byId("notice").hidden = false;
    await chrome.storage.local.set({ reviewShown: true });
  }
  byId("dismiss").addEventListener("click", () => {
    byId("notice").hidden = true;
    chrome.storage.local.set({ showUpdate: false });
  });

  const dialog = document.querySelector("dialog");
  function updateDraft() {
    const subject = "LightReader 2.1 — " + byId("topic").value;
    byId("draft").href = "mailto:nikunjgoyal2002@gmail.com?subject=" + encodeURIComponent(subject) +
      "&body=" + encodeURIComponent(byId("message").value);
  }
  byId("feedback").addEventListener("click", () => {
    updateDraft();
    dialog.showModal();
  });
  dialog.addEventListener("input", updateDraft);
  byId("share").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(store);
      byId("status").textContent = "Store link copied";
    } catch {
      byId("status").textContent = store;
    }
  });
  await update("status");
});
