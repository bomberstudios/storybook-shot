export default {
  framework: { name: "@storybook/html-vite", options: {} },
  stories: ["../stories/*.stories.js"],
  addons: ["storybook-shot"],
  core: { disableTelemetry: true },
};
