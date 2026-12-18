/**
 * @OnlyCurrentDoc
 */

// Reachout Tool: adds one job (company, role, link) as a new row in this spreadsheet.
//
// Paste this whole file into the sheet's Apps Script editor (Extensions → Apps Script)
// and deploy it as a web app. Setup steps are in the project's README.
//
// - It only ever adds a row. It never reads out or returns anything from the sheet
//   (beyond the number of the row it wrote).
// - @OnlyCurrentDoc limits it to the spreadsheet it's attached to.
// - The secret word is NOT in this code. It's read from Script Properties
//   (Project Settings → Script Properties), under the name below. Without it, or
//   with a wrong word, nothing is written.
// - Never logs the request (it carries the secret word).

var SECRET_PROPERTY = 'REACHOUT_SECRET_WORD';
var MAX_TEXT = 500;   // longest company or role accepted
var MAX_LINK = 2000;  // longest link accepted

function doPost(e) {
  var request;
  try {
    request = JSON.parse(e && e.postData ? e.postData.contents : '');
  } catch (err) {
    return reply_({ ok: false, error: 'bad-input' });
  }
  if (!request || typeof request !== 'object') return reply_({ ok: false, error: 'bad-input' });

  // 1. Secret word first, before looking at anything else.
  var expected = PropertiesService.getScriptProperties().getProperty(SECRET_PROPERTY);
  if (!expected) return reply_({ ok: false, error: 'secret-not-set' });
  if (typeof request.secret !== 'string' || !sameText_(request.secret, expected)) {
    return reply_({ ok: false, error: 'wrong-secret' });
  }

  // 2. Check the input.
  var tabName = request.tab;
  var columns = [request.companyColumn, request.roleColumn, request.linkColumn];
  var company = request.company;
  var role = request.role;
  var link = request.link;

  if (typeof tabName !== 'string' || !tabName || tabName.length > 100) return reply_({ ok: false, error: 'bad-input' });
  for (var i = 0; i < columns.length; i++) {
    if (typeof columns[i] !== 'string' || !/^[A-Z]{1,3}$/.test(columns[i])) return reply_({ ok: false, error: 'bad-input' });
  }
  if (columns[0] === columns[1] || columns[0] === columns[2] || columns[1] === columns[2]) {
    return reply_({ ok: false, error: 'bad-input' });
  }
  if (typeof company !== 'string' || typeof role !== 'string') return reply_({ ok: false, error: 'bad-input' });
  company = company.trim();
  role = role.trim();
  if (!company && !role) return reply_({ ok: false, error: 'bad-input' });
  if (company.length > MAX_TEXT || role.length > MAX_TEXT) return reply_({ ok: false, error: 'bad-input' });
  if (typeof link !== 'string' || link.length > MAX_LINK || !/^https?:\/\/[^\s"<>]+$/i.test(link)) {
    return reply_({ ok: false, error: 'bad-input' });
  }

  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(tabName);
  if (!sheet) return reply_({ ok: false, error: 'tab-not-found' });

  var companyCol = columnNumber_(columns[0]);
  var roleCol = columnNumber_(columns[1]);
  var linkCol = columnNumber_(columns[2]);
  if (Math.max(companyCol, roleCol, linkCol) > sheet.getMaxColumns()) return reply_({ ok: false, error: 'bad-input' });

  // 3. Write, one save at a time, so two quick saves can't land on the same row.
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (err) {
    return reply_({ ok: false, error: 'busy' });
  }
  try {
    var row = nextRow_(sheet, companyCol, roleCol);
    if (row > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), row - sheet.getMaxRows());

    // Plain text, never a formula: rich text values are always taken literally, so a
    // value starting with = + - or @ stays text.
    if (company) sheet.getRange(row, companyCol).setRichTextValue(plainText_(company));
    if (role) sheet.getRange(row, roleCol).setRichTextValue(plainText_(role));

    // The word "link" with the address attached (like Insert link), not a formula.
    var linkValue = SpreadsheetApp.newRichTextValue().setText('link').setLinkUrl(link).build();
    sheet.getRange(row, linkCol).setRichTextValue(linkValue);

    SpreadsheetApp.flush();
    return reply_({ ok: true, row: row });
  } catch (err) {
    return reply_({ ok: false, error: 'script-error' });
  } finally {
    lock.releaseLock();
  }
}

// The row right after the last row with something in the company OR role column.
// Every other column is ignored (it may hold formulas or "link" further down).
function nextRow_(sheet, companyCol, roleCol) {
  var lastRow = sheet.getLastRow();
  if (lastRow === 0) return 1;
  var companies = sheet.getRange(1, companyCol, lastRow, 1).getValues();
  var roles = sheet.getRange(1, roleCol, lastRow, 1).getValues();
  for (var r = lastRow - 1; r >= 0; r--) {
    if (String(companies[r][0]).trim() !== '' || String(roles[r][0]).trim() !== '') return r + 2;
  }
  return 1;
}

// "A" → 1, "B" → 2, "AA" → 27
function columnNumber_(letters) {
  var n = 0;
  for (var i = 0; i < letters.length; i++) n = n * 26 + (letters.charCodeAt(i) - 64);
  return n;
}

function plainText_(text) {
  return SpreadsheetApp.newRichTextValue().setText(text).build();
}

// Compares two strings without stopping at the first difference.
function sameText_(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function reply_(answer) {
  return ContentService.createTextOutput(JSON.stringify(answer)).setMimeType(ContentService.MimeType.JSON);
}
