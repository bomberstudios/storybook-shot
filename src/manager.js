// Toolbar button: copies the current story's canvas to the clipboard as a PNG.
// Click: copy. Alt/Option-click: download the PNG instead. Shift-click: transparent background.
//
// Story parameters (all optional), under `shot`:
//   shot: { disable: true }       hide the button for this story
//   shot: { margin: 0 }           room around the content, CSS px (default 16, 0 for fullscreen)
//   shot: { scale: 3 }            pixel density (default: the screen's, at least 2)
//   shot: { transparent: true }   always leave the page background out
//
// Storybook's manager modules are read from the globals the manager publishes (the same names in
// Storybook 8, 9 and 10) instead of imported: their import paths changed between versions
// (`@storybook/manager-api` in 8, `storybook/manager-api` from 9), so one file serves all three.
import { copyStoryPng, downloadStoryPng } from "./capture.js";

const ADDON_ID = "storybook-shot";
const TOOL_ID = `${ADDON_ID}/tool`;
const PARAM_KEY = "shot";

function managerGlobal(name) {
  const value = globalThis[name];
  if (!value) throw new Error(`[${ADDON_ID}] Storybook's manager global ${name} is missing; this Storybook version is not supported.`);
  return value;
}

const React = managerGlobal("__REACT__");
const { addons, types, useStorybookApi, useStorybookState } = managerGlobal("__STORYBOOK_API__");
const { Button, IconButton } = managerGlobal("__STORYBOOK_COMPONENTS__");
const { AlertIcon, CameraIcon, CheckIcon } = managerGlobal("__STORYBOOK_ICONS__");
const h = React.createElement;

function slug(text) {
  return String(text || "story")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function storybookMajor(api) {
  try {
    const version = api.getCurrentVersion?.()?.version;
    const major = Number.parseInt(String(version), 10);
    return Number.isFinite(major) ? major : undefined;
  } catch {
    return undefined;
  }
}

/**
 * From Storybook 10, Button has its own tooltip and label props (and 11 removed IconButton); 8 and 9
 * use IconButton with a title.
 */
function ToolbarButton({ api, label, tooltip, disabled, onClick, children }) {
  const major = storybookMajor(api);
  if (!IconButton || major === undefined || major >= 10) {
    return h(Button, { variant: "ghost", padding: "small", ariaLabel: label, tooltip, disabled, onClick }, children);
  }
  return h(IconButton, { title: tooltip, "aria-label": label, disabled, onClick }, children);
}

function ShotTool() {
  const api = useStorybookApi();
  const { viewMode, storyId } = useStorybookState();
  const [status, setStatus] = React.useState("idle"); // idle | busy | done | failed
  const resetRef = React.useRef();

  React.useEffect(() => () => clearTimeout(resetRef.current), []);

  const settle = React.useCallback((next) => {
    setStatus(next);
    clearTimeout(resetRef.current);
    resetRef.current = setTimeout(() => setStatus("idle"), 1600);
  }, []);

  const onClick = React.useCallback(
    (event) => {
      if (status === "busy") return;
      const params = api.getCurrentParameter(PARAM_KEY) || {};
      const layout = api.getCurrentParameter("layout");
      const options = {
        margin: params.margin ?? (layout === "fullscreen" ? 0 : 16),
        scale: params.scale,
        transparent: event.shiftKey || params.transparent === true,
      };
      const story = api.getCurrentStoryData();
      const download = event.altKey;

      setStatus("busy");
      let job;
      try {
        // Called synchronously in the click: the clipboard write needs the click's user activation.
        job = download
          ? downloadStoryPng(`${slug(story?.title)}--${slug(story?.name)}.png`, options)
          : copyStoryPng(options);
      } catch (error) {
        job = Promise.reject(error);
      }

      job.then(
        () => settle("done"),
        (error) => {
          console.error(`[${ADDON_ID}]`, error);
          settle("failed");
          api.addNotification?.({
            id: `${ADDON_ID}/error`,
            content: {
              headline: download ? "Couldn't save the PNG" : "Couldn't copy the PNG",
              subHeadline: error?.message || String(error),
            },
            duration: 6000,
          });
        },
      );
    },
    [api, settle, status],
  );

  const params = storyId ? api.getCurrentParameter(PARAM_KEY) : undefined;
  if (viewMode !== "story" || params?.disable) return null;

  const icon = status === "done" ? CheckIcon : status === "failed" ? AlertIcon : CameraIcon;
  const tooltip =
    status === "done"
      ? "Copied"
      : status === "failed"
        ? "Failed"
        : status === "busy"
          ? "Rendering…"
          : "Copy canvas as PNG (Alt: download, Shift: transparent)";

  return h(
    ToolbarButton,
    { api, label: "Copy canvas as PNG", tooltip, disabled: status === "busy", onClick },
    h(icon),
  );
}

addons.register(ADDON_ID, () => {
  addons.add(TOOL_ID, {
    type: types.TOOL,
    title: "Copy canvas as PNG",
    match: ({ viewMode, tabId }) => viewMode === "story" && !tabId,
    render: () => h(ShotTool),
  });
});
