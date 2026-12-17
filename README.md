# Кредитный помощник — сайт

Страница поддержки и политика конфиденциальности приложения «Кредитный помощник» для iPhone.
Публикуется через GitHub Pages: https://justalm.github.io/loan-advisor-site/

Исходный текст согласуется в закрытом репозитории `loan-advisor-spec` (папка `site/`, TASK-040).

## Веб-версия (`app/`, LA-41, LA-42)

Пробная веб-версия приложения для показа на телефоне без App Store: https://justalm.github.io/loan-advisor-site/app/
Мои кредиты, карточка кредита с графиком и досрочкой, пени, бюджет, план погашения, новый кредит, «О расчётах» и нормы РК. Работает целиком в браузере, данные — только в `localStorage`
этого браузера, в сеть ничего не отправляется (запрещено политикой безопасности страницы).

- `app/calc.js` — расчёты: перенос модуля iPhone (`loan-advisor-ios`, `LoanCalc`) и эталона `v1-formulas-calc.py`, точные десятичные числа (`decimal.js`, MIT).
- `app/app.js` — экраны, `app/app.css` — оформление, `app/manifest.webmanifest` — значок «на главный экран».
- Проверка расчётов:
  - `node tests/run-cases.js ../loan-advisor-spec/concept/v1-test-cases.json` — общий файл контрольных примеров;
  - `node tests/loan-summary.js` — сводка введённого кредита (S1–S8) и разовая досрочка (из тестов iPhone);
  - `node tests/smoke.js http://localhost:8765/app/` — экраны в браузере (нужен Playwright; сайт отдать через `python3 -m http.server 8765`).
- Для проверки на нужную дату: `app/?today=ГГГГ-ММ-ДД` (на экране тогда видна плашка «Проверочный режим»).
