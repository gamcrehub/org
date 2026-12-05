/**
 * Dark Room Controller - backend on Google Apps Script.
 *
 * The script is bound to a Google Sheet with three tabs:
 *   Bookings - every booking (deleted ones stay, with status = deleted);
 *   Log      - the log: who created or deleted what, and when;
 *   Users    - Google addresses that may sign in (admin column = yes -> admin).
 *
 * Times are stored as strings "YYYY-MM-DDTHH:MM" in the sheet's time zone
 * (File -> Settings -> Time zone). Setup: see README.md.
 */

const SETTINGS = {
  MAX_HOURS: 12,        // longest booking, hours
  MAX_DAYS_AHEAD: 120,  // how far ahead one can book, days
  MAX_LIST_DAYS: 62,    // longest period in one list request
  WHO_MAX: 60,          // length of the "Who is booking" field
  ADMIN_CONTACT: 'gchubadmin@gmail.com',
  // Keys the page may send; the page maps them to colors and emoji.
  COLORS: ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'gray'],
  ICONS: ['game', 'music', 'mic', 'video', 'photo', 'art', 'code', 'vr', 'dice', 'test', 'talk', 'book', 'star', 'fire'],
};

const SHEETS = {
  Bookings: ['id', 'created_at', 'email', 'who', 'start', 'end', 'status', 'deleted_at', 'deleted_by', 'color', 'icon'],
  Log: ['time', 'email', 'action', 'id', 'who', 'start', 'end', 'note'],
  Users: ['email', 'admin', 'comment'],
};

// ---------------------------------------------------------------- HTTP

function doGet() {
  return json_({ ok: true, service: 'Dark Room Controller' });
}

function doPost(e) {
  let req;
  try {
    req = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, code: 'bad_request', error: 'Bad request' });
  }
  try {
    const user = auth_(req.idToken);
    const result = handle_(user, req);
    return json_(Object.assign({ ok: true, me: { email: user.email, admin: user.admin } }, result));
  } catch (err) {
    if (!err.code) console.error(err && err.stack || err);
    return json_({ ok: false, code: err.code || 'error', error: err.userMessage || ('Server error: ' + err.message) });
  }
}

function handle_(user, req) {
  switch (req.action) {
    case 'list': return listBookings_(user, req.from, req.to);
    case 'create': return createBooking_(user, req.start, req.hours, req.who, req.color, req.icon);
    case 'delete': return deleteBooking_(user, req.id);
    default: fail_('bad_request', 'Unknown action');
  }
}

// ---------------------------------------------------------------- Actions

function listBookings_(user, from, to) {
  if (!isDate_(from) || !isDate_(to) || to <= from) fail_('bad_request', 'Invalid period');
  if (daysBetween_(from, to) > SETTINGS.MAX_LIST_DAYS) fail_('bad_request', 'Period is too long');
  const fromT = from + 'T00:00';
  const toT = to + 'T00:00';
  const now = now_();
  const bookings = readBookings_()
    .filter(b => b.status === 'active' && b.start < toT && fromT < b.end)
    .map(b => publicBooking_(b, user, now));
  return { bookings: bookings, now: now };
}

function createBooking_(user, start, hours, who, color, icon) {
  color = String(color || '');
  icon = String(icon || '');
  if (color && SETTINGS.COLORS.indexOf(color) < 0) fail_('bad_request', 'Unknown color');
  if (icon && SETTINGS.ICONS.indexOf(icon) < 0) fail_('bad_request', 'Unknown icon');
  who = String(who || '').replace(/\s+/g, ' ').trim();
  if (!who) fail_('bad_request', 'Enter who is booking');
  if (who.length > SETTINGS.WHO_MAX) fail_('bad_request', 'Name is too long (up to ' + SETTINGS.WHO_MAX + ' characters)');
  if (!isDateTime_(start) || !/:(00|30)$/.test(start)) fail_('bad_request', 'Invalid start time');
  hours = Number(hours);
  if (!Number.isInteger(hours) || hours < 1 || hours > SETTINGS.MAX_HOURS) {
    fail_('bad_request', 'A booking can last from 1 to ' + SETTINGS.MAX_HOURS + ' hours');
  }
  const end = addMinutes_(start, hours * 60);
  const now = now_();
  if (end <= now) fail_('past', 'This time has already passed');
  if (start > addMinutes_(now, SETTINGS.MAX_DAYS_AHEAD * 24 * 60)) {
    fail_('bad_request', 'You can book at most ' + SETTINGS.MAX_DAYS_AHEAD + ' days ahead');
  }

  return withLock_(() => {
    const clash = readBookings_().find(b => b.status === 'active' && b.start < end && start < b.end);
    if (clash) {
      fail_('busy', 'This time is taken: ' + clash.who + ', ' + span_(clash.start, clash.end));
    }
    ensureHeader_('Bookings');
    const id = Utilities.getUuid().replace(/-/g, '').slice(0, 10);
    sheet_('Bookings').appendRow([id, new Date(), user.email, text_(who), text_(start), text_(end), 'active', '', '', color, icon]);
    log_(user.email, 'create', id, who, start, end, '');
    const created = { id: id, email: user.email, who: who, start: start, end: end, status: 'active', color: color, icon: icon, row: sheet_('Bookings').getLastRow() };
    return { booking: publicBooking_(created, user, now) };
  });
}

function deleteBooking_(user, id) {
  id = String(id || '');
  if (!id) fail_('bad_request', 'No booking given');
  return withLock_(() => {
    const b = readBookings_().find(x => x.id === id);
    if (!b || b.status !== 'active') fail_('not_found', 'Booking not found or already deleted');
    const now = now_();
    if (!canDelete_(b, user, now)) {
      fail_('forbidden', b.email === user.email ? 'A past booking cannot be deleted' : 'You can delete only your own bookings');
    }
    const sh = sheet_('Bookings');
    const col = SHEETS.Bookings.indexOf('status') + 1;
    sh.getRange(b.row, col, 1, 3).setValues([['deleted', new Date(), user.email]]);
    const note = b.email === user.email ? '' : 'deleted by admin, owner ' + b.email;
    log_(user.email, 'delete', b.id, b.who, b.start, b.end, note);
    return { deleted: id };
  });
}

function canDelete_(b, user, now) {
  if (user.admin) return true;
  return b.email === user.email && b.end > now;
}

function publicBooking_(b, user, now) {
  return {
    id: b.id, who: b.who, start: b.start, end: b.end, email: b.email,
    color: b.color, icon: b.icon, n: b.row, mine: b.email === user.email, canDelete: canDelete_(b, user, now),
  };
}

// ---------------------------------------------------------------- Auth

function auth_(idToken) {
  if (!idToken) fail_('auth', 'Please sign in with Google');
  const clientId = PropertiesService.getScriptProperties().getProperty('CLIENT_ID');
  if (!clientId) fail_('config', 'CLIENT_ID is not set on the server (see README.md)');

  const cache = CacheService.getScriptCache();
  const key = 'tok_' + Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, idToken));
  let email = cache.get(key);
  if (!email) {
    const res = UrlFetchApp.fetch(
      'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken),
      { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) fail_('auth', 'Session expired, please sign in again');
    const info = JSON.parse(res.getContentText());
    const issuerOk = info.iss === 'accounts.google.com' || info.iss === 'https://accounts.google.com';
    const verified = info.email_verified === true || info.email_verified === 'true';
    if (info.aud !== clientId || !issuerOk || !verified || !info.email) fail_('auth', 'Sign-in failed, please sign in again');
    email = String(info.email).toLowerCase();
    const ttl = Math.min(600, Number(info.exp) - Math.floor(Date.now() / 1000));
    if (ttl > 0) cache.put(key, email, ttl);
  }

  const u = readUsers_()[email];
  if (!u) {
    if (!cache.get('denied_' + email)) {
      cache.put('denied_' + email, '1', 3600);
      log_(email, 'denied', '', '', '', '', 'address is not on the Users tab');
    }
    fail_('denied', email + ' is not on the Hub member list. Write to ' + SETTINGS.ADMIN_CONTACT);
  }
  return { email: email, admin: u.admin };
}

function readUsers_() {
  const rows = sheet_('Users').getDataRange().getValues().slice(1);
  const users = {};
  rows.forEach(r => {
    const email = String(r[0] || '').trim().toLowerCase();
    if (!email) return;
    const admin = /^(yes|y|1|true|admin|\u0434\u0430)$/i.test(String(r[1] || '').trim());
    users[email] = { admin: admin };
  });
  return users;
}

// ---------------------------------------------------------------- Sheets

function readBookings_() {
  const rows = sheet_('Bookings').getDataRange().getValues();
  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r[0]) continue;
    out.push({
      row: i + 1, id: String(r[0]), email: String(r[2]).toLowerCase(), who: String(r[3]),
      start: String(r[4]), end: String(r[5]), status: String(r[6]),
      color: String(r[9] || ''), icon: String(r[10] || ''),
    });
  }
  return out;
}

function log_(email, action, id, who, start, end, note) {
  sheet_('Log').appendRow([new Date(), email, action, id, text_(who), text_(start), text_(end), text_(note)]);
}

/** Older sheets lack newer columns: rewrite the header row when it is shorter than SHEETS says. */
function ensureHeader_(name) {
  const cols = SHEETS[name];
  const range = sheet_(name).getRange(1, 1, 1, cols.length);
  if (range.getValues()[0][cols.length - 1] !== cols[cols.length - 1]) range.setValues([cols]).setFontWeight('bold');
}

function sheet_(name) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) fail_('config', 'The sheet has no ' + name + ' tab: run setup() (see README.md)');
  return sh;
}

/** Text gets a leading apostrophe, so the sheet never turns it into a date or a formula. */
function text_(s) {
  s = String(s == null ? '' : s);
  return s ? "'" + s : '';
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) fail_('busy', 'The server is busy, please try again');
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------- Time

function now_() {
  const tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  return Utilities.formatDate(new Date(), tz, "yyyy-MM-dd'T'HH:mm");
}

function isDate_(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z'));
}

function isDateTime_(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) && !isNaN(Date.parse(s + ':00Z'));
}

/** Shifts a time string. It is treated as UTC, so daylight saving changes do not get in the way. */
function addMinutes_(s, minutes) {
  const t = Date.parse(s + ':00Z') + minutes * 60000;
  return new Date(t).toISOString().slice(0, 16);
}

function daysBetween_(a, b) {
  return (Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000;
}

function span_(start, end) {
  const d = start.slice(8, 10) + '.' + start.slice(5, 7);
  return d + ' ' + start.slice(11) + ' - ' + end.slice(11);
}

// ---------------------------------------------------------------- Misc

function fail_(code, message) {
  const e = new Error(message);
  e.code = code;
  e.userMessage = message;
  throw e;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Run once from the editor: creates the tabs with headers
 * and adds you to Users as an admin.
 */
function setup() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(SHEETS).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, SHEETS[name].length).setValues([SHEETS[name]]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  });
  const me = Session.getEffectiveUser().getEmail().toLowerCase();
  if (me && !readUsers_()[me]) ss.getSheetByName('Users').appendRow([me, 'yes', 'owner']);
  const first = ss.getSheets()[0];
  if (first.getName() !== 'Bookings' && first.getLastRow() === 0 && ss.getSheets().length > 3) ss.deleteSheet(first);
  console.log('Done. Sheet time zone: ' + ss.getSpreadsheetTimeZone());
}
