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

test('Space opens Spotify and Delete returns to the same selection', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.orbit-head span')).toHaveText('johan');
  await expect(page.locator('.orbit-title')).toHaveCount(0);
  await page.getByRole('group').blur();
  await page.keyboard.press('Space');
  await expect(page.locator('.record-face')).toBeVisible();
  await expect(page.locator('.orbit-window, .equalizer')).toHaveCount(0);
  await page.keyboard.press('Delete');
  await expect(page.getByRole('button', { name: 'Open Spotify' })).toBeVisible();
});

test('one Back button returns through each submenu level', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const back = page.getByRole('button', { name: /Back$/ });
  await expect(back).toHaveCount(0);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#tracks$/);
  await expect(back).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#video\//);
  await expect(back).toHaveCount(1);
  await back.click();
  await expect(page).toHaveURL(/#tracks$/);
  await back.click();
  await expect(page.getByRole('button', { name: 'Open Obsessions' })).toBeVisible();
  await expect(back).toHaveCount(0);
});

test('the still hand replaces unavailable 3D artwork and yields to Spotify', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/art/hand.ply', route => route.abort());
  await page.goto('/');
  const hand = page.locator('.orb-globe img');
  await expect(hand).toBeVisible();
  await expect.poll(() => hand.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Open Spotify' }).click();
  await expect(hand).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(hand).toBeVisible();
});

test('one uninterrupted scroll can advance multiple menu and submenu options', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Open Spotify' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Pinterest/ })).toHaveCount(0);
  const scroll = () => page.evaluate(() => {
    for (let i = 0; i < 12; i++) window.dispatchEvent(new WheelEvent('wheel', { deltaY: 16 }));
  });
  await scroll();
  await expect(page.getByRole('button', { name: 'Open Obsessions' })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /Open New Order/ })).toBeVisible();
  await scroll();
  await expect(page.getByRole('button', { name: /Open TERIYAKI/ })).toBeVisible();
});

test('Space and both Delete keys navigate nested menus without intercepting editing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await expect(page).toHaveURL(/#tracks$/);
  await page.keyboard.press('Space');
  await expect(page).toHaveURL(/#video\//);
  await page.keyboard.press('Backspace');
  await expect(page).toHaveURL(/#tracks$/);
  await page.evaluate(() => {
    const input = document.createElement('input');
    input.value = 'ab';
    document.body.append(input);
    input.focus();
    input.setSelectionRange(1, 1);
  });
  await page.keyboard.press('Delete');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Space');
  await expect(page.locator('input')).toHaveValue(' ');
  await expect(page).toHaveURL(/#tracks$/);
  await page.getByRole('group').focus();
  await page.keyboard.press('Delete');
  await expect(page.getByRole('button', { name: 'Open Obsessions' })).toBeVisible();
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

for (const [route, count] of [['/', 5], ['/#tracks', 3]] as const) {
  test(`the ${count} buttons keep their slots and turn together at ${route}`, async ({ page }) => {
    await page.goto(route);
    const wheel = page.locator('.orbit-layer:not([inert]) .orbit-wheel');
    const icons = wheel.locator('.orbit-item');
    await expect(icons).toHaveCount(count);
    const initial = await icons.elementHandles();
    const portrait = await page.evaluate(() => innerWidth <= innerHeight);
    const direction = portrait || route === '/#tracks' ? -1 : 1;
    const globe = page.locator('.orb-globe');
    const half = (count - 1) / 2;
    await expect(globe).toHaveCSS('--orb-turn', String(direction * half * 5));
    const first = await icons.first().boundingBox();
    const firstLabel = await wheel.locator('.orbit-label').boundingBox();

    // Overshooting either end should stop on the boundary, even on a fast wheel.
    await page.keyboard.press('ArrowUp');
    await expect(icons.first()).toHaveAttribute('aria-current', 'true');
    await page.mouse.wheel(0, 1200);
    await expect(icons.last()).toHaveAttribute('aria-current', 'true');
    const { minGap, maxError, visible } = await wheel.evaluate(async element => {
      const globe = document.querySelector('.orb-globe')!;
      const icons = element.querySelectorAll('.orbit-item');
      const portrait = innerWidth <= innerHeight;
      const origin = portrait ? 90 : element.closest('.orbit-album') ? 180 : 0;
      const pitch = origin === 0 ? 21 : -21;
      const start = performance.now();
      let minGap = Infinity, maxError = 0, visible = true;
      do {
        await new Promise(requestAnimationFrame);
        const rect = globe.getBoundingClientRect();
        const turn = Number(getComputedStyle(globe).getPropertyValue('--orb-turn'));
        icons.forEach((icon, i) => {
          const ball = icon.querySelector('.orbit-ball')!;
          const box = ball.getBoundingClientRect();
          visible &&= box.width > 0 && getComputedStyle(icon).opacity === '1' && getComputedStyle(ball).opacity === '1';
          const dx = box.x + box.width / 2 - rect.x - rect.width / 2;
          const dy = box.y + box.height / 2 - rect.y - rect.height / 2;
          const radius = rect.width * (portrait ? .41 : .274 / .68);
          const degrees = origin + (i - (icons.length - 1) / 2) * pitch + turn;
          const angle = degrees * Math.PI / 180;
          minGap = Math.min(minGap, Math.hypot(dx, dy) - box.width / 2 - rect.width * .32);
          maxError = Math.max(maxError, Math.hypot(dx - radius * Math.cos(angle), dy - radius * Math.sin(angle)));
        });
      } while (performance.now() - start < 500);
      return { minGap, maxError, visible };
    });
    expect(visible).toBe(true);
    expect(minGap).toBeGreaterThan(0);
    expect(maxError).toBeLessThan(2);
    await expect(globe).toHaveCSS('--orb-turn', String(-direction * half * 5));
    const last = await icons.last().boundingBox();
    const lastLabel = await wheel.locator('.orbit-label').boundingBox();
    const axis = portrait ? 'x' : 'y';
    expect(last![axis]).toBeGreaterThan(first![axis] + 20);
    expect(lastLabel![axis]).toBeGreaterThan(firstLabel![axis] + 10);
    await page.keyboard.press('ArrowDown');
    await expect(icons.last()).toHaveAttribute('aria-current', 'true');
    await page.mouse.wheel(0, -1200);
    for (let step = 0; step < count; step++) {
      if (step) await page.keyboard.press('ArrowDown');
      await expect(icons.nth(step)).toHaveAttribute('aria-current', 'true');
      await expect(wheel.locator('.orbit-label')).toHaveAttribute('for', (await icons.nth(step).getAttribute('id'))!);
    }
    for (const icon of initial) expect(await icon.evaluate(el => el.isConnected)).toBe(true);
    for (const icon of await icons.all()) await expect(icon).toBeInViewport({ratio: 1});
  });
}
