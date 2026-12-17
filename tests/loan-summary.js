// Сводка сохранённого кредита (п. 20): примеры S1–S8 из тестов iPhone (LoanSummaryTests.swift, эталон v1-formulas-calc.py).
// Запуск: node tests/loan-summary.js
'use strict';
const path = require('path');
globalThis.Decimal = require(path.join(__dirname, '../app/vendor/decimal.js'));
const C = require(path.join(__dirname, '../app/calc.js'));
const { D, Day } = C;
const d = (s) => new D(s);
const t = new Day(2026, 11, 23);
let fails = 0, n = 0;
function check(name, x, today, e) {
  n += 1;
  const s = C.loanPlan(x, today).summary;
  const got = { balance: s.balance.toString(), estimated: s.balanceEstimated, payment: s.payment.toString(),
    next: s.nextDate.toString(), left: s.monthsLeft, overpay: s.overpayLeft.toString() };
  for (const k of Object.keys(e)) {
    const ok = typeof e[k] === 'string' && /^\d/.test(e[k]) && k !== 'next' ? d(e[k]).eq(got[k]) : e[k] === got[k];
    if (!ok) { fails += 1; console.log(`РАСХОЖДЕНИЕ ${name}.${k}: ожидалось ${e[k]}, получено ${got[k]}`); }
  }
}
const base = { amount: d(6000000), months: 60, type: 'annuity', asOf: t, monthlyExtra: C.ZERO };
const u1 = { ...base, rate: d('0.20'), issueDate: new Day(2025, 12, 5) };
check('S1', u1, t, { balance: '5294559.30', estimated: true, payment: '158963.30', next: '2026-12-05', left: 49, overpay: '2494642.62' });
check('S2', u1, new Day(2027, 1, 10), { balance: '5151939.34', estimated: true, payment: '158963.30', next: '2027-02-05', left: 47, overpay: '2319335.98' });
const bb = { ...base, rate: d('0.20'), nextPayment: new Day(2026, 12, 5), lastPayment: new Day(2030, 11, 5), balance: d(5000000) };
check('S3', bb, t, { balance: '5000000', estimated: false, payment: '152151.81', next: '2026-12-05', left: 48, overpay: '2303287.03' });
check('S4', bb, new Day(2027, 2, 1), { balance: '4861216.07', estimated: true, payment: '152151.81', next: '2027-02-05', left: 46, overpay: '2137767.34' });
check('S5', { ...base, rate: d('0.20'), balance: d(5000000) }, t, { balance: '5000000', estimated: false, payment: '158963.30', next: '2026-12-23', left: 45, overpay: '2143826.78' });
check('S6', { ...u1, monthlyExtra: d(3000) }, t, { balance: '5294559.30', estimated: true, payment: '158963.30', next: '2026-12-05', left: 49, overpay: '2641642.62' });
check('S7', { ...u1, missedPayment: new Day(2026, 12, 5) }, new Day(2027, 1, 10), { balance: '5294559.30', estimated: true, payment: '158963.30', next: '2026-12-05', left: 49, overpay: '2494642.62' });
check('S8', { amount: d(1200000), months: 24, type: 'diff', rate: d('0.20'), balance: d(600000), asOf: t, monthlyExtra: C.ZERO }, t,
  { balance: '600000', estimated: false, payment: '60000.00', next: '2026-12-23', left: 12, overpay: '65000.00' });
// Досрочка 500 000 ₸ 05.01.2027 (экран 5 макета), как testPrepayEffect в iPhone.
function eq(name, got, want) { n += 1; if (String(got) !== String(want)) { fails += 1; console.log(`РАСХОЖДЕНИЕ ${name}: ожидалось ${want}, получено ${got}`); } }
const term = C.prepayEffect(bb, t, d(500000), new Day(2027, 1, 5), 'term');
eq('P-term.saved', term.interestSaved.toFixed(2), '519502.93'); eq('P-term.last', term.newLastDate, '2030-05-05'); eq('P-term.shorter', term.monthsShorter, 6);
const pay = C.prepayEffect(bb, t, d(500000), new Day(2027, 1, 5), 'payment');
eq('P-pay.saved', pay.interestSaved.toFixed(2), '219880.01'); eq('P-pay.last', pay.newLastDate, '2030-11-05'); eq('P-pay.payment', pay.newPayment.toFixed(2), '136502.25');
const mid = C.prepayEffect(bb, t, d(500000), new Day(2027, 1, 20), 'payment');
eq('P-mid.payment', mid.newPayment.toFixed(2), '136133.24');
let threw = false; try { C.prepayEffect(bb, t, d(500000), t, 'term'); } catch (e) { threw = true; } eq('P-today.throws', threw, true);
console.log(`Сводка кредита (S1–S8) и досрочка: проверено ${n} проверок, расхождений полей: ${fails}`);
process.exit(fails ? 1 : 0);
