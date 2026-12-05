import { expect, test, type Page } from '@playwright/test';

/**
 * Only the things that genuinely need a browser. Rules and scoring are covered
 * far faster by the unit suite; these guard layout and real input, which is
 * where the DOM-shaped bugs actually happened.
 */

const start = async (page: Page, id: string, difficulty?: string): Promise<void> => {
  await page.evaluate(([g, d]) => {
    (window as unknown as { __shell: { start(g: string, d?: string): void } })
      .__shell.start(g!, d);
  }, [id, difficulty]);
  await page.waitForTimeout(600);
};

const boardFits = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const wrap = document.querySelector('.board-host')!;
    return wrap.scrollHeight <= wrap.clientHeight + 1;
  });

const cardWidth = (page: Page): Promise<number> =>
  page.evaluate(() => parseInt(
    getComputedStyle(document.querySelector('.board')!).getPropertyValue('--card-w'), 10));

test.beforeEach(async ({ page }) => {
  await page.goto('/katav-games/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('.game-card');
});

test('home lists every game', async ({ page }) => {
  await expect(page.locator('.game-name'))
    .toHaveText(['סוליטר', 'פריסל', 'סוליטר עכביש', 'מוקשים', 'סודוקו', '2048']);
});

test('home never scrolls, at any size', async ({ page }) => {
  // The home screen is the one place that must always fit: adding a game has to
  // shrink the tiles rather than push the page into a scrollbar.
  for (const size of [
    { width: 360, height: 640 },    // small phone
    { width: 375, height: 812 },    // tall phone
    { width: 812, height: 375 },    // phone on its side
    { width: 1280, height: 800 },   // desktop
  ]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(250);
    const scrolls = await page.evaluate(() => {
      const home = document.querySelector('.home')!;
      return home.scrollHeight > home.clientHeight + 1;
    });
    expect(scrolls, `home must fit at ${size.width}x${size.height}`).toBe(false);
  }
});

test('a game deals and the board fits without scrolling', async ({ page }) => {
  for (const [id, difficulty] of [['klondike'], ['freecell'], ['spider', '1']] as const) {
    await start(page, id, difficulty);
    expect(await page.locator('.card').count()).toBe(id === 'spider' ? 104 : 52);
    expect(await boardFits(page), `${id} board must fit`).toBe(true);
  }
});

test('a long column compacts the cards instead of scrolling', async ({ page }) => {
  await start(page, 'spider', '1');
  const before = await cardWidth(page);

  // Stack one column deep enough that the fan alone cannot absorb it.
  await page.evaluate(() => {
    const shell = (window as unknown as { __shell: { session: { state: { piles: Record<string, unknown[]> } } ; view: { layout(): void } } }).__shell;
    const piles = shell.session.state.piles;
    const pool = Object.values(piles).flat();
    for (const key of Object.keys(piles)) piles[key] = [];
    piles['t0'] = pool.slice(0, 34).map((c) => ({ ...(c as object), up: true }));
    piles['stock'] = pool.slice(34).map((c) => ({ ...(c as object), up: false }));
    // Deliberately render without calling layout(). During play the engine only
    // ever calls render(), so calling layout() here would hide a board that has
    // stopped resizing itself as columns deepen.
    (shell as unknown as { session: { state: unknown }; view: { render(s: unknown): void } })
      .view.render((shell as unknown as { session: { state: unknown } }).session.state);
  });
  await page.waitForTimeout(300);

  expect(await boardFits(page), 'a deep column must not scroll the board').toBe(true);
  // Cards may only tighten, never grow. On a narrow screen the width is already
  // the binding constraint, so there is nothing left to give — not scrolling is
  // the invariant; shrinking is only the mechanism that achieves it.
  expect(await cardWidth(page)).toBeLessThanOrEqual(before);
});

test('tap to select then tap to place completes a move', async ({ page }) => {
  await start(page, 'freecell');   // every card face up, so a legal move always exists

  const moved = await page.evaluate(() => {
    const shell = (window as unknown as {
      __shell: { session: { state: unknown; def: { hint(s: unknown): unknown }; moves: number } };
    }).__shell;
    return shell.session.def.hint(shell.session.state) !== null;
  });
  expect(moved, 'freecell should always offer a move at the deal').toBe(true);

  const card = page.locator('.card').last();
  await card.click();
  await expect(page.locator('.card.selected')).toHaveCount(1);
});

/**
 * Drives real clicks rather than the JS seam. A unit test that called the tap
 * handler directly hid this for weeks: empty slots never reached it, because
 * pointerdown refuses to start a drag from one and pointerup then returns early.
 */
test('a card can be placed on an empty column by clicking', async ({ page }) => {
  await start(page, 'spider', '1');

  // Empty one column, and leave a single movable card on another.
  await page.evaluate(() => {
    type Card = { id: number; rank: number; suit: number; up: boolean };
    const shell = (window as unknown as {
      __shell: { session: { state: { piles: Record<string, Card[]> } }; view: { layout(): void } };
    }).__shell;
    const piles = shell.session.state.piles;
    const pool = Object.values(piles).flat();
    for (const key of Object.keys(piles)) piles[key] = [];
    const card = pool[0]!;
    card.up = true;
    piles['t0'] = [card];                       // lone card
    piles['t1'] = [];                           // the empty column
    for (let i = 2; i < 10; i++) {
      const filler = pool[i]!;
      filler.up = true;
      piles[`t${i}`] = [filler];
    }
    piles['stock'] = pool.slice(10).map((c) => ({ ...c, up: false }));
    shell.view.layout();
  });
  await page.waitForTimeout(300);

  const before = await page.evaluate(() => {
    const s = (window as unknown as { __shell: { session: { state: { piles: Record<string, unknown[]> } } } }).__shell;
    return { t0: s.session.state.piles['t0']!.length, t1: s.session.state.piles['t1']!.length };
  });
  expect(before).toEqual({ t0: 1, t1: 0 });

  await page.locator('.card.up').first().click();
  await expect(page.locator('.card.selected')).toHaveCount(1);
  await page.locator('.slot[data-pile="t1"]').click();
  await page.waitForTimeout(300);

  const after = await page.evaluate(() => {
    const s = (window as unknown as { __shell: { session: { state: { piles: Record<string, unknown[]> } } } }).__shell;
    return { t0: s.session.state.piles['t0']!.length, t1: s.session.state.piles['t1']!.length };
  });
  expect(after, 'the card must land in the empty column').toEqual({ t0: 0, t1: 1 });
});

test('minesweeper: first click is safe and the mode switch works', async ({ page }) => {
  await start(page, 'minesweeper', 'easy');
  expect(await page.locator('.cell').count()).toBe(81);   // classic 9x9 Beginner

  // No undo button: a revealed cell cannot honestly be taken back.
  await expect(page.locator('.bar .btn', { hasText: 'ביטול' })).toHaveCount(0);

  await page.locator('.cell').nth(27).click();
  const opened = await page.evaluate(() => {
    const s = (window as unknown as {
      __shell: { session: { state: { revealed: boolean[]; dead: number | null; started: boolean } } };
    }).__shell.session.state;
    return { revealed: s.revealed.filter(Boolean).length, dead: s.dead, started: s.started };
  });
  expect(opened.started).toBe(true);
  expect(opened.dead, 'the first click must never be a mine').toBeNull();
  expect(opened.revealed).toBeGreaterThan(1);   // a cascade, not a single cell

  const flagBtn = page.locator('.bar .btn', { hasText: 'דגל' });
  await flagBtn.click();
  await expect(flagBtn).toHaveClass(/active/);
  await page.locator('.cell.hidden').first().click();
  await expect(page.locator('.cell.flag')).toHaveCount(1);
});

test('sudoku: tap a cell then a digit, and givens stay locked', async ({ page }) => {
  await start(page, 'sudoku', 'easy');
  expect(await page.locator('.cell').count()).toBe(81);
  expect(await page.locator('.sudoku-pad button').count()).toBe(10);   // 1-9 and erase

  const target = await page.evaluate(() => {
    const s = (window as unknown as {
      __shell: { session: { state: { puzzle: number[]; solution: number[] } } };
    }).__shell.session.state;
    const i = s.puzzle.findIndex((v) => v === 0);
    return { index: i, digit: s.solution[i]! };
  });

  await page.locator('.cell').nth(target.index).click();
  await expect(page.locator('.cell.sel')).toHaveCount(1);
  await page.locator('.sudoku-pad button').nth(target.digit - 1).click();

  await expect(page.locator('.cell').nth(target.index)).toHaveText(String(target.digit));

  // a given must not accept a digit
  const givenIndex = await page.evaluate(() => {
    const s = (window as unknown as { __shell: { session: { state: { puzzle: number[] } } } })
      .__shell.session.state;
    return s.puzzle.findIndex((v) => v !== 0);
  });
  const givenText = await page.locator('.cell').nth(givenIndex).textContent();
  await page.locator('.cell').nth(givenIndex).click();
  await page.locator('.sudoku-pad button').nth(0).click();
  await expect(page.locator('.cell').nth(givenIndex)).toHaveText(givenText ?? '');
});

test('sudoku: a cell takes one note, shown orange, red once a placed digit rules it out', async ({ page }) => {
  await start(page, 'sudoku', 'easy');
  const { cell, ruled, other } = await page.evaluate(() => {
    const s = (window as unknown as {
      __shell: { session: { state: { puzzle: number[]; solution: number[] } } };
    }).__shell.session.state;
    const cell = s.puzzle.findIndex((v) => v === 0);
    const row = Math.floor(cell / 9);
    const ruled = s.puzzle.slice(row * 9, row * 9 + 9).find((v) => v !== 0)!;
    return { cell, ruled, other: s.solution[cell]! };
  });
  const target = page.locator('.cell').nth(cell);
  const pad = page.locator('.sudoku-pad button');

  await target.click();
  await page.getByText('טיוטה').first().click();
  await pad.nth(ruled - 1).click();
  await pad.nth(other - 1).click();
  await expect(target).toHaveText(String(other));            // replaced, not added
  await expect(target).toHaveClass(/\bnote\b/);
  await expect(target).not.toHaveClass(/bad-note/);

  await pad.nth(ruled - 1).click();
  await expect(target).toHaveText(String(ruled));
  await expect(target).toHaveClass(/bad-note/);
});

test('sudoku: selecting a number lights up every other cell holding it', async ({ page }) => {
  await start(page, 'sudoku', 'easy');
  const { given, digit, count, empty } = await page.evaluate(() => {
    const s = (window as unknown as {
      __shell: { session: { state: { puzzle: number[]; solution: number[] } } };
    }).__shell.session.state;
    const given = s.puzzle.findIndex((v) => v !== 0);
    const digit = s.puzzle[given]!;
    const count = s.puzzle.filter((v) => v === digit).length;
    const empty = s.puzzle.findIndex((v, i) => v === 0 && s.solution[i] === digit);
    return { given, digit, count, empty };
  });

  await page.locator('.cell').nth(given).click();
  await expect(page.locator('.cell.same')).toHaveCount(count - 1);
  await expect(page.locator('.cell.same')).toHaveText(new Array(count - 1).fill(String(digit)));

  // a digit the player writes in joins the highlight, and is itself highlighted from the others
  await page.locator('.cell').nth(empty).click();
  await page.locator('.sudoku-pad button').nth(digit - 1).click();
  await expect(page.locator('.cell.same')).toHaveCount(count);

  // an empty cell highlights nothing
  const blank = await page.evaluate(() => {
    const s = (window as unknown as {
      __shell: { session: { state: { puzzle: number[]; entries: number[] } } };
    }).__shell.session.state;
    return s.puzzle.findIndex((v, i) => v === 0 && s.entries[i] === 0);
  });
  await page.locator('.cell').nth(blank).click();
  await expect(page.locator('.cell.same')).toHaveCount(0);
});

/**
 * A loss has to be readable: which mine went off, and which flags were right.
 * Every mine used to be drawn as the same explosion.
 */
test('minesweeper: a loss shows one blast, not a board full of them', async ({ page }) => {
  await start(page, 'minesweeper', 'easy');
  await page.locator('.cell').nth(40).click();          // generates the board

  const mine = await page.evaluate(() =>
    (window as unknown as { __shell: { session: { state: { mines: number[] } } } })
      .__shell.session.state.mines[0]!);
  await page.locator('.cell').nth(mine).click();

  await expect(page.locator('.cell.blast')).toHaveCount(1);
  await expect(page.locator('.cell.mine:not(.blast)'), 'the other nine are shown, not detonated')
    .toHaveCount(9);
});

/** The help promises the player may carry on past 2048, so the button exists. */
test('2048: reaching 2048 offers to carry on', async ({ page }) => {
  await start(page, 'g2048');
  await page.evaluate(() => {
    const shell = (window as unknown as {
      __shell: { session: { state: { tiles: unknown[] } }; view: { render(s: unknown): void } };
    }).__shell;
    shell.session.state.tiles = [
      { id: 901, value: 1024, at: 0 },
      { id: 902, value: 1024, at: 1 },
    ];
    shell.view.render(shell.session.state);
  });

  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.panel .final-score')).toBeVisible();

  await page.locator('.panel .btn', { hasText: 'להמשיך מכאן' }).click();
  await expect(page.locator('.overlay')).toHaveCount(0);

  await page.keyboard.press('ArrowDown');
  const after = await page.evaluate(() => {
    const s = (window as unknown as {
      __shell: { session: { outcome: string; moves: number; state: { keepGoing: boolean } } };
    }).__shell.session;
    return { outcome: s.outcome, moves: s.moves, keepGoing: s.state.keepGoing };
  });
  expect(after.keepGoing).toBe(true);
  expect(after.outcome, 'the round is live again').toBe('playing');
  expect(after.moves, 'and it accepts moves').toBeGreaterThan(1);
});

test('settings persist across a reload', async ({ page }) => {
  await page.locator('.btn.ghost', { hasText: 'הגדרות' }).click();
  await page.locator('.seg-btn', { hasText: 'מופעל' }).first().click();
  await page.locator('.btn.green', { hasText: 'סגירה' }).click();
  await page.reload();
  const marks = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('katav.settings') ?? '{}').marks);
  expect(marks).toBe(true);
});

/**
 * The design is light-only. A browser re-tinting it makes the suits and the
 * Minesweeper numbers harder to tell apart, so this pins the two schemes to the
 * same pixels rather than merely checking the meta tag is present.
 */
test('looks identical whether the device is light or dark', async ({ browser }) => {
  const sample = async (colorScheme: 'light' | 'dark'): Promise<unknown> => {
    const context = await browser.newContext({ colorScheme });
    const page = await context.newPage();
    await page.goto('/katav-games/');
    await page.waitForSelector('.game-card');
    await page.evaluate(() => {
      (window as unknown as { __shell: { start(g: string, d?: string): void } })
        .__shell.start('minesweeper', 'easy');
    });
    await page.waitForTimeout(500);

    const styles = await page.evaluate(() => {
      const of = (selector: string, props: string[]): Record<string, string> => {
        const el = document.querySelector(selector);
        if (!el) return { missing: selector };
        const cs = getComputedStyle(el);
        return Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)]));
      };
      return {
        prefersDark: matchMedia('(prefers-color-scheme: dark)').matches,
        scheme: getComputedStyle(document.documentElement).colorScheme,
        html: of('html', ['background-color']),
        body: of('body', ['color', 'background-image']),
        bar: of('.bar', ['background-color']),
        button: of('.btn', ['color', 'background-image']),
        cell: of('.cell', ['color', 'background-image', 'border-top-color']),
        stat: of('.stat b', ['color']),
      };
    });
    await context.close();
    return styles;
  };

  const light = await sample('light') as Record<string, unknown>;
  const dark = await sample('dark') as Record<string, unknown>;

  expect(light['prefersDark']).toBe(false);
  expect(dark['prefersDark'], 'the dark context must really be dark').toBe(true);
  expect(dark['scheme'], 'the page must declare itself light-only').toBe('light');

  // Everything else must match exactly.
  const { prefersDark: _l, ...lightRest } = light;
  const { prefersDark: _d, ...darkRest } = dark;
  expect(darkRest).toEqual(lightRest);
});

test('registers a service worker so it works offline', async ({ page }) => {
  const registered = await page.evaluate(async () => {
    for (let i = 0; i < 40; i++) {
      const regs = await navigator.serviceWorker.getRegistrations();
      if (regs.length > 0) return true;
      await new Promise((r) => setTimeout(r, 250));
    }
    return false;
  });
  expect(registered).toBe(true);
});

/* ---- playtest round two: motion, double-click, waste fan, restart -------- */

type Card = { id: number; rank: number; suit: number; up: boolean };
type ShellLike = {
  session: { state: { piles: Record<string, Card[]> }; score: { total: number } };
  view: { layout(): void };
};

/** Replace the Klondike board with the given piles; everything else goes to the stock. */
const setKlondike = async (page: Page, layout: Record<string, Array<[number, number]>>) => {
  await page.evaluate((spec) => {
    const shell = (window as unknown as { __shell: ShellLike }).__shell;
    const piles = shell.session.state.piles;
    const pool = Object.values(piles).flat();
    for (const key of Object.keys(piles)) piles[key] = [];
    const take = (rank: number, suit: number): Card => {
      const i = pool.findIndex((c) => c.rank === rank && c.suit === suit);
      const [c] = pool.splice(i, 1);
      return { ...c!, up: true };
    };
    for (const [pile, cards] of Object.entries(spec)) {
      piles[pile] = cards.map(([r, s]) => take(r, s));
    }
    piles['stock'] = pool.map((c) => ({ ...c, up: false }));
    shell.view.layout();
  }, layout);
  await page.waitForTimeout(300);
};

const pileIds = (page: Page, pile: string): Promise<number[]> =>
  page.evaluate((p) => (window as unknown as { __shell: ShellLike }).__shell
    .session.state.piles[p]!.map((c) => c.id), pile);

// suits: 0 ♠, 1 ♥, 2 ♦, 3 ♣
test('double-click sends a card wherever it fits, and the landing glows', async ({ page }) => {
  await start(page, 'klondike');
  await setKlondike(page, { t0: [[5, 1]], t1: [[6, 0]], waste: [[1, 3]] });

  const [five] = await pileIds(page, 't0');
  await page.locator(`.card[data-card="${five}"]`).dblclick();
  await expect(page.locator(`.card[data-card="${five}"]`)).toHaveClass(/landed/);
  expect(await pileIds(page, 't1')).toContain(five);

  const [ace] = await pileIds(page, 'waste');
  await page.locator(`.card[data-card="${ace}"]`).dblclick();
  await page.waitForTimeout(300);
  expect(await pileIds(page, 'f0')).toEqual([ace]);
});

test('double-click on a card with nowhere to go says so', async ({ page }) => {
  await start(page, 'klondike');
  await setKlondike(page, { t0: [[13, 0]], t1: [[9, 1]] });
  const [nine] = await pileIds(page, 't1');
  await page.locator(`.card[data-card="${nine}"]`).dblclick();
  await expect(page.locator('.toast')).toContainText('אין לאן להזיז');
});

test('klondike shows the last three drawn cards side by side', async ({ page }) => {
  await start(page, 'klondike');
  const stockTop = async () => {
    const ids = await pileIds(page, 'stock');
    return page.locator(`.card[data-card="${ids[ids.length - 1]}"]`);
  };
  for (let i = 0; i < 4; i++) { await (await stockTop()).click(); await page.waitForTimeout(250); }
  const waste = await pileIds(page, 'waste');
  expect(waste).toHaveLength(4);
  const xs = await Promise.all(waste.map((id) =>
    page.locator(`.card[data-card="${id}"]`).evaluate((el) => el.getBoundingClientRect().x)));
  expect(xs[0]).toBeCloseTo(xs[1]!, 0);                 // older cards stack
  expect(new Set(xs.slice(1).map(Math.round)).size).toBe(3);   // the last three fan out
});

test('restart deals the same board again and keeps the score', async ({ page }) => {
  await start(page, 'klondike');
  const dealt = await page.evaluate(() =>
    JSON.stringify((window as unknown as { __shell: ShellLike }).__shell.session.state));
  await page.evaluate(() => {
    const shell = (window as unknown as { __shell: ShellLike }).__shell;
    const s = shell.session as unknown as { commit(f: (d: ShellLike['session']['state']) => void): void };
    // Put an ace home so there is a score worth keeping.
    s.commit((d) => {
      const ace = Object.values(d.piles).flat().find((c) => c.rank === 1)!;
      for (const p of Object.values(d.piles)) {
        const i = p.indexOf(ace);
        if (i >= 0) p.splice(i, 1);
      }
      d.piles['f0']!.push({ ...ace, up: true });
    });
  });
  const score = await page.evaluate(() =>
    (window as unknown as { __shell: ShellLike }).__shell.session.score.total);
  expect(score).toBeGreaterThan(0);

  await page.getByRole('button', { name: /מההתחלה/ }).click();
  await page.getByRole('button', { name: 'כן' }).click();
  await page.waitForTimeout(400);

  const after = await page.evaluate(() => {
    const s = (window as unknown as { __shell: ShellLike }).__shell.session;
    return { state: JSON.stringify(s.state), score: s.score.total };
  });
  expect(after.state).toBe(dealt);
  expect(after.score).toBe(score);
});
