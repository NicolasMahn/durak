import { expect, type Locator, type Page } from '@playwright/test';
import type { ServerMessage } from '../src/shared/protocol';
import { BROWSERS, TABLES } from './tables';
import { test } from './test';

const dock = (page: Page) => page.getByRole('region', { name: 'Deine Karten' });
/** The cards that are not selected. */
const hand = (page: Page) => dock(page).getByRole('button', { pressed: false });
const hint = (page: Page) => dock(page).getByRole('status');
const button = (page: Page, name: string | RegExp) =>
  dock(page).getByRole('button', { name, exact: true });

/** Sits down at a prepared table, where the player's token is the table's code. */
async function sitDown(page: Page, name: keyof typeof TABLES) {
  const browser = test.info().project.name as keyof typeof BROWSERS;
  const code = BROWSERS[browser] + TABLES[name];
  await page.addInitScript((key) => localStorage.setItem(`durak:table:${key}`, key), code);
  await page.goto(`/${code}`);
  await expect(dock(page)).toBeVisible();
  return code;
}

/** Cards overlap, so a tap lands on the strip that is visible. */
async function select(page: Page, ...cards: string[]) {
  for (const card of cards) {
    await hand(page)
      .and(page.getByLabel(card, { exact: true }))
      .click({ position: { x: 8, y: 20 } });
  }
}

/** Moves a card with the pointer pressed, in steps like a finger does. */
async function drag(page: Page, card: string, to: Locator) {
  const from = await dock(page).getByRole('button', { name: card, exact: true }).boundingBox();
  const target = await to.boundingBox();
  if (!from || !target) throw new Error('Nothing to drag, or nowhere to go.');
  await page.mouse.move(from.x + 10, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 8 });
  await page.mouse.up();
}

async function react(page: Page, reaction: string) {
  await button(page, 'Reagieren').click();
  await button(page, reaction).click();
  await expect(button(page, 'Reagieren').getByLabel(reaction)).toBeVisible();
}

test('friends meet at a table by link, see its rules, and keep their seats after a reload', async ({
  page,
  openFriend,
}) => {
  await page.goto('/');
  await page.getByLabel('Dein Name').fill('Nicolas');
  await page.getByRole('radio', { name: '5', exact: true }).click();
  // Five players need more than 24 cards.
  await expect(page.getByRole('radio', { name: '24' })).toBeDisabled();
  await page.getByRole('radio', { name: '52' }).click();
  await page.getByRole('radio', { name: 'Ohne Schieben' }).click();
  await page.getByRole('radio', { name: 'Alle Tricks' }).click();
  await page.getByRole('button', { name: /^alle werfen rein/ }).click();
  await page.getByRole('radio', { name: 'Nur Nachbarn' }).click();
  await page.getByRole('button', { name: 'Schließen' }).click();
  await page.getByRole('button', { name: 'Tisch eröffnen' }).click();
  await expect(page.getByText('Nicolas (du)')).toBeVisible();

  const friend = await openFriend();
  await friend.goto(page.url());
  await expect(friend.getByText('Nicolas wartet auf dich.')).toBeVisible();
  await expect(
    friend.getByText(/Schummeln ist erlaubt.*52 Karten · ohne Schieben · nur Nachbarn/s),
  ).toBeVisible();
  await friend.getByLabel('Dein Name').fill('Mara');
  await friend.getByRole('button', { name: 'Mitspielen' }).click();
  await expect(page.getByText('Mara')).toBeVisible();

  await friend.getByRole('radio', { name: 'Schwer' }).click();
  await expect(page.getByRole('radio', { name: 'Schwer' })).toBeChecked();
  await page.getByRole('button', { name: 'Mit 3 Bots starten' }).click();
  for (const player of [page, friend]) {
    await expect(dock(player)).toBeVisible();
    await expect(hand(player)).not.toHaveCount(0);
    // Everybody holds about six cards most of the time, so those have to fit side by side, also
    // where they only just do.
    await player.setViewportSize({ width: 390, height: 844 });
    const tops = await dock(player)
      .getByRole('button', { name: /^(Kreuz|Karo|Pik|Herz) / })
      .evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().top));
    expect(tops.length).toBeGreaterThanOrEqual(6);
    expect(new Set(tops).size).toBe(1);
  }
  await friend.reload();
  await expect(dock(friend)).toBeVisible();

  await friend.close();
  await page.getByRole('button', { name: 'Bot spielen lassen' }).click();
  await expect(page.getByText('Mara ist nicht verbunden.')).toBeHidden();
});

for (const canShare of [true, false]) {
  test(`the lobby lets you change seats and invite friends (share dialog: ${canShare})`, async ({
    page,
  }) => {
    // Neither the dialog nor the clipboard of the device can be read in every browser.
    await page.addInitScript((canShare) => {
      const keep = (text: string) => {
        document.documentElement.dataset.invitation = text;
        return Promise.resolve();
      };
      Object.defineProperty(navigator, 'share', {
        value: canShare ? ({ url = '' }: ShareData) => keep(url) : undefined,
      });
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: keep } });
    }, canShare);
    await page.goto('/');
    await page.getByLabel('Dein Name').fill('Nicolas');
    await page.getByRole('button', { name: 'Tisch eröffnen' }).click();

    const seats = page.getByRole('listitem');
    await expect(seats.first()).toHaveText('Nicolas (du)');
    await seats.nth(1).getByRole('button', { name: 'Hier sitzen' }).click();
    await expect(seats.nth(1)).toHaveText('Nicolas (du)');
    await expect(seats.first()).toHaveText('Hier sitzen');

    await page.getByRole('button', { name: 'Link verschicken' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-invitation', page.url());
    await expect(page.getByRole('button', { name: 'Link kopiert' })).toBeVisible({
      visible: !canShare,
    });
  });
}

test('the rules at the table are the ones that were chosen', async ({ page }) => {
  await sitDown(page, 'rules');
  await page.getByRole('button', { name: 'Spielstand und Regeln' }).click();
  await page.getByRole('button', { name: 'Regeln', exact: true }).click();
  const rules = page.getByRole('dialog', { name: 'Regeln', exact: true });
  await expect(rules).toContainText('er und der Nachbar auf der anderen Seite');
  await expect(rules).toContainText('Wer länger als 30 Sekunden überlegt');
  await expect(rules.getByRole('heading', { name: 'Schummeln' })).toBeVisible();
  await expect(rules.getByRole('heading', { name: 'Schieben' })).toBeHidden();
});

test('friends see who a reaction is from, whoever is due', async ({ page, openFriend }) => {
  await page.goto('/');
  await page.getByLabel('Dein Name').fill('Nicolas');
  await page.getByRole('button', { name: 'Tisch eröffnen' }).click();
  await expect(page.getByText('Nicolas (du)')).toBeVisible();
  const friend = await openFriend();
  await friend.goto(page.url());
  await friend.getByLabel('Dein Name').fill('Mara');
  await friend.getByRole('button', { name: 'Mitspielen' }).click();
  await page.getByRole('button', { name: 'Mit 1 Bot starten' }).click();
  await expect(dock(friend)).toBeVisible();

  const from = (viewer: Page, name: string) =>
    viewer.getByRole('listitem').filter({ hasText: name }).getByRole('status');
  // Only one of them can be due.
  await react(page, 'Haha!');
  await expect(from(friend, 'Nicolas').getByLabel('Haha!')).toBeVisible();
  await react(friend, 'Stark!');
  await expect(from(page, 'Mara').getByLabel('Stark!')).toBeVisible();
});

test('an attack is one rank, and the table explains what does not fit', async ({ page }) => {
  await sitDown(page, 'attack');
  await expect(hint(page)).toHaveText('Du greifst Erna an.');
  const erna = page.getByRole('listitem').filter({ hasText: 'Erna' });
  await expect(erna.getByLabel('4 Karten')).toBeVisible();
  await select(page, 'Kreuz 7', 'Pik 9');
  await expect(hint(page)).toHaveText('Du kannst nur gleiche Karten zusammen ausspielen.');
  await expect(button(page, 'Angreifen')).toBeDisabled();

  await dock(page)
    .getByRole('button', { name: 'Pik 9' })
    .click({ position: { x: 8, y: 20 } });
  await select(page, 'Karo 7');
  await button(page, 'Angreifen').click();
  await expect(page.getByRole('button', { name: /^Kreuz 7 von Nicolas/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Karo 7 von Nicolas/ })).toBeVisible();
});

test('the defender beats card by card, on the one they choose', async ({ page }) => {
  await sitDown(page, 'defence');
  await expect(hint(page)).toHaveText('Du wirst angegriffen.');
  await select(page, 'Pik 6');
  await expect(hint(page)).toHaveText('Damit kannst du nicht schlagen.');
  await expect(button(page, 'Schlagen')).toBeDisabled();
  await dock(page)
    .getByRole('button', { name: 'Pik 6' })
    .click({ position: { x: 8, y: 20 } });

  await select(page, 'Karo 10');
  await button(page, 'Schlagen').click();
  await expect(page.getByLabel('Karo 10 auf Karo 8')).toBeVisible();
  // A trump goes on the card that the player taps.
  await select(page, 'Herz Dame');
  await page.getByRole('button', { name: 'Kreuz 8 von Ben, offen' }).click();
  // The table clears soon after the last card is beaten, so this looks at what stays.
  await expect(page.getByText('Du hast alles geschlagen')).toBeVisible();
});

test('cards can be dragged onto the one they beat, and slide back if they do not', async ({
  page,
}) => {
  await sitDown(page, 'dragging');
  const open = page.getByRole('button', { name: 'Kreuz 8 von Ben, offen' });
  await drag(page, 'Pik 6', open);
  await expect(hint(page)).toHaveText('Damit kannst du nicht schlagen.');
  await drag(page, 'Karo 10', page.getByRole('button', { name: 'Karo 8 von Ben, offen' }));
  await expect(page.getByLabel('Karo 10 auf Karo 8')).toBeVisible();
  await drag(page, 'Herz Dame', open);
  await expect(page.getByText('Du hast alles geschlagen')).toBeVisible();
});

test('every turn has its own countdown', async ({ page }) => {
  await sitDown(page, 'clock');
  // Only the countdown runs for longer than a few seconds.
  const elapsed = () =>
    page.evaluate(() => {
      const bar = document
        .getAnimations()
        .find(({ effect }) => Number(effect?.getTiming().duration) > 5000);
      return Number(bar?.currentTime);
    });
  await expect.poll(elapsed).toBeGreaterThan(1500);
  await select(page, 'Karo 9');
  await button(page, 'Schlagen').click();
  await expect(page.getByLabel('Karo 9 auf Karo 8')).toBeVisible();
  expect(await elapsed()).toBeLessThan(1000);
});

test('a card dropped beside the attack passes it on', async ({ page }) => {
  await sitDown(page, 'draggedPass');
  await drag(page, 'Herz 8', page.getByRole('img', { name: /^Noch 12 Karten/ }));
  await expect(page.getByLabel(/^Herz 8 von Nicolas/)).toBeVisible();
});

test('an attack can be passed on, or taken', async ({ page }) => {
  await sitDown(page, 'passing');
  await select(page, 'Herz 8');
  await button(page, 'Schieben').click();
  await expect(page.getByLabel(/^Herz 8 von Nicolas/)).toBeVisible();
  await expect(page.getByLabel('verteidigt sich')).toBeVisible();
});

/** A line that can go dead, and a clock that a test can move, so nobody has to wait for it. */
async function unsteadyLine(page: Page) {
  const line = { isDead: false };
  await page.routeWebSocket(/live$/, (browser) => {
    const server = browser.connectToServer();
    // A phone that lost its network gets no error. Nothing arrives any more, that is all.
    let isSilent = false;
    const relay = (send: (data: string | Buffer) => void) => (data: string | Buffer) => {
      isSilent ||= line.isDead;
      if (!isSilent) send(data);
    };
    browser.onMessage(relay((data) => server.send(data)));
    server.onMessage(relay((data) => browser.send(data)));
  });
  await page.clock.install();
  return line;
}

test('a move on a dead connection arrives once there is a new one', async ({ page }) => {
  const line = await unsteadyLine(page);
  await sitDown(page, 'deadLine');
  line.isDead = true;
  await drag(page, 'Pik 9', page.getByRole('img', { name: /^Noch 12 Karten/ }));
  await expect(page.getByText('Langsames Netz, dein Zug ist unterwegs …')).toBeVisible();

  // The card waits where it was dropped, even if somebody impatient touches it.
  const card = dock(page).getByRole('button', { name: 'Pik 9' }).locator('[data-card]');
  const place = await card.boundingBox();
  if (!place) throw new Error('The card is gone.');
  await page.mouse.click(place.x + place.width / 2, place.y + place.height / 2);
  await page.clock.runFor(500);
  expect(await card.boundingBox()).toEqual(place);

  await page.clock.fastForward(5000);
  await expect(page.getByText('Kein Netz. Dein Zug kommt noch an.')).toBeVisible();
  line.isDead = false;
  await page.clock.fastForward(10_000);
  await expect(page.getByLabel(/^Pik 9 von Nicolas/)).toBeVisible();
  await expect(page.getByText(/Netz/)).toBeHidden();
});

test('a dead connection is noticed within eight seconds, without a move', async ({ page }) => {
  const line = await unsteadyLine(page);
  await sitDown(page, 'quietLine');
  line.isDead = true;
  await page.clock.runFor(8000);
  await expect(page.getByText('Kein Netz, ich versuche es weiter …')).toBeVisible();
});

test('a reaction on a dead connection is lost instead of arriving late', async ({ page }) => {
  const line = await unsteadyLine(page);
  await sitDown(page, 'reacting');
  line.isDead = true;
  await button(page, 'Reagieren').click();
  await button(page, 'Haha!').click();
  await page.clock.runFor(8000);
  await expect(page.getByText('Kein Netz, ich versuche es weiter …')).toBeVisible();
  await expect(button(page, 'Reagieren')).toBeDisabled();

  line.isDead = false;
  await page.clock.runFor(4000);
  await expect(page.getByText(/Netz/)).toBeHidden();
  await expect(button(page, 'Reagieren').getByRole('img')).toHaveCount(0);
  await react(page, 'Stark!');
  await page.clock.runFor(3000);
  await expect(button(page, 'Reagieren').getByRole('img')).toHaveCount(0);
});

for (const [width, height] of [
  [320, 568],
  [375, 667],
  [667, 375],
  [1024, 768],
] as const) {
  test(`reactions hide nothing and move nothing among six players (${width}×${height})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    // The number of cards grows for a moment when it appears.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    let receive: (message: ServerMessage) => void = () => {};
    await page.routeWebSocket(/live$/, (browser) => {
      browser.connectToServer();
      receive = (message) => browser.send(JSON.stringify(message));
    });
    await sitDown(page, 'crowded');

    const boxes = (locator: Locator) =>
      locator.evaluateAll((elements) =>
        elements.map((element) => {
          const { left, top, right, bottom } = element.getBoundingClientRect();
          return { left, top, right, bottom };
        }),
      );
    const seats = page.locator('header').getByRole('listitem');
    const numbers = seats.getByLabel(/ Karten$/);
    const names = seats.getByText(/^(Erna|Ben|Otto|Cleo|Hilde)$/);
    const facts = numbers.or(names).or(page.locator('[data-place=stock], [data-place=discard]'));
    await expect(facts).toHaveCount(12);
    const before = await boxes(facts);

    for (const seat of [1, 2, 3, 4, 5]) receive({ type: 'reaction', seat, reaction: 'slam' });
    const reactions = seats.getByLabel('Zack!');
    await expect(reactions).toHaveCount(5);
    expect(await boxes(facts)).toEqual(before);

    for (const reaction of await boxes(reactions)) {
      expect(reaction.top).toBeGreaterThanOrEqual(0);
      expect(reaction.left).toBeGreaterThanOrEqual(0);
      const hidden = before.filter(
        (fact) =>
          fact.left < reaction.right &&
          fact.right > reaction.left &&
          fact.top < reaction.bottom &&
          fact.bottom > reaction.top,
      );
      expect(hidden).toEqual([]);
    }
  });
}

test('a large attack stays off the piles when the hand is large, too', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await sitDown(page, 'largeAttack');
  const cards = page.getByRole('main').getByLabel(/ 8 von Ben/);
  await expect(cards).toHaveCount(4);
  const stock = await page.locator('[data-place=stock]').boundingBox();
  if (!stock) throw new Error('The stock is missing.');
  for (const card of await cards.all()) {
    expect((await card.boundingBox())?.y).toBeGreaterThanOrEqual(stock.y + stock.height);
  }
});

test('the open choice of reactions is never in the way of the cards', async ({ page }) => {
  await sitDown(page, 'choosing');
  await button(page, 'Reagieren').click();
  const choice = page.getByRole('group', { name: 'Reaktionen' });
  await expect(choice.getByRole('button')).toHaveCount(8);
  await page.keyboard.press('Escape');
  await expect(choice).toBeHidden();
  await button(page, 'Reagieren').click();
  await expect(choice).toBeVisible();
  await select(page, 'Pik 9');
  await expect(choice).toBeHidden();
  await button(page, 'Angreifen').click();
  await expect(page.getByLabel(/^Pik 9 von Nicolas/)).toBeVisible();
});

for (const [name, width, height] of [
  ['narrow', 320, 568],
  ['sideways', 667, 375],
] as const) {
  test(`the choice of reactions stays on the screen and off the attack (${width}×${height})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await sitDown(page, name);
    const attack = await page.getByRole('button', { name: /^Kreuz 8 von Ben/ }).boundingBox();
    await button(page, 'Reagieren').click();
    const choice = await page.getByRole('group', { name: 'Reaktionen' }).boundingBox();
    if (!attack || !choice) throw new Error('The attack or the choice is missing.');
    const top = await page.locator('header').boundingBox();
    const stock = await page.getByRole('img', { name: /^Noch 12 Karten/ }).boundingBox();
    if (!top || !stock) throw new Error('The stock is missing.');
    expect(stock.y).toBeGreaterThanOrEqual(top.y + top.height);
    expect(choice.x).toBeGreaterThanOrEqual(0);
    expect(choice.x + choice.width).toBeLessThanOrEqual(width);
    expect(choice.y).toBeGreaterThanOrEqual(attack.y + attack.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}

test('leaving over a dead connection still gives the seat back', async ({ page }) => {
  const line = await unsteadyLine(page);
  const code = await sitDown(page, 'leaving');
  line.isDead = true;
  await page.getByRole('button', { name: 'Spielstand und Regeln' }).click();
  await page.getByRole('button', { name: 'Tisch verlassen' }).click();
  await page
    .getByRole('dialog', { name: 'Tisch verlassen' })
    .getByRole('button', { name: 'Tisch verlassen' })
    .click();
  await expect(page.getByRole('button', { name: 'Tisch eröffnen' })).toBeVisible();

  line.isDead = false;
  await page.clock.runFor(8000);
  const token = () => page.evaluate((key) => localStorage.getItem(`durak:table:${key}`), code);
  await expect.poll(token).toBeNull();
  await page.goto(`/${code}`);
  // Only bots were left, so the server closed the table.
  await expect(page.getByText(`Tisch ${code} gibt es nicht mehr.`)).toBeVisible();
});

test('an invitation waits for a connection instead of saying that the table is gone', async ({
  page,
}) => {
  const invitation = '**/api/rooms/*';
  await page.route(invitation, (route) => route.abort());
  await page.goto(`/${BROWSERS.chromium}${TABLES.attack}`);
  await expect(page.getByText('Kein Netz, ich versuche es weiter …')).toBeVisible();
  await page.unroute(invitation);
  await expect(page.getByRole('button', { name: 'Mitspielen' })).toBeVisible();
});

test('a wrong card is only played on purpose, and may be noticed', async ({ page }) => {
  await sitDown(page, 'wrongCard');
  await select(page, 'Karo 7');
  await expect(hint(page)).toHaveText('Das ist gegen die Regeln. Vielleicht merkt es keiner.');
  await button(page, 'Trotzdem schlagen').click();
  await expect(
    page.getByLabel('Karo 7 auf Kreuz 8').or(page.getByRole('alert')).first(),
  ).toBeVisible();
});

test('pointing at a wrong card exposes whoever played it', async ({ page }) => {
  await sitDown(page, 'suspicion');
  await page.getByRole('button', { name: 'Karo 7 auf Kreuz 8' }).click();
  await expect(hint(page)).toContainText('Hat Erna geschummelt?');
  await button(page, 'Erwischt!').click();
  await expect(page.getByRole('alert')).toHaveText('Du hast Erna beim Schummeln erwischt!');
  await expect(page.getByLabel('muss ehrlich spielen')).toBeVisible();
});

test('a card disappears under the table, once per attack', async ({ page }) => {
  await sitDown(page, 'tricks');
  await select(page, 'Herz 6');
  await button(page, 'Schummeln').click();
  const tricks = page.getByRole('dialog', { name: 'Schummeln' });
  await tricks.getByRole('button', { name: /^Gegen den Trumpf/ }).click();
  await expect(hand(page).and(page.getByLabel('Herz Ass'))).toBeVisible();
  await expect(page.getByRole('img', { name: 'Noch 12 Karten, Trumpf ist Herz 6' })).toBeVisible();

  await button(page, 'Schummeln').click();
  await expect(tricks).toContainText('Nur ein Trick pro Angriff.');
});

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`the others see who looks at whose cards, once (motion: ${reducedMotion})`, async ({
    page,
    openFriend,
  }) => {
    const code = await sitDown(page, reducedMotion === 'reduce' ? 'peekingStill' : 'peeking');
    const friend = await openFriend();
    await friend.emulateMedia({ reducedMotion });
    await friend.goto(`/${code}`);
    await friend.getByLabel('Dein Name').fill('Mara');
    await friend.getByRole('button', { name: 'Mitspielen' }).click();
    await expect(dock(friend)).toBeVisible();

    await button(page, 'Schummeln').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Mara' }).click();
    const glimpse = friend.getByRole('img', { name: 'Nicolas schaut dir in die Karten' });
    await expect(glimpse).toBeVisible();
    await expect(glimpse).toHaveCount(0);

    await friend.getByRole('button', { name: 'Nicolas beschuldigen' }).click();
    await button(friend, 'Erwischt!').click();
    await expect(friend.getByRole('alert')).toHaveText('Du hast Nicolas beim Schummeln erwischt!');
  });
}

for (const { table, name, seen } of [
  {
    table: 'hiding',
    name: 'Unauffällig verschwinden lassen',
    seen: 'lässt eine Karte verschwinden',
  },
  { table: 'slipping', name: 'Mara', seen: 'schiebt dir eine Karte unter' },
] as const) {
  test(`the others see that somebody ${table === 'hiding' ? 'hides' : 'slips'} a card`, async ({
    page,
    openFriend,
  }) => {
    const code = await sitDown(page, table);
    const friend = await openFriend();
    await friend.goto(`/${code}`);
    await friend.getByLabel('Dein Name').fill('Mara');
    await friend.getByRole('button', { name: 'Mitspielen' }).click();
    await expect(dock(friend)).toBeVisible();

    await select(page, 'Pik 10');
    await button(page, 'Schummeln').click();
    const tricks = page.getByRole('dialog', { name: 'Schummeln' });
    await tricks.getByRole('button', { name }).first().click();
    await expect(friend.getByRole('img', { name: `Nicolas ${seen}` })).toBeVisible();
  });
}

test('what nobody noticed comes out when the round is over', async ({ page }) => {
  await sitDown(page, 'confessions');
  await select(page, 'Kreuz 8');
  await button(page, 'Angreifen').click();
  const result = page.getByRole('dialog', { name: 'Ergebnis der Runde' });
  const confessions = result.getByText('Das hat keiner gemerkt:').locator('..');
  await expect(confessions.getByRole('listitem')).toHaveText([
    /^Erna hat .*9.* falsch gelegt\.$/,
    /^Du hast .*10.* verschwinden lassen\.$/,
    /^Erna hat dir .*K.* untergeschoben\.$/,
    /^Du hast .*6.* gegen .*A.* getauscht\.$/,
    'Du hast Erna in die Karten geschaut.',
  ]);
});

test('the last one with cards is the fool, and wears the cap in the next round', async ({
  page,
}) => {
  await sitDown(page, 'lastCard');
  await select(page, 'Kreuz 8');
  await button(page, 'Angreifen').click();
  const result = page.getByRole('dialog', { name: 'Ergebnis der Runde' });
  await expect(result).toContainText('Erna ist der Durak!');
  await expect(result.getByLabel('1 mal Durak')).toBeVisible();
  await expect(result.getByRole('button', { name: 'Noch eine Runde' })).toBeFocused();
  // Escape closes only the choice, however often. Browsers let a page keep a dialog open just once.
  const choice = result.getByRole('group', { name: 'Reaktionen' });
  for (let time = 0; time < 4; time++) {
    await result.getByRole('button', { name: 'Reagieren' }).click();
    await expect(choice).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(choice).toBeHidden();
    await expect(result).toBeVisible();
  }
  await result.getByRole('button', { name: 'Noch eine Runde' }).click();
  await expect(result).toBeHidden();
  await expect(page.getByLabel('Durak der letzten Runde')).toBeVisible();
  await expect(hand(page)).not.toHaveCount(0);
});
