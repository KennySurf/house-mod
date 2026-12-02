const moneyFmt = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const intFmt = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
const pctFmt = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1, minimumFractionDigits: 0 });

const MONTHS = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
const MONTHS_SHORT = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const PERIOD_RE = /(\d{2})\.(\d{2})\s*[-–]\s*(\d{2})\.(\d{2})/;
const COST = new Set(["11", "12", "13", "14", "15", "16"]);

const state = {
  tab: "balance",
  periodType: "eighteen_months",
  period: "01.07-31.07",
  city: "all",
  expenseKind: "all",
  channel: "all",
  pickerOpen: false,
  lineId: null,
  house: null,
  objectsView: "cards",
  houseSort: null,
  collapsed: {},
  expandedRoles: {},
};

const COLS = [
  { key: "title", label: "Статья" },
  { key: "code", label: "Код" },
  { key: "assetIn", label: "Актив вх." },
  { key: "liabilityIn", label: "Пассив вх." },
  { key: "income", label: "Приход" },
  { key: "expense", label: "Расход" },
  { key: "assetOut", label: "Актив исх." },
  { key: "liabilityOut", label: "Пассив исх." },
];

const BLOCKS = [
  { id: "cash", title: "Касса" },
  { id: "bank", title: "Расчётные счета" },
  { id: "owners", title: "Выборки и инвестиции" },
  { id: "contracts", title: "Контракты и материалы" },
  { id: "prod", title: "Задолженность производства" },
  { id: "staff", title: "Задолженность по ФОТ" },
  { id: "other", title: "Прочие пассивы" },
  { id: "totals", title: "Итоги и баланс", wide: true },
  { id: "metrics", title: "Прибыль и себестоимость", wide: true },
];

const PROD = new Set(["11", "12", "13", "14", "15", "16"]);
const STAFF = new Set(["18", "19", "21", "24", "25"]);
const CHANNEL = { cash: "касса", bank: "безнал" };
const DIR = { in: "приход", out: "расход" };
const LINE_LABEL = {
  материал: "Материал",
  работы: "Работы",
  сваи: "Сваи",
  "септик и скважина": "Септик и скважина",
  доставка: "Доставка",
  монтаж: "Монтаж",
};
const PACKS = [
  { key: "turnkey", label: "под ключ" },
  { key: "comfort", label: "комфорт" },
  { key: "warm", label: "тёплый контур" },
  { key: "ceilingsExtra", label: "потолки 3 м" },
];
const HOUSE_COLS = [
  { id: "number", label: "№" },
  { id: "client", label: "Клиент" },
  { id: "status", label: "Статус" },
  { id: "amount", label: "Сумма", align: "right" },
  { id: "moneyIn", label: "Деньги" },
  { id: "party", label: "Партия" },
];

function parseAmount(value) {
  if (value == null || value === "") return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

function formatMoney(value) {
  if (value == null || value === "") return "—";
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(amount)) return "—";
  return moneyFmt.format(amount);
}

function formatCount(value) {
  if (value == null || !Number.isFinite(value)) return "—";
  return intFmt.format(value);
}

function formatFact(amount, qty) {
  if (amount == null || amount === "") return "—";
  if ((qty == null || qty === "") && parseAmount(amount) === 0) return "—";
  return formatMoney(amount);
}

function formatMoneyIn(value) {
  if (!value) return "—";
  const iso = String(value).match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) {
    const [year, month, day] = iso[1].split("-");
    return `${day}.${month}.${year}`;
  }
  return value;
}

function statusColor(status, closed) {
  const folded = (status ?? "").toLocaleLowerCase();
  if (folded === "отмена") return "var(--color-negative)";
  if (closed) return "var(--muted-foreground)";
  if (folded === "производство") return "var(--color-accent)";
  return "var(--color-fact)";
}

function moneyTone(amount, kind) {
  if (amount == null || amount === 0) return "fact";
  if (kind === "profit") return amount > 0 ? "pos" : "neg";
  return amount > 0 ? "neg" : "fact";
}

function toneColor(tone) {
  if (tone === "pos") return "var(--color-positive)";
  if (tone === "neg") return "var(--color-negative)";
  if (tone === "fact") return "var(--color-text)";
  return "var(--muted-foreground)";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function fold(title) {
  return String(title).toLocaleLowerCase();
}

function rowsLabel(count) {
  const ten = count % 10;
  const hundred = count % 100;
  if (ten === 1 && hundred !== 11) return `${count} строка`;
  if (ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14)) return `${count} строки`;
  return `${count} строк`;
}

function monthNum(label) {
  const found = PERIOD_RE.exec(label || "");
  if (!found) return null;
  const month = Number(found[2]);
  return month >= 1 && month <= 12 ? month : null;
}

function monthTitle(label) {
  const month = monthNum(label);
  if (!month) return label || "";
  const name = MONTHS[month - 1];
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function dataYear(asOf) {
  if (!asOf) return 2026;
  const year = new Date(asOf).getFullYear();
  return Number.isFinite(year) ? year : 2026;
}

function bounds(label, year) {
  const found = PERIOD_RE.exec(label);
  if (!found) return null;
  return { from: `${found[1]}.${found[2]}.${year}`, to: `${found[3]}.${found[4]}.${year}` };
}

function byMonth(periods) {
  const map = new Map();
  for (const period of periods) {
    const month = monthNum(period);
    if (month) map.set(month, period);
  }
  return map;
}

function optionFrom(periods, months, title, year) {
  const map = byMonth(periods);
  const labels = months.map((month) => map.get(month)).filter(Boolean);
  if (!labels.length) return null;
  const start = bounds(labels[0], year);
  const end = bounds(labels[labels.length - 1], year);
  if (!start || !end) return null;
  return {
    value: labels[labels.length - 1],
    title,
    fromLabel: start.from,
    toLabel: end.to,
    months: labels.map((item) => monthNum(item)),
  };
}

function rangeOptions(type, periods, year) {
  if (!periods.length) return [];
  if (type === "month") {
    return periods.map((value) => optionFrom(periods, [monthNum(value)], monthTitle(value), year)).filter(Boolean);
  }
  if (type === "quarter") {
    const options = [];
    [
      { start: 1, title: `1 кв. ${year}` },
      { start: 4, title: `2 кв. ${year}` },
      { start: 7, title: `3 кв. ${year}` },
      { start: 10, title: `4 кв. ${year}` },
    ].forEach(({ start, title }) => {
      const months = [start, start + 1, start + 2];
      const map = byMonth(periods);
      if (!months.every((month) => map.has(month))) return;
      const option = optionFrom(periods, months, title, year);
      if (option) options.push(option);
    });
    return options;
  }
  if (type === "year") {
    const option = optionFrom(periods, periods.map((item) => monthNum(item)).filter(Boolean), String(year), year);
    return option ? [option] : [];
  }
  const option = optionFrom(periods, periods.map((item) => monthNum(item)).filter(Boolean), "Весь период", year);
  return option ? [option] : [];
}

function snapPeriod(type, period, periods, year) {
  if (!periods.length) return null;
  const options = rangeOptions(type, periods, year);
  if (!options.length) return periods[periods.length - 1];
  if (period && options.some((item) => item.value === period)) return period;
  return options.find((item) => item.value === "01.07-31.07")?.value ?? options[options.length - 1].value;
}

function rangeFieldLabel(type) {
  if (type === "quarter") return "Квартал";
  if (type === "year") return "Год";
  if (type === "eighteen_months") return "Интервал";
  return "Месяц";
}

function windowSeries(series, period, periodType) {
  if (!series.length) return [];
  let end = series.findIndex((point) => point.period === period);
  if (end < 0) end = series.length - 1;
  if (periodType === "month") return series.slice(end, end + 1);
  if (periodType === "eighteen_months") return series;
  if (periodType === "quarter") {
    const month = monthNum(series[end].period);
    if (!month || month > 12) return series.slice(Math.max(0, end - 2), end + 1);
    const startMonth = Math.floor((month - 1) / 3) * 3 + 1;
    const wanted = new Set([startMonth, startMonth + 1, startMonth + 2]);
    return series.filter((item) => wanted.has(monthNum(item.period)));
  }
  return series.slice(Math.max(0, end - 11), end + 1);
}

function currentBalance() {
  return window.DEMO.balances[state.period] ?? null;
}

function signed(value) {
  if (value > 0) return "+";
  if (value < 0) return "−";
  return "";
}

function metricDelta(current, previous, direction) {
  const now = typeof current === "number" ? current : parseAmount(current);
  const was = typeof previous === "number" ? previous : parseAmount(previous);
  if (now == null || was == null) return null;
  const diff = now - was;
  const tone = diff === 0 ? "fact" : (direction === "up-good") === diff > 0 ? "pos" : "neg";
  let text = `${signed(diff)}${formatMoney(Math.abs(diff))}`;
  if (was !== 0) {
    const percent = (diff / was) * 100;
    text += ` · ${signed(percent)}${pctFmt.format(Math.abs(percent))}%`;
  }
  return { text, tone };
}

function blockId(line, previous) {
  const title = fold(line.title);
  if (line.section === "metric") return "metrics";
  if (line.section === "total") return "totals";
  if (line.section === "asset") {
    if (/^[\s.]*в т\.ч/i.test(title)) return previous;
    if (/контракт|остаток в материалах|выставка/i.test(title)) return "contracts";
    if (/остаток рс|рс перебазир|эскроу|дом рф/.test(title) || /\bрс\b/.test(title)) return "bank";
    if (/инвест|выборк|ларма|займ/.test(title) && !/касса/.test(title)) return "owners";
    return "cash";
  }
  if (line.code && PROD.has(line.code)) return "prod";
  if (line.code && STAFF.has(line.code)) return "staff";
  return "other";
}

function groupLines(lines) {
  const buckets = new Map();
  let previous = "cash";
  for (const line of lines) {
    const id = blockId(line, previous);
    previous = id;
    const list = buckets.get(id) ?? [];
    list.push(line);
    buckets.set(id, list);
  }
  return BLOCKS.map((block) => ({ ...block, lines: buckets.get(block.id) ?? [] })).filter((block) => block.lines.length);
}

function usedCols(lines) {
  return COLS.filter((col) => {
    if (col.key === "title") return true;
    if (col.key === "code") return lines.some((line) => Boolean(line.code));
    return lines.some((line) => line[col.key] != null && line[col.key] !== "");
  });
}

function cellColor(line, key) {
  if (key === "liabilityOut" || key === "liabilityIn") {
    const amount = parseAmount(line[key]);
    if (amount && amount > 0) return "var(--color-negative)";
  }
  if (line.section === "metric" && fold(line.title).includes("прибыл") && (key === "assetIn" || key === "income")) {
    const amount = parseAmount(line.assetIn ?? line.income);
    if (amount && amount > 0) return "var(--color-positive)";
    if (amount && amount < 0) return "var(--color-negative)";
  }
  return "var(--color-text)";
}

function notesHtml(notes) {
  return (notes || []).map((note) => `<div class="note">${escapeHtml(note)}</div>`).join("");
}

function balanceNotes(data) {
  const notes = [...(data.filterNotes || [])];
  if (state.city !== "all") notes.push("баланс №4 не делится по городам, фильтр города не применён");
  if (state.expenseKind !== "all") notes.push("фильтр «себестоимость / прочие» режет только провал в платежи, итоги №4 не пересчитаны");
  if (state.channel !== "all") notes.push("касса / безнал режет только ленту платежей, не строки №4");
  return notes;
}

function periodRangeNote() {
  if (state.periodType === "month" || !state.period) return "";
  return `<div class="note">В таблицах и KPI показан последний месяц диапазона — ${escapeHtml(monthTitle(state.period))}.</div>`;
}

function kpiCard(title, value, tone, delta, fullTitle) {
  const deltaTone = delta ? toneColor(delta.tone) : "var(--muted-foreground)";
  return `<div class="surface dm-kpi-card"><div class="dm-kpi-label" title="${escapeHtml(fullTitle || title)}">${escapeHtml(title)}</div><div class="dm-kpi-metric" style="color:${toneColor(tone || "fact")}" title="${escapeHtml(value)}">${escapeHtml(value)}</div><div class="dm-kpi-delta" style="color:${deltaTone}" title="${escapeHtml(delta?.text || "")}">${delta ? escapeHtml(delta.text) : "&nbsp;"}</div></div>`;
}

function drawChart(series, activePeriod) {
  const width = 1040;
  const height = 300;
  const pad = { l: 78, r: 18, t: 18, b: 36 };
  const keys = [
    { name: "balance", label: "Баланс", color: "var(--color-fact)" },
    { name: "income", label: "Приход", color: "var(--color-accent)" },
    { name: "expense", label: "Расход", color: "var(--color-negative)" },
    { name: "profit", label: "Прибыль", color: "var(--color-positive)" },
  ];
  const values = series.flatMap((point) => keys.map((key) => parseAmount(point[key.name])).filter((n) => n != null));
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const span = max - min || 1;
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const x = (i) => pad.l + (series.length <= 1 ? innerW / 2 : (i * innerW) / (series.length - 1));
  const y = (v) => pad.t + ((max - v) / span) * innerH;
  const ticks = 4;
  const grid = Array.from({ length: ticks + 1 }, (_, i) => {
    const value = max - (span * i) / ticks;
    const yy = y(value).toFixed(1);
    return `<line x1="${pad.l}" y1="${yy}" x2="${width - pad.r}" y2="${yy}" stroke="var(--color-neutral-300)" stroke-opacity="0.6"/><text x="${pad.l - 8}" y="${Number(yy) + 4}" text-anchor="end" font-size="11" fill="var(--muted-foreground)">${escapeHtml(formatMoney(value))}</text>`;
  }).join("");
  const labels = series
    .map((point, i) => {
      const active = point.period === activePeriod;
      return `<text data-chart-period="${escapeHtml(point.period)}" x="${x(i)}" y="${height - 10}" text-anchor="middle" font-size="11" font-weight="${active ? 700 : 500}" fill="${active ? "var(--color-text)" : "var(--muted-foreground)"}" style="cursor:pointer">${escapeHtml(monthTitle(point.period))}</text>`;
    })
    .join("");
  const hits = series
    .map((point, i) => {
      const left = series.length <= 1 ? pad.l : i === 0 ? pad.l : (x(i - 1) + x(i)) / 2;
      const right = series.length <= 1 ? width - pad.r : i === series.length - 1 ? width - pad.r : (x(i) + x(i + 1)) / 2;
      return `<rect data-chart-period="${escapeHtml(point.period)}" x="${left}" y="${pad.t}" width="${Math.max(8, right - left)}" height="${innerH}" fill="transparent" style="cursor:pointer"/>`;
    })
    .join("");
  const paths = keys
    .map((key) => {
      const pts = series
        .map((point, i) => {
          const v = parseAmount(point[key.name]);
          if (v == null) return null;
          return `${x(i).toFixed(1)},${y(v).toFixed(1)}`;
        })
        .filter(Boolean);
      const dots = series
        .map((point, i) => {
          const v = parseAmount(point[key.name]);
          if (v == null) return "";
          return `<circle data-chart-period="${escapeHtml(point.period)}" cx="${x(i)}" cy="${y(v)}" r="3.5" fill="${key.color}" style="cursor:pointer"><title>${escapeHtml(key.label)} · ${escapeHtml(monthTitle(point.period))} · ${escapeHtml(formatMoney(v))}</title></circle>`;
        })
        .join("");
      return `<polyline fill="none" stroke="${key.color}" stroke-width="2.2" points="${pts.join(" ")}" />${dots}`;
    })
    .join("");
  const legend = keys.map((key) => `<span><i style="background:${key.color}"></i>${key.label}</span>`).join("");
  if (!series.length) return `<div class="muted">Нет помесячных блоков №4 для графика.</div>`;
  return `<div class="chart-legend">${legend}</div><div class="chart-host"><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Динамика баланса и ДДС">${grid}${hits}${paths}${labels}</svg></div>`;
}

function linesTable(lines) {
  const cols = usedCols(lines);
  const head = cols
    .map((col) => `<th style="text-align:${col.key === "title" || col.key === "code" ? "left" : "right"}">${col.label}</th>`)
    .join("");
  const body = lines
    .map((line) => {
      const clickable = Boolean(line.code) || /отч[её]т\s*№?\s*3/i.test(line.title);
      const active = line.id === state.lineId;
      const weight = line.section === "total" || line.section === "metric" ? 650 : 400;
      const cells = cols
        .map((col) => {
          const text = col.key === "title" ? line.title : col.key === "code" ? line.code ?? "" : formatMoney(line[col.key]);
          const cls = col.key === "title" ? "dm-title" : col.key === "code" ? "" : "dm-num";
          const align = col.key === "title" || col.key === "code" ? "left" : "right";
          const fw = col.key === "title" ? weight : 400;
          return `<td class="${cls}" style="text-align:${align};font-weight:${fw};color:${cellColor(line, col.key)}">${escapeHtml(text)}</td>`;
        })
        .join("");
      return `<tr class="${active ? "row-active" : ""} ${clickable ? "clickable" : ""}" ${clickable ? `data-line="${escapeHtml(line.id)}"` : ""}>${cells}</tr>`;
    })
    .join("");
  return `<div class="dm-table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function filterPayments(data) {
  if (!data || data.kind === "report3") return data;
  let payments = data.payments || [];
  if (state.channel === "cash" || state.channel === "bank") {
    payments = payments.filter((row) => row.channel === state.channel);
  }
  if (state.expenseKind === "cost") {
    payments = payments.filter((row) => COST.has(row.articleCode || ""));
  } else if (state.expenseKind === "other") {
    payments = payments.filter((row) => !COST.has(row.articleCode || ""));
  }
  return { ...data, payments };
}

function paymentsPanel(lineId) {
  const raw = (window.DEMO.payments[state.period] || {})[lineId];
  if (!raw) return "";
  const data = filterPayments(raw);
  const report3 = data.kind === "report3";
  const sub = report3
    ? `расшифровка листа «Отчет №3» · ${data.monthLabel ?? data.period}`
    : `код ${data.line.code ?? "—"} · ${data.period}`;
  let body = notesHtml(data.filterNotes);
  if (report3 && data.report4) {
    body += `<div style="font-size:13px;margin-bottom:10px">ячейка №4 «Сумма по отчету №3»: ${escapeHtml(formatMoney(data.report4))}</div>`;
  }
  if (report3 && data.rows?.length) {
    body += `<div class="dm-table-wrap"><table><thead><tr><th style="text-align:left">Статья</th><th style="text-align:left">Код</th><th class="dm-num">Сумма</th></tr></thead><tbody>${data.rows
      .map(
        (row) =>
          `<tr><td style="font-weight:${row.section === "total" ? 650 : 400}">${escapeHtml(row.title)}</td><td>${escapeHtml(row.code ?? "")}</td><td class="dm-num">${escapeHtml(formatMoney(row.amount))}</td></tr>`,
      )
      .join("")}</tbody></table></div>`;
  } else if (!report3 && !data.payments.length) {
    body += `<div class="muted">${escapeHtml(data.filterNotes[0] ?? "Платежей с этим кодом за месяц нет.")}</div>`;
  } else if (!report3) {
    body += `<div class="dm-table-wrap"><table><thead><tr><th style="text-align:left">Дата</th><th class="dm-num">Сумма</th><th style="text-align:left">Направление</th><th style="text-align:left">Канал</th><th style="text-align:left">Комментарий</th></tr></thead><tbody>${data.payments
      .map(
        (row) =>
          `<tr><td>${escapeHtml(row.occurredOn ?? "—")}</td><td class="dm-num">${escapeHtml(formatMoney(row.amount))}</td><td>${escapeHtml(DIR[row.direction] ?? row.direction)}</td><td>${escapeHtml(CHANNEL[row.channel] ?? row.channel)}</td><td>${escapeHtml(row.comment ?? "—")}</td></tr>`,
      )
      .join("")}</tbody></table></div>`;
  }
  return `<div class="surface detail"><div class="detail-head"><div><div style="font-weight:600">${escapeHtml(data.line.title ?? "Платежи")}</div><div class="note" style="margin:0">${escapeHtml(sub)}</div></div><button type="button" class="dm-ghost-btn" data-close-payments>Закрыть</button></div>${body}</div>`;
}

function renderBalance() {
  const data = currentBalance();
  if (!data) return `<div class="muted">Нет блока №4 за выбранный период.</div>`;
  const profit = parseAmount(data.kpi.monthProfit);
  const debt = parseAmount(data.kpi.materialsDebt);
  const prev = data.kpi.compare;
  const groups = groupLines(data.lines);
  const blocks = groups.length
    ? groups
        .map((group) => {
          const shown = state.collapsed[group.id] !== true;
          return `<div class="panel"><button type="button" class="block-toggle" data-block="${group.id}"><span>${escapeHtml(group.title)}</span><span class="count">${shown ? "свернуть" : rowsLabel(group.lines.length)}</span></button>${shown ? linesTable(group.lines) : ""}</div>`;
        })
        .join("")
    : `<div class="muted">Нет строк отчёта №4 за выбранный месяц.</div>`;
  const compare = data.kpi.comparePeriod
    ? `<div class="dm-kpi-compare-note">сравнение с ${escapeHtml(monthTitle(data.kpi.comparePeriod))}</div>`
    : "";
  const series = windowSeries(window.DEMO.series || [], data.period, state.periodType);
  return `
    ${notesHtml(balanceNotes(data))}
    ${periodRangeNote()}
    <div>
      ${compare}
      <div class="dm-kpi-cards">
        ${kpiCard("Подписано контрактов", formatMoney(data.kpi.signedContracts), "fact", metricDelta(data.kpi.signedContracts, prev?.signedContracts, "up-good"))}
        ${kpiCard("Касса + РС", formatMoney(data.kpi.cashAndBank), "fact", metricDelta(data.kpi.cashAndBank, prev?.cashAndBank, "up-good"))}
        ${kpiCard("Задолженность по мат.", formatMoney(data.kpi.materialsDebt), moneyTone(debt, "debt"), metricDelta(data.kpi.materialsDebt, prev?.materialsDebt, "down-good"), "Задолженность по материалам")}
        ${kpiCard("Прибыль за месяц", formatMoney(data.kpi.monthProfit), moneyTone(profit, "profit"), metricDelta(data.kpi.monthProfit, prev?.monthProfit, "up-good"))}
        ${kpiCard("Незакрытые объекты", formatCount(data.kpi.openHouses))}
      </div>
    </div>
    <div class="panel" style="margin-bottom:16px">
      <div class="chart-head">
        <h2>Динамика баланса и ДДС</h2>
        <span class="note" style="margin:0">${escapeHtml(data.sourceSheet ?? "")}</span>
      </div>
      ${drawChart(series, data.period)}
    </div>
    <div class="caption">Активы и пассивы · ${escapeHtml(monthTitle(data.period))}</div>
    <div class="dm-balance-grid">${blocks}</div>
    <div class="hint">Строка с кодом статьи открывает платежи. «Сумма по отчету №3» — расшифровку листа.</div>
    ${state.lineId ? paymentsPanel(state.lineId) : ""}
  `;
}

function sortHouses(houses) {
  return [...houses].sort((a, b) => {
    if (a.closed !== b.closed) return a.closed ? 1 : -1;
    return Number(a.number) - Number(b.number) || String(a.number).localeCompare(String(b.number), "ru");
  });
}

function houseText(value) {
  return (value ?? "").trim();
}

function compareHouses(a, b, col, dir) {
  const sign = dir === "asc" ? 1 : -1;
  let left;
  let right;
  if (col === "number") {
    const na = Number(a.number);
    const nb = Number(b.number);
    left = Number.isFinite(na) ? na : a.number;
    right = Number.isFinite(nb) ? nb : b.number;
  } else if (col === "amount") {
    left = parseAmount(a.amount);
    right = parseAmount(b.amount);
  } else if (col === "moneyIn") {
    const iso = (value) => {
      if (!value) return null;
      const found = String(value).match(/^(\d{4}-\d{2}-\d{2})/);
      return found ? Date.parse(found[1]) : String(value).toLocaleLowerCase();
    };
    left = iso(a.moneyIn);
    right = iso(b.moneyIn);
  } else if (col === "client") {
    left = houseText(a.client).toLocaleLowerCase("ru");
    right = houseText(b.client).toLocaleLowerCase("ru");
  } else if (col === "status") {
    left = houseText(a.status).toLocaleLowerCase("ru");
    right = houseText(b.status).toLocaleLowerCase("ru");
  } else {
    left = houseText(a.party).toLocaleLowerCase("ru");
    right = houseText(b.party).toLocaleLowerCase("ru");
  }
  if (left == null && right == null) return 0;
  if (left == null) return 1;
  if (right == null) return -1;
  if (typeof left === "number" && typeof right === "number") return (left - right) * sign;
  return String(left).localeCompare(String(right), "ru", { numeric: true }) * sign;
}

function houseDetail(house) {
  const card = house.card;
  const cardHtml = card
    ? `<div style="font-weight:600;margin-bottom:8px">Карточка · лист «${escapeHtml(card.sheet)}»</div>
       ${card.project ? `<div style="font-size:13px;margin-bottom:8px">проект ${escapeHtml(card.project)}</div>` : ""}
       <div class="cost-pair"><div><div class="lbl">Себестоимость</div><div class="val">${escapeHtml(formatMoney(card.cost))}</div></div><div><div class="lbl">Приход</div><div class="val">${escapeHtml(formatMoney(card.income))}</div></div></div>
       <div style="display:grid;gap:6px">${Object.entries(card.lines)
         .map(([key, value]) => `<div class="line-row"><span>${escapeHtml(LINE_LABEL[key] ?? key)}</span><span>${escapeHtml(formatMoney(value))}</span></div>`)
         .join("")}</div>`
    : `<div class="muted" style="font-size:14px;line-height:1.45">Лист клиента не сопоставился. Себестоимость не показываем — в таблицах нет карточки этого дома.</div>`;
  return `<div class="surface detail">
    <div class="detail-head">
      <div>
        <div style="font-weight:700;font-size:18px">Дом № ${escapeHtml(house.number)}</div>
        <div style="font-size:14px;margin-top:4px">${escapeHtml(house.client ?? "клиент не указан")}</div>
        <div style="font-size:13px;margin-top:4px;color:${statusColor(house.status, house.closed)}">${escapeHtml(house.status ?? "без статуса")}</div>
      </div>
      <button type="button" class="dm-ghost-btn" data-close-house>Закрыть</button>
    </div>
    <div class="house-meta" style="margin-bottom:16px">
      <span>сумма контракта ${escapeHtml(formatMoney(house.amount))}</span>
      <span>поступление денег ${escapeHtml(formatMoneyIn(house.moneyIn))}</span>
      <span>партия ${escapeHtml(house.party ?? "—")}</span>
      ${house.comment ? `<span>${escapeHtml(house.comment)}</span>` : ""}
    </div>
    ${cardHtml}
  </div>`;
}

function renderObjects() {
  const data = window.DEMO.objects;
  const base = sortHouses(data.houses);
  const houses = state.houseSort ? [...base].sort((a, b) => compareHouses(a, b, state.houseSort.col, state.houseSort.dir)) : base;
  const current = houses.find((house) => house.number === state.house) ?? null;
  const cards = houses
    .map((house) => {
      const on = house.number === state.house;
      return `<button type="button" class="dm-house-card" data-house="${escapeHtml(house.number)}" data-on="${on}">
        <div class="house-card-top"><span class="house-no">№ ${escapeHtml(house.number)}</span><span class="house-status" style="color:${statusColor(house.status, house.closed)}">${escapeHtml(house.status ?? "без статуса")}</span></div>
        <div class="house-client">${escapeHtml(house.client ?? "клиент не указан")}</div>
        <div class="house-meta"><span>сумма ${escapeHtml(formatMoney(house.amount))}</span><span>деньги ${escapeHtml(formatMoneyIn(house.moneyIn))}</span><span>${escapeHtml(house.party ?? "партия не указана")}</span></div>
      </button>`;
    })
    .join("");
  const head = HOUSE_COLS.map((col) => {
    const active = state.houseSort?.col === col.id;
    const mark = active ? (state.houseSort.dir === "asc" ? "↑" : "↓") : "";
    return `<th style="${col.align === "right" ? "text-align:right" : ""}"><button type="button" class="dm-house-sort" data-house-sort="${col.id}" data-on="${active}" aria-sort="${active ? (state.houseSort.dir === "asc" ? "ascending" : "descending") : "none"}">${escapeHtml(col.label)}<span class="dm-house-sort-mark" aria-hidden="true">${mark}</span></button></th>`;
  }).join("");
  const table = `<table class="dm-house-table"><thead><tr>${head}</tr></thead><tbody>${houses
    .map((house) => {
      const on = house.number === state.house;
      return `<tr data-on="${on}" data-house="${escapeHtml(house.number)}" style="cursor:pointer"><td>${escapeHtml(house.number)}</td><td>${escapeHtml(house.client ?? "—")}</td><td style="color:${statusColor(house.status, house.closed)};font-weight:600">${escapeHtml(house.status ?? "—")}</td><td style="text-align:right">${escapeHtml(formatMoney(house.amount))}</td><td>${escapeHtml(formatMoneyIn(house.moneyIn))}</td><td>${escapeHtml(house.party ?? "—")}</td></tr>`;
    })
    .join("")}</tbody></table>`;
  const notes = [...(data.filterNotes || [])];
  if (state.city !== "all") notes.push("у домов календаря город не записан, фильтр города не применён");
  return `
    ${notesHtml(notes)}
    ${periodRangeNote()}
    <div class="objects-head">
      <div><b>${escapeHtml(formatCount(data.openCount))}</b> незакрытых · ${base.length} в календаре</div>
      <div style="display:flex;gap:8px">
        <button type="button" class="dm-tab" data-objects-view="cards" data-on="${state.objectsView === "cards"}" style="font-size:13px;padding:7px 14px">Карточки</button>
        <button type="button" class="dm-tab" data-objects-view="table" data-on="${state.objectsView === "table"}" style="font-size:13px;padding:7px 14px">Таблица</button>
      </div>
    </div>
    <div class="panel"><div class="dm-objects-board">${state.objectsView === "cards" ? `<div class="dm-house-cards">${cards}</div>` : table}</div></div>
    ${current ? houseDetail(current) : ""}
  `;
}

function renderPayroll() {
  const data = window.DEMO.payroll[state.period];
  if (!data) return `<div class="muted">Нет мотивации за выбранный период.</div>`;
  const notes = [...data.filterNotes];
  if (state.city !== "all" && !notes.some((note) => note.includes("городам"))) {
    notes.unshift("мотивация не делится по городам, фильтр города не применён");
  }
  const chevron = (open, role) =>
    `<button type="button" class="dm-payroll-chevron" aria-label="${open ? "Свернуть" : "Раскрыть"} ${escapeHtml(role)}"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" style="${open ? "transform:rotate(180deg)" : ""}"><path d="M4.5 7.2 9 11.2 13.5 7.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
  const roles = data.roles
    .map((role) => {
      const expanded = Boolean(state.expandedRoles[role.role]);
      const canExpand = role.kpis.length > 0;
      const details = expanded
        ? `<tr class="dm-payroll-head"><td>KPI</td><td class="dm-payroll-num">Кол-во</td><td class="dm-payroll-num">Ставка</td><td class="dm-payroll-num">Сумма</td><td></td></tr>${role.kpis
            .map(
              (kpi) =>
                `<tr class="dm-payroll-kpi"><td title="${escapeHtml(kpi.name)}">${escapeHtml(kpi.name)}</td><td class="dm-payroll-num" title="${escapeHtml(formatMoney(kpi.qty))}">${escapeHtml(formatMoney(kpi.qty))}</td><td class="dm-payroll-num" title="${escapeHtml(formatMoney(kpi.rate))}">${escapeHtml(formatMoney(kpi.rate))}</td><td class="dm-payroll-num" title="${escapeHtml(formatFact(kpi.amount, kpi.qty))}">${escapeHtml(formatFact(kpi.amount, kpi.qty))}</td><td></td></tr>`,
            )
            .join("")}`
        : "";
      const roleAttr = canExpand ? ` data-role="${escapeHtml(role.role)}" tabindex="0"` : "";
      return `<tr class="dm-payroll-role" data-open="${expanded ? "true" : "false"}" data-expand="${canExpand ? "true" : "false"}"${roleAttr}><td title="${escapeHtml(role.sheet)}">${escapeHtml(role.role)}</td><td></td><td></td><td class="dm-payroll-num">${escapeHtml(formatMoney(role.salary))}</td><td class="dm-payroll-toggle">${canExpand ? chevron(expanded, role.role) : ""}</td></tr>${details}`;
    })
    .join("");
  const rates = `<section><h3 style="margin:0 0 10px;font-size:15px;font-family:var(--font-body)">Ставки сборки</h3><div class="dm-table-wrap"><table><thead><tr><th style="text-align:left">Модель</th><th class="dm-num">Площадь, м²</th><th class="dm-num">Цена за м²</th><th class="dm-num">ЗП бригады</th></tr></thead><tbody>${data.assemblyRates
    .map(
      (row) =>
        `<tr><td>${escapeHtml(row.model)}</td><td class="dm-num">${escapeHtml(formatMoney(row.area))}</td><td class="dm-num">${escapeHtml(formatMoney(row.priceM2))}</td><td class="dm-num">${escapeHtml(formatMoney(row.crewPay))}</td></tr>`,
    )
    .join("")}</tbody></table></div></section>`;
  const payouts = data.assemblyPayouts.length
    ? `<section><h3 style="margin:0 0 10px;font-size:15px;font-family:var(--font-body)">Выплаты бригадам</h3><div class="dm-table-wrap"><table><thead><tr><th style="text-align:left">Бригада</th><th style="text-align:left">Модель</th><th style="text-align:left">Дом</th><th class="dm-num">Выплачено</th><th class="dm-num">Финал</th><th style="text-align:left">Месяц</th></tr></thead><tbody>${data.assemblyPayouts
        .map(
          (row) =>
            `<tr><td>${escapeHtml(row.crew)}</td><td>${escapeHtml(row.model ?? "—")}</td><td>${escapeHtml(row.houseNumber ?? "—")}</td><td class="dm-num">${escapeHtml(formatMoney(row.paid))}</td><td class="dm-num">${escapeHtml(formatMoney(row.final))}</td><td>${escapeHtml(row.monthLabel ?? "—")}</td></tr>`,
        )
        .join("")}</tbody></table></div></section>`
    : `<section><h3 style="margin:0 0 10px;font-size:15px;font-family:var(--font-body)">Выплаты бригадам</h3><div class="muted" style="font-size:14px">За выбранный месяц выплат нет — не подставляем ноль.</div></section>`;
  return `${notesHtml(notes)}${periodRangeNote()}<div class="panel"><div class="dm-table-wrap"><table class="dm-payroll-table"><colgroup><col><col style="width:110px"><col style="width:120px"><col style="width:140px"><col style="width:48px"></colgroup><tbody>${roles}</tbody></table></div></div><div class="panel" style="margin-top:16px"><h2 class="section-title" style="margin-bottom:14px">Сборка</h2><div style="display:grid;gap:16px">${rates}${payouts}</div></div>`;
}

function bedroomsLabel(value) {
  if (!value) return "—";
  const folded = value.toLocaleLowerCase();
  if (folded === "студия") return "студия";
  const n = Number(value);
  if (n === 1) return "1 спальня";
  if (n === 2) return "2 спальни";
  if (n === 3) return "3 спальни";
  return value;
}

function pricePair(oldValue, newValue) {
  const was = parseAmount(oldValue);
  const now = parseAmount(newValue);
  let delta = null;
  if (was != null && now != null && was !== 0 && was !== now) {
    const ratio = ((now - was) / was) * 100;
    const sign = ratio > 0 ? "+" : "−";
    delta = {
      text: `${sign}${pctFmt.format(Math.abs(ratio))}%`,
      color: ratio > 0 ? "var(--color-positive)" : "var(--color-negative)",
    };
  }
  return { old: formatMoney(oldValue), next: formatMoney(newValue), delta };
}

function renderPrices() {
  const data = window.DEMO.prices;
  const notes = [...(data.filterNotes || [])];
  if (state.city !== "all") notes.push("прайс домов не делится по городам; допы по городам в этот экран не входят");
  const headPacks = PACKS.map((pack) => `<th colspan="2" style="text-align:center">${pack.label}</th>`).join("");
  const sub = PACKS.map(() => `<th class="dm-num">старые</th><th class="dm-num">с 01.07</th>`).join("");
  const rows = data.rows
    .map((row) => {
      const cells = PACKS.map((pack) => {
        const pair = pricePair(row.old?.[pack.key], row.new?.[pack.key]);
        const delta = pair.delta
          ? `<span style="margin-left:8px;font-size:12px;font-weight:600;color:${pair.delta.color}">${escapeHtml(pair.delta.text)}</span>`
          : "";
        return `<td class="dm-num">${escapeHtml(pair.old)}</td><td class="dm-num" style="white-space:nowrap">${escapeHtml(pair.next)}${delta}</td>`;
      }).join("");
      return `<tr><td style="font-weight:600">${escapeHtml(row.model)}</td><td>${escapeHtml(bedroomsLabel(row.bedrooms))}</td>${cells}</tr>`;
    })
    .join("");
  return `<div class="chip" style="margin-bottom:10px">справочный экран</div>${notesHtml(notes)}<div class="panel"><h2 class="section-title" style="margin-bottom:14px">Прайс домов</h2><div class="dm-table-wrap prices-table"><table><thead><tr><th style="text-align:left" rowspan="2">Модель</th><th style="text-align:left" rowspan="2">Спальни</th>${headPacks}</tr><tr>${sub}</tr></thead><tbody>${rows}</tbody></table></div></div>`;
}

function pickerHtml(options, current) {
  const index = Math.max(0, options.findIndex((item) => item.value === current.value));
  const prev = options[index - 1];
  const next = options[index + 1];
  const months = MONTHS_SHORT.map((name, i) => {
    const month = i + 1;
    const inRange = current.months.includes(month);
    const available = options.some((item) => item.months.includes(month));
    return `<div class="period-month" data-in="${inRange}" data-available="${available}">${name}</div>`;
  }).join("");
  const note = state.periodType === "month" ? "" : `<div class="period-pop-note">таблицы — последний месяц интервала</div>`;
  return `<div class="period-pop-nav"><button type="button" class="dm-icon-btn" style="width:32px;height:32px" data-period-step="${prev ? escapeHtml(prev.value) : ""}" ${prev ? "" : "disabled"} aria-label="Предыдущий период">‹</button><div class="period-pop-title">${escapeHtml(current.title)}</div><button type="button" class="dm-icon-btn" style="width:32px;height:32px" data-period-step="${next ? escapeHtml(next.value) : ""}" ${next ? "" : "disabled"} aria-label="Следующий период">›</button></div><div class="period-pop-range">${escapeHtml(current.fromLabel)} — ${escapeHtml(current.toLabel)}</div><div class="period-months">${months}</div>${note}`;
}

function renderChrome() {
  document.querySelectorAll("#period-types button").forEach((el) => {
    el.setAttribute("data-on", el.dataset.type === state.periodType ? "true" : "false");
  });
  const year = dataYear(window.DEMO.meta.asOf);
  const options = rangeOptions(state.periodType, window.DEMO.meta.periods || [], year);
  const current = options.find((item) => item.value === state.period) || options[0];
  document.getElementById("period-field-label").textContent = rangeFieldLabel(state.periodType);
  const button = document.getElementById("period-btn");
  button.textContent = current ? current.title : "нет периодов №4";
  button.disabled = !current;
  const pop = document.getElementById("period-pop");
  if (!state.pickerOpen || !current) {
    pop.hidden = true;
    pop.innerHTML = "";
    return;
  }
  const box = button.getBoundingClientRect();
  pop.hidden = false;
  pop.style.top = `${box.bottom + 8}px`;
  pop.style.left = `${box.left}px`;
  pop.innerHTML = pickerHtml(options, current);
}

function render() {
  renderChrome();
  const root = document.getElementById("root");
  if (state.tab === "balance") root.innerHTML = renderBalance();
  else if (state.tab === "objects") root.innerHTML = renderObjects();
  else if (state.tab === "payroll") root.innerHTML = renderPayroll();
  else root.innerHTML = renderPrices();
}

function setPeriod(period, periodType) {
  if (periodType) state.periodType = periodType;
  state.period = period;
  state.lineId = null;
  state.pickerOpen = false;
  render();
}

function setTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const dark = theme === "dark";
  document.getElementById("theme-toggle").innerHTML = dark
    ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`
    : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"></path></svg>`;
}

function boot() {
  const demo = window.DEMO;
  if (!demo || !demo.balances) {
    document.getElementById("root").textContent = "Не загрузился data.js";
    return;
  }
  const periods = demo.meta.periods || [];
  const year = dataYear(demo.meta.asOf);
  state.period = snapPeriod(state.periodType, state.period, periods, year);
  const asOf = demo.meta.asOf ? new Date(demo.meta.asOf) : null;
  const stamp = asOf
    ? asOf.toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "снимок";
  document.getElementById("freshness").textContent = `обновлено ${stamp}`;
  document.getElementById("tabs").addEventListener("click", (event) => {
    const btn = event.target.closest("[data-tab]");
    if (!btn) return;
    state.tab = btn.dataset.tab;
    document.querySelectorAll("#tabs .dm-tab").forEach((el) => el.setAttribute("data-on", el === btn ? "true" : "false"));
    render();
  });
  document.getElementById("period-types").addEventListener("click", (event) => {
    const btn = event.target.closest("button");
    if (!btn) return;
    state.periodType = btn.dataset.type;
    state.period = snapPeriod(state.periodType, state.period, periods, year);
    state.lineId = null;
    state.pickerOpen = false;
    render();
  });
  document.getElementById("period-btn").addEventListener("click", () => {
    state.pickerOpen = !state.pickerOpen;
    render();
  });
  document.getElementById("period-pop").addEventListener("click", (event) => {
    const step = event.target.closest("[data-period-step]");
    if (!step || step.disabled || !step.dataset.periodStep) return;
    setPeriod(step.dataset.periodStep);
  });
  document.addEventListener("mousedown", (event) => {
    if (!state.pickerOpen) return;
    const node = event.target;
    if (document.getElementById("period-btn").contains(node) || document.getElementById("period-pop").contains(node)) return;
    state.pickerOpen = false;
    render();
  });
  document.getElementById("city-select").addEventListener("change", (event) => {
    state.city = event.target.value;
    render();
  });
  document.getElementById("kind-select").addEventListener("change", (event) => {
    state.expenseKind = event.target.value;
    render();
  });
  document.getElementById("channel-select").addEventListener("change", (event) => {
    state.channel = event.target.value;
    render();
  });
  document.getElementById("theme-toggle").addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    setTheme(next);
  });
  document.getElementById("root").addEventListener("click", (event) => {
    const chart = event.target.closest("[data-chart-period]");
    if (chart) {
      setPeriod(chart.dataset.chartPeriod, "month");
      return;
    }
    const line = event.target.closest("[data-line]");
    if (line) {
      state.lineId = line.dataset.line;
      render();
      return;
    }
    if (event.target.closest("[data-close-payments]")) {
      state.lineId = null;
      render();
      return;
    }
    const block = event.target.closest("[data-block]");
    if (block) {
      const id = block.dataset.block;
      state.collapsed[id] = state.collapsed[id] !== true;
      render();
      return;
    }
    const view = event.target.closest("[data-objects-view]");
    if (view) {
      state.objectsView = view.dataset.objectsView;
      render();
      return;
    }
    const sort = event.target.closest("[data-house-sort]");
    if (sort) {
      const col = sort.dataset.houseSort;
      const current = state.houseSort;
      if (!current || current.col !== col) state.houseSort = { col, dir: "asc" };
      else if (current.dir === "asc") state.houseSort = { col, dir: "desc" };
      else state.houseSort = null;
      render();
      return;
    }
    const house = event.target.closest("[data-house]");
    if (house) {
      state.house = house.dataset.house;
      render();
      return;
    }
    if (event.target.closest("[data-close-house]")) {
      state.house = null;
      render();
      return;
    }
    const role = event.target.closest("[data-role]");
    if (role) {
      const name = role.dataset.role;
      state.expandedRoles[name] = !state.expandedRoles[name];
      render();
    }
  });
  document.getElementById("root").addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const role = event.target.closest("[data-role]");
    if (!role) return;
    event.preventDefault();
    state.expandedRoles[role.dataset.role] = !state.expandedRoles[role.dataset.role];
    render();
  });
  render();
}

boot();
