import type { StorybookConfig } from '@storybook/tanstack-react';

const config: StorybookConfig = {
  "stories": [
    "../src/**/*.mdx",
    "../src/**/*.stories.@(js|jsx|mjs|ts|tsx)"
  ],
  "addons": [
    "@chromatic-com/storybook",
    "@storybook/addon-vitest",
    "@storybook/addon-a11y",
    "@storybook/addon-docs",
    "@storybook/addon-mcp"
  ],
  "framework": "@storybook/tanstack-react",
  // The framework merges the app's vite.config.ts, which pulls in PWA + Sentry
  // sourcemap upload. Neither belongs in Storybook — the service worker causes
  // stale-cache weirdness and the Sentry plugin uploads a release on every build.
  viteFinal: async (config) => {
    const drop = (name: string) =>
      name.startsWith('sentry') ||
      name.includes('vite-plugin-pwa') ||
      name.includes('workbox')
    config.plugins = (config.plugins ?? []).flat(Infinity).filter((p) => {
      const name = p && typeof p === 'object' && 'name' in p ? String((p as { name?: unknown }).name ?? '') : ''
      return !drop(name)
    })
    return config
  },
};
export default config;
