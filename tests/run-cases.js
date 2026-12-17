// Проверка расчётного модуля веб-версии по общему файлу контрольных примеров loan-advisor-spec concept/v1-test-cases.json.
// Запуск: node tests/run-cases.js путь/к/v1-test-cases.json
// Деньги сравниваются точно как десятичные числа; допуск — только где в примере есть tolerance (ГЭСВ).
// Два графика (ежемесячный + ежегодный, twoPart) скрыты и в iPhone (решение PO 24.11) — пропускаются с пометкой.
'use strict';
const fs = require('fs');
const path = require('path');
globalThis.Decimal = require(path.join(__dirname, '../app/vendor/decimal.js'));
const C = require(path.join(__dirname, '../app/calc.js'));
const { D, Day } = C;

const file = process.argv[2];
if (!file) { console.error('Укажите путь к v1-test-cases.json'); process.exit(2); }
const root = JSON.parse(fs.readFileSync(file, 'utf8'));
const SKIP = new Set(['twoPart']);

const num = (v, k) => { const x = C.parseDec(v); if (x === null) throw new Error('не число: ' + k); return x; };
const optNum = (v, k) => (v === undefined || v === null ? null : num(v, k));
const day = (v, k) => { const x = Day.iso(v); if (!x) throw new Error('не дата: ' + k); return x; };
const optDay = (v, k) => (v === undefined || v === null ? null : day(v, k));
const s = (x) => (x === null || x === undefined ? null : x.toString());

function planInput(i) {
  const loans = (i.loans || []).map((l) => ({
    name: l.name || '', balance: num(l.balance, 'balance'), rate: num(l.rate, 'rate'), payment: num(l.payment, 'payment'),
    months: l.months || 0, fee: optNum(l.fee, 'fee') || C.ZERO, mode: l.mode || 'term',
    raise: l.raise ? { rate: num(l.raise.rate, 'raise.rate'), month: l.raise.month, oldDays: l.raise.oldDays, days: l.raise.days } : null,
    diff: l.diff === true,
  }));
  const extras = (i.extraMonthly || []).map((e) => ({ amount: num(e.amount, 'extra'), target: e.target == null ? null : e.target }));
  return { loans, extras, strategy: i.strategy };
}

function run(c) {
  const i = c.input || {};
  switch (c.op) {
    case 'annuity': return { payment: s(C.annuity(num(i.amount), num(i.rate), i.months)) };
    case 'annuityReverse': return { amount: s(C.annuityReverse(num(i.payment), num(i.rate), i.months)) };
    case 'diffReverse': return { amount: s(C.diffReverse(num(i.firstPayment), num(i.rate), i.months)) };
    case 'termByPayment': return { months: C.termByPayment(num(i.amount), num(i.rate), num(i.payment)) };
    case 'interest': { const r = num(i.rate); return { interest: s(C.interest(num(i.balance), day(i.from), day(i.to), () => r, i.method)) }; }
    case 'exactAnnuity':
      return { payment: s(C.exactAnnuity(num(i.amount), num(i.rate), i.months, i.method, day(i.prevDate), i.payDay == null ? null : i.payDay)) };
    case 'schedule': {
      let prepay = null;
      if (i.prepay) {
        prepay = { amount: num(i.prepay.amount), mode: i.prepay.mode };
        if (i.prepay.afterPayment != null) prepay.afterPayment = i.prepay.afterPayment; else prepay.date = day(i.prepay.date);
      }
      const rows = C.schedule({ amount: num(i.amount), rate: num(i.rate), months: i.months, type: i.type, method: i.method,
        prevDate: day(i.prevDate), payDay: i.payDay == null ? null : i.payDay, payment: optNum(i.payment), rate2: optNum(i.rate2),
        rate2From: optDay(i.rate2From), fee: optNum(i.feeMonthly) || C.ZERO, prepay });
      const t = C.totals(rows);
      const out = {
        rows: rows.map((r) => ({ k: r.k, date: r.date.toString(), payment: s(r.payment), interest: s(r.interest), principal: s(r.principal),
          fee: s(r.fee), extra: s(r.extra), balance: s(r.balance) })),
        totals: { count: t.count, interest: s(t.interest), fees: s(t.fees), overpay: s(t.overpay), paid: s(t.paid) },
      };
      const oneOff = optNum(i.oneOffFee);
      if (oneOff) out.overpayWithOneOff = s(C.totals(rows, oneOff).overpay);
      return out;
    }
    case 'detect': {
      const r = C.detect(num(i.amount), num(i.rate), i.months, i.type, day(i.prevDate), num(i.bankPayment), optNum(i.bankInterest),
        i.payDay == null ? null : i.payDay);
      const by = {};
      for (const m of Object.keys(r.byMethod)) by[m] = { payment: s(r.byMethod[m].payment), interest: s(r.byMethod[m].interest) };
      return { method: r.method, undetermined: r.undetermined, deviationPercent: s(r.deviationPercent), paymentOff: r.paymentOff, byMethod: by };
    }
    case 'load': {
      const r = C.load(num(i.income), optNum(i.officialIncome), num(i.expenses), optNum(i.reserve), (i.payments || []).map((x) => num(x)),
        i.paymentsKdn == null ? null : i.paymentsKdn.map((x) => num(x)));
      return { totalPayments: s(r.totalPayments), totalPaymentsKdn: s(r.totalPaymentsKdn), free: s(r.free), deficit: s(r.deficit),
        limit50: s(r.limit50), sharePercent: s(r.sharePercent), newPayment: s(r.newPayment) };
    }
    case 'collateral': { const r = C.collateral(num(i.amount), num(i.downPayment)); return { price: s(r.price), downPaymentShare: s(r.downPaymentShare) }; }
    case 'apr':
      return { aprPercent: s(C.apr(day(i.issueDate), num(i.netAmount), (i.flows || []).map((f) => ({ date: day(f.date), amount: num(f.amount) })))) };
    case 'planner': {
      const p = planInput(i);
      const r = C.planner(p.loans, () => p.extras, p.strategy);
      return { months: r.months, overpay: s(r.overpay), closed: r.closed };
    }
    case 'cardPayoff': { const r = C.cardPayoff(num(i.debt), num(i.rate), num(i.payment)); return { months: r.months, interest: s(r.interest), lastPayment: s(r.lastPayment) }; }
    case 'cardKdn': return { payment: s(C.cardKdn(num(i.debt))) };
    case 'graceRetro':
      return { interest: s(C.graceRetro(num(i.debt), num(i.rate), day(i.start), day(i.end), (i.payments || []).map((p) => ({ date: day(p.date), amount: num(p.amount) })))) };
    case 'penalty': {
      const missed = C.missedPayments(day(i.firstDue), (i.payments || []).map((x) => num(x)), day(i.payDate));
      const stop = !('stopDays' in i) ? 90 : i.stopDays; // ключа нет — 90 (как в эталоне), null — без остановки
      const r = C.penalty(missed, day(i.payDate), num(i.amount), day(i.issueDate), stop, optNum(i.userRate));
      return r === null ? null : { total: s(r.total), raw: s(r.raw), limit: s(r.limit), lastDay: r.lastDay.toString(), stopped: r.stopped, payments: r.payments };
    }
    case 'rateByPayment': return { rate: s(C.rateByPayment(num(i.amount), num(i.payment), i.months, i.type)) };
    case 'monthsBetween': return { months: C.monthsBetween(day(i.nextPayment), day(i.lastPayment)) };
    case 'fromContract': {
      const r = C.fromContract(num(i.amount), i.months, i.type, day(i.today), optDay(i.issueDate), optNum(i.rate), optNum(i.payment), optDay(i.nextPayment));
      return { rate: s(r.rate), payment: s(r.payment), balance: s(r.balance), monthsLeft: r.monthsLeft, nextDate: r.nextDate ? r.nextDate.toString() : null,
        overpayTotal: s(r.overpayTotal), overpayLeft: s(r.overpayLeft) };
    }
    case 'conditionalRate': {
      const r = C.conditionalRate(num(i.amount), i.months, i.type, day(i.today), optDay(i.issueDate), num(i.rate), num(i.rate2), i.delayDays,
        optDay(i.nextPayment), optNum(i.payment));
      return { rateFrom: r.rateFrom.toString(), paymentAfter: s(r.paymentAfter), overpayLeft: s(r.overpayLeft), overpayLeftIf: s(r.overpayLeftIf), extra: s(r.extra) };
    }
    case 'newLoanDate': {
      const p = planInput(i);
      if (typeof i.kdnOff !== 'boolean') throw new Error('kdnOff');
      const r = C.newLoanDate(p.loans, () => p.extras, p.strategy, num(i.newPayment), num(i.income), num(i.expenses), num(i.reserve),
        optNum(i.officialIncome), i.kdnOff);
      return { month: r.month, now: s(r.now), then: s(r.then), top: s(r.top), short: s(r.short), nothing: r.nothing };
    }
    case 'amountsByTerms': {
      const rows = C.amountsByTerms(num(i.payment), num(i.rate), i.type, i.terms, optNum(i.limit));
      return { rows: rows.map((r) => { const o = { months: r.months, amount: s(r.amount), overpay: s(r.overpay) }; if (r.overLimit !== null) o.overLimit = r.overLimit; return o; }) };
    }
    default: throw new Error('неизвестная операция ' + c.op);
  }
}

const isNum = (x) => typeof x === 'string' && /^-?\d+(\.\d+)?$/.test(x);
function compare(want, got, p, tol, diffs) {
  if (want && got && typeof want === 'object' && typeof got === 'object' && !Array.isArray(want) && !Array.isArray(got)) {
    for (const k of [...new Set([...Object.keys(want), ...Object.keys(got)])].sort()) {
      if (!(k in want)) { diffs.push(`${p}.${k}: лишнее поле`); continue; }
      if (!(k in got)) { diffs.push(`${p}.${k}: нет в результате`); continue; }
      const t = tol && typeof tol === 'object' ? (tol[k] !== undefined ? tol[k] : tol) : tol;
      compare(want[k], got[k], `${p}.${k}`, t, diffs);
    }
  } else if (Array.isArray(want) && Array.isArray(got)) {
    if (want.length !== got.length) { diffs.push(`${p}: ожидалось ${want.length} строк, получено ${got.length}`); return; }
    want.forEach((w, n) => compare(w, got[n], `${p}[${n + 1}]`, tol, diffs));
  } else if (isNum(want) && isNum(got)) {
    const t = typeof tol === 'string' ? new D(tol) : new D(0);
    if (new D(want).minus(got).abs().gt(t)) diffs.push(`${p}: ожидалось ${want}, получено ${got}`);
  } else if (JSON.stringify(want) !== JSON.stringify(got)) {
    diffs.push(`${p}: ожидалось ${JSON.stringify(want)}, получено ${JSON.stringify(got)}`);
  }
}

let passed = 0, skipped = 0;
const failed = [];
for (const c of root.cases) {
  if (SKIP.has(c.op)) { skipped += 1; continue; }
  const diffs = [];
  try { compare(c.expected, run(c), c.id, c.tolerance, diffs); } catch (e) { diffs.push(`${c.id}: ошибка ${e.message}`); }
  if (diffs.length === 0) passed += 1; else failed.push(...diffs.slice(0, 5));
}
const checked = root.cases.length - skipped;
console.log(`Контрольные примеры v${root.version}: сошлись ${passed} из ${checked} (пропущено вне веб-версии: ${skipped})`);
failed.forEach((f) => console.log('РАСХОЖДЕНИЕ: ' + f));
process.exit(failed.length ? 1 : 0);
