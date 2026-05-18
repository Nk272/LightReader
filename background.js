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
        checkAndInjectCSS(tabId);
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
          checkAndInjectCSS(tab.id);
        } else {
          removeCSS(tab.id);
        }
      }
    }
  } catch (error) {
    console.error("Error querying tabs:", error);
  }
}

async function checkAndInjectCSS(tabId) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: () => {
        let bgColor = window.getComputedStyle(document.body).backgroundColor;
        if (bgColor === 'rgba(0, 0, 0, 0)' || bgColor === 'transparent') {
          bgColor = window.getComputedStyle(document.documentElement).backgroundColor;
        }
        if (bgColor === 'rgba(0, 0, 0, 0)' || bgColor === 'transparent') {
          return false; // Assume light if transparent
        }
        const rgb = bgColor.match(/\d+/g);
        if (!rgb || rgb.length < 3) return false;
        
        const r = parseInt(rgb[0]), g = parseInt(rgb[1]), b = parseInt(rgb[2]);
        // HSP equation for perceived brightness
        const hsp = Math.sqrt(0.299 * (r * r) + 0.587 * (g * g) + 0.114 * (b * b));
        
        return hsp < 127.5; // True if it's dark
      }
    });

    const isDark = results && results[0] && results[0].result;
    
    if (isDark) {
      chrome.scripting.insertCSS({
        target: { tabId: tabId },
        files: ["invert.css"]
      }).catch(err => {
        if (!err.message.includes("Cannot access contents of url")) {
          console.error("Error inserting CSS:", err);
        }
      });
    } else {
      // Ensure we don't accidentally leave CSS on a light site
      removeCSS(tabId);
    }
  } catch (error) {
    if (!error.message.includes("Cannot access contents of url")) {
      console.error("Error executing script:", error);
    }
  }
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
