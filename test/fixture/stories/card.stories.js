// Fixture stories for the end-to-end test. The card's colours and shadow are fixed so the test can
// work out the exact crop and check pixels.
export default { title: "Card" };

const CARD_BG = "rgb(255, 236, 179)";

const card = () => {
  document.getElementById("portal")?.remove();
  const el = document.createElement("div");
  el.id = "card";
  el.style.cssText = [
    "box-sizing: border-box",
    "width: 300px",
    "height: 120px",
    "padding: 20px",
    "border-radius: 12px",
    `background: ${CARD_BG}`,
    "box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25)",
    "font: 16px/1.4 sans-serif",
    "color: #222",
  ].join(";");
  el.textContent = "A card rendered by a story.";
  return el;
};

export const Padded = { render: card };

export const Centered = { render: card, parameters: { layout: "centered" } };

export const Fullscreen = { render: card, parameters: { layout: "fullscreen" } };

export const Disabled = { render: card, parameters: { shot: { disable: true } } };

/** A card plus a dialog portalled into <body>, outside the story's root. */
export const Portal = {
  render: () => {
    const el = card();
    const dialog = document.createElement("div");
    dialog.id = "portal";
    dialog.style.cssText =
      "position: fixed; left: 400px; top: 300px; width: 100px; height: 50px; background: rgb(0, 128, 255)";
    document.body.appendChild(dialog);
    return el;
  },
};
