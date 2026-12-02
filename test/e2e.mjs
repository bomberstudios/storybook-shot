// End-to-end test: serves a built Storybook (the fixture, with this addon installed), clicks the
// toolbar button in Chromium and checks what reached the clipboard or the downloads.
//
//   node test/e2e.mjs <storybook-static dir>
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright";

const root = process.argv[2];
if (!root || !existsSync(join(root, "index.html"))) {
  console.error("usage: node test/e2e.mjs <storybook-static dir>");
  process.exit(2);
}

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  let file = join(root, path);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!existsSync(file)) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

// The fixture's figures (test/fixture/stories/card.stories.js) and the addon's defaults.
const CARD_BG = [255, 236, 179];
const PORTAL_BG = [0, 128, 255];
const MARGIN = 16;
// box-shadow 0 8px 24px: reaches 24px left and right, 16px up and 32px down.
const SHADOW = { left: 24, top: 16, right: 24, bottom: 32 };
const SCALE = 2; // deviceScaleFactor 1, and the addon renders at least 2x

const failures = [];
function check(ok, message) {
  console.log(`${ok ? "  ok  " : "  FAIL"} ${message}`);
  if (!ok) failures.push(message);
}
const near = (a, b, tolerance = 2) => Math.abs(a - b) <= tolerance;
const sameColour = (px, rgb, tolerance = 6) => px && rgb.every((c, i) => Math.abs(px[i] - c) <= tolerance) && px[3] > 250;

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
  permissions: ["clipboard-read", "clipboard-write"],
  acceptDownloads: true,
});
const page = await context.newPage();
const button = page.locator('button[aria-label="Copy canvas as PNG"]');

async function openStory(id) {
  await page.goto(`${base}/?path=/story/card--${id}`);
  const frame = page.frameLocator("#storybook-preview-iframe");
  await frame.locator("#card").waitFor();
  return frame;
}

/** Rects of the fixture's elements, in the preview's document coordinates. */
async function rectOf(frame, selector) {
  return frame.locator(selector).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left + scrollX, top: r.top + scrollY, right: r.right + scrollX, bottom: r.bottom + scrollY };
  });
}

/** Clicks the button and returns the PNG that reached the clipboard: its size and sampled pixels. */
async function copy(modifiers, samples) {
  await page.evaluate(() => navigator.clipboard.writeText(""));
  await button.click({ modifiers });
  return page.evaluate(async (points) => {
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      const items = await navigator.clipboard.read().catch(() => []);
      const item = items.find((i) => i.types.includes("image/png"));
      if (item) {
        const bitmap = await createImageBitmap(await item.getType("image/png"));
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(bitmap, 0, 0);
        const pixel = ([x, y]) => [...ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data];
        return { width: bitmap.width, height: bitmap.height, pixels: points.map(pixel) };
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    return null;
  }, samples);
}

/**
 * The crop the addon should make, in CSS px: the card plus the margin, or its shadow where that
 * reaches further, plus any extra rect (a portal) with the margin; clamped to the page's top left.
 */
function expectedCrop(card, margin, extra = []) {
  const left = Math.max(0, Math.min(card.left - Math.max(margin, SHADOW.left), ...extra.map((r) => r.left - margin)));
  const top = Math.max(0, Math.min(card.top - Math.max(margin, SHADOW.top), ...extra.map((r) => r.top - margin)));
  const right = Math.max(card.right + Math.max(margin, SHADOW.right), ...extra.map((r) => r.right + margin));
  const bottom = Math.max(card.bottom + Math.max(margin, SHADOW.bottom), ...extra.map((r) => r.bottom + margin));
  return { left, top, width: right - left, height: bottom - top };
}
/** A point inside a rect, as a pixel of the cropped image. */
const pixelAt = (crop, r, dx = 40, dy = 40) => [(r.left - crop.left + dx) * SCALE, (r.top - crop.top + dy) * SCALE];
const sizeCheck = (png, crop) =>
  check(png !== null && near(png.width, crop.width * SCALE) && near(png.height, crop.height * SCALE), `size ${png?.width}x${png?.height}, expected ${crop.width * SCALE}x${crop.height * SCALE}`);

try {
  {
    console.log("padded layout: tight crop with margin and shadow");
    const frame = await openStory("padded");
    check(await button.isVisible(), "the button is in the toolbar");
    const card = await rectOf(frame, "#card");
    const crop = expectedCrop(card, MARGIN);
    const png = await copy([], [pixelAt(crop, card), [1, 1]]);
    check(png !== null, "a PNG reached the clipboard");
    if (png) {
      sizeCheck(png, crop);
      check(sameColour(png.pixels[0], CARD_BG), `inside the card is the card's colour (${png.pixels[0]})`);
      check(png.pixels[1][3] === 255, `the corner is opaque page background (${png.pixels[1]})`);
    }

    console.log("shift-click: transparent background");
    const clear = await copy(["Shift"], [[1, 1], pixelAt(crop, card)]);
    check(clear !== null && clear.pixels[0][3] === 0, `the corner is transparent (${clear?.pixels[0]})`);
    check(clear !== null && sameColour(clear.pixels[1], CARD_BG), "the card is still drawn");

    console.log("alt-click: download");
    const [download] = await Promise.all([page.waitForEvent("download"), button.click({ modifiers: ["Alt"] })]);
    check(download.suggestedFilename() === "card--padded.png", `file name ${download.suggestedFilename()}`);
    const bytes = readFileSync(await download.path());
    check(bytes.subarray(1, 4).toString() === "PNG" && bytes.length > 1000, `a PNG of ${bytes.length} bytes`);
  }

  {
    console.log("fullscreen layout: no margin, clamped to the page");
    const frame = await openStory("fullscreen");
    const card = await rectOf(frame, "#card");
    const crop = expectedCrop(card, 0);
    const png = await copy([], [pixelAt(crop, card)]);
    sizeCheck(png, crop);
    check(png !== null && sameColour(png.pixels[0], CARD_BG), "the card is drawn");
  }

  {
    console.log("portal: a dialog outside the story's root is included");
    const frame = await openStory("portal");
    const card = await rectOf(frame, "#card");
    const dialog = await rectOf(frame, "#portal");
    const crop = expectedCrop(card, MARGIN, [dialog]);
    const png = await copy([], [pixelAt(crop, dialog, 50, 25), pixelAt(crop, card)]);
    sizeCheck(png, crop);
    check(png !== null && sameColour(png.pixels[0], PORTAL_BG), `the dialog is drawn where it is on screen (${png?.pixels[0]})`);
    check(png !== null && sameColour(png.pixels[1], CARD_BG), "and so is the card");
  }

  {
    console.log("shot: { disable: true } hides the button");
    await openStory("disabled");
    await page.waitForTimeout(500);
    check((await button.count()) === 0, "no button on a disabled story");
  }
} catch (error) {
  failures.push(String(error));
  console.error(error);
} finally {
  await browser.close();
  server.close();
}

if (failures.length) {
  console.error(`\n${failures.length} failed`);
  process.exit(1);
}
console.log("\nall passed");
