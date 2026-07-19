// ABOUTME: Service worker for the Chrome extension
// ABOUTME: Listens for state changes and injects CSS into tabs

let tabStateOverrides = new Map();

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "alwaysToggle") {
    handleAlwaysToggle(request.isAlwaysEnabled);
  } else if (request.action === "toggleCurrentPage") {
    handleToggleCurrentPage();
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url && !tab.url.startsWith('chrome://')) {
    applyCSSBasedOnState(tabId);
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  tabStateOverrides.delete(tabId);
});

async function applyCSSBasedOnState(tabId) {
  if (tabStateOverrides.has(tabId)) {
    const isForcedOn = tabStateOverrides.get(tabId);
    if (isForcedOn) {
      forceInjectCSS(tabId);
    } else {
      removeCSS(tabId);
    }
  } else {
    chrome.storage.local.get(['isAlwaysEnabled'], (result) => {
      if (result.isAlwaysEnabled) {
        checkAndInjectCSS(tabId);
      } else {
        removeCSS(tabId);
      }
    });
  }
}

async function handleAlwaysToggle(isAlwaysEnabled) {
  // Clear overrides when global setting is changed
  tabStateOverrides.clear();
  
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (tab.url && !tab.url.startsWith('chrome://')) {
        applyCSSBasedOnState(tab.id);
      }
    }
  } catch (error) {
    console.error("Error querying tabs:", error);
  }
}

async function handleToggleCurrentPage() {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tabs.length === 0) return;
    const tabId = tabs[0].id;
    
    // Check if the page is currently inverted
    const results = await chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: () => {
        const filter = window.getComputedStyle(document.documentElement).filter;
        return filter && filter.includes('invert');
      }
    });
    
    const isCurrentlyInverted = results && results[0] && results[0].result;
    
    // Toggle the state for this tab
    const newState = !isCurrentlyInverted;
    tabStateOverrides.set(tabId, newState);
    
    applyCSSBasedOnState(tabId);
  } catch (error) {
    console.error("Error in toggle current page:", error);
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
        const hsp = Math.sqrt(0.299 * (r * r) + 0.587 * (g * g) + 0.114 * (b * b));
        
        return hsp < 127.5; // True if it's dark
      }
    });

    const isDark = results && results[0] && results[0].result;
    
    if (isDark) {
      forceInjectCSS(tabId);
    } else {
      removeCSS(tabId);
    }
  } catch (error) {
    if (!error.message.includes("Cannot access contents of url")) {
      console.error("Error executing script:", error);
    }
  }
}

function forceInjectCSS(tabId) {
  chrome.scripting.insertCSS({
    target: { tabId: tabId },
    files: ["invert.css"]
  }).catch(err => {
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
