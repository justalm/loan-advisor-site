// Проверка экранов в браузере (Playwright + Chromium). Запуск из корня репозитория:
//   python3 -m http.server 8765 &  node tests/smoke.js http://localhost:8765/app/
'use strict';
const { chromium, devices } = require('playwright');
const base = (process.argv[2] || 'http://localhost:8765/app/') + '?today=2026-12-17';
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FAIL ') + msg); if (!cond) fails += 1; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'ru-RU' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('dialog', (d) => d.accept());

  await p.goto(base);
  await p.click('#demo'); await p.waitForTimeout(200);
  ok((await p.locator('a.loan').count()) === 3, 'пример: 3 кредита');
  ok((await p.textContent('.big')).includes('₸'), 'общий остаток показан');

  // Новый кредит: ручной ввод платежа по символам — результат обновляется на каждом символе.
  await p.goto(base + '#/new');
  await p.fill('#n-payment', '');
  await p.type('#n-payment', '150000');
  ok((await p.inputValue('#n-payment')) === '150000', 'поле платежа принимает все символы');
  const sum = await p.textContent('#n-results .big');
  ok(sum.replace(/\D/g, '') === '4036209', `сумма по платежу 150 000 на 36 мес. под 20%: ${sum}`);
  await p.click('[data-term="60"]');
  ok((await p.inputValue('#n-term')) === '60', 'строка таблицы подставляет срок');

  // Форма кредита: ошибки и сохранение.
  await p.goto(base + '#/loan/new');
  await p.click('#save');
  ok((await p.textContent('#errors')).includes('Укажите сумму'), 'пустая форма — ошибки');
  await p.fill('#f-name', '<img src=x onerror=alert(1)>');
  await p.fill('#f-amount', '1 000 000'); await p.fill('#f-term', '12'); await p.fill('#f-rate', '25');
  ok((await p.textContent('#calc-value')).includes('95'), 'платёж считается при вводе');
  await p.click('#save'); await p.waitForTimeout(200);
  ok((await p.locator('a.loan').count()) === 4, 'кредит сохранён');
  ok((await p.locator('img[src="x"]').count()) === 0, 'название не превращается в разметку');

  await p.goto(base + '#/plan');
  ok((await p.locator('[data-sc]').count()) === 3, 'план: 3 сценария');
  await p.click('#make-main');
  ok((await p.textContent('body')).includes('Это основной план'), 'основной план отмечен');

  // Повреждённые данные не затираются.
  await p.evaluate(() => localStorage.setItem('loan-advisor-web-v1', '{битые'));
  await p.goto(base + '#/budget'); await p.reload();
  ok((await p.textContent('body')).includes('Данные не прочитались'), 'предупреждение о повреждённых данных');
  await p.click('#start'); await p.waitForTimeout(200);
  ok((await p.evaluate(() => localStorage.getItem('loan-advisor-web-v1'))) === '{битые', 'повреждённые данные не перезаписаны');

  ok(errs.length === 0, 'без ошибок в консоли: ' + JSON.stringify(errs));
  await b.close();
  process.exit(fails ? 1 : 0);
})();
