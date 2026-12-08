import fs from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

const pkg = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

export default defineConfig({
  srcDir: 'src',
  publicDir: 'public',
  modules: ['@wxt-dev/module-react'],
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: {
    name: 'GuardNet',
    version: pkg.version,
    description: 'Local-first browser protection against phishing, scams, and malicious scripts',
    minimum_chrome_version: '121',
    options_ui: {
      page: 'options.html',
      open_in_tab: true,
    },
    icons: {
      16: 'icons/icon16.png',
      32: 'icons/icon32.png',
      48: 'icons/icon48.png',
      128: 'icons/icon128.png',
    },
    action: {
      default_icon: {
        16: 'icons/icon16.png',
        32: 'icons/icon32.png',
        48: 'icons/icon48.png',
        128: 'icons/icon128.png',
      },
      default_title: 'GuardNet',
    },
    permissions: [
      'storage',
      'tabs',
      'declarativeNetRequest',
      'declarativeNetRequestFeedback',
      'alarms',
      'downloads',
      'notifications',
      'webNavigation',
    ],
    host_permissions: [
      '<all_urls>',
      'https://api.github.com/*',
      'https://github.com/*',
      'https://objects.githubusercontent.com/*',
      'https://release-assets.githubusercontent.com/*',
    ],
    declarative_net_request: {
      rule_resources: [
        {
          id: 'malware_miners',
          enabled: true,
          path: 'rulesets/malware_miners.json',
        },
        {
          id: 'trackers',
          enabled: true,
          path: 'rulesets/trackers.json',
        },
        {
          id: 'ads',
          enabled: true,
          path: 'rulesets/ads.json',
        },
        {
          id: 'exfil_sinks',
          enabled: true,
          path: 'rulesets/exfil_sinks.json',
        },
      ],
    },
  },
});
