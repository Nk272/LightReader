// ABOUTME: Popup script to handle user interaction
// ABOUTME: Toggles state and sends messages to background script

document.addEventListener('DOMContentLoaded', () => {
  const toggleSwitch = document.getElementById('toggleSwitch');

  // Load the current state from storage
  chrome.storage.local.get(['isEnabled'], (result) => {
    toggleSwitch.checked = result.isEnabled || false;
  });

  // Listen for toggle changes
  toggleSwitch.addEventListener('change', () => {
    const isEnabled = toggleSwitch.checked;
    
    // Save the new state
    chrome.storage.local.set({ isEnabled: isEnabled }, () => {
      // Notify the background script to apply/remove CSS
      chrome.runtime.sendMessage({ action: "toggle", isEnabled: isEnabled });
    });
  });
});
