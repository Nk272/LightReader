// ABOUTME: Popup script to handle user interaction
// ABOUTME: Toggles state and sends messages to background script

document.addEventListener('DOMContentLoaded', () => {
  const alwaysToggleSwitch = document.getElementById('alwaysToggleSwitch');
  const toggleCurrentPageBtn = document.getElementById('toggleCurrentPageBtn');

  // Load the current global state from storage
  chrome.storage.local.get(['isAlwaysEnabled'], (result) => {
    alwaysToggleSwitch.checked = result.isAlwaysEnabled || false;
  });

  // Listen for global toggle changes
  alwaysToggleSwitch.addEventListener('change', () => {
    const isAlwaysEnabled = alwaysToggleSwitch.checked;
    
    // Save the new state
    chrome.storage.local.set({ isAlwaysEnabled: isAlwaysEnabled }, () => {
      // Notify the background script to apply/remove CSS globally
      chrome.runtime.sendMessage({ action: "alwaysToggle", isAlwaysEnabled: isAlwaysEnabled });
    });
  });

  // Listen for 'Toggle This Page' button click
  toggleCurrentPageBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: "toggleCurrentPage" });
  });
});
