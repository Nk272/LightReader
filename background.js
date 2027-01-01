// ABOUTME: Service worker for the Chrome extension
// ABOUTME: Listens for state changes and coordinates rendering in tabs

const defaults = { isAlwaysEnabled: false, preset: "bright" };
const tabKey = id => "tab:" + id;
const siteKey = host => "site:" + host;
const unavailable = /Cannot access|No tab|frame.*removed|closed|extensions gallery|Missing host permission/i;

function hostname(tab) {
  if (!tab?.url || !/^(https?|file):/.test(tab.url)) return null;
  const host = new URL(tab.url).hostname;
  return host === "chromewebstore.google.com" ? null : host;
}

async function getSettings(tab) {
  const host = hostname(tab);
  const key = siteKey(host);
  const prefs = await chrome.storage.local.get({ ...defaults, [key]: "default" });
  const state = (await chrome.storage.session.get(tabKey(tab.id)))[tabKey(tab.id)];
  if (state && state.host !== host) await chrome.storage.session.remove(tabKey(tab.id));
  return {
    preset: prefs.preset,
    manual: state?.host === host ? state.enabled : undefined,
    auto: prefs[key] === "default" ? prefs.isAlwaysEnabled : prefs[key] === "always"
  };
}

async function sendToPage(tab, message) {
  try {
    return await chrome.tabs.sendMessage(tab.id, message, { frameId: 0 });
  } catch (error) {
    if (!error.message.includes("Receiving end does not exist")) throw error;
    // Pages open before installation have no declarative content script yet.
    const target = { tabId: tab.id };
    await chrome.scripting.insertCSS({ target, files: ["invert.css"] });
    await chrome.scripting.executeScript({ target, files: ["render.js"] });
    return chrome.tabs.sendMessage(tab.id, message, { frameId: 0 });
  }
}

async function applyCSSBasedOnState(tab) {
  return sendToPage(tab, { action: "apply", settings: await getSettings(tab) });
}

async function updatePreferences(request) {
  const { action, value, host } = request;
  if (action === "alwaysToggle") {
    await chrome.storage.local.set({ isAlwaysEnabled: value });
    await chrome.storage.session.clear();
  } else if (action === "site") {
    if (value === "default") await chrome.storage.local.remove(siteKey(host));
    else await chrome.storage.local.set({ [siteKey(host)]: value });
  } else {
    await chrome.storage.local.set({ preset: value });
  }

  const tabs = await chrome.tabs.query({});
  await Promise.all(tabs.map(async tab => {
    if (hostname(tab) === null || tab.discarded) return;
    if (action === "site") {
      if (hostname(tab) !== host) return;
      await chrome.storage.session.remove(tabKey(tab.id));
    }
    try {
      await applyCSSBasedOnState(tab);
    } catch (error) {
      if (!unavailable.test(error.message)) throw error;
    }
  }));
}

async function handleToggleCurrentPage(tab) {
  const active = await sendToPage(tab, { action: "status" });
  await chrome.storage.session.set({ [tabKey(tab.id)]: { host: hostname(tab), enabled: !active } });
  return applyCSSBasedOnState(tab);
}

let conversions = Promise.resolve();
async function countConversion() {
  const { uses } = await chrome.storage.local.get({ uses: 0 });
  if (uses < 5) await chrome.storage.local.set({ uses: uses + 1 });
}

async function handleMessage(request, sender) {
  if (request.action === "ready") return getSettings({ id: sender.tab.id, url: sender.url });
  if (request.action === "converted") {
    conversions = conversions.then(countConversion);
    return conversions;
  }
  if (["alwaysToggle", "site", "preset"].includes(request.action)) {
    await updatePreferences(request);
  }
  const tab = await chrome.tabs.get(request.tabId);
  if (hostname(tab) === null) return { unavailable: true };
  const active = request.action === "toggleCurrentPage" ?
    await handleToggleCurrentPage(tab) : await sendToPage(tab, { action: "status" });
  return { active };
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  handleMessage(request, sender).then(sendResponse, error => {
    if (!unavailable.test(error.message)) {
      console.error(error);
    }
    sendResponse({ unavailable: true });
  });
  return true;
});

chrome.tabs.onRemoved.addListener(tabId => chrome.storage.session.remove(tabKey(tabId)));

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command === "toggle-page" && hostname(tab) !== null) {
    try {
      await handleToggleCurrentPage(tab);
    } catch (error) {
      if (!unavailable.test(error.message)) throw error;
    }
  }
});

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "update") chrome.storage.local.set({ showUpdate: true });
});
