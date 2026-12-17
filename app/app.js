// Веб-версия «Кредитного помощника» (LA-41, LA-42): мои кредиты, карточка кредита с графиком и досрочкой, пени, бюджет,
// план погашения, новый кредит, «О расчётах» и нормы РК.
// Экраны и тексты — как в приложении iPhone (loan-advisor-ios), расчёты — calc.js (перенос модуля iPhone).
// Данные хранятся только в этом браузере (localStorage), в сеть ничего не уходит.
(function () {
  'use strict';
  const C = window.LoanCalc;
  const { D, ZERO, Day } = C;
  const NB = '\u00A0';
  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

  // ---------- Показ и ввод чисел ----------
  const Fmt = {
    rounded: (x, scale) => x.toDecimalPlaces(scale, D.ROUND_HALF_UP),
    group(digits) { return digits.replace(/\B(?=(\d{3})+(?!\d))/g, NB); },
    number(x) { const r = Fmt.rounded(x, 0); return (r.lt(0) ? '−' : '') + Fmt.group(r.abs().toFixed()); },
    money(x) { return Fmt.number(x) + NB + '₸'; },
    percent(x, scale) { return Fmt.rounded(x, scale == null ? 1 : scale).toFixed().replace('.', ',') + '%'; },
    parse(s) { if (s == null) return null; return C.parseDec(String(s).replace(/[\s\u00A0]/g, '').replace(',', '.')); },
    input(x) { const w = Fmt.rounded(x, 0); return w.eq(x) ? Fmt.number(x) : Fmt.rounded(x, 2).toFixed().replace('.', ','); },
    short(x) {
      const a = x.abs(), sign = x.lt(0) ? '−' : '';
      if (a.gte(999500)) return sign + Fmt.rounded(a.div(1000000), 2).toFixed().replace('.', ',') + NB + 'млн';
      if (a.gte(1000)) return sign + Fmt.number(Fmt.rounded(a.div(1000), 0)) + NB + 'тыс.';
      return sign + Fmt.number(a);
    },
    date(d) { return `${String(d.day).padStart(2, '0')}.${String(d.month).padStart(2, '0')}.${d.year}`; },
    monthYear(d) { return `${String(d.month).padStart(2, '0')}.${d.year}`; },
  };
  const parseInt10 = (s) => (/^\s*\d+\s*$/.test(String(s || '')) ? parseInt(s, 10) : null);

  // «Сегодня» можно задать адресом ?today=ГГГГ-ММ-ДД (для проверки снимков); иначе — дата телефона.
  const TODAY_OVERRIDE = Day.iso(new URLSearchParams(location.search).get('today') || '');
  function today() {
    if (TODAY_OVERRIDE) return TODAY_OVERRIDE;
    const n = new Date();
    return new Day(n.getFullYear(), n.getMonth() + 1, n.getDate());
  }

  // ---------- Виды кредитов ----------
  const ICON = {
    car: '<path d="M5 17h14M6.5 17v2M17.5 17v2M4 13l2-5.2A2 2 0 0 1 7.9 6.5h8.2a2 2 0 0 1 1.9 1.3L20 13v4H4z"/><circle cx="7.5" cy="14" r=".8"/><circle cx="16.5" cy="14" r=".8"/>',
    bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
    house: '<path d="M4 11l8-6 8 6v9H4z"/><path d="M10 20v-5h4v5"/>',
    key: '<circle cx="8" cy="12" r="4"/><path d="M12 12h8M17 12v3M20 12v2"/>',
    calendar: '<rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    banknote: '<rect x="3" y="7" width="18" height="10" rx="2"/><circle cx="12" cy="12" r="2.3"/>',
    diamond: '<path d="M7 5h10l4 5-9 10L3 10z"/><path d="M3 10h18"/>',
    doc: '<path d="M7 3.5h7l4 4V20H7z"/><path d="M14 3.5V8h4M9.5 12h6M9.5 15.5h6"/>',
    loans: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M7 15h4"/>',
    plan: '<path d="M4 19V5M4 19h16"/><path d="M7 15l4-4 3 3 5-6"/>',
    plus: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>',
    more: '<circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/>',
    alert: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5.5"/><circle cx="12" cy="16.2" r=".6"/>',
  };
  const svg = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`;
  const KINDS = [
    { code: 'auto', title: 'Автокредит (залог: авто)', name: 'Автокредит', icon: 'car' },
    { code: 'consumer', title: 'Потребительский без залога', name: 'Потребительский', icon: 'bag' },
    { code: 'mortgage', title: 'Ипотека (залог: жильё, в т. ч. Отбасы банк)', name: 'Ипотека', icon: 'house' },
    { code: 'property', title: 'Заём под залог имущества', name: 'Заём под залог', icon: 'key' },
    { code: 'installment', title: 'Рассрочка', name: 'Рассрочка', icon: 'calendar' },
    { code: 'mfo', title: 'МФО', name: 'МФО', icon: 'banknote' },
    { code: 'pawn', title: 'Ломбард', name: 'Ломбард', icon: 'diamond' },
    { code: 'other', title: 'Другое', name: 'Кредит', icon: 'doc' },
  ];
  const kindOf = (code) => KINDS.find((k) => k.code === code) || KINDS[KINDS.length - 1];

  // ---------- Хранилище: только этот браузер ----------
  const KEY = 'loan-advisor-web-v1';
  const emptyData = () => ({ schemaVersion: 1, welcomeSeen: false, budget: null, loans: [], plan: { prepays: [], main: null, modes: {} } });
  // storageOk = false — сохранённые данные не прочитались (повреждены или от более новой версии): поверх не пишем,
  // пока человек сам не удалит их в «Ещё» (как в iPhone, Store.swift).
  let storageOk = true;
  function readData() {
    let raw;
    try { raw = localStorage.getItem(KEY); } catch (err) { return emptyData(); }
    if (!raw) return emptyData();
    try {
      const d = JSON.parse(raw), e = emptyData();
      if (!d || typeof d !== 'object' || !(d.schemaVersion <= e.schemaVersion)) throw new Error('schema');
      const plan = { ...e.plan, ...(d.plan && typeof d.plan === 'object' ? d.plan : {}) };
      if (!Array.isArray(plan.prepays)) plan.prepays = [];
      plan.prepays = plan.prepays.filter((p) => p && Day.iso(p.date) && C.parseDec(p.amount));
      if (!plan.modes || typeof plan.modes !== 'object') plan.modes = {};
      const loans = (Array.isArray(d.loans) ? d.loans : []).filter((l) => l && typeof l.id === 'string' && Day.iso(l.asOf) && C.parseDec(l.amount));
      return { ...e, ...d, loans, plan };
    } catch (err) { storageOk = false; return emptyData(); }
  }
  let data = readData();
  function persist() {
    if (!storageOk) { notice('Не сохранено: старые данные не читаются. Удалите их в «Ещё» → «Удалить все данные».'); return false; }
    try { localStorage.setItem(KEY, JSON.stringify(data)); return true; }
    catch (err) { notice('Не удалось сохранить: браузер не даёт записать данные (например, в приватном режиме).'); return false; }
  }
  function notice(text) {
    let n = document.getElementById('notice');
    if (!n) { n = document.createElement('div'); n.id = 'notice'; n.setAttribute('role', 'alert'); document.body.appendChild(n); }
    n.textContent = text; n.className = 'show';
    clearTimeout(notice.t); notice.t = setTimeout(() => { n.className = ''; }, 5000);
  }
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2));
  const money = (s) => (s == null ? null : C.parseDec(s));
  const day = (s) => (s ? Day.iso(s) : null);
  const ds = (x) => (x == null ? null : x.toFixed());

  /** Ввод для расчётного модуля (как StoredLoan.input в iPhone). */
  function loanInput(l) {
    const extra = (money(l.insurance) || ZERO).plus(money(l.fee) || ZERO);
    const rate = money(l.ratePercent), r2 = money(l.raisedRatePercent);
    return { amount: money(l.amount), months: l.months, type: l.repayment === 'diff' ? 'diff' : 'annuity',
      rate: rate == null ? null : rate.div(100), payment: money(l.payment), issueDate: day(l.issueDate), nextPayment: day(l.nextPayment),
      lastPayment: day(l.lastPayment), balance: money(l.balance), asOf: day(l.asOf), monthlyExtra: extra, missedPayment: day(l.missedPayment),
      // Повышенная ставка «при условии» в график не входит: план — по обычной ставке (п. 6.4).
      rate2: r2 == null || l.raisedByCondition ? null : r2.div(100), rate2From: r2 == null || l.raisedByCondition ? null : day(l.raisedFrom) };
  }
  function summaryOf(l, t) { return C.loanPlan(loanInput(l), t || today()).summary; }

  /** Итоги по введённым кредитам (экраны 2 и 3). */
  function savedTotals(loans, t) {
    const items = loans.map((loan) => {
      try { return { loan, summary: summaryOf(loan, t), problem: null }; }
      catch (e) { return { loan, summary: null, problem: e.why || 'ошибка расчёта' }; }
    });
    const summaries = items.filter((i) => i.summary).map((i) => i.summary);
    const payments = items.filter((i) => i.summary && i.summary.payment).map((i) => i.summary.payment.plus(loanInput(i.loan).monthlyExtra));
    return { items, summaries, payments, debt: summaries.reduce((s, x) => s.plus(x.balance), ZERO),
      approx: summaries.some((s) => s.balanceEstimated) || summaries.length < items.length };
  }
  function budgetResult(payments) {
    const b = data.budget;
    if (!b || b.income == null) return null;
    return C.load(money(b.income), money(b.officialIncome), money(b.expenses) || ZERO, money(b.reserve), payments, payments);
  }

  // ---------- План по введённым кредитам (LivePlan) ----------
  function livePlan(t) {
    t = t || today();
    const entries = [], skipped = [];
    for (const loan of data.loans) {
      let s;
      try { s = summaryOf(loan, t); } catch (e) { skipped.push(loan); continue; }
      if (!(s.monthsLeft > 0) || !s.balance.gt(0) || !s.payment || !s.nextDate) { skipped.push(loan); continue; }
      const mode = data.plan.modes[loan.id] === 'payment' ? 'payment' : 'term';
      const inp = loanInput(loan);
      let rate = s.rate, raise = null, payment = s.payment;
      if (inp.rate2 != null && inp.rate2From) {
        let payDay = null;
        try { payDay = Math.max(...C.loanPlan(inp, t).rows.map((r) => r.date.day)); } catch (e) { /* без числа платежа */ }
        const pr = C.planRaise(inp.rate2, inp.rate2From, s.nextDate, payDay);
        if (pr === 'already') rate = inp.rate2;
        else {
          raise = pr;
          if (pr.month === 1 && inp.type === 'diff') {
            const o = s.balance, d = new D(pr.days), od = new D(pr.oldDays);
            const mixed = C.r2(o.times(s.rate.times(od).plus(inp.rate2.times(d.minus(od)))).div(d).div(12));
            payment = s.payment.minus(mixed.minus(C.r2(o.times(s.rate).div(12))));
          }
        }
      }
      entries.push({ loan, summary: s, next: s.nextDate, key: loan.id,
        plan: { name: loan.id, balance: s.balance, rate, payment, months: s.monthsLeft, fee: inp.monthlyExtra, mode, raise, diff: inp.type === 'diff' } });
    }
    const keys = new Set(entries.map((e) => e.key));
    const prepays = (data.plan.prepays || []).filter((p) => p.monthly || !Day.iso(p.date).lt(t))
      .map((p) => ({ ...p, target: p.target && keys.has(p.target) ? p.target : null }));
    const start = entries.length ? entries.map((e) => e.next).reduce((a, b) => (b.lt(a) ? b : a)) : t.addMonths(1, t.day);
    const monthOf = (d) => { let m = 1; while (m < 600 && start.addMonths(m - 1, start.day).lt(d)) m += 1; return m; };
    const pMonths = prepays.map((p) => monthOf(Day.iso(p.date)));
    const lp = {
      entries, skipped, prepays, today: t, start,
      isEmpty: entries.length === 0,
      hasDiff: entries.some((e) => e.loan.repayment === 'diff'),
      hasMine: prepays.some((p) => p.target != null),
      name: (key) => { const e = entries.find((x) => x.key === key); return e ? e.loan.name : ''; },
      monthDate: (m) => start.addMonths(m - 1, start.day),
      extras: (m) => prepays.map((p, k) => ((p.monthly ? m >= pMonths[k] : m === pMonths[k]) ? { amount: money(p.amount), target: p.target } : null)).filter(Boolean),
    };
    lp.mineTarget = (() => { const p = prepays.find((x) => x.target != null); return p ? lp.name(p.target) : null; })();
    lp.title = (s) => planTitle(s, s === 'mine' ? lp.mineTarget : null);
    lp.scenario = (s) => {
      const months = [];
      const result = C.planner(entries.map((e) => e.plan), lp.extras, s, { monthLog: (x) => { if (months.length < 3) months.push(x); } });
      return { strategy: s, title: lp.title(s), result, months };
    };
    lp.scenarios = () => (prepays.length === 0 ? [lp.scenario('none')]
      : ['none', 'expensive', 'small'].concat(lp.hasMine ? ['mine'] : []).map(lp.scenario));
    lp.main = (stored) => (!stored || !['none', 'expensive', 'small', 'mine'].includes(stored) || (stored === 'mine' && !lp.hasMine) ? 'none' : stored);
    lp.closeDate = (key, c) => { const e = entries.find((x) => x.key === key); return e ? e.next.addMonths(c - 1, e.next.day) : null; };
    lp.closing = (r) => entries.map((e) => {
      const c = r.closed[e.key];
      return { name: e.loan.name, date: c == null ? null : lp.closeDate(e.key, c), order: c == null ? Infinity : c };
    }).sort((a, b) => a.order - b.order);
    lp.lastDate = (r) => {
      if (r.months == null) return null;
      const ds2 = lp.closing(r).map((c) => c.date).filter(Boolean);
      return ds2.length ? ds2.reduce((a, b) => (b.gt(a) ? b : a)) : null;
    };
    lp.firstClose = (r) => { const v = Object.values(r.closed).filter((x) => x != null); return v.length ? Math.min(...v) : null; };
    return lp;
  }
  function planTitle(s, target) {
    return { none: 'Без досрочных погашений', expensive: 'Сначала дорогие', small: 'Сначала маленькие' }[s]
      || (target ? `Мой выбор: на ${target}` : 'Мой выбор');
  }

  // ---------- Кусочки разметки ----------
  const kv = (k, v, bold) => `<div class="kv${bold ? ' bold' : ''}"><span class="k">${esc(k)}</span><span class="v">${esc(v)}</span></div>`;
  const hl = (k, v, note) => `<div class="hl"><div class="line"><span>${esc(k)}</span><span class="v">${esc(v)}</span></div>${note ? `<p class="caption">${esc(note)}</p>` : ''}</div>`;
  const cap = (t, cls) => `<p class="caption${cls ? ' ' + cls : ''}">${esc(t)}</p>`;
  const warnBox = (title, text) => `<div class="card warn tight"><div class="title">${esc(title)}</div><p>${esc(text)}</p></div>`;
  const footnote = (t) => `<p class="footnote">${esc(t)}</p>`;
  function top(title, opts) {
    opts = opts || {};
    return `<div class="top${opts.back ? ' small' : ''}">${opts.back ? `<button class="back" data-back aria-label="Назад">‹</button>` : ''}<h1>${esc(title)}</h1>${opts.trailing || ''}</div>`;
  }
  function field(id, title, value, o) {
    o = o || {};
    const type = o.type || 'text';
    const mode = o.mode ? ` inputmode="${o.mode}"` : '';
    return `<label class="field"><span>${esc(title)}</span><input id="${esc(id)}" name="${esc(id)}" type="${type}"${mode} value="${esc(value)}"${o.placeholder ? ` placeholder="${esc(o.placeholder)}"` : ''}${o.disabled ? ' disabled' : ''} autocomplete="off"${type === 'text' && o.mode ? ' enterkeyhint="done"' : ''}>${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</label>`;
  }
  const seg = (name, options, value) => `<div class="seg${options.length > 4 ? ' many' : ''}" role="group">${options.map(([v, l]) => `<button type="button" data-seg="${name}" data-val="${esc(v)}" class="${String(v) === String(value) ? 'on' : ''}" aria-pressed="${String(v) === String(value)}">${esc(l)}</button>`).join('')}</div>`;
  const select = (id, title, options, value) => `<label class="field"><span>${esc(title)}</span><select id="${esc(id)}">${options.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const check = (id, title, on) => `<label class="check"><input type="checkbox" id="${esc(id)}"${on ? ' checked' : ''}><span>${esc(title)}</span></label>`;
  const errorsBox = (errs) => (errs && errs.length ? `<div class="errors">${errs.map((e) => `<p>${esc(e)}</p>`).join('')}</div>` : '');
  const numMode = 'numeric', decMode = 'decimal';

  // ---------- Маршруты ----------
  const screen = $('#screen'), tabs = $('#tabs');
  let current = null;
  function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
  let sessionHistory = 0;
  function back(fallback) { if (sessionHistory > 0) history.back(); else go(fallback); }
  window.addEventListener('hashchange', () => { sessionHistory += 1; render(); });
  screen.addEventListener('click', (ev) => { if (ev.target.closest('[data-back]')) back((current && current.backTo) || '#/loans'); });

  function renderTabs(active) {
    const items = [['#/loans', 'loans', 'Кредиты'], ['#/plan', 'plan', 'План'], ['#/new', 'plus', 'Новый кредит'], ['#/more', 'more', 'Ещё']];
    tabs.innerHTML = `<div class="inner">${items.map(([h, i, l]) => `<a href="${h}" class="${active === h ? 'on' : ''}"${active === h ? ' aria-current="page"' : ''}>${svg(i)}<span>${l}</span></a>`).join('')}</div>`;
  }

  function render() {
    try { route(); } catch (err) {
      console.error(err);
      tabs.classList.remove('hidden'); renderTabs('#/more');
      screen.innerHTML = `${top('Что-то пошло не так')}<div class="card">${cap('Не получилось показать экран. Попробуйте другой раздел или удалите данные в «Ещё».')}</div>`;
    }
  }
  function route() {
    const h = location.hash || '';
    if (!data.welcomeSeen && !h.startsWith('#/more')) return show(welcomeScreen(), null);
    const parts = h.replace(/^#\/?/, '').split('/');
    let s, tab;
    switch (parts[0]) {
      case 'loan': s = loanFormScreen(parts[1] === 'new' ? null : parts[1]); tab = '#/loans'; break;
      case 'card': s = loanCardScreen(decodeURIComponent(parts[1] || '')); tab = '#/loans'; break;
      case 'penalty': s = penaltyScreen(decodeURIComponent(parts[1] || '')); tab = '#/loans'; break;
      case 'budget': s = budgetScreen(); tab = '#/loans'; break;
      case 'plan': s = parts[1] === 'prepay' ? prepayScreen() : planScreen(); tab = '#/plan'; break;
      case 'new': s = newLoanScreen(); tab = '#/new'; break;
      case 'more': s = parts[1] === 'about' ? aboutScreen() : parts[1] === 'norms' ? normsScreen() : moreScreen(); tab = '#/more'; break;
      default: s = loansScreen(); tab = '#/loans';
    }
    show(s, tab);
  }
  function show(s, tab) {
    if (current && current.destroy) current.destroy();
    current = s;
    screen.innerHTML = (TODAY_OVERRIDE ? `<div class="test-date">Проверочный режим: «сегодня» = ${Fmt.date(TODAY_OVERRIDE)}</div>` : '')
      + (!storageOk ? warnBox('Данные не прочитались', 'Сохранённые данные повреждены или записаны другой версией. Мы их не трогаем. Чтобы начать заново, откройте «Ещё» → «Удалить все данные».') : '')
      + s.html;
    if (tab) { tabs.classList.remove('hidden'); renderTabs(tab); } else tabs.classList.add('hidden');
    if (s.bind) s.bind(screen);
    window.scrollTo(0, 0);
  }

  // ---------- Приветствие ----------
  function welcomeScreen() {
    return {
      html: `<div class="welcome">
        <img class="logo" src="icons/icon-192.png" alt="">
        <h1>Кредитный помощник</h1>
        <ul>
          <li>Покажет, как быстрее закрыть кредиты и сколько сэкономить.</li>
          <li>Посчитает, какой новый кредит вам по силам и когда.</li>
          <li>Без регистрации. Данные хранятся только на этом телефоне.</li>
        </ul>
        <div class="card warn tight"><p>Расчёты ориентировочные, это не решение банка. Для Казахстана, в тенге. Для взрослых 18+.</p></div>
        <button class="primary" id="start">Начать</button>
        <button class="secondary" id="demo">Посмотреть на примере</button>
      </div>`,
      bind(el) {
        $('#start', el).addEventListener('click', () => { data.welcomeSeen = true; persist(); go('#/loans'); });
        $('#demo', el).addEventListener('click', () => { fillExample(); data.welcomeSeen = true; persist(); go('#/loans'); });
      },
    };
  }

  /** Пример: три кредита и бюджет, даты — от сегодняшнего дня. */
  function fillExample() {
    const t = today();
    const iso = (d) => d.toString();
    const base = { asOf: iso(t), payment: null, nextPayment: null, lastPayment: null, balance: null, insurance: null, fee: null,
      raisedRatePercent: null, raisedFrom: null, missedPayment: null, overdueSum: null };
    data.loans = [
      { ...base, id: newId(), name: 'Автокредит', kind: 'auto', amount: '6000000', months: 60, ratePercent: '20', repayment: 'annuity', issueDate: iso(t.addMonths(-12)) },
      { ...base, id: newId(), name: 'Потребительский', kind: 'consumer', amount: '1500000', months: 36, ratePercent: '24', repayment: 'annuity', issueDate: iso(t.addMonths(-6)) },
      { ...base, id: newId(), name: 'Рассрочка', kind: 'installment', amount: '360000', months: 12, ratePercent: '0', repayment: 'annuity', issueDate: iso(t.addMonths(-2)) },
    ];
    data.budget = { income: '900000', officialIncome: '800000', expenses: '300000', reserve: '50000' };
    data.plan = { prepays: [{ id: newId(), amount: '50000', date: iso(t), monthly: true, target: null }], main: null, modes: {} };
  }

  // ---------- Экран 2. Мои кредиты ----------
  function loansScreen() {
    const t = today();
    const tot = savedTotals(data.loans, t);
    const r = budgetResult(tot.payments);
    let reordering = false;
    const add = `<button class="round-btn" id="add" aria-label="Добавить кредит">+</button>`;
    function body() {
      if (!tot.items.length) {
        return `${top('Мои кредиты', { trailing: add })}
          <div class="card"><div class="tile t56">${svg('loans')}</div>
            <div class="section h20">Кредитов пока нет</div>
            <p class="label m0">Добавьте кредит: хватит суммы, срока и ставки или платежа. Данные хранятся только на этом телефоне.</p>
            <button class="primary" data-go="#/loan/new">Добавить кредит</button>
            <button class="secondary" id="example">Заполнить примером</button></div>
          ${footnote('Расчёт ориентировочный, не решение банка')}`;
      }
      const share = r && r.sharePercent != null ? kv('Доля от офиц. дохода', Fmt.percent(r.sharePercent, 0)) : '';
      const totals = `<div class="card tint tight"><div class="label">Общий остаток долга</div>
        <div class="big num">${esc((tot.approx ? '≈ ' : '') + Fmt.money(tot.debt))}</div><div class="divider"></div>
        ${kv('Платёж в месяц', Fmt.money(tot.payments.reduce((s, x) => s.plus(x), ZERO)), true)}
        ${tot.summaries.length < tot.items.length ? cap('Не учтены кредиты, которые не получилось посчитать.', 'danger') : ''}${share}</div>`;
      const budget = r
        ? `<a class="card soft tight" href="#/budget"><div class="semi">${r.deficit.gt(0) ? 'Дефицит бюджета' : 'Свободно в бюджете'}</div>
            <div class="between"><span class="mid num${r.deficit.gt(0) ? ' danger-text' : ''}">${esc(Fmt.money(r.deficit.gt(0) ? r.deficit : r.free))}</span><span class="chev">›</span></div>
            ${cap('Можно направить на досрочное погашение. Доход − расходы − платежи по кредитам − резерв.')}<span class="link">Изменить бюджет</span></a>`
        : `<a class="card soft tight" href="#/budget"><div class="between"><span class="semi">Бюджет</span><span class="chev">›</span></div>
            ${cap('Укажите доход и расходы — посчитаем, сколько свободно в месяц и долю платежей от дохода.')}<span class="link">Заполнить бюджет</span></a>`;
      const w = warnings(tot, r, t);
      const list = tot.items.map((item, idx) => (reordering ? reorderRow(item.loan, idx, tot.items.length) : loanRow(item, t))).join('');
      return `${top('Мои кредиты', { trailing: add })}${totals}${budget}${w.length ? warnBox('Предупреждения', w.join('\n\n')) : ''}
        <div class="row-head"><h2>Кредиты</h2>${tot.items.length > 1 ? `<button class="link" id="reorder">${reordering ? 'Готово' : 'Изменить порядок'}</button>` : ''}<span class="pill" aria-label="Кредитов: ${tot.items.length}">${tot.items.length}</span></div>
        ${list}<button class="primary" data-go="#/plan">Построить план</button>${footnote('Расчёт ориентировочный, не решение банка')}`;
    }
    const s = {
      html: body(),
      bind(el) {
        const rebind = () => { el.innerHTML = body(); s.bind(el); };
        $$('[data-go]', el).forEach((b) => b.addEventListener('click', () => go(b.dataset.go)));
        const a = $('#add', el); if (a) a.addEventListener('click', () => go('#/loan/new'));
        const ex = $('#example', el); if (ex) ex.addEventListener('click', () => { fillExample(); persist(); render(); });
        const ro = $('#reorder', el); if (ro) ro.addEventListener('click', () => { reordering = !reordering; rebind(); });
        $$('[data-move]', el).forEach((b) => b.addEventListener('click', () => {
          const [id, step] = [b.dataset.id, Number(b.dataset.move)];
          const i = data.loans.findIndex((l) => l.id === id), j = i + step;
          if (i < 0 || j < 0 || j >= data.loans.length) return;
          [data.loans[i], data.loans[j]] = [data.loans[j], data.loans[i]];
          persist();
          tot.items.splice(0, tot.items.length, ...savedTotals(data.loans, t).items);
          rebind();
        }));
      },
    };
    return s;
  }

  function warnings(tot, r, t) {
    const w = [];
    if (r) {
      if (r.deficit.gt(0)) w.push(`Расходы больше доходов на ${Fmt.money(r.deficit)}. Новый кредит увеличит дефицит.`);
      if (r.sharePercent != null && r.sharePercent.gt(50)) w.push('Платежи больше половины официального дохода. Это выше нормы Нацбанка, банк может отказать в новом кредите.');
      if (!data.budget || data.budget.officialIncome == null) w.push('Без официального дохода нельзя оценить предел 50%.');
    }
    const overdue = tot.items.filter((i) => i.loan.missedPayment).map((i) => [i.loan.name, Math.max(t.minus(Day.iso(i.loan.missedPayment)), 0)]);
    if (overdue.some((o) => o[1] > 30)) w.push('По закону при просрочке больше 30 дней банк не выдаёт новый кредит (Закон о банках, ст. 58 п. 16).');
    if (overdue.length && !overdue.some((o) => o[1] > 30)) w.push(`Есть просрочка: ${overdue.map((o) => o[0]).join(', ')}. Уточните сумму к погашению в банке; в расчётах она не учтена.`);
    const rated = tot.items.filter((i) => i.summary).map((i) => [i.loan, i.summary.rate]);
    if (rated.length > 1) {
      const topR = rated.reduce((a, b) => (b[1].gt(a[1]) ? b : a));
      if (['mfo', 'pawn'].includes(topR[0].kind) && rated.filter((x) => x[1].eq(topR[1])).length === 1) w.push(`У займа «${topR[0].name}» самая высокая ставка среди ваших кредитов.`);
    }
    for (const i of tot.items) if (i.problem === 'Платёж не покрывает проценты') w.push(`«${i.loan.name}»: платёж не покрывает проценты, долг не уменьшается.`);
    return w;
  }

  function loanRow(item, t) {
    const loan = item.loan, k = kindOf(loan.kind), s = item.summary;
    const head = (sub) => `<div class="head"><div class="tile">${svg(k.icon)}</div><div class="grow"><div class="name">${esc(loan.name)}</div><div class="subtitle">${esc(sub)}</div></div><span class="chev">›</span></div>`;
    let inner;
    if (!s) {
      inner = head(`Срок ${loan.months} мес.`) + kv('Расчёт', item.problem === 'Платёж не покрывает проценты' ? 'Платёж не покрывает проценты' : 'Проверьте данные кредита');
    } else {
      const rate = (s.rateFromPayment ? '≈ ' : '') + Fmt.percent(s.rate.times(100), s.rateFromPayment ? 2 : 1);
      const sub = `Ставка ${rate} · Срок ${loan.months} мес.`;
      if (!s.payment) inner = head(sub) + kv('Остаток', Fmt.money(ZERO)) + kv('Статус', 'Погашен по графику');
      else {
        const ap = s.balanceEstimated ? '≈ ' : '';
        inner = head(sub) + kv('Остаток', ap + Fmt.money(s.balance)) + kv('Ежемесячный платёж', Fmt.money(s.payment)) + kv('Ближайший платёж', Fmt.date(s.nextDate))
          + hl('Переплата по кредиту', ap + Fmt.money(s.overpayLeft));
        if (loan.missedPayment) inner += `<div class="overdue">Просрочка ${Math.max(t.minus(Day.iso(loan.missedPayment)), 0)} дн.</div>`;
      }
    }
    const id = encodeURIComponent(loan.id);
    return `<a class="loan" href="#/${s ? 'card' : 'loan'}/${id}">${inner}</a>`
      + (loan.missedPayment ? `<a class="penalty-link between" href="#/penalty/${id}"><span>Сколько может набежать пени</span><span>›</span></a>` : '');
  }
  function reorderRow(loan, idx, count) {
    return `<div class="reorder"><div class="tile t40">${svg(kindOf(loan.kind).icon)}</div><span class="name">${esc(loan.name)}</span>
      <button data-move="-1" data-id="${esc(loan.id)}" ${idx === 0 ? 'disabled' : ''} aria-label="Выше">↑</button>
      <button data-move="1" data-id="${esc(loan.id)}" ${idx === count - 1 ? 'disabled' : ''} aria-label="Ниже">↓</button></div>`;
  }

  // ---------- Экран 4.2. Кредит: ввод и правка ----------
  function draftOf(loan) {
    const m = (x) => (x == null ? '' : Fmt.input(new D(x)));
    if (!loan) {
      return { kind: 'auto', name: '', amount: '', term: '', byPayment: false, rate: '', payment: '', repayment: 'annuity', issueDate: '', nextDate: '',
        lastDate: '', byMonthsLeft: false, monthsLeft: '', balance: '', insurance: '', fee: '', raisedRate: '', raisedFrom: '', raisedByCondition: false,
        raisedDelay: '', condition: '', overdue: false,
        missedDate: '', overdueSum: '' };
    }
    return { kind: kindOf(loan.kind).code, name: loan.name, amount: m(loan.amount), term: String(loan.months), byPayment: loan.ratePercent == null,
      rate: m(loan.ratePercent), payment: m(loan.payment), repayment: loan.repayment === 'diff' ? 'diff' : 'annuity', issueDate: loan.issueDate || '',
      nextDate: loan.nextPayment || '', lastDate: loan.lastPayment || '', byMonthsLeft: false, monthsLeft: '', balance: m(loan.balance),
      insurance: m(loan.insurance), fee: m(loan.fee), raisedRate: m(loan.raisedRatePercent), raisedFrom: loan.raisedFrom || '',
      raisedByCondition: !!loan.raisedByCondition, raisedDelay: loan.raisedDelayDays == null ? '' : String(loan.raisedDelayDays),
      condition: loan.raisedCondition || '',
      overdue: !!loan.missedPayment, missedDate: loan.missedPayment || '', overdueSum: m(loan.overdueSum) };
  }

  function loanFormScreen(id) {
    const editing = id ? data.loans.find((l) => l.id === id) : null;
    if (id && !editing) return { html: `${top('Кредит', { back: true })}<div class="card">${cap('Кредит не найден.')}</div>`, backTo: '#/loans' };
    const d = draftOf(editing);
    let expanded = !!editing && !!(d.issueDate || d.nextDate || d.lastDate || d.balance || d.insurance || d.fee || d.raisedRate || d.overdue);
    let errors = [];
    const isInst = () => d.kind === 'installment';

    function defaultName() {
      const base = kindOf(d.kind).name;
      const taken = new Set(data.loans.filter((l) => !editing || l.id !== editing.id).map((l) => l.name));
      if (!taken.has(base)) return base;
      let k = 2; while (taken.has(`${base} ${k}`)) k += 1;
      return `${base} ${k}`;
    }

    /** Проверка ввода (п. 20.2–20.4) и кредит для сохранения. */
    function build() {
      const e = [], t = today();
      const date = (s, title) => { if (!s) return null; const v = Day.iso(s); if (!v) e.push(`«${title}»: укажите дату.`); return v; };
      const mon = (s, title) => { if (!String(s).trim()) return null; const v = Fmt.parse(s); if (v == null || v.lt(0)) { e.push(`«${title}»: введите число.`); return null; } return v; };
      const amount = Fmt.parse(d.amount);
      if (!amount || !amount.gt(0)) e.push('Укажите сумму кредита.');
      const months = parseInt10(d.term);
      if (!(months >= 1 && months <= 360)) e.push('Срок — от 1 до 360 месяцев.');
      let ratePercent = null, payment = null;
      if (d.byPayment) {
        payment = Fmt.parse(d.payment);
        if (!payment || !payment.gt(0)) { payment = null; e.push('Укажите ежемесячный платёж.'); }
        else { const rf = rateFromPayment(); if (rf && rf.value && rf.value.gte(5)) e.push('Проверьте платёж и срок: ставка получается больше 500%.'); }
      } else if (isInst()) ratePercent = ZERO;
      else {
        ratePercent = Fmt.parse(d.rate);
        if (ratePercent == null || ratePercent.lt(0) || ratePercent.gt(500)) { ratePercent = null; e.push('Ставка — от 0 до 500% годовых.'); }
      }
      const issue = date(d.issueDate, 'Дата выдачи');
      if (issue && issue.gt(t)) e.push('Кредит ещё не выдан: дата выдачи позже сегодняшней.');
      const next = date(d.nextDate, 'Ближайший платёж');
      if (next && next.lt(t) && !(editing && editing.nextPayment === d.nextDate)) e.push('«Ближайший платёж» уже прошёл: укажите следующую дату платежа.');
      let last = null;
      if (d.byMonthsLeft) {
        if (String(d.monthsLeft).trim()) {
          const m = parseInt10(d.monthsLeft);
          if (m >= 1 && m <= 360) { if (next) last = next.addMonths(m - 1, next.day); else e.push('Чтобы посчитать по числу месяцев, укажите ближайший платёж.'); }
          else e.push('«Осталось месяцев» — от 1 до 360.');
        }
      } else last = date(d.lastDate, 'Последний платёж');
      if (next && last && last.lt(next)) e.push('Последний платёж раньше ближайшего.');
      const balance = mon(d.balance, 'Текущий остаток'), insurance = mon(d.insurance, 'Страховка в мес.'), fee = mon(d.fee, 'Комиссия в мес.');
      let raised = null, raisedFrom = null, raisedDelay = null;
      if (String(d.raisedRate).trim()) {
        raised = Fmt.parse(d.raisedRate);
        if (raised == null || raised.lt(0) || raised.gt(500)) { raised = null; e.push('Повышенная ставка — от 0 до 500%.'); }
        if (d.raisedByCondition) {
          raisedDelay = parseInt10(d.raisedDelay);
          if (raisedDelay == null) e.push('«Через дней после события» — целое число.');
        } else if (!d.raisedFrom) e.push('Укажите, с какой даты действует повышенная ставка.');
        else raisedFrom = date(d.raisedFrom, 'Действует с');
      }
      let missed = null, overdueSum = null;
      if (d.overdue) {
        if (!d.missedDate) e.push('Укажите дату пропущенного платежа.');
        missed = date(d.missedDate, 'Дата пропущенного платежа');
        if (missed && missed.gt(t)) e.push('Дата пропущенного платежа ещё не наступила.');
        overdueSum = mon(d.overdueSum, 'Сумма просрочки');
      }
      if (e.length) return { loan: null, errors: e };
      const loan = {
        id: editing ? editing.id : newId(), name: d.name.trim() || defaultName(), kind: d.kind, amount: ds(amount), months,
        ratePercent: ds(ratePercent), payment: ds(payment), repayment: d.repayment, issueDate: issue ? issue.toString() : null,
        nextPayment: next ? next.toString() : null, lastPayment: last ? last.toString() : null, balance: ds(balance), asOf: t.toString(),
        insurance: ds(insurance), fee: ds(fee), raisedRatePercent: ds(raised), raisedFrom: raised && raisedFrom ? raisedFrom.toString() : null,
        raisedByCondition: raised == null ? null : d.raisedByCondition, raisedDelayDays: raised == null ? null : raisedDelay,
        raisedCondition: raised == null || !d.raisedByCondition || !d.condition.trim() ? null : d.condition.trim(),
        missedPayment: missed ? missed.toString() : null, overdueSum: ds(overdueSum),
      };
      // Залог задаётся на экране пени; в форме его нет — сохраняем, пока вид кредита тот же.
      if (editing && editing.kind === loan.kind && editing.pledge) loan.pledge = editing.pledge;
      // День ввода при правке (как в iPhone): не сдвигаем, если остаток или сумма, срок и даты не менялись.
      if (editing && !Day.iso(editing.asOf).gt(t)) {
        const same = (a, b) => (a == null && b == null) || (a != null && b != null && new D(a).eq(new D(b)));
        const keep = loan.balance != null ? same(editing.balance, loan.balance)
          : editing.balance == null && same(editing.amount, loan.amount) && editing.months === loan.months && editing.issueDate === loan.issueDate
            && editing.nextPayment === loan.nextPayment && editing.lastPayment === loan.lastPayment;
        if (keep) loan.asOf = editing.asOf;
      }
      try { summaryOf(loan, t); } catch (err) {
        const why = err.why || '';
        if (why === 'Платёж не гасит долг') return { loan: null, errors: ['Платёж не гасит долг: проверьте платёж и срок.'] };
        if (why === 'Платёж не покрывает проценты') return { loan: null, errors: ['Платёж не покрывает проценты, долг не уменьшается: проверьте остаток и платёж.'] };
        return { loan: null, errors: [why ? `Проверьте данные: ${why}.` : 'Проверьте данные кредита.'] };
      }
      return { loan, errors: [] };
    }

    function rateFromPayment() {
      const s = Fmt.parse(d.amount), n = parseInt10(d.term), a = Fmt.parse(d.payment);
      if (!d.byPayment || !s || !s.gt(0) || !(n >= 1 && n <= 360) || !a || !a.gt(0)) return null;
      return { value: C.rateByPayment(s, a, n, d.repayment) };
    }
    function calcValue() {
      const s = Fmt.parse(d.amount), n = parseInt10(d.term);
      if (!s || !s.gt(0) || !(n >= 1 && n <= 360)) return '—';
      if (d.byPayment) {
        const rf = rateFromPayment();
        if (!rf) return '—';
        if (rf.value == null) return 'Платёж не гасит долг';
        if (rf.value.gte(5)) return 'Проверьте платёж и срок';
        return '≈ ' + Fmt.percent(rf.value.times(100), 2);
      }
      const r = isInst() ? ZERO : Fmt.parse(d.rate);
      if (r == null || r.lt(0) || r.gt(500)) return '—';
      const i = r.div(100);
      const first = d.repayment === 'annuity' ? C.annuity(s, i, n) : Fmt.rounded(s.div(n).plus(s.times(i).div(12)), 2);
      return Fmt.money(first);
    }
    function rateWarning() {
      const rf = rateFromPayment();
      if (['mfo', 'pawn'].includes(d.kind) || !rf || rf.value == null || !rf.value.gt(new D('0.56'))) return '';
      return cap('Проверьте: возможно, в платёж вошла страховка.', 'warn');
    }
    function balancePreview() {
      const b = build();
      if (!b.loan) return hl('Остаток на сегодня', '—');
      let s; try { s = summaryOf(b.loan); } catch (e) { return hl('Остаток на сегодня', '—'); }
      const note = !d.issueDate && !String(d.balance).trim() ? 'Укажите дату выдачи, чтобы остаток был точнее.' : s.balanceEstimated ? 'Посчитан по графику. Сверьте с банком.' : null;
      return hl('Остаток на сегодня', (s.balanceEstimated ? '≈ ' : '') + Fmt.money(s.balance), note);
    }
    function overdueDays() {
      const m = Day.iso(d.missedDate || '');
      if (!m) return '';
      const days = today().minus(m);
      return days > 0 ? `<div class="overdue caption danger">Просрочка ${days} дн.</div>` : '';
    }

    function body() {
      const kinds = KINDS.map((k) => [k.code, k.title]);
      const main = `<div class="card">
          ${field('f-name', 'Название (необязательно)', d.name, { placeholder: kindOf(d.kind).name })}
          ${select('f-kind', 'Вид', kinds, d.kind)}
        </div>
        <div class="card">
          <div class="pair">${field('f-amount', 'Сумма кредита, ₸', d.amount, { mode: numMode })}${field('f-term', 'Срок, мес.', d.term, { mode: numMode })}</div>
          <p class="sub">Что знаете</p>
          ${seg('byPayment', [['false', 'Ставку'], ['true', 'Ежемесячный платёж']], String(d.byPayment))}
          ${d.byPayment
            ? field('f-payment', 'Ежемесячный платёж, ₸', d.payment, { mode: numMode, hint: d.repayment === 'diff' ? 'Первый платёж по графику. Ставку посчитаем сами.' : 'По графику, без страховки и комиссии. Ставку посчитаем сами.' })
            : field('f-rate', 'Ставка, % годовых', isInst() ? '0' : d.rate, { mode: decMode, disabled: isInst() })}
          <p class="sub">Тип погашения</p>
          ${seg('repayment', [['annuity', 'Аннуитет'], ['diff', 'Равными долями']], d.repayment)}
          ${cap('Если платёж каждый месяц уменьшается — равными долями.')}
          <div id="calc-value"></div>
        </div>
        <button class="link center" id="toggle-extra">${expanded ? 'Скрыть «Дополнительно»' : 'Дополнительно (если знаете)'}</button>`;
      const extra = !expanded ? '' : `<div class="card">
          ${cap('Заполните, если знаете. Пусто — посчитаем сами.')}
          <div class="pair">${field('f-issue', 'Дата выдачи', d.issueDate, { type: 'date' })}${field('f-next', 'Ближайший платёж', d.nextDate, { type: 'date' })}</div>
          ${d.byMonthsLeft ? field('f-left', 'Осталось месяцев', d.monthsLeft, { mode: numMode, placeholder: '—' }) : field('f-last', 'Последний платёж', d.lastDate, { type: 'date' })}
          <button class="link" id="toggle-left">${d.byMonthsLeft ? 'Ввести дату последнего платежа' : 'Не знаю дату — ввести, сколько месяцев осталось'}</button>
          <div id="balance-preview"></div>
          ${field('f-balance', 'Текущий остаток, ₸ (если знаете точно)', d.balance, { mode: numMode, placeholder: '—' })}
          <div class="pair">${field('f-ins', 'Страховка в мес., ₸', d.insurance, { mode: numMode, placeholder: '—' })}${field('f-fee', 'Комиссия в мес., ₸', d.fee, { mode: numMode, placeholder: '—' })}</div>
          <p class="sub">Повышенная ставка (если есть)</p>
          ${seg('raisedBy', [['false', 'С даты'], ['true', 'При условии']], String(d.raisedByCondition))}
          <div class="pair">${field('f-raised', 'Повышенная ставка, %', d.raisedRate, { mode: decMode, placeholder: '—' })}${d.raisedByCondition
            ? field('f-delay', 'Через дней после события', d.raisedDelay, { mode: numMode })
            : field('f-raised-from', 'Действует с', d.raisedFrom, { type: 'date' })}</div>
          ${d.raisedByCondition ? field('f-cond', 'Условие', d.condition, { placeholder: 'Например, увольнение из компании',
            hint: 'План считаем по обычной ставке. В карточке покажем, что будет, если условие наступит.' }) : ''}
          ${check('f-overdue', 'Есть просрочка', d.overdue)}
          ${d.overdue ? `<div class="pair">${field('f-missed', 'Дата пропущенного платежа', d.missedDate, { type: 'date' })}${field('f-osum', 'Сумма просрочки, ₸', d.overdueSum, { mode: numMode, placeholder: 'платёж' })}</div><div class="between"><div id="overdue-days"></div>${editing
            ? `<a class="link" href="#/penalty/${encodeURIComponent(editing.id)}">Сколько может набежать пени</a>`
            : cap('Пени можно посчитать после сохранения.')}</div>` : ''}
        </div>`;
      return `${top(editing ? 'Кредит' : 'Заполнить вручную', { back: true })}${main}${extra}<div id="errors">${errorsBox(errors)}</div>
        <button class="primary" id="save">Сохранить</button>${editing ? '<button class="danger-btn" id="delete">Удалить кредит</button>' : ''}
        ${footnote('Данные хранятся только на этом телефоне')}`;
    }
    function update(el) {
      const cv = $('#calc-value', el);
      if (cv) cv.innerHTML = hl(d.byPayment ? 'Ставка' : d.repayment === 'diff' ? 'Первый платёж' : 'Ежемесячный платёж', calcValue()) + rateWarning();
      const bp = $('#balance-preview', el); if (bp) bp.innerHTML = balancePreview();
      const od = $('#overdue-days', el); if (od) od.innerHTML = overdueDays();
    }
    const map = { 'f-name': 'name', 'f-amount': 'amount', 'f-term': 'term', 'f-payment': 'payment', 'f-rate': 'rate', 'f-issue': 'issueDate', 'f-next': 'nextDate',
      'f-left': 'monthsLeft', 'f-last': 'lastDate', 'f-balance': 'balance', 'f-ins': 'insurance', 'f-fee': 'fee', 'f-raised': 'raisedRate',
      'f-raised-from': 'raisedFrom', 'f-delay': 'raisedDelay', 'f-cond': 'condition', 'f-missed': 'missedDate', 'f-osum': 'overdueSum' };
    const s = {
      html: body(), backTo: '#/loans',
      bind(el) {
        const rerender = () => { el.innerHTML = body(); s.bind(el); };
        Object.keys(map).forEach((fid) => { const inp = $('#' + fid, el); if (inp) inp.addEventListener('input', () => { d[map[fid]] = inp.value; update(el); }); });
        $('#f-kind', el).addEventListener('change', (ev) => { d.kind = ev.target.value; rerender(); });
        $$('[data-seg]', el).forEach((b) => b.addEventListener('click', () => {
          if (b.dataset.seg === 'byPayment') d.byPayment = b.dataset.val === 'true';
          else if (b.dataset.seg === 'raisedBy') d.raisedByCondition = b.dataset.val === 'true';
          else d.repayment = b.dataset.val;
          rerender();
        }));
        $('#toggle-extra', el).addEventListener('click', () => { expanded = !expanded; rerender(); });
        const tl = $('#toggle-left', el); if (tl) tl.addEventListener('click', () => { d.byMonthsLeft = !d.byMonthsLeft; rerender(); });
        const ov = $('#f-overdue', el); if (ov) ov.addEventListener('change', () => { d.overdue = ov.checked; rerender(); });
        $('#save', el).addEventListener('click', () => {
          const b = build();
          if (!b.loan) { errors = b.errors; $('#errors', el).innerHTML = errorsBox(errors); $('#errors', el).scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
          const i = data.loans.findIndex((l) => l.id === b.loan.id);
          if (i >= 0) data.loans[i] = b.loan; else data.loans.push(b.loan);
          if (!persist()) { errors = ['Не удалось сохранить: браузер не даёт записать данные (например, приватный режим).']; $('#errors', el).innerHTML = errorsBox(errors); return; }
          if (editing) back('#/card/' + encodeURIComponent(editing.id)); else go('#/loans');
        });
        const del = $('#delete', el);
        if (del) del.addEventListener('click', () => {
          if (!window.confirm(`Удалить кредит «${editing.name}»? Данные кредита будут стёрты с телефона. Отменить нельзя.`)) return;
          data.loans = data.loans.filter((l) => l.id !== editing.id);
          data.plan.prepays = data.plan.prepays.map((p) => (p.target === editing.id ? { ...p, target: null } : p));
          delete data.plan.modes[editing.id];
          persist(); go('#/loans');
        });
        update(el);
      },
    };
    return s;
  }

  // ---------- Экран 3. Бюджет ----------
  function budgetScreen() {
    const b = data.budget || {};
    const m = (x) => (x == null ? '' : Fmt.input(new D(x)));
    const f = { income: m(b.income), official: m(b.officialIncome), expenses: m(b.expenses), reserve: m(b.reserve) };
    const payments = savedTotals(data.loans).payments;
    let errors = [];
    function result() {
      const inc = Fmt.parse(f.income), exp = Fmt.parse(f.expenses);
      if (inc == null || exp == null) return null;
      return C.load(inc, Fmt.parse(f.official), exp, Fmt.parse(f.reserve), payments, payments);
    }
    function resultHtml() {
      const r = result();
      const title = r && r.deficit.gt(0) ? 'Дефицит' : 'Свободный платёж';
      const v = r ? Fmt.money(r.deficit.gt(0) ? r.deficit : r.free) : '—';
      return `${kv('Платежи по кредитам', Fmt.money(payments.reduce((s, x) => s.plus(x), ZERO)))}
        <div class="between"><span class="semi">${title}</span><span class="mid num accent-text">${esc(v)}</span></div>
        ${Fmt.parse(f.official) == null && f.income ? cap('Без официального дохода нельзя оценить предел 50%.') : ''}`;
    }
    const s = {
      html: `${top('Бюджет в месяц', { back: true })}
        <div class="card">
          ${field('b-income', 'Доход в месяц, ₸', f.income, { mode: numMode, hint: 'Всё, что вы получаете: зарплата, подработка и т. п.' })}
          ${field('b-official', 'Официальный доход, среднее за 6 мес., ₸', f.official, { mode: numMode, placeholder: 'Не знаю', hint: 'По нему банки считают норму КДН.' })}
          ${field('b-expenses', 'Обязательные расходы, ₸', f.expenses, { mode: numMode, hint: 'Жильё, еда, транспорт, связь. Без платежей по кредитам.' })}
          ${field('b-reserve', 'Резерв, ₸', f.reserve, { mode: numMode, placeholder: '0', hint: 'Сколько хотите оставлять «на всякий случай».' })}
        </div>
        <div class="card tint" id="b-result">${resultHtml()}</div><div id="errors"></div>
        <button class="primary" id="save">Сохранить</button>`,
      backTo: '#/loans',
      bind(el) {
        [['b-income', 'income'], ['b-official', 'official'], ['b-expenses', 'expenses'], ['b-reserve', 'reserve']].forEach(([id, k]) => {
          $('#' + id, el).addEventListener('input', (ev) => { f[k] = ev.target.value; $('#b-result', el).innerHTML = resultHtml(); });
        });
        $('#save', el).addEventListener('click', () => {
          const e = [];
          const mon = (v, title, req) => {
            if (!String(v).trim()) { if (req) e.push(`Укажите: ${title}.`); return null; }
            const x = Fmt.parse(v); if (x == null || x.lt(0)) { e.push(`«${title}»: введите число.`); return null; } return x;
          };
          const inc = mon(f.income, 'доход в месяц', true);
          if (inc && !inc.gt(0)) e.push('Доход в месяц должен быть больше нуля.');
          const off = mon(f.official, 'официальный доход', false), exp = mon(f.expenses, 'обязательные расходы (0, если их нет)', true), res = mon(f.reserve, 'резерв', false);
          errors = e;
          if (e.length) { $('#errors', el).innerHTML = errorsBox(e); return; }
          data.budget = { income: ds(inc), officialIncome: ds(off), expenses: ds(exp), reserve: ds(res) };
          persist(); back('#/loans');
        });
      },
    };
    return s;
  }

  // ---------- Экран 7. План погашения ----------
  function planScreen() {
    let selected = null;
    function body() {
      const lp = livePlan();
      if (lp.isEmpty) {
        return `${top('План погашения')}<div class="card"><div class="section">Пока нечего планировать</div>
          ${cap(data.loans.length ? 'Ни один кредит не удалось посчитать. Проверьте данные кредитов.' : 'Добавьте кредиты — покажем, как закрыть их быстрее и с меньшей переплатой.')}</div>
          <button class="primary" data-go="#/loans">К моим кредитам</button>${footnote('Ориентировочно, не решение банка')}`;
      }
      const list = lp.scenarios();
      const main = lp.main(data.plan.main);
      const cur = list.find((x) => x.strategy === (selected || main)) || list[0];
      const base = (list.find((x) => x.strategy === 'none') || {}).result;
      const baseOver = base ? base.overpay : null;
      const withEx = list.filter((x) => x.strategy !== 'none');
      const withOver = withEx.filter((x) => x.result.overpay != null);
      const best = withOver.length ? withOver.reduce((a, b) => (b.result.overpay.lt(a.result.overpay) ? b : a)).strategy : null;
      const firsts = withEx.map((x) => ({ strategy: x.strategy, month: lp.firstClose(x.result) })).filter((x) => x.month != null);
      const earliest = lp.prepays.length && firsts.length ? firsts.reduce((a, b) => (b.month < a.month ? b : a)) : null;
      const pp = lp.prepays[0];
      const ppText = pp ? Fmt.money(new D(pp.amount)) + (pp.monthly ? ' каждый месяц' : ' один раз') + (lp.prepays.length > 1 ? ` и ещё ${lp.prepays.length - 1}` : '') : 'Пока нет';
      const isMainSet = data.plan.main != null;
      const cards = list.map((sc) => {
        const saving = sc.strategy !== 'none' && baseOver && sc.result.overpay ? Fmt.short(baseOver.minus(sc.result.overpay)) : '—';
        const last = lp.lastDate(sc.result);
        const isMain = isMainSet && sc.strategy === main;
        const e = earliest && earliest.strategy === sc.strategy ? earliest.month : null;
        return `<button class="card${sc.strategy === cur.strategy ? ' selected' : ''}" data-sc="${sc.strategy}">
          <div class="sc-title"><span>${esc(sc.title)}</span>${sc.strategy === best && lp.prepays.length ? '<span class="badge">Выгоднее всего</span>' : ''}</div>
          ${isMain || e ? `<div class="badges">${isMain ? '<span class="badge filled">Основной план</span>' : ''}${e ? `<span class="badge">Первый закрыт за ${e} мес.</span>` : ''}</div>` : ''}
          <div class="metrics"><div class="metric"><div class="l">Все долги за</div><div class="v">${sc.result.months != null ? sc.result.months + ' мес.' : '—'}</div></div>
            <div class="metric"><div class="l">Переплата</div><div class="v">${sc.result.overpay ? esc(Fmt.short(sc.result.overpay)) : '—'}</div></div>
            <div class="metric"><div class="l">Экономия</div><div class="v accent">${esc(saving)}</div></div></div>
          ${last ? cap(`Последний платёж — ${Fmt.monthYear(last)}`) : ''}</button>`;
      }).join('');
      const mainBlock = isMainSet && cur.strategy === main
        ? cap('Это основной план. По нему калькулятор покажет, когда можно взять новый кредит.')
        : '<button class="primary" id="make-main">Сделать основным планом</button>';
      const closing = lp.closing(cur.result).map((c) => kv(c.name, c.date ? Fmt.monthYear(c.date) : 'не закрывается')).join('');
      const months = cur.months.map((m) => `<tr><td>${Fmt.monthYear(lp.monthDate(m.month))}</td><td>${esc(m.extra.length ? m.extra.map((x) => `${lp.name(x.name)} ${Fmt.short(x.amount)}`).join(', ') : '—')}</td><td class="r">${esc(Fmt.number(m.extra.reduce((s, x) => s.plus(x.amount), m.paid)))}</td></tr>`).join('');
      const modes = lp.entries.map((e) => select('mode-' + e.key, e.loan.name, [['term', 'Уменьшение срока'], ['payment', 'Уменьшение еж. платежа']], data.plan.modes[e.key] === 'payment' ? 'payment' : 'term')).join('');
      const notes = [];
      if (lp.hasDiff) notes.push(cap('Кредиты «равными долями» в плане посчитаны примерно: платёж в плане не уменьшается со временем.'));
      if (lp.skipped.length) notes.push(cap(`Не вошли в план: ${lp.skipped.map((l) => l.name).join(', ')}. Они погашены или их не удалось посчитать.`));
      return `${top('План погашения')}
        <a class="nav-card" href="#/plan/prepay"><div class="main"><div class="caption">Досрочное погашение</div><div class="bold">${esc(ppText)}</div></div>
          <span class="caption semi">${pp ? 'Изменить' : 'Добавить'}</span><span class="chev">›</span></a>
        ${lp.prepays.length ? '' : cap('Добавьте досрочное погашение — покажем сценарии: на какой кредит его лучше направить.')}
        ${cards}${mainBlock}
        <div class="card"><div class="section">Порядок закрытия: ${esc(cur.title)}</div>${closing}</div>
        <div class="card"><div class="section">Первые месяцы</div>
          <table class="grid"><thead><tr><th>Месяц</th><th>Досрочка пошла на</th><th class="r">Всего платёж</th></tr></thead><tbody>${months}</tbody></table>
          ${cur.strategy !== 'none' ? cap('Всего платёж — обязательные платежи с комиссией и страховкой плюс досрочка месяца. Платёж закрытого кредита переходит на следующий.') : ''}</div>
        <div class="card"><div class="section">Что делать при досрочном погашении</div>
          ${cap('Для каждого кредита. «Уменьшение еж. платежа» — если банк разрешает; разница остаётся у вас.')}${modes}</div>
        ${notes.length ? `<div class="card tight">${notes.join('')}</div>` : ''}
        ${footnote('Ориентировочно, не решение банка')}`;
    }
    const s = {
      html: body(),
      bind(el) {
        const rerender = () => { const y = window.scrollY; el.innerHTML = body(); s.bind(el); window.scrollTo(0, y); };
        $$('[data-go]', el).forEach((b) => b.addEventListener('click', () => go(b.dataset.go)));
        $$('[data-sc]', el).forEach((b) => b.addEventListener('click', () => { selected = b.dataset.sc; rerender(); }));
        const mm = $('#make-main', el);
        if (mm) mm.addEventListener('click', () => {
          const lp = livePlan(), list = lp.scenarios();
          const cur = list.find((x) => x.strategy === (selected || lp.main(data.plan.main))) || list[0];
          data.plan.main = cur.strategy; persist(); rerender();
        });
        $$('select[id^="mode-"]', el).forEach((sel) => sel.addEventListener('change', () => {
          const key = sel.id.slice(5);
          if (sel.value === 'payment') data.plan.modes[key] = 'payment'; else delete data.plan.modes[key];
          persist(); rerender();
        }));
      },
    };
    return s;
  }

  // ---------- Экран 6. Досрочное погашение в плане ----------
  function prepayScreen() {
    const f = { sum: '', date: '', target: '', monthly: false };
    let errors = [];
    function targets(lp) {
      const seen = {};
      return lp.entries.map((e) => { const n = (seen[e.loan.name] || 0) + 1; seen[e.loan.name] = n; return [e.loan.id, n === 1 ? e.loan.name : `${e.loan.name} (${n})`]; });
    }
    function body() {
      const lp = livePlan(), t = lp.today;
      const tot = savedTotals(data.loans, t), r = budgetResult(tot.payments);
      const freeLine = r ? `Ваш свободный платёж: <b>${esc(Fmt.money(r.free.lt(0) ? ZERO : r.free))}</b> в месяц.` : 'Заполните бюджет — покажем, сколько свободно в месяц.';
      const rows = data.plan.prepays.map((p) => {
        const dd = Day.iso(p.date);
        const when = (p.monthly ? 'Каждый месяц с ' : 'Один раз, ') + Fmt.date(dd) + (!p.monthly && dd.lt(t) ? ' — прошла, в плане не учитывается' : '');
        const tg = p.target ? (lp.entries.find((e) => e.loan.id === p.target) || {}).loan : null;
        return `<div class="prepay-row"><div class="main"><span class="sum">${esc(Fmt.money(new D(p.amount)))}</span><span class="caption">${esc(when)}</span>
          <span class="caption">${esc('На кредит: ' + (tg ? tg.name : 'по сценарию'))}</span></div><button class="del" data-del="${esc(p.id)}">Удалить</button></div>`;
      }).join('');
      const opts = [['', 'По сценарию (по умолчанию)']].concat(targets(lp));
      return `${top('Досрочное погашение', { back: true })}
        <div class="card tint"><span class="small-text">${freeLine}</span></div>
        ${data.plan.prepays.length ? rows : cap('Пока нет досрочных погашений.')}
        <div class="card"><div class="section">Добавить досрочное погашение</div>
          <div class="pair">${field('p-sum', 'Сумма, ₸', f.sum, { mode: numMode })}${field('p-date', 'Дата', f.date, { type: 'date' })}</div>
          ${select('p-target', 'На какой кредит', opts, f.target)}
          ${check('p-monthly', 'Повторять каждый месяц', f.monthly)}
          <div id="errors">${errors.map((e) => cap(e, 'danger')).join('')}</div>
          <button class="primary" id="add"${lp.isEmpty ? ' disabled' : ''}>Добавить</button></div>
        ${cap(`«По сценарию» — кредит выбирает сценарий плана. Если выбран конкретный кредит, в плане появляется сценарий «Мой выбор». Пустая дата — ближайший платёж (${Fmt.date(lp.start)}).`)}
        <button class="primary" data-go="#/plan">Посмотреть план</button>`;
    }
    const s = {
      html: body(), backTo: '#/plan',
      bind(el) {
        const rerender = () => { el.innerHTML = body(); s.bind(el); };
        $$('[data-go]', el).forEach((b) => b.addEventListener('click', () => go(b.dataset.go)));
        $('#p-sum', el).addEventListener('input', (e) => { f.sum = e.target.value; });
        $('#p-date', el).addEventListener('input', (e) => { f.date = e.target.value; });
        $('#p-target', el).addEventListener('change', (e) => { f.target = e.target.value; });
        $('#p-monthly', el).addEventListener('change', (e) => { f.monthly = e.target.checked; });
        $$('[data-del]', el).forEach((b) => b.addEventListener('click', () => {
          data.plan.prepays = data.plan.prepays.filter((p) => p.id !== b.dataset.del); persist(); rerender();
        }));
        $('#add', el).addEventListener('click', () => {
          const lp = livePlan(), e = [];
          const amount = Fmt.parse(f.sum);
          if (!amount || !amount.gt(0) || amount.gt(1e12)) e.push('Сумма: больше 0.');
          let dd = lp.start;
          if (f.date) { const x = Day.iso(f.date); if (!x) e.push('Дата: укажите дату.'); else if (x.lt(lp.today)) e.push('Дата: не раньше сегодня.'); else dd = x; }
          errors = e;
          if (e.length) { rerender(); return; }
          data.plan.prepays.push({ id: newId(), amount: ds(amount), date: dd.toString(), monthly: f.monthly, target: f.target || null });
          persist();
          Object.assign(f, { sum: '', date: '', target: '', monthly: false });
          rerender();
        });
      },
    };
    return s;
  }

  // ---------- Экран 8. Новый кредит ----------
  const MRP = new D(4325), MRP_YEAR = 2026, UNSECURED_MAX = new D(2200).times(MRP), UNSECURED_MONTHS = 60;
  const UNSECURED_WARNING = 'Без залога банки выдают не больше 2 200 МРП и не дольше 5 лет.';
  const PLEDGES = [['home', 'Жильё (ипотека)'], ['auto', 'Авто'], ['property', 'Другое имущество']];
  let newLoanState = null;

  function newLoanCtx() {
    const lp = livePlan(), b = data.budget;
    const strategy = lp.main(data.plan.main);
    return { income: b && b.income != null ? new D(b.income) : ZERO, officialIncome: b && b.officialIncome != null ? new D(b.officialIncome) : null,
      expenses: b && b.expenses != null ? new D(b.expenses) : ZERO, reserve: b && b.reserve != null ? new D(b.reserve) : ZERO,
      payments: lp.entries.map((e) => e.plan.payment.plus(e.plan.fee)), hasBudget: !!(b && b.income != null), live: lp, strategy,
      planName: strategy === 'none' ? null : planTitle(strategy, strategy === 'mine' ? lp.mineTarget : null) };
  }

  function newLoanScreen() {
    const c = newLoanState || (newLoanState = { secured: false, mode: 'sumByPayment', pledge: 'home', amount: '3 000 000', price: '', down: '', payment: '',
      rate: '20', term: '36', ignoreKdn: false, paymentManual: false, showWhy: false });
    const ctx = newLoanCtx();
    const needsDown = () => c.secured && c.pledge !== 'property';
    const limits = () => C.load(ctx.income, ctx.officialIncome, ctx.expenses, ctx.reserve, ctx.payments);
    function limit() {
      if (!ctx.hasBudget) return ZERO;
      if (!(c.ignoreKdn && needsDown())) return limits().newPayment;
      return C.load(ctx.income, null, ctx.expenses, ctx.reserve, ctx.payments).newPayment;
    }
    if (!c.paymentManual) c.payment = limit().gt(0) ? Fmt.number(limit()) : '';
    function unavailableReason() {
      if (!ctx.hasBudget || !limit().isZero()) return null;
      return limits().free.lte(0) ? 'в бюджете не остаётся свободных денег' : 'предел 50% официального дохода исчерпан';
    }
    const overUnsecured = (credit, n) => (!c.secured && (credit.gt(UNSECURED_MAX) || n > UNSECURED_MONTHS) ? UNSECURED_WARNING : null);
    function graph(credit, i, n, t) {
      let rows; try { rows = C.schedule({ amount: credit, rate: i, months: n, type: 'annuity', method: 'M1', prevDate: t }); } catch (e) { return null; }
      if (!rows.length) return null;
      return { overpay: C.totals(rows).overpay, gesv: C.apr(t, credit, rows.map((r) => ({ date: r.date, amount: r.payment }))) };
    }
    function result() {
      const r = Fmt.parse(c.rate), n = parseInt10(c.term);
      if (r == null || r.lt(0) || r.gt(100) || !(n >= 1 && n <= 360)) return null;
      const i = r.div(100);
      let down = ZERO;
      if (needsDown()) { const dv = Fmt.parse(c.down); if (!dv || !dv.gt(0)) return null; down = dv; }
      const t = today(), rows = [];
      if (c.mode === 'paymentBySum') {
        let credit;
        if (needsDown()) { const p = Fmt.parse(c.price); if (!p || !p.gt(down)) return null; credit = p.minus(down); }
        else { const a = Fmt.parse(c.amount); if (!a || !a.gt(0)) return null; credit = a; }
        const pay = C.annuity(credit, i, n), g = graph(credit, i, n, t);
        if (!g) return null;
        if (needsDown()) { const cl = C.collateral(credit, down); rows.push(['Сумма кредита', Fmt.money(credit)], ['Первоначальный взнос', Fmt.money(down) + ' · ' + Fmt.percent(cl.downPaymentShare)]); }
        rows.push(['Переплата', Fmt.money(g.overpay)], ['ГЭСВ (оценочно)', Fmt.percent(g.gesv)]);
        if (ctx.hasBudget) { const L = limit(); rows.push(['Ваш предел платежа', Fmt.money(L)]); rows.push(pay.lte(L) ? ['Запас', Fmt.money(L.minus(pay))] : ['Превышение', Fmt.money(pay.minus(L))]); }
        return { title: 'Ежемесячный платёж', headline: pay, rows, warning: overUnsecured(credit, n) };
      }
      const pay = Fmt.parse(c.payment);
      if (!pay || !pay.gt(0)) return null;
      const credit = C.annuityReverse(pay, i, n);
      if (!credit.gt(0)) return null;
      const g = graph(credit, i, n, t);
      if (!g) return null;
      if (needsDown()) {
        const cl = C.collateral(credit, down);
        rows.push(['Сумма кредита', Fmt.money(credit)], ['Первоначальный взнос', Fmt.money(down) + ' · ' + Fmt.percent(cl.downPaymentShare)], ['Переплата', Fmt.money(g.overpay)], ['ГЭСВ (оценочно)', Fmt.percent(g.gesv)]);
        return { title: 'Хватит на покупку стоимостью', headline: cl.price, rows, warning: null };
      }
      rows.push(['Переплата', Fmt.money(g.overpay)], ['ГЭСВ (оценочно)', Fmt.percent(g.gesv)]);
      return { title: 'Сумма кредита', headline: credit, rows, warning: overUnsecured(credit, n) };
    }
    function tableTerms() {
      if (!c.secured) return [12, 24, 36, 60];
      return { home: [60, 120, 180, 240], auto: [12, 36, 60, 84], property: [12, 24, 36, 60] }[c.pledge];
    }
    function termRows() {
      const a = Fmt.parse(c.payment), r = Fmt.parse(c.rate);
      if (c.mode !== 'sumByPayment' || !a || !a.gt(0) || r == null || r.lt(0) || r.gt(100)) return [];
      const cur = parseInt10(c.term), years = c.secured && c.pledge === 'home';
      return C.amountsByTerms(a, r.div(100), 'annuity', tableTerms(), c.secured ? null : UNSECURED_MAX).map((row) => ({
        months: row.months, label: years ? `${row.months / 12} лет` : `${row.months} мес.`, amount: row.amount, overpay: row.overpay,
        isCurrent: row.months === cur, overLimit: row.overLimit === true }));
    }
    function availability(res) {
      const n = parseInt10(c.term), rv = Fmt.parse(c.rate);
      if (!ctx.hasBudget || !res || n == null || rv == null) return null;
      let pay;
      if (c.mode === 'paymentBySum') pay = res.headline;
      else { const p = Fmt.parse(c.payment); if (!c.paymentManual || !p || !p.gt(limit())) return null; pay = p; }
      const loans = ctx.live.entries.map((e) => e.plan), extra = ctx.live.extras;
      const r = C.newLoanDate(loans, extra, ctx.strategy, pay, ctx.income, ctx.expenses, ctx.reserve, ctx.officialIncome, c.ignoreKdn && needsDown());
      if (r.month === 0) return null;
      if (r.month != null) {
        const pr = C.planner(loans, extra, ctx.strategy);
        const closing = loans.map((l) => {
          const cl = pr.closed[l.name];
          if (cl == null || cl >= r.month) return null;
          return [cl, ctx.live.name(l.name), pr.lastPayments[l.name] || l.payment.plus(l.fee)];
        }).filter(Boolean).sort((a, b) => a[0] - b[0]).map((x) => [`${Fmt.monthYear(ctx.live.monthDate(x[0]))} закроется «${x[1]}»`, x[2]]);
        const since = ctx.live.monthDate(r.month);
        return { result: r, since: `${MONTHS_GEN[since.month - 1]} ${since.year}`, closing, maxAmount: null };
      }
      const topV = r.top || ZERO;
      return { result: r, since: null, closing: [], maxAmount: topV.gt(0) ? C.annuityReverse(topV, rv.div(100), n) : null };
    }

    function fields() {
      let h = '';
      if (c.secured) h += select('n-pledge', 'Залог', PLEDGES, c.pledge);
      if (c.mode === 'sumByPayment') {
        h += field('n-payment', 'Ежемесячный платёж, ₸', c.payment, { mode: numMode });
        if (c.paymentManual && ctx.hasBudget) h += `<button class="link" id="n-limit">Подставить мой предел: ${esc(Fmt.money(limit()))}</button>`;
      } else if (needsDown()) h += field('n-price', 'Стоимость покупки, ₸', c.price, { mode: numMode });
      else h += field('n-amount', 'Сумма кредита, ₸', c.amount, { mode: numMode });
      h += `<div class="pair">${field('n-rate', 'Ставка, %', c.rate, { mode: decMode })}${field('n-term', 'Срок, мес.', c.term, { mode: numMode })}</div>`;
      if (needsDown()) h += field('n-down', 'Первоначальный взнос, ₸', c.down, { mode: numMode });
      h += cap('Без учёта комиссии и страховки.');
      if (needsDown()) {
        h += check('n-kdn', 'КДН не применяется', c.ignoreKdn);
        h += cap('КДН — коэффициент долговой нагрузки: какую часть дохода занимают платежи по кредитам. Норма Нацбанка — не больше 50%. По новым авто и жилищным займам предельное значение КДН определяется Банком.');
      }
      return h;
    }
    function results() {
      let h = '';
      if (!ctx.hasBudget) h += `<a href="#/budget" class="plain">${warnBox('Заполните бюджет', 'От дохода и расходов считаем, какой платёж вам по силам. Нажмите, чтобы заполнить.')}</a>`;
      const res = result(), av = availability(res);
      const why = unavailableReason();
      if (c.mode === 'sumByPayment' && !c.paymentManual && why) {
        h += `<div class="card warn tight"><div class="title">Сейчас новый платёж недоступен</div><p>Причина: ${esc(why)}. Можно ввести платёж вручную.</p></div>`;
      } else if (res) {
        h += `<div class="card tint tight"><div class="label small-text">${esc(res.title)}</div><div class="big num">${esc(Fmt.money(res.headline))}</div>
          ${res.rows.map((r) => kv(r[0], r[1])).join('')}${av && av.since == null && av.result.top ? kv('Когда все кредиты закроются', Fmt.money(av.result.top)) : ''}</div>`;
        if (res.warning) h += warnBox('Без залога', res.warning);
      } else h += `<div class="card tint">${cap('Заполните поля: ставка от 0 до 100%, срок от 1 до 360 мес.')}</div>`;
      const tr = termRows();
      if (tr.length) {
        h += `<div class="card"><div class="section">Сколько можно взять на другой срок</div>${cap(`При том же платеже ${c.payment} ₸ и ставке ${c.rate}%`)}
          <div class="terms"><div class="th"><span>Срок</span><span>Сумма кредита, ₸</span><span>Переплата, ₸</span></div>
          ${tr.map((r) => `<button class="${r.isCurrent ? 'cur' : ''}" data-term="${r.months}"><span>${esc(r.label + (r.isCurrent ? ' (сейчас)' : ''))}</span><span class="${r.overLimit ? 'over' : ''}">${r.overLimit ? '⚠ ' : ''}${esc(Fmt.number(r.amount))}</span><span>${r.overpay ? esc(Fmt.number(r.overpay)) : '—'}</span></button>`).join('')}</div>
          ${tr.some((r) => r.overLimit) ? cap(`${UNSECURED_WARNING} 2 200 МРП в ${MRP_YEAR} году — ${Fmt.money(UNSECURED_MAX)}.`, 'warn') : ''}
          ${cap('Нажмите на строку, чтобы подставить срок. Ставка у банка на разный срок может отличаться.')}</div>`;
      }
      if (av) {
        if (av.since) {
          h += `<div class="card soft tight"><div class="h3">Станет доступно примерно с ${esc(av.since)}</div>
            ${cap((ctx.planName ? `Если гасить по основному плану «${ctx.planName}».` : 'Если гасить по графикам банков, без досрочных.') + ' Расчёт примерный, решение принимает банк.')}
            ${ctx.strategy !== 'none' ? cap('С этой даты досрочные доплаты по плану придётся остановить: эти деньги пойдут на новый платёж.', 'warn') : ''}
            <button class="link" id="n-why">${c.showWhy ? 'Скрыть, почему такая дата' : 'Почему такая дата'}</button>
            ${c.showWhy ? av.closing.map((x) => kv(x[0], '−' + Fmt.money(x[1]))).join('') + (av.result.then ? kv(`С ${av.since} можете платить`, Fmt.money(av.result.then), true) : '') : ''}</div>`;
        } else if (av.result.nothing) h += warnBox('Свободных денег нет', 'Даже без кредитов свободных денег на платёж нет. Проверьте доход и расходы.');
        else {
          h += `<div class="card warn tight"><div class="title">Даже когда все кредиты закроются, платёж будет больше доступного на ${esc(Fmt.money(av.result.short || ZERO))}</div>
            <p>Уменьшите сумму или увеличьте срок.</p>${av.maxAmount ? kv(`На ${c.term} мес. тогда можно взять до`, Fmt.money(av.maxAmount)) : ''}</div>`;
        }
      }
      if (ctx.hasBudget) {
        const l = limits();
        let lim = `<div class="card tight"><div class="section">${c.mode === 'sumByPayment' ? 'Почему такой платёж' : 'Откуда предел платежа'}</div>
          ${kv('По вашему бюджету', l.free.lt(0) ? 'дефицит ' + Fmt.money(l.deficit) : Fmt.money(l.free))}`;
        if (c.ignoreKdn && needsDown()) lim += kv('По норме 50% дохода', 'не учтён') + cap('Предел 50% не учтён по вашему выбору.');
        else if (ctx.officialIncome != null) lim += kv('По норме 50% дохода', l.limit50 ? Fmt.money(l.limit50) : '—') + cap(`Берём меньшее: ${Fmt.number(ctx.officialIncome)} × 50% − ${Fmt.number(l.totalPaymentsKdn)} (текущие платежи) = ${l.limit50 ? Fmt.number(l.limit50) : '—'} ₸.`);
        else lim += kv('По норме 50% дохода', '—') + cap('Официальный доход не указан — предел 50% не считаем, берём только бюджет.');
        h += lim + '</div>';
      }
      h += warnBox('Это не решение банка', 'Банк смотрит и другие условия. Сумма может отличаться.');
      return h;
    }
    function body() {
      return `${top('Новый кредит')}
        ${seg('secured', [['false', 'Беззалоговый'], ['true', 'Залоговый']], String(c.secured))}
        ${seg('mode', [['paymentBySum', 'Платёж по сумме'], ['sumByPayment', 'Сумма по платежу']], c.mode)}
        <div class="card" id="n-fields">${fields()}</div><div id="n-results" class="stack">${results()}</div>`;
    }
    const s = {
      html: body(),
      bind(el) {
        const rerender = () => { const y = window.scrollY; el.innerHTML = body(); s.bind(el); window.scrollTo(0, y); };
        const refresh = () => { $('#n-results', el).innerHTML = results(); bindResults(); };
        function bindResults() {
          $$('[data-term]', el).forEach((b) => b.addEventListener('click', () => { c.term = b.dataset.term; const t = $('#n-term', el); if (t) t.value = c.term; refresh(); }));
          const w = $('#n-why', el); if (w) w.addEventListener('click', () => { c.showWhy = !c.showWhy; refresh(); });
        }
        $$('[data-seg]', el).forEach((b) => b.addEventListener('click', () => {
          if (b.dataset.seg === 'secured') c.secured = b.dataset.val === 'true'; else c.mode = b.dataset.val;
          if (!c.paymentManual) c.payment = limit().gt(0) ? Fmt.number(limit()) : '';
          rerender();
        }));
        const bindInput = (id, key, after) => { const inp = $('#' + id, el); if (inp) inp.addEventListener('input', () => { c[key] = inp.value; if (after) after(); refresh(); }); };
        function bindFields() {
          bindInput('n-payment', 'payment', () => {
            const was = c.paymentManual; c.paymentManual = true;
            if (!was) { const f = $('#n-fields', el); const pos = $('#n-payment', el).selectionStart; f.innerHTML = fields(); bindFields(); const p = $('#n-payment', el); p.focus(); try { p.setSelectionRange(pos, pos); } catch (e) { /* */ } }
          });
          bindInput('n-price', 'price'); bindInput('n-amount', 'amount'); bindInput('n-rate', 'rate'); bindInput('n-term', 'term'); bindInput('n-down', 'down');
          const pl = $('#n-pledge', el); if (pl) pl.addEventListener('change', () => { c.pledge = pl.value; if (!c.paymentManual) c.payment = limit().gt(0) ? Fmt.number(limit()) : ''; rerender(); });
          const k = $('#n-kdn', el); if (k) k.addEventListener('change', () => { c.ignoreKdn = k.checked; if (!c.paymentManual) c.payment = limit().gt(0) ? Fmt.number(limit()) : ''; rerender(); });
          const lb = $('#n-limit', el); if (lb) lb.addEventListener('click', () => { c.paymentManual = false; c.payment = limit().gt(0) ? Fmt.number(limit()) : ''; rerender(); });
        }
        bindFields();
        bindResults();
      },
    };
    return s;
  }

  // ---------- Ещё ----------
  function moreScreen() {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    return {
      html: `${top('Ещё')}
        <div class="card"><div class="section">Добавить на главный экран</div>
          ${ios
            ? '<ol class="steps"><li>Откройте эту страницу в Safari.</li><li>Нажмите «Поделиться» (квадрат со стрелкой).</li><li>Выберите «На экран «Домой»» и «Добавить».</li></ol>'
            : '<ol class="steps"><li>Откройте эту страницу в Chrome.</li><li>Нажмите меню ⋮ справа вверху.</li><li>Выберите «Добавить на главный экран» или «Установить приложение».</li></ol>'}
          ${cap('Значок появится рядом с другими приложениями, страница откроется на весь экран.')}</div>
        <div class="card tight">
          <a class="list-item" href="#/budget"><span>Бюджет</span><span class="chev">›</span></a>
          <a class="list-item" href="#/more/about"><span class="grow">О расчётах: формулы простыми словами</span><span class="chev">›</span></a>
          <a class="list-item" href="#/more/norms"><span>Нормы РК и источники</span><span class="chev">›</span></a></div>
        <div class="card"><div class="section">Данные</div>
          ${cap('Хранятся только в этом браузере на этом телефоне и никуда не отправляются. Если очистить данные браузера, они удалятся.')}
          ${cap('На iPhone Safari может сам стереть данные сайта, если им долго не пользоваться. Добавьте страницу на главный экран — так надёжнее.', 'warn')}
          <button class="list-item" id="example"><span>Заполнить примером</span><span class="chev">›</span></button>
          <a class="list-item" href="../privacy/"><span>Политика конфиденциальности</span><span class="chev">›</span></a>
          <a class="list-item" href="../"><span>Поддержка</span><span class="chev">›</span></a>
          <button class="danger-btn left" id="wipe">Удалить все данные</button></div>
        ${footnote('Кредитный помощник · веб-версия 1.1')}`,
      bind(el) {
        $('#example', el).addEventListener('click', () => {
          if (data.loans.length && !window.confirm('Заменить ваши кредиты, бюджет и план примером? Ваши данные будут стёрты.')) return;
          fillExample(); data.welcomeSeen = true; persist(); go('#/loans');
        });
        $('#wipe', el).addEventListener('click', () => {
          if (!window.confirm('Удалить все данные? Кредиты, бюджет и план будут стёрты с телефона. Отменить нельзя.')) return;
          try { localStorage.removeItem(KEY); } catch (e) { /* */ }
          data = emptyData(); storageOk = true; newLoanState = null; go('#/loans');
        });
      },
    };
  }

  // ---------- Экран 5. Карточка введённого кредита ----------
  // Итог, переплата, повышенная ставка, график платежей, «Если пропущу платёж», разовая досрочка (как LoanCardView в iPhone).
  const metric = (l, v, accent) => `<div class="metric"><div class="l">${esc(l)}</div><div class="v${accent ? ' accent' : ''}">${esc(v)}</div></div>`;
  function scheduleTable(rows, more) {
    const tr = rows.map((r) => `<tr><td>${Fmt.date(r.date)}</td><td class="r">${esc(Fmt.number(r.payment.plus(r.extra)))}</td><td class="r">${esc(Fmt.number(r.interest))}</td><td class="r">${esc(Fmt.number(r.principal.plus(r.extra)))}</td><td class="r">${esc(Fmt.number(r.balance))}</td></tr>`).join('');
    return `<table class="grid sched"><thead><tr><th>Дата</th><th class="r">Платёж</th><th class="r">Проценты</th><th class="r">Осн. долг</th><th class="r">Остаток</th></tr></thead>
      <tbody>${tr}${more ? '<tr><td>…</td><td></td><td></td><td></td><td></td></tr>' : ''}</tbody></table>`;
  }
  const notFound = (title) => ({ html: `${top(title, { back: true })}<div class="card">${cap('Кредит не найден.')}</div>`, backTo: '#/loans' });

  function loanCardScreen(id) {
    const loan = data.loans.find((l) => l.id === id);
    if (!loan) return notFound('Кредит');
    const t = today(), inp = loanInput(loan), eid = encodeURIComponent(loan.id);
    let plan = null;
    try { plan = C.loanPlan(inp, t); } catch (e) { plan = null; }
    const st = { showAll: false, raisedView: false, amount: '', date: '', mode: 'term', showNew: false };
    const editBtn = `<a class="secondary btn-link" href="#/loan/${eid}">Изменить данные кредита</a>`;

    function raisedBlock() {
      const r2 = money(loan.raisedRatePercent);
      if (r2 == null) return '';
      const other = { ...inp };
      let title, note;
      const conditional = !!loan.raisedByCondition;
      if (conditional) {
        const from = plan.today.addDays(loan.raisedDelayDays || 0);
        // Повышение наступило бы после последнего платежа — блок не показываем (п. 6.4).
        if (plan.lastDate && from.gt(plan.lastDate)) return '';
        other.rate2 = r2.div(100); other.rate2From = from;
        title = `Если «${loan.raisedCondition || 'условие'}» наступит сегодня`;
        note = `Ставка ${Fmt.percent(r2)} с ${Fmt.date(from)}. План считаем по обычной ставке.`;
      } else {
        other.rate2 = null; other.rate2From = null;
        title = `Повышенная ставка ${Fmt.percent(r2)}`;
        const rf = day(loan.raisedFrom);
        note = rf ? `Действует с ${Fmt.date(rf)}, уже учтена в графике.` : '';
      }
      let alt;
      try { alt = C.loanPlan(other, t); } catch (e) { return ''; }
      const raised = conditional ? alt : plan, normal = conditional ? plan : alt;
      const diff = raised.summary.overpayLeft.minus(normal.summary.overpayLeft);
      const fromDay = other.rate2From || day(loan.raisedFrom);
      const after = fromDay ? raised.rows.find((r) => r.date.gt(raised.today) && r.date.ge(fromDay)) : null;
      const shown = st.raisedView ? raised : normal;
      return `<div class="card">
        <div class="section">${esc(title)}</div>${note ? cap(note) : ''}
        ${seg('raisedView', [['false', 'Обычная'], ['true', 'Повышенная']], String(st.raisedView))}
        ${kv('Переплата с сегодня', Fmt.money(shown.summary.overpayLeft))}
        ${st.raisedView && after ? kv('Платёж после повышения', Fmt.money(after.payment)) : ''}
        ${kv('Разница переплаты', '+' + Fmt.money(diff))}</div>`;
    }

    function prepayResult() {
      if (!String(st.amount).trim() || !String(st.date).trim()) return null;
      const amount = Fmt.parse(st.amount);
      if (!amount || !amount.gt(0)) return { error: 'Сумма — число больше нуля.' };
      const date = Day.iso(st.date);
      if (!date) return { error: 'Укажите дату.' };
      if (!date.gt(t) || !date.gt(plan.today)) return { error: 'Дата должна быть позже сегодняшней.' };
      if (plan.lastDate && date.gt(plan.lastDate)) return { error: 'Дата позже последнего платежа.' };
      try { return { e: C.prepayEffect(inp, t, amount, date, st.mode) }; } catch (err) { return { error: 'Не получилось посчитать для этой даты.' }; }
    }
    function prepayOut() {
      const res = prepayResult();
      if (!res) return cap('Введите сумму и дату — покажем экономию.');
      if (res.error) return cap(res.error, 'danger');
      const e = res.e, old = plan.summary.payment;
      let left;
      if (st.mode === 'term') {
        left = metric('Срок', e.monthsShorter > 0 ? `на ${e.monthsShorter} мес. короче` + (e.newLastDate ? `, до ${Fmt.date(e.newLastDate)}` : '') : 'без изменений');
      } else {
        const p = e.newPayment;
        left = metric('Новый платёж', !p ? '—' : old && old.gt(p) ? `${Fmt.money(p)} (−${Fmt.money(old.minus(p))})` : Fmt.money(p));
      }
      return `<div class="metrics">${left}${metric('Экономия на процентах', '≈ ' + Fmt.money(e.interestSaved), true)}</div>
        <button class="link" id="show-new">${st.showNew ? 'Скрыть новый график' : 'Показать новый график'}</button>
        ${st.showNew ? scheduleTable(e.rows.slice(0, 12), e.rows.length > 12) : ''}`;
    }

    function body() {
      if (!plan) {
        return `${top(loan.name, { back: true })}${warnBox('Не получилось посчитать', 'Проверьте данные кредита: сумму, срок, ставку или платёж и даты.')}
          ${editBtn}${footnote('Расчёт ориентировочный, не решение банка')}`;
      }
      const s = plan.summary, approx = s.balanceEstimated ? '≈ ' : '';
      const head = `<div class="card tint">
        <div class="metrics">${metric('Остаток', approx + Fmt.money(s.balance))}${metric('Платёж', s.payment ? Fmt.money(s.payment) : '—')}</div>
        <div class="metrics">${metric('Осталось платежей', String(s.monthsLeft))}${metric('ГЭСВ (оценочно)', plan.apr ? Fmt.percent(plan.apr) : '—')}</div>
        <div class="divider"></div>
        <div class="semi small-text">${plan.lastDate && s.monthsLeft > 0 ? `Долг погашается ${Fmt.date(plan.lastDate)}` : 'Кредит погашен по графику'}</div>
        ${s.balanceEstimated ? cap('Остаток посчитан по графику. Сверьте с банком.') : ''}
        ${s.rateFromPayment ? cap(`Ставка посчитана по вашему платежу: ≈ ${Fmt.percent(s.rate.times(100), 2)}.`) : ''}
        ${loan.missedPayment ? cap('Есть просрочка: остаток не уменьшается. Неустойка в графике не учтена.', 'danger') : ''}</div>`;
      const over = `<div class="card tight"><div class="section">Переплата</div>
        ${plan.overpayTotal ? kv('С начала кредита', (plan.overpayTotalApprox ? '≈ ' : '') + Fmt.money(plan.overpayTotal))
          : kv('С начала кредита', '—') + `<a class="link" href="#/loan/${eid}">Укажите сумму и дату выдачи</a>` + cap('Тогда покажем переплату с начала кредита.')}
        ${kv('С сегодняшнего дня до конца', approx + Fmt.money(s.overpayLeft))}${cap('Проценты, страховка и комиссия.')}</div>`;
      const rows = plan.rows.filter((r) => r.date.gt(plan.today));
      const sched = `<div class="card"><div class="section">График платежей</div>
        ${!rows.length ? cap('Платежей больше нет.') : scheduleTable(st.showAll ? rows : rows.slice(0, 3), !st.showAll && rows.length > 3)
          + (rows.length > 3 ? `<button class="link" id="show-all">${st.showAll ? 'Свернуть график' : `Показать весь график (${rows.length} платежей)`}</button>` : '')}</div>`;
      const pen = `<a class="nav-card white" href="#/penalty/${eid}"><div class="tile t40">${svg('alert')}</div>
        <div class="main"><div class="semi">Если пропущу платёж</div><div class="caption">Сколько может набежать пени</div></div><span class="chev">›</span></a>`;
      const firstDate = rows.length ? Fmt.date(rows[0].date) : '';
      const prepay = s.monthsLeft > 0 ? `<div class="card"><div class="section">Досрочное погашение</div>
        <div class="pair">${field('p-amount', 'Сумма, ₸', st.amount, { mode: numMode, placeholder: '500 000' })}${field('p-date', 'Дата', st.date, { type: 'date' })}</div>
        ${cap(`В дату платежа — вместе с обычным платежом; в другой день — проценты по дням.${firstDate ? ` Ближайший платёж — ${firstDate}.` : ''}`)}
        ${seg('mode', [['term', 'Уменьшение срока'], ['payment', 'Уменьшение еж. платежа']], st.mode)}
        <div id="prepay-out" class="stack tight-stack">${prepayOut()}</div>
        ${cap('«Уменьшение еж. платежа» доступно, если банк его разрешает.')}</div>` : '';
      return `${top(loan.name, { back: true })}${head}${over}${raisedBlock()}${sched}${pen}${prepay}${editBtn}${footnote('Расчёт ориентировочный, не решение банка')}`;
    }
    const scr = {
      html: body(), backTo: '#/loans',
      bind(el) {
        const rerender = () => { const y = window.scrollY; el.innerHTML = body(); scr.bind(el); window.scrollTo(0, y); };
        const bindOut = () => { const b = $('#show-new', el); if (b) b.addEventListener('click', () => { st.showNew = !st.showNew; $('#prepay-out', el).innerHTML = prepayOut(); bindOut(); }); };
        const upd = () => { const o = $('#prepay-out', el); if (o) { o.innerHTML = prepayOut(); bindOut(); } };
        const sa = $('#show-all', el); if (sa) sa.addEventListener('click', () => { st.showAll = !st.showAll; rerender(); });
        $$('[data-seg]', el).forEach((b) => b.addEventListener('click', () => {
          if (b.dataset.seg === 'raisedView') st.raisedView = b.dataset.val === 'true'; else st.mode = b.dataset.val;
          rerender();
        }));
        const pa = $('#p-amount', el); if (pa) pa.addEventListener('input', () => { st.amount = pa.value; upd(); });
        const pd = $('#p-date', el); if (pd) pd.addEventListener('input', () => { st.date = pd.value; upd(); });
        bindOut();
      },
    };
    return scr;
  }

  // ---------- Экран 5б. Если пропущу платёж: пени ----------
  // Оценка по п. 19 формул (как PenaltyView в iPhone). Про закон на экране не пишем (решение PO 18.11).
  const PEN_PLEDGES = [['none', 'Нет'], ['realty', 'Недвижимость'], ['registered', 'Авто или другое имущество с регистрацией'], ['money', 'Деньги']];
  function penaltyScreen(id) {
    const loan = data.loans.find((l) => l.id === id);
    if (!loan) return notFound('Если пропущу платёж');
    const t = today(), kind = loan.kind;
    let summary = null;
    try { summary = summaryOf(loan, t); } catch (e) { summary = null; }
    const due0 = loan.missedPayment ? Day.iso(loan.missedPayment) : summary && summary.nextDate;
    const pay0 = money(loan.overdueSum) || (summary && summary.payment);
    const st = {
      payIn: 30, missedDate: due0 ? due0.toString() : '', amount: pay0 ? Fmt.input(Fmt.rounded(pay0, 2)) : '', userRate: '',
      issueSum: Fmt.input(money(loan.amount)), issueDate: loan.issueDate || '',
      pledge: kind === 'mortgage' ? 'realty' : kind === 'auto' ? 'registered' : (PEN_PLEDGES.some((p) => p[0] === loan.pledge) ? loan.pledge : 'none'),
    };
    const asksPledge = ['property', 'mfo', 'pawn'].includes(kind), isMfo = kind === 'mfo' || kind === 'pawn';
    // Срок остановки: 180 — ипотека или залог недвижимости; без остановки — МФО под залог имущества с регистрацией или денег; иначе 90 (п. 19.2.1).
    const stopDays = () => (kind === 'mortgage' || (asksPledge && st.pledge === 'realty') ? 180 : isMfo && (st.pledge === 'registered' || st.pledge === 'money') ? null : 90);
    const segDays = () => (stopDays() === 180 ? [7, 30, 60, 90, 180] : [7, 30, 60, 90, 120]);
    const listDays = () => (stopDays() === 180 ? [7, 30, 60, 90, 180] : [7, 30, 60, 90]);

    function parsed() {
      const e = [];
      const due = Day.iso(st.missedDate);
      if (!due) e.push('Дата пропущенного платежа: укажите дату.');
      const pay = Fmt.parse(st.amount);
      if (!pay || !pay.gt(0)) e.push('Сумма просроченного платежа: больше 0.');
      const sum = Fmt.parse(st.issueSum);
      if (!sum || !sum.gt(0)) e.push('Сумма кредита при выдаче: больше 0.');
      const issue = Day.iso(st.issueDate);
      if (!issue) e.push('Дата выдачи: укажите дату (из договора).');
      if (issue && due && issue.gt(due)) e.push('Дата выдачи: не позже даты платежа.');
      let rate = null;
      if (String(st.userRate).trim()) {
        const r = Fmt.parse(st.userRate);
        if (r && r.gte('0.01') && r.lte('0.5')) rate = r.div(100); else e.push('Ставка пени: от 0,01 до 0,5% в день.');
      }
      if (e.length) return { errors: e };
      const base = due.gt(t) ? due : t;
      return { input: { due, pay, sum, issue, rate, base, at: (days) => base.addDays(days) } };
    }
    const missed = (x, days) => C.missedPayments(x.due, Array(13).fill(x.pay), x.at(days));
    function estimate(x, days) {
      try { return C.penalty(missed(x, days), x.at(days), x.sum, x.issue, stopDays(), x.rate); } catch (e) { return null; }
    }
    function label(x, days) {
      const n = missed(x, days).length;
      return n > 1 ? `${days} дней (${n} ${n < 5 ? 'платежа' : 'платежей'})` : `${days} дней`;
    }
    function results() {
      const p = parsed(), x = p.input;
      if (!segDays().includes(st.payIn)) st.payIn = 30;
      let head = '';
      const main = x ? estimate(x, st.payIn) : null;
      if (main) {
        head = `<div class="card tint tight"><div class="label">Пени может набежать до</div><div class="big num">${esc(Fmt.money(main.total))}</div>
          <div>к ${Fmt.date(x.at(st.payIn))}, если заплатить в этот день</div>
          <p class="warn-text semi small-text m0">Это только пени. Проценты по договору за дни просрочки начисляются сверху.</p>
          <div class="divider"></div>${kv('Больше этого быть не может', Fmt.money(main.limit))}
          ${main.stopped ? cap(`После ${Fmt.date(main.lastDay)} новые пени и проценты не начисляются.`) : ''}</div>`;
      } else if (p.errors) {
        head = `<div class="card tint tight"><div class="semi">Заполните данные ниже</div>${p.errors.map((e) => cap(e, 'danger')).join('')}</div>`;
      }
      const when = `<div class="card"><div class="semi small-text">Когда планирую заплатить</div>
        ${seg('payIn', segDays().map((dd) => [dd, `${dd} дн.`]), st.payIn)}
        ${x ? cap(`Дата оплаты: ${Fmt.date(x.at(st.payIn))}` + (x.base.gt(x.due) ? ' (считаем от сегодня: платёж уже пропущен)' : '')) : ''}</div>`;
      const list = x ? `<div class="card tight"><div class="section">Если заплатить через</div>
        ${listDays().map((dd) => { const r = estimate(x, dd); return kv(label(x, dd), r ? Fmt.money(r.total) : '—'); }).join('')}</div>` : '';
      return head + when + list;
    }
    function body() {
      return `${top('Если пропущу платёж', { back: true })}<p class="label m0">${esc(loan.name)}</p>
        <div id="pen-results" class="stack">${results()}</div>
        <div class="card"><div class="section">Данные</div>
          <div class="pair">${field('pn-date', 'Пропущенный платёж', st.missedDate, { type: 'date' })}${field('pn-amount', 'Сумма платежа, ₸', st.amount, { mode: decMode })}</div>
          ${field('pn-rate', 'Ставка пени по договору, % в день', st.userRate, { mode: decMode, placeholder: 'если пусто — 0,5' })}
          <div class="pair">${field('pn-sum', 'Сумма при выдаче, ₸', st.issueSum, { mode: numMode })}${field('pn-issue', 'Дата выдачи', st.issueDate, { type: 'date' })}</div>
          ${asksPledge ? select('pn-pledge', 'Залог', PEN_PLEDGES, st.pledge) : ''}
          ${cap('Следующие пропущенные платежи считаем такими же. Дата выдачи и сумма — из договора.')}</div>
        ${footnote('Расчёты примерные')}`;
    }
    const scr = {
      html: body(), backTo: '#/card/' + encodeURIComponent(loan.id),
      bind(el) {
        const upd = () => { $('#pen-results', el).innerHTML = results(); bindSeg(); };
        const bindSeg = () => $$('[data-seg="payIn"]', el).forEach((b) => b.addEventListener('click', () => { st.payIn = Number(b.dataset.val); upd(); }));
        const map = { 'pn-date': 'missedDate', 'pn-amount': 'amount', 'pn-rate': 'userRate', 'pn-sum': 'issueSum', 'pn-issue': 'issueDate' };
        Object.keys(map).forEach((fid) => { const inp = $('#' + fid, el); inp.addEventListener('input', () => { st[map[fid]] = inp.value; upd(); }); });
        const pl = $('#pn-pledge', el);
        if (pl) pl.addEventListener('change', () => {
          st.pledge = pl.value; upd();
          // Залог сохраняется в кредите (экран 5б, решение PO 3А).
          const l = data.loans.find((x) => x.id === loan.id);
          if (l && l.pledge !== st.pledge) { l.pledge = st.pledge; persist(); }
        });
        bindSeg();
      },
    };
    return scr;
  }

  // ---------- «О расчётах» и «Нормы РК и источники» (как в iPhone) ----------
  const textCard = (title, text, source) => `<div class="card tight"><div class="section">${esc(title)}</div><p class="m0 small-text">${esc(text)}</p>${source ? cap('Источник: ' + source) : ''}</div>`;
  function aboutScreen() {
    return {
      backTo: '#/more',
      html: `${top('О расчётах', { back: true })}
        ${textCard('Как считаем', 'Расчёты ориентировочные и не являются решением банка. Параметры кредитов вводите вы; приложение не знает тарифов банков и не оценивает вероятность одобрения.')}
        ${textCard('Предел платежа', 'Предел платежа по новому кредиту — меньшее из свободных денег в бюджете и 50% официального дохода минус текущие платежи (норма Нацбанка).')}
        ${textCard('Предел 50% (КДН)', 'Исключения из предела 50%: займы в системе жилстройсбережений (Отбасы банк) — до 31.12.2029; автокредиты под залог авто: новое авто; авто до 3 лет при взносе от 30%; авто с пробегом при взносе от 50% — до 31.12.2027 (изменения в постановление НБРК от 25.08.2025 № 52; по данным СМИ).')}
        ${textCard('Досрочное погашение', 'В дату платежа досрочка идёт вместе с обычным платежом; в другой день проценты считаются по дням. Можно сократить срок или уменьшить платёж, если банк это разрешает.')}
        ${textCard('Пени', 'Оценка пени при просрочке: в первые 90 дней — до 0,5% от просроченного платежа в день, дальше — до 0,03%. За каждый год договора — не больше 10% суммы кредита. Проценты по договору за дни просрочки начисляются сверху.')}
        ${textCard('Кредитная карта', 'Для нормы 50% банк считает платёж по карте как 10% долга (постановление НБРК № 92 от 31.07.2026; по данным СМИ). Проценты за прошлые дни льготного периода считаются оценочно; новые покупки не учитываются.')}
        ${textCard('Ваши данные', 'Данные хранятся только в этом браузере на этом телефоне и никуда не отправляются.')}`,
    };
  }
  function normsScreen() {
    return {
      backTo: '#/more',
      html: `${top('Нормы РК и источники', { back: true })}
        ${cap('Сверено в ноябре 2026 года. Нормы меняются: числа обновляются с новой версией приложения. Проверяйте условия в своём банке.')}
        ${textCard('Предел 50% дохода (КДН)', 'Платежи по всем кредитам — не больше 50% официального дохода (средний за 6 месяцев). Исключения — в разделе «О расчётах».', 'Постановление Правления НБРК от 25.08.2025 № 52 (с изменениями от 31.07.2026)')}
        ${textCard(`МРП ${MRP_YEAR} года`, Fmt.money(MRP), `Закон о республиканском бюджете на ${MRP_YEAR} год`)}
        ${textCard('Беззалоговый потребительский заём', `Не больше ${Fmt.number(new D(2200))} МРП (${Fmt.money(UNSECURED_MAX)}) и не дольше ${UNSECURED_MONTHS / 12} лет.`, 'Требование АРРФР от 27.07.2026')}
        ${textCard('Предельная ГЭСВ', 'Беззалоговые займы — 46%, залоговые — 35%. Ипотека — 25% до 31.12.2026; с 01.01.2027 — 20% при первоначальном взносе от 30%, 25% при меньшем взносе (по данным СМИ). Приложение показывает ГЭСВ оценочно и не сравнивает её с пределом.', 'Совместное постановление НБРК и АРРФР от 29.04.2026; постановление АРРФР № 101 и НБРК № 79 от 30.06.2026')}
        ${textCard('Досрочное погашение', 'Банк не вправе брать с физического лица комиссию или неустойку за досрочное погашение. Вознаграждение — только за фактические дни пользования.', 'Закон РК «О банках и банковской деятельности» от 16.01.2026 № 258-VIII, ст. 53 п. 7, ст. 57 п. 2')}`,
    };
  }

  if (!storageOk) console.warn('Данные приложения не прочитались, начинаем с пустых.');
  render();
})();
