'use strict';
// Reads a constant (GRIDBASE_URL, USAGE_SPREADSHEET_ID, ...) from log-worker.js, so scripts use the site's own values.
const fs = require('fs');
const path = require('path');

const worker = fs.readFileSync(path.join(__dirname, '..', 'log-worker.js'), 'utf8');

module.exports.readConst = name => {
    const match = worker.match(new RegExp(`const ${name} = ([^;]+);`));
    if (!match) throw new Error(`${name} not found in log-worker.js`);
    return JSON.parse(match[1].replace(/\s+/g, ' '));
};
