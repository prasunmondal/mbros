#!/usr/bin/env node
/*
 * Re-runnable setup of the usage spreadsheet through GridBase (ADR-006): creates the events
 * worksheet (USAGE_WORKSHEET) and its columns. With --reports it also creates report tabs
 * (dashboard, daily, customers, orders, features, traffic) filled with live formulas; those are
 * extra tabs in the spreadsheet, so only pass it when the owner wants them.
 *
 *   node scripts/setup-usage-sheet.js [--reports]                      # endpoint + id from log-worker.js
 *   node scripts/setup-usage-sheet.js [--reports] <spreadsheetId> [endpoint]
 *
 * Re-running rewrites the report tabs (REPLACE_ALL_DATA) and never touches event rows.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const worker = fs.readFileSync(path.join(__dirname, '..', 'log-worker.js'), 'utf8');
const readConst = name => {
    const match = worker.match(new RegExp(`const ${name} = ([^;]+);`));
    if (!match) throw new Error(`${name} not found in log-worker.js`);
    return JSON.parse(match[1].replace(/\s+/g, ' '));
};

const withReports = process.argv.includes('--reports');
const [idArg, endpointArg] = process.argv.slice(2).filter(arg => arg !== '--reports');
const spreadsheetId = idArg || readConst('USAGE_SPREADSHEET_ID');
const endpoint = endpointArg || readConst('GRIDBASE_URL');
const EVENTS = readConst('USAGE_WORKSHEET');
const COLUMNS = readConst('USAGE_COLUMNS');
if (!spreadsheetId) {
    console.error('No spreadsheet id: set USAGE_SPREADSHEET_ID in log-worker.js or pass it as the first argument.');
    process.exit(2);
}

// Column letter (A, B, …) and whole-column range of an event field, so formulas follow USAGE_COLUMNS
const letter = name => {
    const index = COLUMNS.indexOf(name);
    if (index < 0) throw new Error(`Unknown usage column: ${name}`);
    return String.fromCharCode(65 + index);
};
const col = name => `${EVENTS}!${letter(name)}2:${letter(name)}`;
const lastCol = letter(COLUMNS[COLUMNS.length - 1]);
const allData = `${EVENTS}!A:${lastCol}`;

/* ---------- dashboard: one row per metric, for today / 7 days / 30 days ---------- */
const WINDOWS = { today: 'TODAY()', last7Days: 'TODAY()-6', last30Days: 'TODAY()-29' };
const since = start => `${col('eventDate')}>=${start}`;
const uniqueWhere = (field, start, ...conditions) =>
    `=IFERROR(COUNTUNIQUE(FILTER(${col(field)}, ${[since(start), ...conditions].join(', ')})), 0)`;
const countEvent = (event, start) =>
    `=COUNTIFS(${col('event')}, "${event}", ${col('eventDate')}, ">="&${start})`;
const sumEvent = (event, start) =>
    `=SUMIFS(${col('value')}, ${col('event')}, "${event}", ${col('eventDate')}, ">="&${start})`;

// Metrics that divide two rows refer to them by the row they land on (header is row 1)
const METRICS = [
    ['Unique visitors', s => uniqueWhere('visitorId', s)],
    ['New visitors', s => uniqueWhere('visitorId', s, `${col('isNewVisitor')}=TRUE`)],
    ['Returning visitors', s => uniqueWhere('visitorId', s, `${col('visitNumber')}>1`)],
    ['Visits', s => uniqueWhere('sessionId', s)],
    ['Visits that saw the order form', s => uniqueWhere('sessionId', s, `${col('event')}="order_form_view"`)],
    ['Visits that sent an order', s => uniqueWhere('sessionId', s, `${col('event')}="order_sent"`)],
    ['Order conversion (visits → order)', (s, c) => `=IFERROR(ROUND(${c('Visits that sent an order')}/${c('Visits')}*100, 1)&"%", "-")`],
    ['Order form → order', (s, c) => `=IFERROR(ROUND(${c('Visits that sent an order')}/${c('Visits that saw the order form')}*100, 1)&"%", "-")`],
    ['Orders sent', s => countEvent('order_sent', s)],
    ['Kg ordered', s => sumEvent('order_sent', s)],
    ['Pre-bookings sent', s => countEvent('prebook_sent', s)],
    ['Kg pre-booked', s => sumEvent('prebook_sent', s)],
    ['Calls tapped', s => countEvent('call_click', s)],
    ['WhatsApp links tapped', s => countEvent('whatsapp_click', s)],
    ['UPI pay taps', s => countEvent('upi_pay_click', s)],
    ['UPI amount entered (₹)', s => sumEvent('upi_pay_click', s)],
    ['Payment details copied', s => countEvent('copy_detail', s)],
    ['UPI QR shared', s => countEvent('upi_qr_share', s)],
    ['Referrals shared', s => countEvent('refer_share', s)],
    ['Contact shared', s => countEvent('contact_share', s)],
    ['App installs', s => countEvent('pwa_installed', s)],
    ['Visits from installed app', s => uniqueWhere('sessionId', s, `${col('standalone')}=TRUE`)],
    ['Visitors on mobile', s => uniqueWhere('visitorId', s, `${col('device')}="mobile"`)],
    // A visit row's value is its visible seconds; blank until the page is first hidden
    ['Avg minutes per visit', s => `=IFERROR(ROUND(AVERAGEIFS(${col('value')}, ${col('event')}, "visit", ${col('eventDate')}, ">="&${s}, ${col('value')}, ">0")/60, 1), 0)`],
    ['Total minutes on site', s => `=ROUND(SUMIFS(${col('value')}, ${col('event')}, "visit", ${col('eventDate')}, ">="&${s})/60)`],
];

const windowKeys = Object.keys(WINDOWS);
const dashboardRows = METRICS.map(([metric, formula]) => {
    const row = { metric };
    windowKeys.forEach((key, i) => {
        const cellOf = name => `${String.fromCharCode(66 + i)}${METRICS.findIndex(m => m[0] === name) + 2}`;
        row[key] = formula(WINDOWS[key], cellOf);
    });
    return row;
});

/* ---------- report tabs: one QUERY each, spilling from A2 ---------- */
const L = letter;
const last30 = `"&TEXT(TODAY()-29, "yyyy-mm-dd")&"`;
const REPORTS = {
    daily: `=QUERY(${allData}, "select ${L('eventDate')}, count(${L('event')}) where ${L('eventDate')} is not null and ${L('event')} matches 'visit|order_form_view|order_sent|prebook_sent|call_click|whatsapp_click|upi_pay_click' group by ${L('eventDate')} pivot ${L('event')} order by ${L('eventDate')} desc", 1)`,
    customers: `=QUERY(${allData}, "select ${L('name')}, ${L('shop')}, max(${L('visitNumber')}), max(${L('eventTime')}), count(${L('event')}) where ${L('name')} <> '' or ${L('shop')} <> '' group by ${L('name')}, ${L('shop')} order by max(${L('eventTime')}) desc label max(${L('visitNumber')}) 'visits', max(${L('eventTime')}) 'last seen', count(${L('event')}) 'events'", 1)`,
    orders: `=QUERY(${allData}, "select ${L('eventDate')}, ${L('name')}, ${L('shop')}, count(${L('event')}), sum(${L('value')}) where ${L('event')} = 'order_sent' group by ${L('eventDate')}, ${L('name')}, ${L('shop')} order by ${L('eventDate')} desc label count(${L('event')}) 'orders', sum(${L('value')}) 'kg'", 1)`,
    features: `=QUERY(${allData}, "select ${L('event')}, ${L('detail')}, count(${L('eventTime')}) where ${L('eventDate')} >= date '${last30}' and ${L('event')} <> 'visit' group by ${L('event')}, ${L('detail')} order by count(${L('eventTime')}) desc label count(${L('eventTime')}) 'times (30 days)'", 1)`,
    traffic: `=QUERY(${allData}, "select ${L('source')}, ${L('device')}, ${L('os')}, ${L('standalone')}, count(${L('eventTime')}) where ${L('event')} = 'visit' and ${L('eventDate')} >= date '${last30}' group by ${L('source')}, ${L('device')}, ${L('os')}, ${L('standalone')} order by count(${L('eventTime')}) desc label ${L('standalone')} 'installed app', count(${L('eventTime')}) 'visits (30 days)'", 1)`,
};

/* ---------- GridBase calls ---------- */
async function post(operations) {
    const res = await fetch(endpoint, { method: 'POST', body: JSON.stringify({ requestId: crypto.randomUUID(), operations }) });
    const reply = await res.json();
    if (!reply.success) throw new Error(reply.error);
    return reply;
}
const op = (type, worksheet, extra = {}) => ({ id: `${type}-${worksheet}`, type, spreadsheetId, worksheet, ...extra });

async function createWorksheet(name) {
    try {
        await post([op('CREATE_WORKSHEET', name)]);
        console.log(`created ${name}`);
    } catch (e) {
        if (!/already exists/i.test(e.message)) throw e;
        console.log(`${name} already exists`);
    }
}

(async () => {
    const tabs = withReports ? [EVENTS, 'dashboard', ...Object.keys(REPORTS)] : [EVENTS];
    for (const tab of tabs) await createWorksheet(tab);

    await post([op('ADD_COLUMNS', EVENTS, { columns: COLUMNS, skipExisting: true })]);
    if (withReports) await post([
        op('ADD_COLUMNS', 'dashboard', { columns: ['metric', ...windowKeys], skipExisting: true }),
        op('REPLACE_ALL_DATA', 'dashboard', { rows: dashboardRows }),
        ...Object.entries(REPORTS).flatMap(([tab, formula]) => [
            op('ADD_COLUMNS', tab, { columns: ['report'], skipExisting: true }),
            op('REPLACE_ALL_DATA', tab, { rows: [{ report: formula }] }),
        ]),
    ]);
    console.log(`Done: ${tabs.join(', ')} in spreadsheet ${spreadsheetId}`);
})().catch(e => {
    console.error('Setup failed:', e.message);
    process.exit(1);
});
