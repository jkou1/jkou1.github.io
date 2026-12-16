import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/now-playing', route => route.fulfill({ json: { status: 'playing', title: 'Test song', artist: 'Test artist', durationMs: 240000, progressMs: 64000, fetchedAt: Date.now(), url: 'https://open.spotify.com/track/test' } }));
  // Simulate Pinterest's delayed bootstrap and replacement of the embed anchor.
  await page.route('https://assets.pinterest.com/js/pinit.js', route => route.fulfill({ contentType: 'application/javascript', body: `
    setTimeout(() => {
      window.PinUtils = { build(host) {
        const anchor = host.querySelector('[data-pin-do="embedBoard"]');
        if (!anchor) return;
        const preview = document.createElement('div');
        preview.dataset.testid = 'pinterest-preview';
        preview.dataset.boardUrl = anchor.href;
        preview.textContent = 'Pinterest board preview';
        preview.style.height = '600px';
        anchor.replaceWith(preview);
      } };
    }, 100);
  ` }));
});

test('the board opens inside the scene and restores the centered orb', async ({ page }) => {
  let scripts = 0;
  page.on('request', request => { if (request.url().includes('/pinit.js')) scripts++; });
  await page.goto('/');
  const globe = await page.locator('.orb-globe canvas').elementHandle();
  await expect(page.getByRole('button', { name: 'Open Spotify' })).toBeVisible();
  expect(scripts).toBe(0);
  await page.keyboard.press('d');
  await expect(page.getByRole('button', { name: 'Open The board' })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/board\/$/);
  await expect(page.getByTestId('pinterest-preview')).toHaveAttribute('data-board-url', 'https://www.pinterest.com/DJDAIMY0/retro-futuristic-fashion/');
  await expect(page.locator('.window-body > .pinterest-board')).toBeVisible();
  await expect(page.locator('.window-body')).toHaveText('Pinterest board preview');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Open The board' })).toBeVisible();
  await page.goForward();
  await expect(page.getByTestId('pinterest-preview')).toBeVisible();
  expect(await globe!.evaluate(node => node.isConnected)).toBe(true);
  expect(scripts).toBe(1);
  await page.reload();
  await expect(page.getByTestId('pinterest-preview')).toBeVisible();
});

test('wheel wraps and Spotify transforms the globe in place', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.mouse.wheel(0, -120);
  await expect(page.getByRole('button', { name: 'Open Résumé' })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: 'Open Spotify' }).click();
  await expect(page.locator('.record-face')).toBeVisible();
  await expect(page.locator('.orbit-window, .equalizer')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Open Spotify' })).toBeVisible();
});

test('Escape unwinds a video one level at a time', async ({ page }) => {
  await page.goto('/');
  const globe = await page.locator('.orb-globe canvas').elementHandle();
  await page.getByRole('button', { name: 'Select Obsessions' }).click();
  await page.getByRole('button', { name: 'Open Obsessions' }).click();
  expect(await globe!.evaluate(canvas => canvas.isConnected)).toBe(true);
  await expect(page.getByText('All obsessions', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Open New Order/ })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('.video-window > .window-body > iframe:only-child')).toHaveCount(1);
  await expect(page.locator('.video-window')).toHaveText('');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /Open New Order/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Open Obsessions' })).toBeVisible();
});

test('Pinterest script failure keeps the direct board link usable', async ({ page }) => {
  await page.route('https://assets.pinterest.com/js/pinit.js', route => route.abort());
  await page.goto('/board/');
  await expect(page.getByRole('status')).toContainText('The Pinterest preview is unavailable.');
  await expect(page.getByRole('link', { name: 'Open board on Pinterest' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open board on Pinterest' })).toHaveAttribute('href', 'https://www.pinterest.com/DJDAIMY0/retro-futuristic-fashion/');
  await page.getByRole('button', { name: 'Esc Back' }).click();
  await expect(page.getByRole('button', { name: 'Open The board' })).toBeVisible();
});

test('WASD respects typing, modifiers, and reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.evaluate(() => { const input = document.createElement('input'); input.id = 'test-input'; document.body.append(input); input.focus(); });
  await page.keyboard.type('wasd');
  await expect(page.locator('#test-input')).toHaveValue('wasd');
  await expect(page).toHaveURL('http://127.0.0.1:5173/');
  await page.getByRole('group').focus();
  await page.keyboard.press('Shift+D');
  await expect(page).toHaveURL('http://127.0.0.1:5173/');
  await page.keyboard.press('s');
  await expect(page.getByRole('button', { name: 'Open The board' })).toBeVisible();
  await page.keyboard.press('w');
  await expect(page.getByRole('button', { name: 'Open Spotify' })).toBeVisible();
});

test('responsive layout and player progress', async ({ page }) => {
  await page.goto('/#spotify');
  await expect(page.getByRole('heading', { name: 'Test song' })).toBeVisible();
  const before = await page.locator('.time-labels').textContent();
  await expect.poll(() => page.locator('.time-labels').textContent()).not.toBe(before);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto('/board/');
  await expect(page.getByTestId('pinterest-preview')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('Spotify failures and idle states are honest', async ({ page }) => {
  await page.route('**/api/now-playing', route => route.fulfill({ status: 503, json: { error: 'Unavailable' } }));
  await page.goto('/#spotify');
  await expect(page.getByText('Listening status is unavailable.')).toBeVisible();
  await expect(page.locator('.equalizer')).toHaveCount(0);
  await page.route('**/api/now-playing', route => route.fulfill({ json: { status: 'idle', fetchedAt: Date.now() } }));
  await page.reload();
  await expect(page.getByText('Nothing playing right now.')).toBeVisible();
});

test('Spotify retains the last song through pause, idle, reload, and failures', async ({ page }) => {
  await page.clock.install();
  let result: object = { status: 'playing', title: 'Saved song', artist: 'Saved artist', durationMs: 240000, progressMs: 64000, fetchedAt: Date.now(), url: 'https://open.spotify.com/track/saved' };
  let failed = false;
  await page.route('**/api/now-playing', route => route.fulfill({ status: failed ? 503 : 200, json: result }));
  await page.goto('/#spotify');
  const player = page.getByRole('complementary', { name: 'Spotify listening status' });
  await expect(player.getByRole('heading', { name: 'Saved song' })).toBeVisible();
  await expect(player.locator('.player-status')).toContainText('NOW PLAYING');
  result = { ...result, status: 'paused', progressMs: 80000 };
  await page.clock.fastForward(21000);
  await expect(player.locator('.player-status')).toContainText('ON PAUSE');
  await expect(player.locator('.time-labels')).toHaveText('1:204:00');
  result = { status: 'idle', fetchedAt: Date.now() };
  await page.clock.fastForward(21000);
  await expect(player.locator('.player-status')).toContainText('LAST SEEN');
  await expect(player.getByRole('heading', { name: 'Saved song' })).toBeVisible();
  await expect(player.locator('.equalizer')).toHaveCount(0);
  await page.clock.fastForward(21000);
  await expect(player.locator('.time-labels')).toHaveText('1:204:00');
  await page.reload();
  await expect(player.getByRole('heading', { name: 'Saved song' })).toBeVisible();
  await expect(player.locator('.player-status')).toContainText('LAST SEEN');
  failed = true;
  await page.reload();
  await expect(player.getByRole('heading', { name: 'Saved song' })).toBeVisible();
  await expect(player.getByRole('link', { name: 'Open in Spotify' })).toHaveAttribute('href', 'https://open.spotify.com/track/saved');
  failed = false;
  result = { status: 'playing', title: 'New song', artist: 'New artist', durationMs: 180000, progressMs: 1000, fetchedAt: await page.evaluate(() => Date.now()) };
  await page.clock.fastForward(21000);
  await expect(player.getByRole('heading', { name: 'New song' })).toBeVisible();
  await expect(player.locator('.player-status')).toContainText('NOW PLAYING');
});

test('Spotify restores the last track when returning from the board', async ({ page }) => {
  await page.goto('/#spotify');
  await expect(page.getByRole('heading', { name: 'Test song' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('spotify:last-track:v1:/api/now-playing'))).toContain('Test song');
  await page.route('**/api/now-playing', route => route.fulfill({ status: 503, json: { error: 'Unavailable' } }));
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Select The board' }).click();
  await page.getByRole('button', { name: 'Open The board' }).click();
  await expect(page.getByTestId('pinterest-preview')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Select Spotify' }).click();
  await page.getByRole('button', { name: 'Open Spotify' }).click();
  await expect(page.getByRole('heading', { name: 'Test song' })).toBeVisible();
  await expect(page.locator('.player-status')).toContainText('LAST SEEN');
  await expect(page.locator('.equalizer')).toHaveCount(0);
});

test('Spotify still retains a track in memory when browser storage is blocked', async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('Storage blocked'); } });
  });
  await page.goto('/#spotify');
  await expect(page.getByRole('heading', { name: 'Test song' })).toBeVisible();
  await page.route('**/api/now-playing', route => route.fulfill({ json: { status: 'idle', fetchedAt: Date.now() } }));
  await page.clock.fastForward(21000);
  await expect(page.locator('.player-status')).toContainText('LAST SEEN');
  await expect(page.getByRole('heading', { name: 'Test song' })).toBeVisible();
  await expect(page.locator('.equalizer')).toHaveCount(0);
});

test('local API returns JSON and rejects writes', async ({ request }) => {
  const response = await request.get('/api/now-playing');
  expect(response.headers()['content-type']).toContain('application/json');
  const body = await response.text();
  expect(body).not.toContain('SPOTIFY_CLIENT_SECRET');
  expect(body).not.toContain('access_token');
  expect((await request.post('/api/now-playing')).status()).toBe(405);
});

test('résumé fills the screen and Escape restores the orb', async ({ page }) => {
  await page.goto('/#resume');
  await expect(page.getByRole('heading', { name: 'Johan Kou' })).toBeVisible();
  await expect(page.locator('.orb-globe, .orbit-window')).toHaveCount(0);
  await expect(page.locator('.resume li')).toHaveCount(8);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Open Résumé' })).toBeVisible();
});
