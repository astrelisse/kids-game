const { test, expect } = require('@playwright/test');
const fs = require('fs');

function voHash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return ('0000000' + h.toString(16)).slice(-8);
}

async function said(page) {
  return page.evaluate(() => (window.__said || []).map(x => x[1]));
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.__v14nodemo = true;
    window.__v14notalk = true;
    window.__said = [];
    try { localStorage.clear(); } catch (e) {}
  });
});

async function start(page) {
  await page.goto('/index.html');
  await page.locator('#splash').click();
}

async function openEnglish(page) {
  await start(page);
  await page.locator('.l-en').click();
  await expect(page.locator('#tiles [data-hub]')).toHaveCount(10);
}

function shot(page, name) {
  const project = test.info().project.name;
  const dir = '/opt/cursor/artifacts';
  fs.mkdirSync(dir, { recursive: true });
  return page.screenshot({ path: `${dir}/lny-${name}-${project}-v6.png` });
}

async function boxes(page, sel) {
  return page.locator(sel).evaluateAll(els => els.map(e => {
    const r = e.getBoundingClientRect();
    return { w: r.width, h: r.height, x: r.x, y: r.y, b: r.x + r.width, t: r.y + r.height };
  }));
}

function inside(list, vw, vh) {
  for (const b of list) {
    expect(b.w).toBeGreaterThanOrEqual(88);
    expect(b.h).toBeGreaterThanOrEqual(88);
    expect(b.x).toBeGreaterThanOrEqual(-1);
    expect(b.y).toBeGreaterThanOrEqual(-1);
    expect(b.b).toBeLessThanOrEqual(vw + 1);
    expect(b.t).toBeLessThanOrEqual(vh + 1);
  }
}

async function place(page, stepLine) {
  await expect(page.locator('#game')).toHaveClass(/on/);
  await expect(page.locator('#gameTtl')).toHaveText(stepLine);
}

test('Russian and Cantonese never show the New Year game', async ({ page }) => {
  await start(page);
  await page.locator('.l-ru').click();
  await expect(page.locator('.lny-entry')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(/Lunar New Year|Little Goat/);
  const ru = await page.evaluate(() => { startMode('lny'); return document.querySelector('#game').classList.contains('on'); });
  expect(ru).toBe(false);

  await page.goto('/index.html');
  await page.locator('#splash').click();
  await page.locator('.l-yue').click();
  await expect(page.locator('.lny-entry')).toHaveCount(0);
  const yue = await page.evaluate(() => { startMode('lny'); return document.querySelector('#game').classList.contains('on'); });
  expect(yue).toBe(false);
});

test('English home opens the six New Year steps', async ({ page }) => {
  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await openEnglish(page);
  const entry = page.locator('.lny-entry');
  await expect(entry).toBeVisible();
  await expect(entry).toContainText('Lunar New Year');
  await expect(page.locator('[data-hub=shapes]')).toBeVisible();
  await expect(page.locator('[data-hub=letters]')).toBeVisible();
  const vp = page.viewportSize();
  inside(await boxes(page, '.lny-entry'), vp.width, vp.height);
  await shot(page, 'home');

  await entry.click();
  await place(page, 'Hang the lantern by the door.');
  inside(await boxes(page, '[data-lny-piece], [data-lny-target]'), vp.width, vp.height);
  await shot(page, 'step1');
  await page.locator('[data-lny-target]').click();
  await expect.poll(() => said(page)).toContain('Try again!');
  await expect(page.locator('[data-lny-step="1"]')).toBeVisible();
  await page.locator('[data-lny-piece]').click();
  await page.locator('[data-lny-target]').click();
  await expect(page.locator('[data-lny-step="2"]')).toBeVisible({ timeout: 15000 });

  await place(page, 'Put the tangerines on the table.');
  await shot(page, 'step2');
  await page.locator('[data-lny-piece]').click();
  await page.locator('[data-lny-target]').click();
  await expect(page.locator('[data-lny-step="3"]')).toBeVisible({ timeout: 15000 });

  await place(page, 'Give Grandma the red packet.');
  const packet = (await boxes(page, '[data-lny-piece]'))[0];
  const grandma = (await boxes(page, '[data-lny-target]'))[0];
  const packetCx = packet.x + packet.w / 2, packetCy = packet.y + packet.h / 2;
  expect(packetCx < grandma.x || packetCx > grandma.b || packetCy < grandma.y || packetCy > grandma.t).toBe(true);
  await shot(page, 'step3');
  await page.locator('[data-lny-piece]').click();
  await page.locator('[data-lny-target]').click();
  await expect(page.locator('[data-lny-step="4"]')).toBeVisible({ timeout: 20000 });

  await place(page, 'Fold the dumpling.');
  inside(await boxes(page, '[data-lny-card]'), vp.width, vp.height);
  await shot(page, 'step4');
  await page.locator('[data-lny-card=filling]').click();
  await expect.poll(() => said(page)).toContain('Try again!');
  await page.locator('[data-lny-card=wrapper]').click();
  await expect(page.locator('#gameTtl')).toHaveText('Now the filling.', { timeout: 10000 });
  await page.locator('[data-lny-card=filling]').click();
  await expect(page.locator('#gameTtl')).toHaveText('Now fold the dumpling.', { timeout: 10000 });
  await page.locator('[data-lny-card=dumpling]').click();
  await expect(page.locator('[data-lny-step="5"]')).toBeVisible({ timeout: 15000 });

  await place(page, 'Tap the drum. The lion is dancing.');
  inside(await boxes(page, '[data-lny-drum]'), vp.width, vp.height);
  const drum = (await boxes(page, '[data-lny-drum]'))[0];
  const lion = (await boxes(page, '[data-lny-lion]'))[0];
  expect(drum.b).toBeLessThan(lion.x + 8);
  expect(lion.w).toBeGreaterThanOrEqual(120);
  expect(lion.h).toBeGreaterThanOrEqual(120);
  await shot(page, 'step5');
  await page.locator('[data-lny-drum]').click();
  await expect(page.locator('[data-lny-lion]')).toHaveClass(/on/);
  await expect(page.locator('[data-lny-step="6"]')).toBeVisible({ timeout: 20000 });

  await place(page, 'Tap and say Happy New Year!');
  inside(await boxes(page, '[data-lny-happy]'), vp.width, vp.height);
  await shot(page, 'step6');
  await page.locator('[data-lny-happy]').click();
  await expect.poll(() => said(page)).toContain('Happy New Year!');
  await expect(page.locator('[data-lny-home]')).toBeVisible({ timeout: 15000 });

  const lines = (await said(page)).join('\n');
  for (const line of ['Lantern!', 'Tangerine!', 'Red packet!', 'Thank you!', 'Wrapper!', 'Filling!', 'Dumpling!', 'Drum!', 'Lion dance!']) {
    expect(lines).toContain(line);
  }
  expect(lines).not.toMatch(/[\u4e00-\u9fff]/);
  expect(await page.locator('body').innerText()).not.toMatch(/[\u4e00-\u9fff]/);
  expect(errors.filter(e => /lny /.test(e))).toEqual([]);
});

test('New Year lines are Sonia files', async ({ request }) => {
  const lines = [
    "Little Goat's New Year Day",
    'Lunar New Year',
    'Hang the lantern by the door.',
    'Lantern!',
    'Put the tangerines on the table.',
    'Tangerine!',
    'Give Grandma the red packet.',
    'Red packet!',
    'Thank you!',
    'Fold the dumpling.',
    'Wrapper!',
    'Filling!',
    'Dumpling!',
    'Tap the drum.',
    'The lion is dancing.',
    'Drum!',
    'Lion dance!',
    'Happy New Year!',
    'Tap and say Happy New Year!',
    'Try again!',
    'lantern',
    'tangerine',
    'red packet',
    'drum',
    'lion dance'
  ];
  for (const line of lines) {
    const res = await request.get(`/sounds/voice/en/${voHash(line)}.mp3`);
    expect(res.status(), line).toBe(200);
    expect((await res.body()).length, line).toBeGreaterThan(700);
  }
});

test('A missed lantern drag comes home, and a drag onto the hook hangs it', async ({ page }) => {
  await openEnglish(page);
  await page.locator('.lny-entry').click();
  await place(page, 'Hang the lantern by the door.');
  const piece = page.locator('[data-lny-piece]');
  const target = page.locator('[data-lny-target]');
  await expect(piece).toBeVisible();
  const home = await piece.boundingBox();
  const hook = await target.boundingBox();
  await page.mouse.move(home.x + home.width / 2, home.y + home.height / 2);
  await page.mouse.down();
  await page.mouse.move(home.x + home.width / 2 + 40, home.y + 10, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => said(page)).toContain('Try again!');
  const back = await piece.boundingBox();
  expect(Math.abs(back.x - home.x)).toBeLessThan(8);
  expect(Math.abs(back.y - home.y)).toBeLessThan(8);
  await page.mouse.move(back.x + back.width / 2, back.y + back.height / 2);
  await page.mouse.down();
  await page.mouse.move(hook.x + hook.width / 2, hook.y + hook.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(page.locator('[data-lny-step="2"]')).toBeVisible({ timeout: 15000 });
});

test('My colours keys still open from Shapes and colours', async ({ page }) => {
  await openEnglish(page);
  await page.locator('[data-hub=shapes]').click();
  await expect(page.locator('[data-mode=mycols] .lbl')).toHaveText('My colours');
  await page.locator('[data-mode=mycols]').click();
  await page.locator('[data-mc=listen]').click();
  await expect(page.locator('#gameTtl')).toHaveText('Number 1 is white.');
  await page.locator('[data-c=white]').click();
  await expect(page.locator('[data-n="1"]')).toHaveAttribute('data-filled', 'white');
});
