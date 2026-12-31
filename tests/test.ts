import { mkdirSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { test as base, type Page } from '@playwright/test';

const directory = process.env.COVERAGE;

/** Records which code the page runs, until it is closed. Only Chromium can tell. */
async function measure(page: Page): Promise<void> {
  if (!directory) return;
  await page.coverage.startJSCoverage({ resetOnNavigation: false });
  const close = page.close.bind(page);
  page.close = async (options) => {
    const result = await page.coverage.stopJSCoverage();
    mkdirSync(join(directory, 'pages'), { recursive: true });
    writeFileSync(join(directory, 'pages', `${randomUUID()}.json`), JSON.stringify(result));
    await close(options);
  };
}

interface Fixtures {
  /** Opens the page of a second person, on the same kind of device. */
  openFriend: () => Promise<Page>;
}

export const test = base.extend<Fixtures>({
  page: async ({ page }, use) => {
    await measure(page);
    await use(page);
    if (!page.isClosed()) await page.close();
  },
  openFriend: async ({ browser, viewport, userAgent, hasTouch, isMobile }, use) => {
    const friends: Page[] = [];
    await use(async () => {
      const context = await browser.newContext({ viewport, userAgent, hasTouch, isMobile });
      const friend = await context.newPage();
      await measure(friend);
      friends.push(friend);
      return friend;
    });
    for (const friend of friends) {
      if (!friend.isClosed()) await friend.close();
      await friend.context().close();
    }
  },
});
