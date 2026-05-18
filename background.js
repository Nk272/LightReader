// ABOUTME: Service worker for the Chrome extension
// ABOUTME: Listens for state changes and injects CSS into tabs

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "toggle") {
    handleToggle(request.isEnabled);
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url && !tab.url.startsWith('chrome://')) {
    chrome.storage.local.get(['isEnabled'], (result) => {
      if (result.isEnabled) {
        injectCSS(tabId);
      }
    });
  }
});

async function handleToggle(isEnabled) {
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (tab.url && !tab.url.startsWith('chrome://')) {
        if (isEnabled) {
          injectCSS(tab.id);
        } else {
          removeCSS(tab.id);
        }
      }
    }
  } catch (error) {
    console.error("Error querying tabs:", error);
  }
}

function injectCSS(tabId) {
  chrome.scripting.insertCSS({
    target: { tabId: tabId },
    files: ["invert.css"]
  }).catch(err => {
    // Ignore errors for tabs where we can't inject CSS (e.g., chrome web store)
    if (!err.message.includes("Cannot access contents of url")) {
      console.error("Error inserting CSS:", err);
    }
  });
}

function removeCSS(tabId) {
  chrome.scripting.removeCSS({
    target: { tabId: tabId },
    files: ["invert.css"]
  }).catch(err => {
    if (!err.message.includes("Cannot access contents of url")) {
      console.error("Error removing CSS:", err);
    }
  });
}
