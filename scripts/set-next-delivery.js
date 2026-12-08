#!/usr/bin/env node
/*
 * Sets the next delivery session shown on the home page while no delivery is running (ADR-007):
 * the `next_session` row of the delivery_status tab. It can also be typed in the sheet by hand
 * (column deliveryDate of the row whose id is next_session).
 *
 *   node scripts/set-next-delivery.js 2026-12-10     # next delivery on 10 Dec
 *   node scripts/set-next-delivery.js --clear        # no next session known
 */
'use strict';
const { readConst } = require('./read-site-config');

const NEXT_SESSION_ID = 'next_session';
const arg = process.argv[2];
const clear = arg === '--clear';
if (!clear && !/^\d{4}-\d{2}-\d{2}$/.test(arg || '')) {
    console.error('Usage: node scripts/set-next-delivery.js <yyyy-mm-dd> | --clear');
    process.exit(2);
}

const nowIst = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'short' }).format(new Date());
const values = {
    id: NEXT_SESSION_ID,
    deliveryDate: clear ? '' : `${arg} IST`, // " IST" keeps Sheets from turning it into a date cell
    status: 'next_session',
    updatedAt: `${nowIst} IST`
};

fetch(readConst('GRIDBASE_URL'), {
    method: 'POST',
    body: JSON.stringify({
        requestId: `next-session-${Date.now()}`,
        operations: [{
            id: 'set-next-session',
            type: 'UPSERT',
            spreadsheetId: readConst('USAGE_SPREADSHEET_ID'),
            worksheet: 'delivery_status',
            where: [{ column: 'id', operator: 'EQUALS', value: NEXT_SESSION_ID }],
            values
        }]
    })
}).then(response => response.json()).then(result => {
    if (!result.success) throw new Error(result.error);
    console.log(clear ? 'Next delivery session cleared.' : `Next delivery session set to ${arg}.`);
}).catch(error => {
    console.error('Failed:', error.message);
    process.exit(1);
});
