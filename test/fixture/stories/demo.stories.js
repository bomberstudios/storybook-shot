// A nicer-looking story, used for the README's pictures. The end-to-end test does not use it.
export default { title: "Demo" };

export const Duck = {
  parameters: { layout: "centered" },
  render: () => {
    const el = document.createElement("div");
    el.style.cssText =
      "width: 320px; padding: 24px; border-radius: 16px; background: #fff; box-shadow: 0 1px 2px rgba(15,23,42,.06), 0 12px 32px rgba(15,23,42,.14); font: 15px/1.45 system-ui, -apple-system, sans-serif; color: #0f172a";
    el.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px">
        <div style="width:44px;height:44px;border-radius:12px;background:linear-gradient(135deg,#6366f1,#ec4899);display:grid;place-items:center;color:#fff;font-size:24px">🦆</div>
        <div><div style="font-weight:650">Sir Quackington III</div><div style="color:#64748b;font-size:13px">Senior Rubber Duck, Debugging</div></div>
      </div>
      <p style="margin:16px 0 20px;color:#334155">Listened to 4,012 bugs this quarter and fixed every one by saying nothing. Asks for no raise, only bath time.</p>
      <div style="display:flex;gap:8px">
        <span style="padding:4px 10px;border-radius:999px;background:#eef2ff;color:#4338ca;font-size:13px">Root cause</span>
        <span style="padding:4px 10px;border-radius:999px;background:#fdf2f8;color:#be185d;font-size:13px">Bath-driven dev</span>
      </div>`;
    return el;
  },
};
