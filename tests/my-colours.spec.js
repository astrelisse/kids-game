const { test, expect } = require('@playwright/test');
const fs = require('fs');

const LISTEN = ['white', 'red', 'black', 'blue', 'black', 'yellow'];
const SAY = ['black', 'white', 'yellow', 'red', 'blue', 'red'];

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

async function openMyColours(page) {
  await openEnglish(page);
  await page.locator('[data-hub=shapes]').click();
  await expect(page.locator('#tiles [data-mode]')).toHaveCount(5);
  await expect(page.locator('[data-mode=mycols] .lbl')).toHaveText('My colours');
  for (const m of ['hat', 'puzzle', 'easel', 'draw']) {
    await expect(page.locator(`[data-mode=${m}]`)).toHaveCount(1);
  }
  await page.locator('[data-mode=mycols]').click();
  await expect(page.locator('[data-activity=pick]')).toBeVisible();
  await expect(page.locator('[data-mc=listen]')).toBeVisible();
  await expect(page.locator('[data-mc=say]')).toBeVisible();
}

async function shot(page, name) {
  const project = test.info().project.name;
  const dir = '/opt/cursor/artifacts';
  fs.mkdirSync(dir, { recursive: true });
  await page.evaluate(() => (document.fonts && document.fonts.ready) || Promise.resolve());
  return page.screenshot({ path: `${dir}/my-colours-${name}-${project}.png` });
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

test('languages stay separate and the colours lesson is easy to find', async ({ page }) => {
  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await start(page);
  await page.locator('.l-ru').click();
  await expect(page.locator('#tiles')).not.toContainText(/My colours|Listen and colour|Say and colour/);
  const ru = await page.evaluate(() => {
    startMode('mycols');
    return {
      game: document.querySelector('#game').classList.contains('on'),
      text: document.body.innerText
    };
  });
  expect(ru.game).toBe(false);
  expect(ru.text).not.toMatch(/Colour number|Listen and colour|My colours/);

  await page.locator('.home').first().click({ force: true });
  // hold is not used; a short home tap from a menu with no mode stays put or steps back.
  await page.goto('/index.html');
  await page.locator('#splash').click();
  await page.locator('.l-yue').click();
  await expect(page.locator('#tiles')).not.toContainText(/My colours|Listen and colour|Say and colour/);
  const yue = await page.evaluate(() => {
    startMode('mycols');
    return document.querySelector('#game').classList.contains('on');
  });
  expect(yue).toBe(false);

  await openEnglish(page);
  await page.locator('.v14bt').click();
  await page.locator('[data-topic=colours]').click();
  await expect(page.locator('#tiles [data-mode]').first()).toHaveAttribute('data-mode', 'mycols');
  await expect(page.locator('[data-mode=mycols] .lbl')).toHaveText('My colours');
  const bad = errors.filter(e => /mycols|leaked into|v16 hub/.test(e));
  expect(bad).toEqual([]);
});

test('listen and colour uses the fixed key', async ({ page }) => {
  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await openMyColours(page);
  await shot(page, 'menu');
  await page.locator('[data-mc=listen]').click();
  await expect(page.locator('#gameTtl')).toHaveText('Number 1 is white.');
  await expect(page.locator('[data-activity=listen]')).toHaveAttribute('data-now', '1');
  const vp = page.viewportSize();
  inside(await boxes(page, '.mc-num'), vp.width, vp.height);
  inside(await boxes(page, '.mc-cry'), vp.width, vp.height);

  await page.locator('[data-c=red]').click();
  expect(await page.locator('[data-n="1"]').getAttribute('data-filled')).toBeNull();
  await expect.poll(() => said(page)).toContain('Try again!');
  await expect(page.locator('#gameTtl')).toHaveText('Number 1 is white.');

  await page.locator('[data-c=white]').click();
  await expect(page.locator('[data-n="1"]')).toHaveAttribute('data-filled', 'white');
  await shot(page, 'listen');

  for (let i = 1; i < 6; i++) {
    const n = i + 1;
    const wrong = LISTEN[i] === 'white' ? 'red' : 'white';
    await page.locator(`[data-c=${wrong}]`).click();
    expect(await page.locator(`[data-n="${n}"]`).getAttribute('data-filled')).toBeNull();
    await page.locator(`[data-c=${LISTEN[i]}]`).click();
    await expect(page.locator(`[data-n="${n}"]`)).toHaveAttribute('data-filled', LISTEN[i]);
  }
  await expect(page.locator('[data-activity=listen]')).toHaveAttribute('data-done', '1');
  await expect(page.locator('#gameTtl')).toHaveText('Well done!');
  await shot(page, 'listen-done');
  const lines = await said(page);
  expect(lines.join('\n')).toContain('Number 1 is white.');
  expect(lines.join('\n')).toContain('Number 6 is yellow.');
  expect(lines.join('\n')).not.toMatch(/Colour number/);
  expect(errors.filter(e => /mycols voice|mycols art|mycols setup/.test(e))).toEqual([]);
});

test('say and colour asks, retries, then confirms', async ({ page }) => {
  await openMyColours(page);
  await page.locator('[data-mc=say]').click();
  await expect(page.locator('#gameTtl')).toHaveText('Colour number 1 black, please.');
  const vp = page.viewportSize();
  inside(await boxes(page, '.mc-spl'), vp.width, vp.height);
  inside(await boxes(page, '.mc-cry'), vp.width, vp.height);
  await shot(page, 'say');

  await page.locator('[data-c=yellow]').click();
  expect(await page.locator('[data-n="1"]').getAttribute('data-filled')).toBeNull();
  await expect.poll(() => said(page)).toContain('Try again!');
  await expect(page.locator('#gameTtl')).toHaveText('Colour number 1 black, please.');

  await page.locator('[data-c=black]').click();
  await expect(page.locator('[data-n="1"]')).toHaveAttribute('data-filled', 'black');
  await expect.poll(() => said(page)).toContain('Yes, number 1 is black.');
  await expect(page.locator('#gameTtl')).toHaveText('Colour number 2 white, please.');

  for (let i = 1; i < 6; i++) {
    await page.locator(`[data-c=${SAY[i]}]`).click();
    await expect(page.locator(`[data-n="${i + 1}"]`)).toHaveAttribute('data-filled', SAY[i]);
  }
  await expect(page.locator('#gameTtl')).toHaveText('Well done!');
  const lines = (await said(page)).join('\n');
  expect(lines).toContain('Colour number 6 red, please.');
  expect(lines).toContain('Yes, number 6 is red.');
  expect(lines).not.toContain('Number 1 is white.');
});

test('new lines are Sonia files, not a missing-voice fallback', async ({ request }) => {
  const lines = [
    'My colours',
    'Listen and colour.',
    'Say and colour.',
    'Number 1 is white.',
    'Number 5 is black.',
    'Colour number 1 black, please.',
    'Yes, number 1 is black.',
    'Try again!',
    'Well done!',
    'White!'
  ];
  for (const line of lines) {
    const res = await request.get(`/sounds/voice/en/${voHash(line)}.mp3`);
    expect(res.status(), line).toBe(200);
    const buf = await res.body();
    expect(buf.length, line).toBeGreaterThan(700);
  }
});

test('art sheet', async ({ page }) => {
  test.skip(test.info().project.name !== 'landscape', 'one sheet is enough');
  await page.goto('/index.html');
  const html = await page.evaluate(() => mcArtSheetHTML());
  await page.setContent(html, { waitUntil: 'load' });
  await page.setViewportSize({ width: 1100, height: 1400 });
  fs.mkdirSync('/opt/cursor/artifacts', { recursive: true });
  await page.screenshot({ path: '/opt/cursor/artifacts/my-colours-art-sheet.png', fullPage: true });
});
