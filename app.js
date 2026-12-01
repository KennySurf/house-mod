const moneyFmt = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const intFmt = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

const state = {
  tab: "balance",
  lineId: null,
  house: null,
  objectsView: "cards",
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

function kpiCard(title, value, tone) {
  const color =
    tone === "pos" ? "var(--color-positive)" : tone === "neg" ? "var(--color-negative)" : "var(--color-text)";
  return `<div class="surface kpi-card"><div class="kpi-title">${escapeHtml(title)}</div><div class="kpi-value" style="color:${color}">${escapeHtml(value)}</div></div>`;
}

function drawChart(series) {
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
    .map((point, i) => `<text x="${x(i)}" y="${height - 10}" text-anchor="middle" font-size="11" fill="var(--muted-foreground)">${escapeHtml(point.period ?? "")}</text>`)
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
          return `<circle cx="${x(i)}" cy="${y(v)}" r="3.5" fill="${key.color}"><title>${escapeHtml(key.label)} · ${escapeHtml(point.period)} · ${escapeHtml(formatMoney(v))}</title></circle>`;
        })
        .join("");
      return `<polyline fill="none" stroke="${key.color}" stroke-width="2.2" points="${pts.join(" ")}" />${dots}`;
    })
    .join("");
  const legend = keys
    .map((key) => `<span><i style="background:${key.color}"></i>${key.label}</span>`)
    .join("");
  return `<div class="chart-legend">${legend}</div><div class="chart-host"><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Динамика баланса и ДДС">${grid}${paths}${labels}</svg></div>`;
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

function paymentsPanel(lineId) {
  const data = window.DEMO.payments[lineId];
  if (!data) return "";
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
  const data = window.DEMO.balance;
  const profit = parseAmount(data.kpi.monthProfit);
  const debt = parseAmount(data.kpi.materialsDebt);
  const groups = groupLines(data.lines);
  const blocks = groups
    .map((group) => {
      const shown = state.collapsed[group.id] !== true;
      return `<div class="panel"><button type="button" class="block-toggle" data-block="${group.id}"><span>${escapeHtml(group.title)}</span><span class="count">${shown ? "свернуть" : rowsLabel(group.lines.length)}</span></button>${shown ? linesTable(group.lines) : ""}</div>`;
    })
    .join("");
  return `
    ${notesHtml(data.filterNotes)}
    <div class="kpi-grid">
      ${kpiCard("Подписано контрактов", formatMoney(data.kpi.signedContracts))}
      ${kpiCard("Касса + РС", formatMoney(data.kpi.cashAndBank), "fact")}
      ${kpiCard("Задолженность по материалам", formatMoney(data.kpi.materialsDebt), moneyTone(debt, "debt"))}
      ${kpiCard("Прибыль за месяц", formatMoney(data.kpi.monthProfit), moneyTone(profit, "profit"))}
      ${kpiCard("Незакрытые объекты", formatCount(data.kpi.openHouses))}
    </div>
    <div class="panel" style="margin-bottom:16px">
      <div class="chart-head">
        <h2>Динамика баланса и ДДС</h2>
        <span class="note" style="margin:0">${escapeHtml(data.sourceSheet ?? "")}</span>
      </div>
      ${drawChart(data.series)}
    </div>
    <div class="caption">Активы и пассивы · ${escapeHtml(data.period)}</div>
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
  const houses = sortHouses(data.houses);
  const current = houses.find((house) => house.number === state.house) ?? null;
  const cards = houses
    .map((house) => {
      const on = house.number === state.house;
      return `<button type="button" class="house-card" data-house="${escapeHtml(house.number)}" data-on="${on}">
        <div class="house-card-top"><span class="house-no">№ ${escapeHtml(house.number)}</span><span class="house-status" style="color:${statusColor(house.status, house.closed)}">${escapeHtml(house.status ?? "без статуса")}</span></div>
        <div class="house-client">${escapeHtml(house.client ?? "клиент не указан")}</div>
        <div class="house-meta"><span>сумма ${escapeHtml(formatMoney(house.amount))}</span><span>деньги ${escapeHtml(formatMoneyIn(house.moneyIn))}</span><span>${escapeHtml(house.party ?? "партия не указана")}</span></div>
      </button>`;
    })
    .join("");
  const table = `<div class="dm-table-wrap"><table><thead><tr><th style="text-align:left">№</th><th style="text-align:left">Клиент</th><th style="text-align:left">Статус</th><th class="dm-num">Сумма</th><th style="text-align:left">Деньги</th><th style="text-align:left">Партия</th></tr></thead><tbody>${houses
    .map((house) => {
      const on = house.number === state.house;
      return `<tr class="clickable ${on ? "row-active" : ""}" data-house="${escapeHtml(house.number)}"><td>${escapeHtml(house.number)}</td><td>${escapeHtml(house.client ?? "—")}</td><td style="color:${statusColor(house.status, house.closed)};font-weight:600">${escapeHtml(house.status ?? "—")}</td><td class="dm-num">${escapeHtml(formatMoney(house.amount))}</td><td>${escapeHtml(formatMoneyIn(house.moneyIn))}</td><td>${escapeHtml(house.party ?? "—")}</td></tr>`;
    })
    .join("")}</tbody></table></div>`;
  return `
    ${notesHtml(data.filterNotes)}
    <div class="objects-head">
      <div><b>${escapeHtml(formatCount(data.openCount))}</b> незакрытых · ${houses.length} в календаре</div>
      <div style="display:flex;gap:8px">
        <button type="button" class="dm-tab" data-objects-view="cards" data-on="${state.objectsView === "cards"}" style="font-size:13px;padding:7px 14px">Карточки</button>
        <button type="button" class="dm-tab" data-objects-view="table" data-on="${state.objectsView === "table"}" style="font-size:13px;padding:7px 14px">Таблица</button>
      </div>
    </div>
    <div class="panel">${state.objectsView === "cards" ? `<div class="house-grid">${cards}</div>` : table}</div>
    ${current ? houseDetail(current) : ""}
  `;
}

function renderPayroll() {
  const data = window.DEMO.payroll;
  const PREVIEW = 4;
  const roles = data.roles
    .map((role) => {
      const expanded = Boolean(state.expandedRoles[role.role]);
      const hidden = Math.max(0, role.kpis.length - PREVIEW);
      const rows = expanded ? role.kpis : role.kpis.slice(0, PREVIEW);
      const fillers = expanded ? 0 : Math.max(0, PREVIEW - rows.length);
      const kpiRows = rows
        .map(
          (kpi) =>
            `<div class="dm-kpi-grid"><span class="dm-kpi-name" title="${escapeHtml(kpi.name)}">${escapeHtml(kpi.name)}</span><span class="dm-kpi-num">${escapeHtml(formatMoney(kpi.qty))}</span><span class="dm-kpi-num">${escapeHtml(formatMoney(kpi.rate))}</span><span class="dm-kpi-num">${escapeHtml(formatFact(kpi.amount, kpi.qty))}</span></div>`,
        )
        .join("");
      const pads = Array.from({ length: fillers }, () => `<div class="dm-kpi-grid"></div>`).join("");
      const more =
        hidden > 0
          ? `<button type="button" class="linkish" data-role="${escapeHtml(role.role)}">${expanded ? "свернуть" : `ещё ${hidden}`}</button>`
          : "";
      return `<article class="surface role-card">
        <h3>${escapeHtml(role.role)}</h3>
        <div class="role-sheet" title="${escapeHtml(role.sheet)}">${escapeHtml(role.sheet)}</div>
        <div class="note" style="margin:0">Оклад</div>
        <div class="role-salary">${escapeHtml(formatMoney(role.salary))}</div>
        <div class="dm-kpi-grid dm-kpi-head"><span>KPI</span><span class="dm-kpi-num">Кол-во</span><span class="dm-kpi-num">Ставка</span><span class="dm-kpi-num">Сумма</span></div>
        ${kpiRows}${pads}<div style="min-height:28px">${more}</div>
      </article>`;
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
  return `${notesHtml(data.filterNotes)}<div class="dm-role-grid">${roles}</div><div class="panel" style="margin-top:16px"><h2 class="section-title" style="margin-bottom:14px">Сборка</h2><div style="display:grid;gap:16px">${rates}${payouts}</div></div>`;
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

function renderPrices() {
  const data = window.DEMO.prices;
  const headPacks = PACKS.map((pack) => `<th colspan="2">${pack.label}</th>`).join("");
  const sub = PACKS.map(() => `<th class="dm-num">старые</th><th class="dm-num">с 01.07</th>`).join("");
  const rows = data.rows
    .map((row) => {
      const cells = PACKS.map((pack) => {
        const oldValue = row.old?.[pack.key];
        const next = row.new?.[pack.key];
        const changed = oldValue != null && next != null && oldValue !== next;
        const color = changed ? "var(--color-accent)" : "var(--color-text)";
        return `<td class="dm-num" style="color:${color}">${escapeHtml(formatMoney(oldValue))}</td><td class="dm-num" style="color:${color}">${escapeHtml(formatMoney(next))}</td>`;
      }).join("");
      return `<tr><td style="font-weight:600">${escapeHtml(row.model)}</td><td>${escapeHtml(bedroomsLabel(row.bedrooms))}</td>${cells}</tr>`;
    })
    .join("");
  return `<div class="chip" style="margin-bottom:10px">справочный экран</div>${notesHtml(data.filterNotes)}<div class="panel"><h2 class="section-title" style="margin-bottom:14px">Прайс домов</h2><div class="dm-table-wrap prices-table"><table><thead><tr><th style="text-align:left" rowspan="2">Модель</th><th style="text-align:left" rowspan="2">Спальни</th>${headPacks}</tr><tr>${sub}</tr></thead><tbody>${rows}</tbody></table></div></div>`;
}

function render() {
  const root = document.getElementById("root");
  if (state.tab === "balance") root.innerHTML = renderBalance();
  else if (state.tab === "objects") root.innerHTML = renderObjects();
  else if (state.tab === "payroll") root.innerHTML = renderPayroll();
  else root.innerHTML = renderPrices();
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
  if (!demo) {
    document.getElementById("root").textContent = "Не загрузился data.js";
    return;
  }
  const asOf = demo.meta.asOf ? new Date(demo.meta.asOf) : null;
  const stamp = asOf
    ? asOf.toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "снимок";
  document.getElementById("freshness").textContent = `обновлено ${stamp}`;
  const select = document.getElementById("period-select");
  select.innerHTML = (demo.meta.periods || []).map((item) => `<option value="${escapeHtml(item)}" ${item === demo.period ? "selected" : ""}>${escapeHtml(item)}</option>`).join("");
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
    document.querySelectorAll("#period-types button").forEach((el) => el.setAttribute("data-on", el === btn ? "true" : "false"));
  });
  document.getElementById("theme-toggle").addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    setTheme(next);
  });
  document.getElementById("root").addEventListener("click", (event) => {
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
  render();
}

boot();
