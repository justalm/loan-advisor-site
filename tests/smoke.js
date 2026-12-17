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

  // Карточка кредита (экран 5): график, досрочка (как testPrepayEffect в iPhone: 500 000 ₸ 05.01.2027).
  const base23 = base.replace('2026-12-17', '2026-11-23');
  await p.goto(base23 + '#/loan/new');
  await p.fill('#f-name', 'Проверка'); await p.fill('#f-amount', '6000000'); await p.fill('#f-term', '60'); await p.fill('#f-rate', '20');
  await p.click('#toggle-extra');
  await p.fill('#f-next', '2026-12-05'); await p.fill('#f-last', '2030-11-05'); await p.fill('#f-balance', '5000000');
  await p.click('#save'); await p.waitForTimeout(200);
  await p.locator('a.loan', { hasText: 'Проверка' }).click(); await p.waitForTimeout(200);
  ok((await p.textContent('body')).includes('Долг погашается 05.11.2030'), 'карточка: дата погашения');
  ok((await p.locator('table.sched tbody tr').count()) === 4, 'карточка: первые 3 строки графика и «…»');
  await p.click('#show-all');
  ok((await p.locator('table.sched tbody tr').count()) === 48, 'карточка: весь график 48 платежей');
  await p.fill('#p-amount', '500000'); await p.fill('#p-date', '2027-01-05');
  let out = await p.textContent('#prepay-out');
  ok(out.includes('на 6 мес. короче, до 05.05.2030') && out.replace(/\s/g, '').includes('519503'), 'досрочка, срок: ' + out.slice(0, 80));
  await p.click('[data-seg="mode"][data-val="payment"]');
  out = await p.textContent('#prepay-out');
  ok(out.replace(/\s/g, '').includes('136502₸') && out.replace(/\s/g, '').includes('219880'), 'досрочка, платёж: ' + out.slice(0, 80));
  await p.click('#show-new');
  ok((await p.locator('#prepay-out table.sched tbody tr').count()) === 13, 'новый график показан');

  // Пени (экран 5б): пример P2a/P2b из контрольных примеров.
  await p.goto(base);
  await p.locator('a.loan', { hasText: 'Потребительский' }).click(); await p.waitForTimeout(200);
  await p.click('a[href^="#/penalty/"]'); await p.waitForTimeout(200);
  await p.fill('#pn-date', '2026-12-25'); await p.fill('#pn-amount', '84903,15'); await p.fill('#pn-sum', '2 000 000'); await p.fill('#pn-issue', '2026-11-25');
  const pen = (await p.textContent('#pen-results')).replace(/\s/g, '');
  ok(pen.includes('12735₸') && pen.includes('к24.01.2027'), 'пени за 30 дней = 12 735 ₸ (P2a)');
  ok(pen.includes('60дней(2платежа)37782₸'), 'пени за 60 дней = 37 782 ₸ (P2b)');

  // Повышенная ставка «при условии» и разделы «Ещё».
  await p.goto(base + '#/loan/new');
  await p.fill('#f-amount', '1000000'); await p.fill('#f-term', '24'); await p.fill('#f-rate', '18');
  await p.click('#toggle-extra'); await p.click('[data-seg="raisedBy"][data-val="true"]');
  await p.fill('#f-raised', '25'); await p.fill('#f-delay', '30'); await p.fill('#f-cond', 'увольнение');
  await p.click('#save'); await p.waitForTimeout(200);
  await p.locator('a.loan').last().click(); await p.waitForTimeout(200);
  ok((await p.textContent('body')).includes('Если «увольнение» наступит сегодня'), 'карточка: блок «при условии»');
  await p.goto(base + '#/more/norms');
  ok((await p.textContent('body')).includes('Предельная ГЭСВ'), 'нормы РК открываются');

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
