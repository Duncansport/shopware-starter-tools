/**
 * @OnlyCurrentDoc  (limits the script to this one Sheet)
 *
 * 6-Month Follow-Up (starter) - Google Apps Script for a Google Sheet
 *
 * Turns Shop-Ware's "Unfulfilled Recommendations" export into a weekly call list:
 * repair orders closed about 6 months ago whose customers haven't been back since,
 * with the work they declined and what it was worth. Advisors work the list right in
 * the Sheet, picking a Status and adding Notes, and every change is time-stamped.
 *
 * Setup (see README.md for the full walkthrough):
 *   1. Make a new Google Sheet. Extensions > Apps Script.
 *   2. Paste this file into Code.gs, add an HTML file named "Upload" and paste Upload.html.
 *   3. Save, reload the Sheet, and use the "6-Mo Follow-Up" menu.
 */

// ---------------------------------------------------------------------------
// Settings: change these to suit your shop
// ---------------------------------------------------------------------------
const SETTINGS = {
  MONTHS_BACK: 6,   // how long ago the visit was
  WINDOW_DAYS: 7,   // how many days of repair orders go on each list (7 = one week)
  STATUSES: ['Not contacted', 'Left voicemail', 'Texted / emailed', 'Booked', 'Not interested', 'Skip']
};

const TABS = {
  recs: 'Recs Export',          // raw Unfulfilled Recommendations export
  customers: 'Customer Export', // raw Customer Information export (optional)
  callList: 'Call List'
};

const CALL_LIST_HEADERS = [
  'RO #', 'Date Closed', 'Advisor', 'Customer', 'Phone', 'Email', 'Vehicle',
  'Declined Work', 'Declined $', 'Marketing OK', 'Status', 'Notes', 'Last Updated', 'Updated By',
  'Shop-Ware Link', 'RO ID'
];
const COL = {}; // column numbers by header name, 1-based
CALL_LIST_HEADERS.forEach((h, i) => { COL[h] = i + 1; });

// ---------------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------------
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('6-Mo Follow-Up')
    .addItem('Upload Shop-Ware exports...', 'showUploadDialog')
    .addItem('Build call list from the export tabs', 'buildCallList')
    .addToUi();
}

function showUploadDialog() {
  const html = HtmlService.createHtmlOutputFromFile('Upload').setWidth(460).setHeight(300);
  SpreadsheetApp.getUi().showModalDialog(html, 'Upload Shop-Ware exports');
}

// ---------------------------------------------------------------------------
// Import: called from Upload.html with the text of one CSV file
// ---------------------------------------------------------------------------
function importCsv(fileName, text) {
  const rows = parseCsv(text);
  if (rows.length < 2) return `${fileName}: no rows found.`;
  const kind = detectExportKind(rows[0]);
  if (!kind) {
    return `${fileName}: not recognised. Upload Shop-Ware's "Unfulfilled Recommendations" or "Customer Information" export.`;
  }

  const width = Math.max(...rows.map((r) => r.length));
  const padded = rows.map((r) => r.concat(Array(width - r.length).fill('')));
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(TABS[kind]) || ss.insertSheet(TABS[kind]);
  sheet.clear();
  // Plain text, so Sheets doesn't turn phone numbers, IDs and dates into something else.
  sheet.getRange(1, 1, padded.length, width).setNumberFormat('@').setValues(padded);
  sheet.setFrozenRows(1);
  return `${fileName}: ${rows.length - 1} rows saved to "${TABS[kind]}".`;
}

// ---------------------------------------------------------------------------
// Build the call list from the export tabs
// ---------------------------------------------------------------------------

// From the menu: shows the result in a pop-up.
function buildCallList() {
  return say_(addToCallList_());
}

// From the upload dialog: returns the result for the dialog to show.
function buildCallListFromDialog() {
  return addToCallList_();
}

function addToCallList_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const recsSheet = ss.getSheetByName(TABS.recs);
  if (!recsSheet) return `There's no "${TABS.recs}" tab yet. Upload the Unfulfilled Recommendations export first.`;
  const recs = rowsToObjects(recsSheet.getDataRange().getValues());
  const custSheet = ss.getSheetByName(TABS.customers);
  const customers = custSheet ? rowsToObjects(custSheet.getDataRange().getValues()) : [];

  const dates = sixMonthWindow(new Date(), SETTINGS.MONTHS_BACK, SETTINGS.WINDOW_DAYS);
  const planned = planCallList(recs, customers, dates);

  const sheet = ensureCallListSheet_();
  const existingIds = new Set(
    sheet.getLastRow() > 1
      ? sheet.getRange(2, COL['RO ID'], sheet.getLastRow() - 1, 1).getValues().map((r) => String(r[0]))
      : []
  );
  // Only add repair orders that aren't on the list yet, so advisors' notes are never overwritten.
  const newRows = planned
    .filter((ro) => !existingIds.has(String(ro.roId)))
    .map((ro) => [
      ro.roNumber, ro.dateClosed, ro.advisor, ro.customerName, ro.phone, ro.email, ro.vehicle,
      ro.declinedWork, ro.declinedTotal, ro.marketingOk, SETTINGS.STATUSES[0], '', '', '',
      ro.url, ro.roId
    ]);

  if (newRows.length) {
    const start = sheet.getLastRow() + 1;
    const lastNeeded = start + newRows.length - 1;
    if (lastNeeded > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), lastNeeded - sheet.getMaxRows());
    const n = newRows.length;
    // Formats first, then values: text columns keep phone numbers and IDs exactly as exported.
    ['RO #', 'Phone', 'RO ID'].forEach((h) => sheet.getRange(start, COL[h], n, 1).setNumberFormat('@'));
    sheet.getRange(start, COL['Declined $'], n, 1).setNumberFormat('$#,##0.00');
    sheet.getRange(start, COL['Last Updated'], n, 1).setNumberFormat('m/d/yyyy h:mm am/pm');
    sheet.getRange(start, COL['Status'], n, 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(SETTINGS.STATUSES, true).build()
    );
    sheet.getRange(start, 1, n, CALL_LIST_HEADERS.length).setValues(newRows);
  }

  const skipped = planned.length - newRows.length;
  return `Repair orders closed ${dates.start} to ${dates.end}: ${planned.length} customers to call ` +
    `(${newRows.length} added to "${TABS.callList}"` + (skipped ? `, ${skipped} already on it` : '') + `).`;
}

// Time-stamps a row when someone changes its Status or Notes.
function onEdit(e) {
  const sheet = e.range.getSheet();
  if (sheet.getName() !== TABS.callList || e.range.getRow() < 2) return;
  const col = e.range.getColumn();
  if (col !== COL['Status'] && col !== COL['Notes']) return;
  sheet.getRange(e.range.getRow(), COL['Last Updated']).setValue(new Date());
  let who = '';
  try { who = Session.getActiveUser().getEmail(); } catch (err) {}
  if (who) sheet.getRange(e.range.getRow(), COL['Updated By']).setValue(who);
}

function ensureCallListSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(TABS.callList);
  if (sheet) return sheet;
  sheet = ss.insertSheet(TABS.callList, 0);
  sheet.getRange(1, 1, 1, CALL_LIST_HEADERS.length).setValues([CALL_LIST_HEADERS]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  return sheet;
}

function say_(message) {
  try { SpreadsheetApp.getUi().alert(message); } catch (err) {} // no UI when run from the editor or a trigger
  return message;
}

// ---------------------------------------------------------------------------
// The logic. These functions don't touch the Sheet, so they're easy to test and change.
// ---------------------------------------------------------------------------

/** Which Shop-Ware export a header row belongs to: 'recs', 'customers' or null. */
function detectExportKind(headerRow) {
  const h = headerRow.map((x) => String(x).replace(/^﻿/, '').trim());
  if (h.includes('RO ID') && h.includes('Recommendation Title')) return 'recs';
  if (h.includes('Customer ID') && h.includes('Recent contact')) return 'customers';
  return null;
}

/** The date range to call: the WINDOW_DAYS days ending exactly MONTHS_BACK months ago. */
function sixMonthWindow(today, monthsBack, windowDays) {
  const end = new Date(today.getFullYear(), today.getMonth() - monthsBack, today.getDate());
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - (windowDays - 1));
  return { start: isoDate(start), end: isoDate(end) };
}

/**
 * Picks the repair orders to call about.
 * recs and customers are arrays of objects keyed by the export's column names.
 * Returns one entry per repair order closed inside the window whose customer hasn't been back since.
 */
function planCallList(recs, customers, dates) {
  // Latest repair order date we know of for each customer, from both exports
  const lastVisit = {};
  const noteVisit = (customerId, iso, url) => {
    if (!customerId || !iso) return;
    if (!lastVisit[customerId] || iso > lastVisit[customerId].iso) lastVisit[customerId] = { iso, url };
  };
  recs.forEach((r) => noteVisit(r['Customer ID'], isoDate(r['Date Closed']), r['URL']));
  const customerById = {};
  customers.forEach((c) => {
    customerById[c['Customer ID']] = c;
    noteVisit(c['Customer ID'], isoDate(c['Recent contact']), c['URL']);
  });

  // Group the recommendation lines into repair orders closed inside the window
  const byRo = {};
  recs.forEach((r) => {
    const iso = isoDate(r['Date Closed']);
    if (!iso || iso < dates.start || iso > dates.end) return;
    const roId = String(r['RO ID'] || '');
    if (!roId) return;
    if (!byRo[roId]) {
      const cust = customerById[r['Customer ID']] || {};
      byRo[roId] = {
        roId,
        roNumber: String(r['RO #'] || ''),
        dateIso: iso,
        dateClosed: String(r['Date Closed'] || '').split(' ')[0],
        advisor: r['Advisor'] || '',
        customerId: r['Customer ID'],
        customerName: r['Customer Name'] || '',
        phone: String(r['Customer Phone'] || ''),
        email: r['Customer Email'] || '',
        vehicle: [r['Vehicle Year'], r['Vehicle Make'], r['Vehicle Model']].filter(Boolean).join(' '),
        url: r['URL'] || '',
        marketingOk: cust['Marketing OK'] || '',
        jobs: [],
        declinedTotal: 0
      };
    }
    const ro = byRo[roId];
    if (r['Recommendation Title']) ro.jobs.push(r['Recommendation Title']);
    ro.declinedTotal = Math.round((ro.declinedTotal + (Number(String(r['Grand Total']).replace(/[$,]/g, '')) || 0)) * 100) / 100;
  });

  return Object.keys(byRo)
    .map((id) => byRo[id])
    .filter((ro) => {
      const last = lastVisit[ro.customerId];
      const cameBack = last && last.iso > ro.dateIso && (!last.url || last.url !== ro.url);
      return !cameBack;
    })
    .map((ro) => Object.assign(ro, { declinedWork: ro.jobs.join('; ') }))
    .sort((a, b) => (a.dateIso < b.dateIso ? -1 : a.dateIso > b.dateIso ? 1 : 0));
}

/** Turns a 2-D array (header row first) into objects keyed by header. */
function rowsToObjects(values) {
  if (!values || values.length < 2) return [];
  const headers = values[0].map((h) => String(h).replace(/^﻿/, '').trim());
  return values.slice(1)
    .filter((row) => row.some((v) => v !== '' && v !== null))
    .map((row) => {
      const obj = {};
      headers.forEach((h, i) => { obj[h] = row[i] === undefined || row[i] === null ? '' : row[i]; });
      return obj;
    });
}

/** "11/25/2026", "11/25/2026 8:06 AM", "2026-11-25" or a Date -> "2026-11-25". Anything else -> "". */
function isoDate(value) {
  if (value instanceof Date && !isNaN(value)) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
  }
  const s = String(value || '').trim().split(/[ T]/)[0];
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (m) {
    const year = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${year}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? s : '';
}

/** CSV parser that copes with quoted commas, quotes and line breaks inside a field. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const src = String(text || '').replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field); field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => !(r.length === 1 && r[0] === ''));
}
