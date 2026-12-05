import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { type BrowserContext, chromium, expect, test } from '@playwright/test';

const EXTENSION_PATH = path.resolve(import.meta.dirname, '../../.output/chrome-mv3');

async function launchExtensionContext(): Promise<{
  context: BrowserContext;
  extensionId: string;
  userDataDir: string;
}> {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'guardnet-e2e-'));
  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: false,
    args: [
      '--headless=new',
      `--disable-extensions-except=${EXTENSION_PATH}`,
      `--load-extension=${EXTENSION_PATH}`,
      '--no-sandbox',
    ],
  });

  let [sw] = context.serviceWorkers();
  if (!sw) {
    sw = await context.waitForEvent('serviceworker', { timeout: 15_000 });
  }
  const extensionId = new URL(sw.url()).host;
  return { context, extensionId, userDataDir };
}

test.describe('GuardNet MV3 Extension E2E', () => {
  let server: http.Server;
  let baseUrl: string;

  test.beforeAll(async () => {
    server = http.createServer((req, res) => {
      if (req.url === '/polyfill-test') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`<!doctype html>
          <html><head><title>Supply Chain Test</title></head>
          <body>
            <h1>Test Page</h1>
            <script src="https://cdn.polyfill.io/v3/polyfill.min.js"></script>
          </body></html>`);
        return;
      }
      if (req.url === '/gambling-page') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`<!doctype html>
          <html>
            <head>
              <title>Casino Online & Tai Xiu Club</title>
              <meta name="description" content="Choi casino truc tuyen va ca cuoc the thao" />
            </head>
            <body><h1>Welcome to Casino Online</h1></body>
          </html>`);
        return;
      }
      if (req.url?.includes('blocked-e2e-target')) {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(
          '<!doctype html><html><head><title>Bypassed Target</title></head><body><h1>Bypassed OK</h1></body></html>',
        );
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(
        '<!doctype html><html><head><title>Safe Local Page</title></head><body><h1>Hello</h1></body></html>',
      );
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address();
    if (addr && typeof addr === 'object') {
      baseUrl = `http://127.0.0.1:${addr.port}`;
    }
  });

  test.afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  test('verifies Popup, 4-section Options, PIN lock, DNR polyfill.io block, Category content blocking, and 15m bypass', async () => {
    const { context, extensionId, userDataDir } = await launchExtensionContext();
    try {
      // 1. Open Popup and verify friendly UI + zero console errors
      const popupPage = await context.newPage();
      const consoleErrors: string[] = [];
      popupPage.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
      await expect(popupPage.getByText('GuardNet')).toBeVisible();
      await expect(popupPage.getByText('Quick Protection')).toBeVisible();
      await expect(popupPage.getByText(/Content Filters/i)).toBeVisible();
      await popupPage.close();

      // 2. Open Options -> Blocking & Filters -> enable Gambling category, add site & keyword
      const optionsPage = await context.newPage();
      await optionsPage.goto(`chrome-extension://${extensionId}/options.html`);
      await expect(optionsPage.getByText('Web & Phishing Protection')).toBeVisible();

      await optionsPage.getByRole('button', { name: 'Blocking & Filters' }).click();
      await expect(optionsPage.getByText('Gambling & Betting')).toBeVisible();
      await optionsPage.getByRole('switch', { name: 'Gambling & Betting' }).click();

      await optionsPage.getByRole('tab', { name: /Blocked & Trusted Sites/i }).click();
      await optionsPage.getByPlaceholder('example.com').fill('test-blocked.example');
      await optionsPage.getByRole('button', { name: 'Add' }).click();
      await expect(optionsPage.getByText('test-blocked.example')).toBeVisible();

      await optionsPage.getByRole('tab', { name: /Blocked Keywords/i }).click();
      await optionsPage.getByPlaceholder(/Enter keyword/i).fill('blocked-e2e-target');
      await optionsPage.getByRole('button', { name: 'Add' }).click();
      await expect(optionsPage.getByText('blocked e2e target')).toBeVisible();

      // 3. Settings -> Enable PIN Lock -> Lock -> verify wrong PIN rejection -> unlock
      await optionsPage.getByRole('button', { name: 'Settings' }).click();
      await optionsPage.getByRole('button', { name: 'Set Up PIN' }).click();
      await optionsPage.getByLabel('New PIN (4-6 digits)').fill('135790');
      await optionsPage.getByLabel('Confirm PIN').fill('135790');
      await optionsPage.getByRole('button', { name: 'Save' }).click();

      await expect(optionsPage.getByText('Save Your Recovery Code')).toBeVisible();
      await optionsPage.getByRole('checkbox').check();
      await optionsPage.getByRole('button', { name: 'Close' }).last().click();

      await optionsPage.getByRole('button', { name: 'Lock Now' }).click();
      await optionsPage.getByRole('button', { name: 'Blocking & Filters' }).click();
      await optionsPage.getByRole('tab', { name: /Blocked & Trusted Sites/i }).click();
      await optionsPage.getByPlaceholder('example.com').fill('another-blocked.example');
      await optionsPage.getByRole('button', { name: 'Add' }).click();

      await expect(optionsPage.getByText('Enter Security PIN')).toBeVisible();
      await optionsPage.getByPlaceholder('Enter PIN').fill('000000');
      await optionsPage.getByRole('button', { name: 'Unlock' }).click();
      await expect(optionsPage.getByText(/Incorrect PIN/i)).toBeVisible();

      await optionsPage.getByPlaceholder('Enter PIN').fill('135790');
      await optionsPage.getByRole('button', { name: 'Unlock' }).click();
      await expect(optionsPage.getByText('another-blocked.example')).toBeVisible();

      // Re-lock PIN so interstitial bypass tests PIN gating
      await optionsPage.getByRole('button', { name: 'Settings' }).click();
      await optionsPage.getByRole('button', { name: 'Lock Now' }).click();
      await optionsPage.close();

      // 4. DNR blocks cdn.polyfill.io
      const dnrPage = await context.newPage();
      const blockedRequests: string[] = [];
      dnrPage.on('requestfailed', (req) => {
        if (req.url().includes('polyfill.io')) {
          blockedRequests.push(req.url());
        }
      });
      await dnrPage.goto(`${baseUrl}/polyfill-test`);
      await dnrPage.waitForTimeout(500);
      expect(blockedRequests.some((u) => u.includes('polyfill.io'))).toBe(true);
      await dnrPage.close();

      // 5. Gambling Category blocks unknown domain via Phase 2 title/meta detection
      const catPage = await context.newPage();
      await catPage
        .goto(`${baseUrl}/gambling-page`, { waitUntil: 'domcontentloaded' })
        .catch(() => {});
      await expect
        .poll(() => catPage.url(), { timeout: 10_000 })
        .toContain(`chrome-extension://${extensionId}/blocked.html`);
      await expect(catPage.getByText('GuardNet stopped this page from opening')).toBeVisible();
      await catPage.close();

      // 6. Blocked keyword redirects to blocked.html and PIN-gated 15m bypass works
      const navPage = await context.newPage();
      await navPage
        .goto(`${baseUrl}/blocked-e2e-target`, { waitUntil: 'domcontentloaded' })
        .catch(() => {});
      await expect
        .poll(() => navPage.url(), { timeout: 10_000 })
        .toContain(`chrome-extension://${extensionId}/blocked.html`);
      await expect(navPage.getByText('127.0.0.1')).toBeVisible();

      await navPage.getByRole('button', { name: /More options/i }).click();
      await navPage.getByRole('button', { name: /Allow for 15 minutes/i }).click();
      await expect(navPage.getByText('Enter Security PIN')).toBeVisible();
      await navPage.getByPlaceholder('Enter PIN').fill('135790');
      await navPage.getByRole('button', { name: 'Unlock' }).click();

      await expect
        .poll(() => navPage.url(), { timeout: 10_000 })
        .toBe(`${baseUrl}/blocked-e2e-target`);
      await expect(navPage.getByText('Bypassed OK')).toBeVisible();
      await navPage.close();

      expect(consoleErrors).toEqual([]);
    } finally {
      await context.close();
      fs.rmSync(userDataDir, { recursive: true, force: true });
    }
  });
});
