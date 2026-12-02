// Renders what a story shows in the preview iframe to a PNG, leaving Storybook's own markup out.
//
// It runs in the manager (where the click happened, so the clipboard accepts the write) and reads the
// preview iframe's document directly: both are served from the same origin. modern-screenshot takes the
// document and window from the node it is given, so styles and web fonts come from the preview.
import { domToBlob } from "modern-screenshot";

const PREVIEW_IFRAME_ID = "storybook-preview-iframe";

/** Storybook's own nodes in the preview body: loaders, the no-preview and error screens, docs. */
function isStorybookChrome(el) {
  if (!(el instanceof el.ownerDocument.defaultView.Element)) return false;
  if (el.id === "storybook-root") return false;
  if (el.id && el.id.startsWith("storybook-")) return true;
  if (el.classList.contains("sb-wrapper")) return true;
  return ["SCRIPT", "STYLE", "LINK", "TEMPLATE", "NOSCRIPT"].includes(el.tagName);
}

function isVisible(el) {
  const view = el.ownerDocument.defaultView;
  const style = view.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

function union(a, b) {
  if (!a) return b;
  const left = Math.min(a.left, b.left);
  const top = Math.min(a.top, b.top);
  const right = Math.max(a.right, b.right);
  const bottom = Math.max(a.bottom, b.bottom);
  return { left, top, right, bottom };
}

/**
 * How far an element's outer box-shadows reach past its border box, per side. Computed values put
 * the colour first and the lengths after it: "rgba(0, 0, 0, 0.2) 0px 8px 24px 0px, ...".
 */
function shadowReach(el) {
  const reach = { left: 0, top: 0, right: 0, bottom: 0 };
  const value = el.ownerDocument.defaultView.getComputedStyle(el).boxShadow;
  if (!value || value === "none") return reach;
  for (const shadow of value.split(/,(?![^(]*\))/)) {
    if (/\binset\b/.test(shadow)) continue;
    const [x = 0, y = 0, blur = 0, spread = 0] = (shadow.match(/-?[\d.]+px/g) || []).map(parseFloat);
    const size = blur + spread;
    reach.left = Math.max(reach.left, size - x);
    reach.right = Math.max(reach.right, size + x);
    reach.top = Math.max(reach.top, size - y);
    reach.bottom = Math.max(reach.bottom, size + y);
  }
  return reach;
}

/** An element's border box grown by its shadow, and by its only child's (a wrapper's content). */
function paintedRect(el) {
  const r = el.getBoundingClientRect();
  let painted = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  for (let node = el; node; node = node.childElementCount === 1 ? node.firstElementChild : null) {
    const nr = node.getBoundingClientRect();
    const s = shadowReach(node);
    painted = union(painted, { left: nr.left - s.left, top: nr.top - s.top, right: nr.right + s.right, bottom: nr.bottom + s.bottom });
  }
  return painted;
}

/**
 * The area the story draws on, in viewport coordinates: the root's own children (and loose text)
 * plus whatever the story portalled into <body> (a dialog, a popover, a toast). `box` is the content
 * itself; `paint` also covers how far its box-shadows reach.
 */
function contentBounds(doc, root) {
  let box = null;
  let paint = null;
  const addElement = (el) => {
    if (doc.defaultView.getComputedStyle(el).display === "contents") {
      for (const child of el.children) if (isVisible(child)) addElement(child);
      return;
    }
    if (!isVisible(el)) return;
    box = union(box, el.getBoundingClientRect());
    paint = union(paint, paintedRect(el));
  };

  // Only the root's own children: a Range over all its contents would also count text clipped away
  // inside a scrolling or overflow-hidden box.
  for (const node of root.childNodes) {
    if (node.nodeType === 1) {
      addElement(node);
    } else if (node.nodeType === 3 && node.textContent.trim()) {
      const range = doc.createRange();
      range.selectNode(node);
      for (const r of range.getClientRects()) {
        if (r.width > 0 && r.height > 0) {
          box = union(box, r);
          paint = union(paint, r);
        }
      }
    }
  }

  for (const el of doc.body.children) {
    if (el === root || isStorybookChrome(el)) continue;
    addElement(el);
  }

  return box ? { box, paint } : null;
}

function opaqueBackground(doc) {
  const view = doc.defaultView;
  for (const el of [doc.body, doc.documentElement]) {
    const bg = view.getComputedStyle(el).backgroundColor;
    if (bg && bg !== "transparent" && !/rgba\(.*,\s*0\)$/.test(bg)) return bg;
  }
  return "#ffffff";
}

export function previewDocument() {
  const iframe = document.getElementById(PREVIEW_IFRAME_ID);
  if (!iframe) throw new Error("The preview iframe is not on the page.");
  let doc;
  try {
    doc = iframe.contentDocument;
  } catch {
    doc = null;
  }
  if (!doc) throw new Error("The preview iframe cannot be read (is it on another origin?).");
  return doc;
}

/**
 * @param {object} options
 * @param {number} [options.margin] room kept around the content, in CSS pixels (shadows, focus rings)
 * @param {number} [options.scale] device pixels per CSS pixel; defaults to the screen's, at least 2
 * @param {boolean} [options.transparent] keep the page background out
 * @returns {Promise<Blob>}
 */
export async function captureStory({ margin = 16, scale, transparent = false } = {}) {
  const doc = previewDocument();
  const root = doc.getElementById("storybook-root");
  if (!root) throw new Error("No story is rendered (no #storybook-root). Docs pages are not supported.");

  await doc.fonts?.ready;
  // Two frames, so a story that has just re-rendered has also laid out and painted.
  const view = doc.defaultView;
  await new Promise((resolve) => view.requestAnimationFrame(() => view.requestAnimationFrame(resolve)));

  const html = doc.documentElement;
  const pageWidth = Math.max(html.scrollWidth, html.clientWidth);
  const pageHeight = Math.max(html.scrollHeight, html.clientHeight);

  const bounds = contentBounds(doc, root);
  if (!bounds) throw new Error("The story rendered nothing visible.");
  // The margin around the content, or further where a shadow reaches further; in document
  // coordinates, clamped to the page.
  const { box, paint } = bounds;
  const left = Math.max(0, Math.floor(Math.min(box.left - margin, paint.left) + view.scrollX));
  const top = Math.max(0, Math.floor(Math.min(box.top - margin, paint.top) + view.scrollY));
  const right = Math.min(pageWidth, Math.ceil(Math.max(box.right + margin, paint.right) + view.scrollX));
  const bottom = Math.min(pageHeight, Math.ceil(Math.max(box.bottom + margin, paint.bottom) + view.scrollY));

  // The whole page is cloned at its own size and the crop is applied by shifting the clone inside a
  // box of the crop's size: fixed and portalled elements keep the positions they have on screen.
  return domToBlob(html, {
    width: right - left,
    height: bottom - top,
    scale: scale ?? Math.max(2, window.devicePixelRatio || 1),
    backgroundColor: transparent ? null : opaqueBackground(doc),
    style: {
      width: `${pageWidth}px`,
      height: `${pageHeight}px`,
      transform: `translate(${-left}px, ${-top}px)`,
      transformOrigin: "0 0",
    },
    filter: (node) => !(node.nodeType === 1 && node.parentElement === doc.body && isStorybookChrome(node)),
    type: "image/png",
  });
}

/** Starts the clipboard write at once (still inside the click) and lets the PNG arrive later. */
export function copyStoryPng(options) {
  const blob = captureStory(options);
  // Chrome and Safari accept a promise here, which keeps the user activation of the click alive
  // for as long as the render takes. Safari refuses the write if it is started after an await.
  const write = navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
  return Promise.all([write, blob]).then(([, b]) => b);
}

export async function downloadStoryPng(filename, options) {
  const blob = await captureStory(options);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return blob;
}
