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
      if (req.url === '/csp-fetch-test') {
        res.writeHead(200, {
          'Content-Type': 'text/html',
          'Content-Security-Policy':
            "default-src 'self'; script-src 'self' 'unsafe-inline'; connect-src 'self';",
        });
        res.end(`<!doctype html>
          <html><head><title>Strict CSP Page</title></head>
          <body>
            <h1>Strict CSP Test</h1>
            <script>
              fetch('https://ad.doubleclick.net/ccm/s/collect').catch(() => {});
            </script>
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
        '<!doctype html><html><head><title>Safe Local Page</title></head><body><h1>Hello</h1><a href="/gambling-page">Go Gambling</a></body></html>',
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

  test('verifies Popup, 4-section Options, Family Filter Persistence, PIN anti-bypass & Change PIN, DNR, Safe Back Navigation, and 15m bypass', async () => {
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

      // 2. Open Options -> switch to Family mode, verify 4 filters auto-enabled -> toggle OFF -> reload -> stays OFF
      const optionsPage = await context.newPage();
      await optionsPage.goto(`chrome-extension://${extensionId}/options.html`);
      await expect(optionsPage.getByText('Fake Sites & Online Scams')).toBeVisible();
      await expect(optionsPage.getByText('Protection Mode')).toBeVisible();

      const familyCatsSwitch = optionsPage.getByRole('switch', {
        name: 'Protect children from sensitive content',
      });
      await expect(familyCatsSwitch).toHaveAttribute('aria-checked', 'true');

      await optionsPage.getByRole('button', { name: /Family & Kids/i }).click();
      await expect(optionsPage.getByRole('button', { name: /Family & Kids/i })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await expect(optionsPage.getByText('4/4 filters on')).toBeVisible();

      // Untick 4-category family filter switch and confirm persistence across full reload
      await familyCatsSwitch.click();
      await expect(familyCatsSwitch).toHaveAttribute('aria-checked', 'false');
      await expect(optionsPage.getByText('0/4 filters on')).toBeVisible();

      await optionsPage.reload();
      const familyCatsAfterReload = optionsPage.getByRole('switch', {
        name: 'Protect children from sensitive content',
      });
      await expect(familyCatsAfterReload).toHaveAttribute('aria-checked', 'false');
      await expect(optionsPage.getByText('0/4 filters on')).toBeVisible();

      // Switch to High Security and back to Balanced
      await optionsPage.getByRole('button', { name: /High Security/i }).click();
      await expect(optionsPage.getByRole('button', { name: /High Security/i })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await optionsPage.getByRole('button', { name: /Balanced/i }).click();
      await familyCatsAfterReload.click();

      // Blocking & Filters -> enable Gambling category, add site & keyword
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

      // 3. Settings -> Enable PIN Lock -> verify Change PIN requires current PIN -> verify anti-bypass guards
      await optionsPage.getByRole('button', { name: 'Settings', exact: true }).click();
      await optionsPage.getByRole('button', { name: 'Set Up PIN' }).click();
      await optionsPage.getByLabel('New PIN (4-6 digits)').fill('135790');
      await optionsPage.getByLabel('Confirm New PIN').fill('135790');
      await optionsPage.getByRole('button', { name: 'Save' }).click();

      await expect(optionsPage.getByText('Save Your Recovery Code')).toBeVisible();
      await optionsPage.getByRole('checkbox').check();
      await optionsPage.getByRole('button', { name: 'Close' }).last().click();

      // Test Change PIN validation (rejects wrong current PIN, accepts valid current PIN -> new PIN '246810')
      await optionsPage.getByRole('button', { name: 'Change PIN' }).click();
      await optionsPage.getByLabel('Current PIN').fill('000000');
      await optionsPage.getByLabel('New PIN (4-6 digits)').fill('246810');
      await optionsPage.getByLabel('Confirm New PIN').fill('246810');
      await optionsPage.getByRole('button', { name: 'Save' }).click();
      await expect(optionsPage.getByText(/Current PIN is incorrect/i)).toBeVisible();

      await optionsPage.getByLabel('Current PIN').fill('135790');
      await optionsPage.getByRole('button', { name: 'Save' }).click();
      await expect(optionsPage.getByText('Current PIN')).toBeHidden();

      // Uncheck manageData ("Clearing history...") while unlocked, lock, and verify Turn Off PIN STILL requires PIN
      const manageDataSwitch = optionsPage.getByRole('switch', {
        name: 'Clearing history or restoring backup settings',
      });
      await manageDataSwitch.click();
      await expect(manageDataSwitch).toHaveAttribute('aria-checked', 'false');

      await optionsPage.getByRole('button', { name: 'Lock Now', exact: true }).click();
      await optionsPage.getByRole('button', { name: 'Turn Off PIN' }).click();
      await expect(optionsPage.getByText('Enter Security PIN')).toBeVisible();
      await optionsPage.getByRole('button', { name: 'Cancel' }).click();

      // Verify editLists lock works with new PIN '246810'
      await optionsPage.getByRole('button', { name: 'Blocking & Filters' }).click();
      await optionsPage.getByRole('tab', { name: /Blocked & Trusted Sites/i }).click();
      await optionsPage.getByPlaceholder('example.com').fill('another-blocked.example');
      await optionsPage.getByRole('button', { name: 'Add' }).click();

      await expect(optionsPage.getByText('Enter Security PIN')).toBeVisible();
      await optionsPage.getByPlaceholder('Enter PIN').fill('135790');
      await optionsPage.getByRole('button', { name: 'Unlock' }).click();
      await expect(optionsPage.getByText(/Incorrect PIN/i)).toBeVisible();

      await optionsPage.getByPlaceholder('Enter PIN').fill('246810');
      await optionsPage.getByRole('button', { name: 'Unlock' }).click();
      await expect(optionsPage.getByText('another-blocked.example')).toBeVisible();

      // Uncheck editLists while unlocked (keeping bypassBlock ON) so we test Trust-Domain PIN enforcement too
      await optionsPage.getByRole('button', { name: 'Settings', exact: true }).click();
      const editListsSwitch = optionsPage.getByRole('switch', {
        name: 'Changing content filters, trusted/blocked sites, or keywords',
      });
      await editListsSwitch.click();
      await expect(editListsSwitch).toHaveAttribute('aria-checked', 'false');

      // Re-lock PIN so interstitial bypass & Trust Domain test PIN gating
      await optionsPage.getByRole('button', { name: 'Lock Now', exact: true }).click();
      await optionsPage.close();

      // 4. DNR blocks cdn.polyfill.io & Strict CSP page attributes zero stack frames to runtime-guard.js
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

      const cspPageErrors: string[] = [];
      dnrPage.on('pageerror', (err) => cspPageErrors.push(err.message));
      dnrPage.on('console', (msg) => {
        if (msg.text().includes('runtime-guard')) cspPageErrors.push(msg.text());
      });
      await dnrPage.goto(`${baseUrl}/csp-fetch-test`);
      await dnrPage.waitForTimeout(300);
      expect(cspPageErrors).toEqual([]);
      await dnrPage.close();

      // 5. Phase 2 Gambling block navigated from safe "/" -> Go Back to Safety returns cleanly to "/"
      const catPage = await context.newPage();
      await catPage.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
      await catPage.waitForTimeout(300);
      await catPage.click('a[href="/gambling-page"]');
      await expect
        .poll(() => catPage.url(), { timeout: 10_000 })
        .toContain(`chrome-extension://${extensionId}/blocked.html`);
      await expect(catPage.getByText('GuardNet stopped this page from opening')).toBeVisible();

      await catPage.getByRole('button', { name: 'Go Back to Safety' }).click();
      await expect.poll(() => catPage.url(), { timeout: 10_000 }).toBe(`${baseUrl}/`);
      await expect(catPage.getByText('Hello')).toBeVisible();
      await catPage.close();

      // 6. Verify Activity Log pagination controls & full-width table header render cleanly in Options
      const activityPage = await context.newPage();
      await activityPage.goto(`chrome-extension://${extensionId}/options.html#activity`);
      await expect(activityPage.getByText(/Showing 1-/i)).toBeVisible();
      await expect(activityPage.getByLabel('Rows')).toBeVisible();

      const headerMetrics = await activityPage.evaluate(() => {
        const heading = document.getElementById('activity-table-heading');
        const section = document.querySelector('section[aria-labelledby="activity-table-heading"]');
        const table = section?.querySelector('table');
        const thead = table?.querySelector('thead');
        if (!heading || !section || !table || !thead) return null;
        const secRect = section.getBoundingClientRect();
        const tblRect = table.getBoundingClientRect();
        const headRect = thead.getBoundingClientRect();
        const hasVerticalScroll = section.scrollHeight > section.clientHeight;
        return {
          hasVerticalScroll,
          secRight: secRect.right,
          tblWidth: tblRect.width,
          headWidth: headRect.width,
          headRight: headRect.right,
        };
      });
      expect(headerMetrics).not.toBeNull();
      if (headerMetrics) {
        expect(Math.abs(headerMetrics.headWidth - headerMetrics.tblWidth)).toBeLessThanOrEqual(1);
        if (!headerMetrics.hasVerticalScroll) {
          expect(Math.abs(headerMetrics.headRight - headerMetrics.secRight)).toBeLessThanOrEqual(2);
        }
      }
      await activityPage.close();

      // 7. Blocked keyword redirects to blocked.html; Trust Domain still prompts PIN via bypassBlock; 15m bypass unlocks with '246810'
      const navPage = await context.newPage();
      await navPage
        .goto(`${baseUrl}/blocked-e2e-target`, { waitUntil: 'domcontentloaded' })
        .catch(() => {});
      await expect
        .poll(() => navPage.url(), { timeout: 10_000 })
        .toContain(`chrome-extension://${extensionId}/blocked.html`);
      await expect(navPage.getByText('127.0.0.1')).toBeVisible();

      await navPage.getByRole('button', { name: /More options/i }).click();
      await navPage.getByRole('button', { name: /Always trust this website/i }).click();
      await expect(navPage.getByText('Enter Security PIN')).toBeVisible();
      await navPage.getByRole('button', { name: 'Cancel' }).click();

      await navPage.getByRole('button', { name: /Allow for 15 minutes/i }).click();
      await expect(navPage.getByText('Enter Security PIN')).toBeVisible();
      await navPage.getByPlaceholder('Enter PIN').fill('246810');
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
