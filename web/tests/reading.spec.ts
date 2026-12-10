import { test, expect, type Page } from '@playwright/test';
import { LIBRARY_BOOKS } from '../../shared/library';
import { bookSummary, defaultProfile, defaultState, shelfEntry } from '../../shared/reading';

const book = LIBRARY_BOOKS[0];
const blocks = book.chapters.flatMap(chapter => chapter.blocks);
const early = blocks[0].id;
const late = blocks[blocks.length - 1].id;

function position(block: string, progress: number) {
  return { ...defaultState, lastBlockByBook: { [book.id]: block }, progressByBook: { [book.id]: progress } };
}

// Serve the reader offline first, then release the user API response on demand.
async function cachedReader(page: Page, initial: ReturnType<typeof position>) {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.addInitScript(({ book, initial }) => {
    localStorage.setItem('ken.book.v2.' + book.id, JSON.stringify(book));
    localStorage.setItem('ken.reader.v2', JSON.stringify({ ...initial, masteredKeys: [] }));
  }, { book, initial });
  await page.route('**/api/user', async route => {
    await gate;
    await route.fulfill({ json: { profile: defaultProfile, state: position(late, 90) } });
  });
  await page.route('**/api/books/*', route => route.fulfill({ json: book }));
  await page.route('**/api/user/progress', route => route.fulfill({ json: {} }));
  await page.route('**/api/jobs', route => route.fulfill({ json: [] }));
  return release;
}

test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', route => route.abort());
});

test('a late server snapshot updates both the restored paragraph and the progress bar', async ({ page }) => {
  const release = await cachedReader(page, position(early, 10));
  try {
    await page.goto('/?book=' + book.id);
    await expect(page.locator('#' + early)).toBeInViewport();
    await expect(page.locator('.progress-fill')).toHaveAttribute('style', /width: 10%/);
    release();
    await expect(page.locator('#' + late)).toBeInViewport();
    await expect(page.locator('.progress-fill')).toHaveAttribute('style', /width: 90%/);
  } finally { release(); }
});

test('scrolling within 100 ms of restore is saved on immediate exit', async ({ page }) => {
  const release = await cachedReader(page, position(late, 90));
  await page.route('**/api/library', route => route.fulfill({ json: [] }));
  // Schedule the gesture from the restore itself so driver latency cannot mask the 350 ms regression.
  await page.addInitScript(() => {
    const scrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function(options) {
      scrollIntoView.call(this, options);
      if (!this.classList.contains('reading-block')) return;
      setTimeout(() => {
        window.dispatchEvent(new WheelEvent('wheel', { deltaY: -1000 }));
        window.addEventListener('scroll', () => {
          setTimeout(() => document.querySelector<HTMLButtonElement>('[title="返回我的书房"]')?.click(), 0);
        }, { once: true });
        window.scrollTo({ top: 0, behavior: 'instant' });
      }, 70);
    };
  });
  try {
    await page.goto('/?book=' + book.id);
    await expect(page.locator('.library-shell')).toBeVisible();
    const saved = await page.evaluate(id => {
      const state = JSON.parse(localStorage.getItem('ken.reader.v2')!);
      return { block: state.lastBlockByBook[id], pct: state.progressByBook[id] };
    }, book.id);
    expect(saved.block).toBe(early);
    expect(saved.pct).toBeLessThan(90);
  } finally { release(); }
});

test('legacy books near the localStorage quota migrate once and remain readable offline', async ({ page }) => {
  const books = LIBRARY_BOOKS.map(item => ({ ...item, briefing: ['x'.repeat(1_000_000)] }));
  await page.route(url => url.pathname.startsWith('/api/'), route => route.abort());
  await page.addInitScript(books => {
    if (!localStorage.getItem('ken.shelf.v2')) localStorage.setItem('ken.library.v1', JSON.stringify(books));
  }, books);
  await page.goto('/');
  await expect(page.locator('.book-row')).toHaveCount(books.length);
  expect(await page.evaluate(() => localStorage.getItem('ken.library.v1'))).toBeNull();
  for (const item of books) {
    await page.goto('/?book=' + item.id);
    await expect(page.locator('.reading-block').first()).toBeVisible();
    expect(await page.evaluate(id => JSON.parse(localStorage.getItem('ken.book.v2.' + id)!).title, item.id)).toBe(item.title);
  }
});

test('the vault shows available saved quotes and names the unavailable book', async ({ page }) => {
  const missing = LIBRARY_BOOKS[1];
  const quote = book.quotes[0];
  const summaries = [book, missing].map(item => bookSummary(shelfEntry(item), new Set()));
  await page.route('**/api/library', route => route.fulfill({ json: summaries }));
  await page.route('**/api/library/vault?includeUnavailable=true', route => route.fulfill({
    json: { books: [{ id: book.id, title: book.title, annotations: {}, quotes: [quote] }], unavailableIds: [missing.id] }
  }));
  await page.route('**/api/user', route => route.fulfill({
    json: { profile: defaultProfile, state: { ...defaultState, starredItems: [book.id + '::q::' + quote.id] } }
  }));
  await page.route('**/api/jobs', route => route.fulfill({ json: [] }));
  await page.goto('/');
  await expect(page.locator('.book-row')).toHaveCount(2);
  await page.getByRole('button', { name: /词库与金句/ }).click();
  await expect(page.getByRole('status')).toContainText(missing.title);
  await expect(page.locator('.idx-item')).toContainText(quote.text);
});
