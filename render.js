// ABOUTME: Sample visible page surfaces and apply LightReader without changing page styles inline.
// ABOUTME: Recheck dark mode when sites finish loading or change themes.

(() => {
  if (globalThis.lightReaderReady) return;
  globalThis.lightReaderReady = true;

  const root = document.documentElement;
  const marked = new Set();
  let settings = {};
  let counted = false;
  let timer;
  let context;

  function channels(color) {
    const rgb = color.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
    if (rgb) return rgb.slice(1).map(Number);
    if (color === "rgba(0, 0, 0, 0)") return null;

    // Convert modern color spaces such as lab() and oklch() into sRGB.
    context ??= new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    return a < 230 ? null : [r, g, b];
  }

  function isDark([r, g, b]) {
    return Math.sqrt(0.299 * r * r + 0.587 * g * g + 0.114 * b * b) < 127.5;
  }

  function samplePage() {
    const backgrounds = new Map();
    const votes = new Map();
    const canvasUsesBody = getComputedStyle(root).backgroundColor === "rgba(0, 0, 0, 0)";
    let dark = 0;
    for (const x of [0.2, 0.5, 0.8]) {
      for (const y of [0.25, 0.5, 0.75]) {
        let node = document.elementFromPoint(innerWidth * x, innerHeight * y);
        const content = node?.closest("pre, code, video, img, canvas, iframe, svg");
        if (content) node = content.parentElement;
        if (node === root && canvasUsesBody) node = document.body;
        while (node) {
          if (!backgrounds.has(node)) {
            backgrounds.set(node, channels(getComputedStyle(node).backgroundColor));
          }
          const rgb = backgrounds.get(node);
          if (rgb) {
            if (isDark(rgb)) dark++;
            votes.set(node, (votes.get(node) || 0) + 1);
            break;
          }
          node = node.parentElement;
        }
      }
    }
    return { dark: dark >= 5, votes, backgrounds };
  }

  function markPaper(node, rgb) {
    const style = getComputedStyle(node);
    if (Math.max(...rgb) > 85 || Math.max(...rgb) - Math.min(...rgb) > 45 ||
        style.backgroundImage.includes("gradient(") ||
        node.closest("pre, code, table, figure, svg, nav, aside, header, footer, dialog")) return;
    const ink = channels(style.color);
    node.setAttribute("data-lr-paper", "");
    if (ink && Math.min(...ink) >= 210 && Math.max(...ink) - Math.min(...ink) < 28) {
      node.setAttribute("data-lr-ink", "");
    }
    marked.add(node);
  }

  function render() {
    clearTimeout(timer);
    for (const node of marked) {
      node.removeAttribute("data-lr-paper");
      node.removeAttribute("data-lr-ink");
    }
    marked.clear();
    root.removeAttribute("data-lr-mode");
    if (!document.body || !(settings.manual ?? settings.auto)) return false;

    const { dark, votes, backgrounds } = samplePage();
    if (!(settings.manual ?? dark)) return false;
    if (dark) {
      const canvas = [root, document.body].map(node => getComputedStyle(node).backgroundColor);
      for (const [node, count] of votes) {
        const readingColumn = node.clientWidth > innerWidth / 2 &&
          (count >= 3 || canvas.includes(getComputedStyle(node).backgroundColor));
        if (node === root || node === document.body || count >= 5 || readingColumn) {
          markPaper(node, backgrounds.get(node));
        }
      }
    }
    root.setAttribute("data-lr-mode", settings.preset);
    if (!counted && dark && getComputedStyle(root).filter.includes("invert")) {
      counted = true;
      chrome.runtime.sendMessage({ action: "converted" });
    }
    return true;
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(render, 100);
  }

  const observer = new MutationObserver(records => {
    if (records.some(record => record.type === "childList" && record.target === root) && document.body) {
      configure(settings);
    } else {
      schedule();
    }
  });
  function configure(options) {
    settings = options;
    observer.disconnect();
    if (settings.manual ?? settings.auto) {
      const attributes = { attributeFilter: ["class", "style", "data-theme", "data-mode", "data-color-mode", "data-dark-mode"] };
      observer.observe(root, { ...attributes, childList: true });
      if (document.body) observer.observe(document.body, { ...attributes, childList: true });
    }
    return render();
  }

  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (message.action === "apply") respond(configure(message.settings));
    if (message.action === "status") respond(root.hasAttribute("data-lr-mode"));
  });

  document.addEventListener("DOMContentLoaded", () => configure(settings), { once: true });
  window.addEventListener("load", schedule, { once: true });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", schedule);
  window.addEventListener("pageshow", event => {
    if (event.persisted) chrome.runtime.sendMessage({ action: "ready" }).then(configure);
  });
  chrome.runtime.sendMessage({ action: "ready" }).then(options => {
    if (!settings.preset) configure(options);
  });
})();
