// Расчётный модуль веб-версии «Кредитного помощника».
// Перенос модуля iPhone (loan-advisor-ios, LoanCalc) и эталона loan-advisor-spec concept/v1-formulas-calc.py
// один к одному: тот же порядок действий и округлений, чтобы цифры совпадали до тиына.
// Деньги — только точные десятичные числа (decimal.js, 40 знаков, как getcontext().prec = 40 в эталоне).
// Проверка — tests/run-cases.js по общему файлу контрольных примеров v1-test-cases.json.
(function (root) {
  'use strict';
  const Decimal = root.Decimal || (typeof require === 'function' ? require('./vendor/decimal.js') : null);
  const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_EVEN, toExpNeg: -60, toExpPos: 60 });
  const ZERO = new D(0), ONE = new D(1);
  const dec = (x) => (x instanceof D ? x : new D(x));
  const r2 = (x) => x.toDecimalPlaces(2, D.ROUND_HALF_UP);
  const decRound = (x, s, mode) => x.toDecimalPlaces(s, mode);
  const floorTenge = (x) => x.toDecimalPlaces(0, D.ROUND_DOWN);
  const ceilInt = (x) => x.toDecimalPlaces(0, D.ROUND_UP).toNumber();
  const dmin = (a, b) => (a.lt(b) ? a : b);
  const dmax = (a, b) => (a.gt(b) ? a : b);
  const sum = (arr, f) => arr.reduce((s, x) => s.plus(f ? f(x) : x), ZERO);
  function power(base, n) { let r = ONE; for (let i = 0; i < n; i++) r = r.times(base); return r; }

  /** Разбор числа из строки с точкой ("84903.15"). Неверно — null. */
  function parseDec(s) {
    if (s === null || s === undefined) return null;
    const t = String(s).trim();
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
    return new D(t);
  }

  // ---------- Дата без времени ----------
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function daysIn(y, m) { return m === 2 ? (isLeap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31; }
  function yearLength(y) { return isLeap(y) ? 366 : 365; }
  const idiv = (a, b) => Math.trunc(a / b);

  class Day {
    constructor(y, m, d) {
      if (!(m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m))) throw new Error('неверная дата');
      this.year = y; this.month = m; this.day = d;
      const yy = m <= 2 ? y - 1 : y;
      const era = idiv(yy >= 0 ? yy : yy - 399, 400);
      const yoe = yy - era * 400, mp = (m + 9) % 12;
      const doy = idiv(153 * mp + 2, 5) + d - 1;
      const doe = yoe * 365 + idiv(yoe, 4) - idiv(yoe, 100) + doy;
      this.ord = era * 146097 + doe - 719468;
    }
    static fromOrdinal(z0) {
      const z = z0 + 719468;
      const era = idiv(z >= 0 ? z : z - 146096, 146097);
      const doe = z - era * 146097;
      const yoe = idiv(doe - idiv(doe, 1460) + idiv(doe, 36524) - idiv(doe, 146096), 365);
      const doy = doe - (365 * yoe + idiv(yoe, 4) - idiv(yoe, 100));
      const mp = idiv(5 * doy + 2, 153);
      const d = doy - idiv(153 * mp + 2, 5) + 1;
      const m = mp < 10 ? mp + 3 : mp - 9;
      return new Day(yoe + era * 400 + (m <= 2 ? 1 : 0), m, d);
    }
    static iso(s) {
      if (typeof s !== 'string') return null;
      const p = s.split('-').map(Number);
      if (p.length !== 3 || p.some((x) => !Number.isInteger(x)) || p[1] < 1 || p[1] > 12 || p[2] < 1 || p[2] > daysIn(p[0], p[1])) return null;
      return new Day(p[0], p[1], p[2]);
    }
    addDays(n) { return Day.fromOrdinal(this.ord + n); }
    /** Через k месяцев на число wanted (в коротком месяце — последний день), п. 1.3. */
    addMonths(k, wanted) {
      const total = this.month - 1 + k;
      const q = total >= 0 ? idiv(total, 12) : idiv(total - 11, 12);
      const y = this.year + q, m = total - q * 12 + 1;
      return new Day(y, m, Math.min(wanted == null ? this.day : wanted, daysIn(y, m)));
    }
    minus(a) { return this.ord - a.ord; }
    lt(b) { return this.ord < b.ord; }
    le(b) { return this.ord <= b.ord; }
    gt(b) { return this.ord > b.ord; }
    ge(b) { return this.ord >= b.ord; }
    eq(b) { return b != null && this.ord === b.ord; }
    toString() {
      const p = (v, w) => String(v).padStart(w, '0');
      return `${p(this.year, 4)}-${p(this.month, 2)}-${p(this.day, 2)}`;
    }
  }
  const dayMin = (a, b) => (a.lt(b) ? a : b);

  class CalcError extends Error { constructor(why) { super(why); this.why = why; } }

  // ---------- Проценты, платёж (пп. 3–4, 8, 12) ----------
  /** rate — функция дня → годовая ставка (доля). method: M1 «ставка/12», M2 «факт/365-366», M3 «факт/360». */
  function interest(balance, d0, d1, rate, method, periodDays) {
    const days = d1.minus(d0);
    if (days <= 0) return ZERO;
    let s = ZERO;
    if (method === 'M1') {
      for (let j = 0; j < days; j++) s = s.plus(rate(d0.addDays(j + 1)));
      return r2(balance.times(s).div(periodDays == null ? days : periodDays).div(12));
    }
    if (method === 'M2') {
      for (let j = 0; j < days; j++) { const d = d0.addDays(j + 1); s = s.plus(rate(d).div(yearLength(d.year))); }
      return r2(balance.times(s));
    }
    for (let j = 0; j < days; j++) s = s.plus(rate(d0.addDays(j + 1)));
    return r2(balance.times(s).div(360));
  }

  function annuity(amount, i, n) {
    if (i.isZero()) return r2(amount.div(n));
    const r = i.div(12);
    return r2(amount.times(r).div(ONE.minus(ONE.div(power(ONE.plus(r), n)))));
  }

  function annuityReverse(a, i, n) {
    if (i.isZero()) return floorTenge(a.times(n));
    const r = i.div(12);
    return floorTenge(a.times(ONE.minus(ONE.div(power(ONE.plus(r), n)))).div(r));
  }

  function diffReverse(a1, i, n) {
    return floorTenge(a1.times(n).times(12).div(new D(12).plus(new D(n).times(i))));
  }

  /** Срок по платежу (п. 8.1); null — платёж не покрывает проценты. */
  function termByPayment(amount, i, a) {
    if (a.lte(r2(amount.times(i).div(12)))) return null;
    const r = i.toNumber() / 12, o = amount.toNumber(), ad = a.toNumber();
    const est = r === 0 ? Math.ceil(o / ad) : Math.ceil(-Math.log(1 - (o * r) / ad) / Math.log(1 + r));
    let n = Number.isFinite(est) && est >= 1 && est < 100000 ? est : 1;
    while (n > 1 && annuity(amount, i, n - 1).lte(a)) n -= 1;
    while (annuity(amount, i, n).gt(a)) n += 1;
    return n;
  }

  function exactAnnuity(amount, i, n, method, prevDate, payDay) {
    const pd = payDay == null ? prevDate.day : payDay;
    const rate = () => i;
    function tail(a) {
      let o = amount;
      for (let k = 1; k < n; k++) {
        const d0 = prevDate.addMonths(k - 1, pd), d1 = prevDate.addMonths(k, pd);
        o = o.minus(a.minus(interest(o, d0, d1, rate, method)));
      }
      const d0 = prevDate.addMonths(n - 1, pd), d1 = prevDate.addMonths(n, pd);
      return o.plus(interest(o, d0, d1, rate, method)).minus(a);
    }
    let lo = ZERO, hi = amount;
    for (let s = 0; s < 80; s++) {
      const mid = lo.plus(hi).div(2);
      if (tail(mid).gt(0)) lo = mid; else hi = mid;
    }
    return r2(hi);
  }

  // ---------- График (пп. 1, 3–7, 10) ----------
  /**
   * opts: { amount, rate, months, type: 'annuity'|'diff', method, prevDate, payDay, payment, rate2, rate2From, fee, prepay }
   * prepay: { afterPayment? , date?, amount, mode: 'term'|'payment' }
   */
  function schedule(o0) {
    const amount = o0.amount, i = o0.rate, n = o0.months, kind = o0.type, method = o0.method || 'M1', prevDate = o0.prevDate;
    const fee = o0.fee || ZERO, prepay = o0.prepay || null, rate2 = o0.rate2 || null, rate2From = o0.rate2From || null;
    if (!(n >= 1) || !amount.gt(0)) throw new CalcError('сумма и срок должны быть больше нуля');
    if (rate2 && !rate2From) throw new CalcError('нет даты повышенной ставки');
    const rate = (d) => (rate2 && rate2From && d.ge(rate2From) ? rate2 : i);
    const pd = o0.payDay == null ? prevDate.day : o0.payDay;
    let o = amount, rows = [], k = 0, nLeft = n;
    let a = o0.payment && o0.payment.gt(0) ? o0.payment : annuity(amount, i, n);
    let dp = r2(amount.div(n));
    let curI = i;

    const ownA = (o, nLeft, from) => (method === 'M1' || curI.isZero()
      ? annuity(o, curI, nLeft) : exactAnnuity(o, curI, nLeft, method, from, pd));
    function shorten(o) {
      if (kind === 'annuity') {
        if (!curI.isZero()) { const t = termByPayment(o, curI, a); return t == null ? nLeft : t; }
        return ceilInt(decRound(o.div(a), 6, D.ROUND_HALF_EVEN));
      }
      return ceilInt(decRound(o.div(dp), 6, D.ROUND_HALF_EVEN));
    }
    function recalc(o, from, mode) {
      if (!o.gt(0)) return;
      if (mode === 'payment') {
        if (kind === 'annuity') a = ownA(o, nLeft, from); else dp = r2(o.div(nLeft));
      } else nLeft = shorten(o);
    }

    let pk = null, prepayDate = null;
    if (prepay) {
      if (prepay.afterPayment != null) pk = prepay.afterPayment;
      else {
        const t = prepay.date;
        if (t.le(prevDate)) throw new CalcError('дата досрочки раньше остатка');
        let j = 1;
        while (prevDate.addMonths(j, pd).lt(t)) j += 1;
        if (prevDate.addMonths(j, pd).eq(t)) pk = j; else prepayDate = t;
      }
    }

    while (o.gt(0) && k < 1000) {
      k += 1;
      const d0 = prevDate.addMonths(k - 1, pd), d1 = prevDate.addMonths(k, pd);
      if (rate2 && rate2From && !curI.eq(rate2) && d1.ge(rate2From)) {
        curI = rate2;
        if (kind === 'annuity') a = ownA(o, nLeft, d0);
      }
      const pdays = d1.minus(d0);
      if (prepay && prepayDate && d0.lt(prepayDate) && prepayDate.lt(d1)) {
        const t = prepayDate, x = dmin(prepay.amount, o);
        const i1 = interest(o, d0, t, rate, method, pdays);
        if (x.eq(o)) {
          rows.push({ k, date: t, payment: i1, interest: i1, principal: ZERO, fee: ZERO, extra: x, balance: ZERO });
          break;
        }
        const inter = i1.plus(interest(o.minus(x), t, d1, rate, method, pdays));
        o = o.minus(x);
        let principal = kind === 'annuity' ? a.minus(inter) : dp;
        if (nLeft === 1 || principal.gte(o)) principal = o;
        o = o.minus(principal); nLeft -= 1;
        rows.push({ k, date: d1, payment: principal.plus(inter), interest: inter, principal, fee, extra: x, balance: o });
        recalc(o, d1, prepay.mode);
        continue;
      }
      const inter = interest(o, d0, d1, rate, method);
      let principal = kind === 'annuity' ? a.minus(inter) : dp;
      if (nLeft === 1 || principal.gte(o)) principal = o;
      o = o.minus(principal); nLeft -= 1;
      rows.push({ k, date: d1, payment: principal.plus(inter), interest: inter, principal, fee, extra: ZERO, balance: o });
      if (prepay && pk === k && o.gt(0)) {
        const x = dmin(prepay.amount, o); o = o.minus(x);
        rows[rows.length - 1].extra = x; rows[rows.length - 1].balance = o;
        recalc(o, d1, prepay.mode);
      }
    }
    return rows;
  }

  function totals(rows, oneOff) {
    const i = sum(rows, (r) => r.interest), f = sum(rows, (r) => r.fee);
    const paid = sum(rows, (r) => r.payment.plus(r.fee).plus(r.extra));
    return { count: rows.length, interest: i, fees: f, overpay: i.plus(f).plus(oneOff || ZERO), paid };
  }

  // ---------- Подбор способа (п. 9) — для проверки примеров ----------
  function detect(amount, i, n, kind, prevDate, bankPayment, bankInterest, payDay) {
    const pd = payDay == null ? prevDate.day : payDay;
    const d1 = prevDate.addMonths(1, pd);
    const ms = ['M1', 'M2', 'M3'], res = {};
    for (const m of ms) {
      const inter = interest(amount, prevDate, d1, () => i, m);
      const pay = kind === 'annuity' ? exactAnnuity(amount, i, n, m, prevDate, pd) : r2(amount.div(n)).plus(inter);
      res[m] = { payment: pay, interest: inter };
    }
    const kp = (m) => res[m].payment.minus(bankPayment).abs();
    const useInt = bankInterest != null && bankInterest.gt(0);
    const key = (m) => (useInt ? res[m].interest.minus(bankInterest).abs() : kp(m));
    const base = useInt ? bankInterest : bankPayment;
    const sortBy = (list, f) => list.slice().sort((x, y) => (!f(x).eq(f(y)) ? (f(x).lt(f(y)) ? -1 : 1) : x < y ? -1 : 1));
    const order = sortBy(ms, key);
    let tie = order.filter((m) => key(m).minus(key(order[0])).lt(1));
    if (tie.length > 1 && useInt) {
      const t2 = sortBy(tie, kp);
      tie = t2.filter((m) => kp(m).minus(kp(t2[0])).lt(1));
    }
    const best = tie.length > 1 && tie.includes('M1') ? 'M1' : tie[0];
    const dev = key(best).div(base).times(100);
    const off = kp(best).div(bankPayment).times(100).gt(1);
    return { byMethod: res, method: best, deviationPercent: r2(dev), undetermined: tie.length > 1, paymentOff: off };
  }

  // ---------- Планировщик (п. 11) ----------
  /**
   * loans: [{ name, balance, rate, payment, months, fee, mode, raise: {rate, month, oldDays, days} | null, diff }]
   * extra(m) → [{ amount, target }]; strategy: none | expensive | small | mine.
   */
  function planner(loans, extra, strategy, opts) {
    const horizon = (opts && opts.horizon) || 600, trace = opts && opts.trace, monthLog = opts && opts.monthLog;
    const ls = loans.map((l) => ({
      name: l.name, o: l.balance, i: l.rate, a: l.payment, fee: l.fee || ZERO, mode: l.mode || 'term',
      closed: null, p: l.payment.plus(l.fee || ZERO), nLeft: l.months, interest: ZERO, fees: ZERO,
      raise: l.raise || null, diff: !!l.diff, prepaid: false, raisedInterest: null,
    }));
    for (let m = 1; m <= Math.max(1, horizon); m++) {
      const active = ls.map((_, x) => x).filter((x) => ls[x].closed === null);
      if (active.length === 0) break;
      for (const x of active) {
        const L = ls[x], r = L.raise;
        if (!r || r.month !== m || !(r.days > 0)) continue;
        const i0 = L.i, od = new D(r.oldDays), days = new D(r.days);
        L.raisedInterest = r2(L.o.times(i0.times(od).plus(r.rate.times(days.minus(od)))).div(days).div(12));
        if (L.diff) {
          L.a = L.a.plus(r2(L.o.times(r.rate.minus(i0)).div(12)));
        } else {
          if (L.mode === 'term' && L.prepaid) { const t = termByPayment(L.o, i0, L.a); if (t != null) L.nLeft = t; }
          L.a = annuity(L.o, r.rate, Math.max(1, L.nLeft));
        }
        L.i = r.rate; L.p = L.a.plus(L.fee);
      }
      if (trace) trace(sum(active, (x) => ls[x].p));
      const budget = strategy !== 'none' ? sum(ls, (l) => l.p) : ZERO;
      let paid = ZERO;
      for (const x of active) {
        const L = ls[x];
        const inter = L.raisedInterest != null ? L.raisedInterest : r2(L.o.times(L.i).div(12));
        L.raisedInterest = null;
        const prin = L.nLeft > 1 ? dmin(L.a.minus(inter), L.o) : L.o;
        L.o = L.o.minus(prin); L.interest = L.interest.plus(inter); L.fees = L.fees.plus(L.fee); L.nLeft -= 1;
        paid = paid.plus(prin).plus(inter).plus(L.fee);
        if (L.o.isZero()) L.closed = m;
      }
      if (strategy === 'none') { if (monthLog) monthLog({ month: m, paid, extra: [] }); continue; }
      const log = [];
      let pool = budget.minus(paid);
      const targeted = [];
      for (const e of extra(m)) {
        if (strategy === 'mine' && e.target != null) targeted.push(e); else pool = pool.plus(e.amount);
      }
      function put(x, amt) {
        const L = ls[x], v = dmin(amt, L.o);
        L.o = L.o.minus(v);
        if (v.gt(0)) { log.push({ name: L.name, amount: v }); L.prepaid = true; }
        if (L.o.isZero()) L.closed = m;
        else if (L.mode === 'payment') { L.a = annuity(L.o, L.i, Math.max(1, L.nLeft)); L.p = L.a.plus(L.fee); }
        return amt.minus(v);
      }
      for (const t of targeted) {
        let rest = t.amount;
        const x = ls.findIndex((l) => l.name === t.target);
        if (x >= 0 && ls[x].closed === null) rest = put(x, rest);
        pool = pool.plus(rest);
      }
      const act = ls.map((_, x) => x).filter((x) => ls[x].closed === null);
      let order;
      if (strategy === 'small') {
        order = act.sort((a, b) => {
          const la = ls[a], lb = ls[b];
          if (!la.o.eq(lb.o)) return la.o.lt(lb.o) ? -1 : 1;
          if (!la.i.eq(lb.i)) return la.i.gt(lb.i) ? -1 : 1;
          return a - b;
        });
      } else {
        const cost = (l) => l.i.plus(new D(12).times(l.fee).div(l.o));
        order = act.sort((a, b) => {
          const ca = cost(ls[a]), cb = cost(ls[b]);
          if (!ca.eq(cb)) return ca.gt(cb) ? -1 : 1;
          if (!ls[a].o.eq(ls[b].o)) return ls[a].o.lt(ls[b].o) ? -1 : 1;
          return a - b;
        });
      }
      for (const x of order) { if (!pool.gt(0)) break; pool = put(x, pool); }
      if (monthLog) monthLog({ month: m, paid, extra: log });
    }
    const closed = {}, last = {};
    for (const l of ls) { closed[l.name] = l.closed; last[l.name] = l.p; }
    if (ls.some((l) => l.closed === null)) return { months: null, overpay: null, closed, lastPayments: last };
    const over = sum(ls, (l) => l.interest.plus(l.fees));
    return { months: Math.max(...ls.map((l) => l.closed)), overpay: over, closed, lastPayments: last };
  }

  /** Где в плане начинается повышенная ставка (п. 11.15). 'already' или {rate, month, oldDays, days}. */
  function planRaise(rate, from, next, payDay) {
    const pd = Math.max(payDay == null ? next.day : payDay, next.day);
    const pay = (m) => (m === 1 ? next : next.addMonths(m - 1, pd));
    if (from.le(pay(0))) return 'already';
    let m = 1;
    while (m < 1200 && pay(m).lt(from)) m += 1;
    const d0 = pay(m - 1), days = pay(m).minus(d0);
    return { rate, month: m, oldDays: Math.max(0, Math.min(days, from.minus(d0) - 1)), days };
  }

  // ---------- Нагрузка (п. 2), залог (п. 12.3), ГЭСВ (п. 13) ----------
  function load(income, officialIncome, expenses, reserve, payments, paymentsKdn) {
    const tot = sum(payments), totK = sum(paymentsKdn || payments);
    const f = income.minus(expenses).minus(tot).minus(reserve || ZERO);
    const n = officialIncome != null ? dmax(ZERO, new D('0.5').times(officialIncome).minus(totK)) : null;
    let share = null;
    if (officialIncome != null && !officialIncome.isZero()) share = decRound(totK.div(officialIncome).times(100), 1, D.ROUND_HALF_UP);
    const freePos = dmax(f, ZERO);
    const nw = floorTenge(n != null ? dmin(freePos, n) : freePos);
    return { totalPayments: tot, totalPaymentsKdn: totK, free: f, deficit: f.lt(0) ? f.neg() : ZERO, limit50: n, sharePercent: share, newPayment: nw };
  }

  function collateral(amount, downPayment) {
    const price = amount.plus(downPayment);
    return { price, downPaymentShare: decRound(downPayment.div(price).times(100), 1, D.ROUND_HALF_UP) };
  }

  /** ГЭСВ, оценочно: netAmount = Σ CF / (1+X)^(дни/365), бисекция; проценты до 0,01. */
  function apr(issueDate, netAmount, flows) {
    const s = netAmount.toNumber();
    const cf = flows.map((f) => ({ t: f.date.minus(issueDate) / 365, v: f.amount.toNumber() }));
    const fn = (x) => cf.reduce((acc, c) => acc + c.v / Math.pow(1 + x, c.t), 0) - s;
    let lo = 0, hi = 10, mid = 0;
    for (let k = 0; k < 200; k++) { mid = (lo + hi) / 2; if (fn(mid) > 0) lo = mid; else hi = mid; }
    return r2(new D((mid * 100).toFixed(6)));
  }

  // ---------- Новый кредит (п. 21, 12.6–12.7) ----------
  function newLoanDate(loans, extra, strategy, newPayment, income, expenses, reserve, officialIncome, kdnOff) {
    let tr = [];
    if (loans.length) planner(loans, extra, strategy, { trace: (x) => tr.push(x) });
    if (tr.length === 0) tr = [ZERO];
    function avail(sp) {
      const f = income.minus(expenses).minus(sp).minus(reserve);
      if (officialIncome == null || kdnOff) return floorTenge(dmax(f, ZERO));
      const n = dmax(new D('0.5').times(officialIncome).minus(sp), ZERO);
      return floorTenge(dmax(dmin(f, n), ZERO));
    }
    const a = decRound(newPayment, 0, D.ROUND_UP);
    const now = avail(tr[0]);
    if (now.gte(a)) return { month: 0, now, then: null, top: null, short: null, nothing: false };
    for (let m = 0; m < tr.length; m++) {
      const v = avail(tr[m]);
      if (v.gte(a)) return { month: m + 1, now, then: v, top: null, short: null, nothing: false };
    }
    const top = avail(ZERO);
    if (top.gte(a)) return { month: tr.length + 1, now, then: top, top: null, short: null, nothing: false };
    return { month: null, now, then: null, top, short: a.minus(top), nothing: top.isZero() };
  }

  function amountsByTerms(a, i, kind, terms, limit) {
    return terms.map((n) => {
      const amt = kind === 'annuity' ? annuityReverse(a, i, n) : diffReverse(a, i, n);
      return { months: n, amount: amt, overpay: kind === 'annuity' ? a.times(n).minus(amt) : null, overLimit: limit == null ? null : amt.gt(limit) };
    });
  }

  // ---------- Упрощённый ввод (п. 20) ----------
  function rateByPayment(amount, a, n, kind) {
    const tiyn = new D('0.01'), step = new D('0.0001');
    if (a.times(n).lt(amount.minus(tiyn.times(n)))) return null;
    if (a.times(n).minus(amount).abs().lte(tiyn.times(n))) return ZERO;
    if (kind === 'diff') return decRound(a.minus(r2(amount.div(n))).times(12).div(amount), 4, D.ROUND_HALF_UP);
    let lo = ZERO, hi = new D(5);
    for (let s = 0; s < 100; s++) {
      const mid = lo.plus(hi).div(2);
      if (annuity(amount, mid, n).lt(a)) lo = mid; else hi = mid;
    }
    const best = decRound(lo, 4, D.ROUND_HALF_UP);
    const cands = [best.minus(step), best, best.plus(step)].filter((x) => x.gte(0));
    let res = cands[0];
    for (const x of cands.slice(1)) {
      const dx = annuity(amount, x, n).minus(a).abs(), dr = annuity(amount, res, n).minus(a).abs();
      if (dx.lt(dr) || (dx.eq(dr) && x.lt(res))) res = x;
    }
    return res;
  }

  function monthsBetween(next, last) { return (last.year - next.year) * 12 + last.month - next.month + 1; }

  function contractStart(issue, today, nextPayment) {
    let first;
    if (nextPayment) {
      first = issue.addMonths(0, nextPayment.day);
      if (first.le(issue)) first = issue.addMonths(1, nextPayment.day);
      if (issue.eq(today)) first = nextPayment;
    } else first = issue.addMonths(1);
    return { prev: first.addMonths(-1, first.day), payDay: first.day };
  }

  function fromContract(amount, n, kind, today, issueDate, rate, payment, nextPayment) {
    const issue = issueDate || today;
    if (issue.gt(today)) throw new CalcError('дата выдачи в будущем');
    let i;
    if (rate != null) i = rate;
    else {
      if (!payment || !payment.gt(0)) throw new CalcError('нужна ставка или платёж');
      i = rateByPayment(amount, payment, n, kind);
      if (i == null) throw new CalcError('Платёж не гасит долг');
    }
    const cs = contractStart(issue, today, nextPayment);
    const rows = schedule({ amount, rate: i, months: n, type: kind, method: 'M1', prevDate: cs.prev, payDay: cs.payDay,
      payment: kind === 'annuity' ? payment : null });
    const past = rows.filter((r) => r.date.le(today)), left = rows.filter((r) => r.date.gt(today));
    return { rate: i, payment: rows[0].payment, balance: past.length ? past[past.length - 1].balance : amount,
      monthsLeft: left.length, nextDate: left.length ? left[0].date : null,
      overpayTotal: sum(rows, (r) => r.interest), overpayLeft: sum(left, (r) => r.interest) };
  }

  function conditionalRate(amount, n, kind, today, issueDate, i, i2, delayDays, nextPayment, payment) {
    const issue = issueDate || today;
    if (issue.gt(today)) throw new CalcError('дата выдачи в будущем');
    const cs = contractStart(issue, today, nextPayment);
    const base = schedule({ amount, rate: i, months: n, type: kind, method: 'M1', prevDate: cs.prev, payDay: cs.payDay, payment });
    const start = today.addDays(delayDays);
    const up = schedule({ amount, rate: i, months: n, type: kind, method: 'M1', prevDate: cs.prev, payDay: cs.payDay, payment, rate2: i2, rate2From: start });
    const left = (rows) => sum(rows.filter((r) => r.date.gt(today)), (r) => r.interest);
    const a = left(base), b = left(up);
    const after = up.find((r) => r.date.gt(start));
    return { rateFrom: start, paymentAfter: after ? after.payment : null, overpayLeft: a, overpayLeftIf: b, extra: b.minus(a) };
  }

  /**
   * Введённый кредит (п. 20.1, 20.3–20.6). x: { amount, months, type, rate?, payment?, issueDate?, nextPayment?, lastPayment?,
   * balance?, asOf, monthlyExtra, missedPayment?, rate2?, rate2From? }
   */
  function loanPlan(x, now, prepay) {
    if (!x.amount.gt(0) || !(x.months >= 1)) throw new CalcError('сумма и срок должны быть больше нуля');
    if (x.nextPayment && x.lastPayment && x.lastPayment.lt(x.nextPayment)) throw new CalcError('последний платёж раньше ближайшего');
    const issue = x.issueDate || x.asOf;
    if (issue.gt(x.asOf)) throw new CalcError('дата выдачи в будущем');
    const extraM = x.monthlyExtra || ZERO;
    let today = now;
    if (x.missedPayment && x.missedPayment.addDays(-1).lt(today)) today = x.missedPayment.addDays(-1);

    let i;
    if (x.rate != null) i = x.rate;
    else {
      if (!x.payment || !x.payment.gt(0)) throw new CalcError('нужна ставка или платёж');
      i = rateByPayment(x.amount, x.payment, x.months, x.type);
      if (i == null) throw new CalcError('Платёж не гасит долг');
    }
    const fixedContract = x.type === 'annuity' ? x.payment || null : null;
    const cs = contractStart(issue, x.asOf, x.nextPayment || null);
    const r2From = x.rate2 == null ? null : x.rate2From;
    const contractRows = (p) => schedule({ amount: x.amount, rate: i, months: x.months, type: x.type, method: 'M1', prevDate: cs.prev,
      payDay: cs.payDay, payment: fixedContract, rate2: x.rate2 || null, rate2From: r2From, prepay: p });
    const byDates = !!(x.nextPayment && x.lastPayment);
    const contractPath = x.balance == null && !byDates;

    let rows, start, startPrev, pastInterest = ZERO, pastCount = 0;
    if (contractPath) {
      rows = contractRows(prepay || null);
      start = x.amount; startPrev = cs.prev;
    } else {
      const c0 = contractRows(null);
      const cPast = c0.filter((r) => r.date.le(x.asOf));
      pastInterest = sum(cPast, (r) => r.interest); pastCount = cPast.length;
      const b0 = x.balance != null ? x.balance : cPast.length ? cPast[cPast.length - 1].balance : x.amount;
      if (!b0.gt(0)) {
        return closedPlan(i, x, today, x.issueDate ? pastInterest.plus(extraM.times(pastCount)) : null);
      }
      const nextC = c0.find((r) => r.date.gt(x.asOf));
      const first = x.nextPayment || (nextC ? nextC.date : x.asOf.addMonths(1));
      let fixed = fixedContract, m;
      if (byDates) m = monthsBetween(x.nextPayment, x.lastPayment);
      else if (x.issueDate) m = Math.max(c0.filter((r) => r.date.gt(x.asOf)).length, 1);
      else if (x.balance != null) {
        if (x.type === 'annuity') {
          const a = x.payment || c0[0].payment;
          fixed = a;
          const t = termByPayment(b0, i, a);
          if (t == null) throw new CalcError('Платёж не покрывает проценты');
          m = t;
        } else m = ceilInt(b0.div(r2(x.amount.div(x.months))));
      } else m = x.months;
      rows = schedule({ amount: b0, rate: i, months: m, type: x.type, method: 'M1', prevDate: first.addMonths(-1, first.day),
        payDay: first.day, payment: fixed, rate2: x.rate2 || null, rate2From: r2From, prepay: prepay || null });
      start = b0; startPrev = first.addMonths(-1, first.day);
    }
    const past = rows.filter((r) => r.date.le(today)), left = rows.filter((r) => r.date.gt(today));
    const balance = past.length ? past[past.length - 1].balance : start;
    const summary = { rate: i, rateFromPayment: x.rate == null, balance, balanceEstimated: x.balance == null || past.length > 0,
      payment: left.length ? left[0].payment : null, nextDate: left.length ? left[0].date : null, monthsLeft: left.length,
      overpayLeft: sum(left, (r) => r.interest).plus(extraM.times(left.length)) };
    let total = null;
    if (x.issueDate) total = sum(rows, (r) => r.interest).plus(pastInterest).plus(extraM.times(rows.length + pastCount));
    let rateApr = null;
    if (balance.gt(0) && left.length) {
      rateApr = apr(past.length ? past[past.length - 1].date : startPrev, balance,
        left.map((r) => ({ date: r.date, amount: r.payment.plus(r.extra).plus(extraM) })));
    }
    return { summary, rows, today, overpayTotal: total, overpayTotalApprox: !contractPath || !!prepay,
      lastDate: rows.length ? rows[rows.length - 1].date : null, apr: rateApr };
  }

  function closedPlan(i, x, today, total) {
    return { summary: { rate: i, rateFromPayment: x.rate == null, balance: ZERO, balanceEstimated: x.balance == null, payment: null,
      nextDate: null, monthsLeft: 0, overpayLeft: ZERO }, rows: [], today, overpayTotal: total, overpayTotalApprox: true, lastDate: null, apr: null };
  }


  /** Разовое досрочное погашение введённого кредита (экран 5, п. 10): экономия, новый срок или платёж. */
  function prepayEffect(x, today, amount, date, mode) {
    if (!amount.gt(0)) throw new CalcError('сумма досрочки должна быть больше нуля');
    const base = loanPlan(x, today);
    if (!date.gt(base.today)) throw new CalcError('дата досрочки должна быть позже сегодня');
    if (!base.lastDate || date.gt(base.lastDate)) throw new CalcError('дата досрочки позже конца кредита');
    const nw = loanPlan(x, today, { date, amount, mode });
    const interestOf = (p) => sum(p.rows, (r) => r.interest);
    const after = nw.rows.filter((r) => r.date.gt(date));
    const onPayDate = base.rows.some((r) => r.date.eq(date));
    const newPayment = onPayDate || after.length < 2 ? (after.length ? after[0].payment : null) : after[1].payment;
    return { interestSaved: interestOf(base).minus(interestOf(nw)), newLastDate: nw.lastDate, monthsShorter: base.rows.length - nw.rows.length,
      newPayment, rows: nw.rows.filter((r) => r.date.gt(nw.today)) };
  }

  // ---------- Кредитная карта (п. 18) и пеня (п. 19) ----------
  /** Погашение карты фиксированным платежом (п. 18.3): проценты «ставка / 12», новых покупок нет. */
  function cardPayoff(debt, i, pay, horizon) {
    let o = debt, total = ZERO;
    for (let m = 1; m <= Math.max(1, horizon || 360); m++) {
      const inter = r2(o.times(i).div(12));
      total = total.plus(inter);
      if (pay.gte(o.plus(inter))) return { months: m, interest: total, lastPayment: o.plus(inter) };
      o = o.plus(inter).minus(pay);
    }
    return { months: null, interest: null, lastPayment: null };
  }
  /** Платёж карты для нормы 50%: 10% долга (п. 18.5). */
  function cardKdn(debt) { return r2(debt.times('0.10')); }
  /** Льготный период, схема 2 (п. 18.6.4): проценты за (start; end] по остаткам дней, 365/366. */
  function graceRetro(debt, i, start, end, payments) {
    let o = debt, total = ZERO, d = start;
    const pays = new Map();
    for (const p of payments) pays.set(p.date.ord, p.amount);
    while (d.lt(end)) {
      d = d.addDays(1);
      total = total.plus(o.times(i).div(yearLength(d.year)));
      o = o.minus(pays.get(d.ord) || ZERO);
    }
    return r2(total);
  }
  const PEN_R1 = new D('0.005'), PEN_R2 = new D('0.0003'), PEN_CAP = new D('0.10');
  /** Пропущенные платежи: первый и все следующие по графику с датой раньше даты оплаты (п. 19.2.2). */
  function missedPayments(firstDue, amounts, payDate, payDay) {
    const out = [];
    for (let k = 0; k < amounts.length; k++) {
      const due = firstDue.addMonths(k, payDay == null ? firstDue.day : payDay);
      if (due.ge(payDate)) break;
      out.push({ date: due, amount: amounts[k] });
    }
    return out;
  }
  /**
   * Пеня (п. 19). stopDays: 90, 180 или null (без остановки). userRate — доля в день из договора. null — просрочки нет.
   */
  function penalty(missed, payDate, s, issueDate, stopDays, userRate) {
    if (stopDays === undefined) stopDays = 90;
    if (!missed.length) return null;
    const first = missed.map((m) => m.date).reduce((a, b) => (b.lt(a) ? b : a));
    if (userRate != null && !(userRate.gt(0) && userRate.lte(PEN_R1))) throw new CalcError('ставка пени: доля от 0 до 0.005');
    if (!s.gt(0) || missed.some((m) => !m.amount.gt(0))) throw new CalcError('суммы должны быть > 0');
    if (issueDate.gt(first)) throw new CalcError('дата выдачи позже даты платежа');
    const r1 = userRate != null ? dmin(userRate, PEN_R1) : PEN_R1;
    const r2_ = userRate != null ? dmin(userRate, PEN_R2) : PEN_R2;
    const lastDay = stopDays == null ? payDate : dayMin(payDate, first.addDays(stopDays));
    const byYear = new Map();
    let y = 0;
    for (let day = first.addDays(1); day.le(lastDay); day = day.addDays(1)) {
      let acc = ZERO;
      for (const m of missed) { const late = day.minus(m.date); if (late >= 1) acc = acc.plus(m.amount.times(late <= 90 ? r1 : r2_)); }
      y = 0;
      while (issueDate.addMonths(12 * (y + 1), issueDate.day).le(day)) y += 1;
      byYear.set(y, (byYear.get(y) || ZERO).plus(acc));
    }
    const cap = PEN_CAP.times(s);
    const vals = [...byYear.values()];
    return { total: r2(sum(vals, (v) => dmin(v, cap))), raw: r2(sum(vals)), limit: r2(cap.times(byYear.size)), lastDay,
      stopped: payDate.gt(lastDay), payments: missed.filter((m) => m.date.lt(lastDay)).length };
  }

  const api = {
    D, ZERO, ONE, dec, r2, decRound, floorTenge, parseDec, Day, daysIn, CalcError,
    interest, annuity, annuityReverse, diffReverse, termByPayment, exactAnnuity, schedule, totals, detect,
    planner, planRaise, load, collateral, apr, newLoanDate, amountsByTerms,
    rateByPayment, monthsBetween, contractStart, fromContract, conditionalRate, loanPlan, prepayEffect,
    cardPayoff, cardKdn, graceRetro, missedPayments, penalty,
  };
  root.LoanCalc = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
