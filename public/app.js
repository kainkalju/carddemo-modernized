/* =============================================================
   CardDemo — IBM 3270 Terminal Emulator
   Faithfully reproduces all CICS BMS screens as an 80×24
   character-grid single-page web application.

   Screen map (CICS TX → function):
     CC00 / COSGN00C  → screenSignin
     CM00 / COMEN01C  → screenMenu
     CA00 / COADM01C  → screenAdminMenu
     CAVW / COACTVWC  → screenAccountView
     CAUP / COACTUPC  → screenAccountUpdate
     CCLI / COCRDLIC  → screenCardList
     CCDL / COCRDSLC  → screenCardView
     CCUP / COCRDUPC  → screenCardUpdate
     CT00 / COTRN00C  → screenTxnList
     CT01 / COTRN01C  → screenTxnView
     CT02 / COTRN02C  → screenTxnAdd
     CU00 / COUSR00C  → screenUserList
     CU01 / COUSR01C  → screenUserAdd
     CU02 / COUSR02C  → screenUserUpdate
     CU03 / COUSR03C  → screenUserDelete
     CPVS / COPAUS0C  → screenAuthSummary
   ============================================================= */

'use strict';

/* ── 1. State ─────────────────────────────────────────────── */
let token       = sessionStorage.getItem('cd_token');
let currentUser = JSON.parse(sessionStorage.getItem('cd_user') || 'null');
let navHistory  = [];
let curScreen   = 'signin';
let curParams   = {};
let handlers    = {};   // submit / pageBack / pageFwd / cancel
let clockTick   = null;
let CHAR_W      = 9.6;  // measured on init
let LINE_H      = 20;   // px per line

const screenEl = () => document.getElementById('screen');

/* ── 2. Boot ──────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  measureChar();
  setupKeyboard();
  doNavigate(token ? 'menu' : 'signin', {});
});

function measureChar() {
  const s = screenEl();
  const sp = document.createElement('span');
  sp.style.visibility = 'hidden';
  sp.style.position   = 'absolute';
  sp.textContent      = 'M';
  s.appendChild(sp);
  const r  = sp.getBoundingClientRect();
  CHAR_W   = r.width  || 9.6;
  LINE_H   = r.height || 20;
  sp.remove();

  // Resize terminal container to exact 80×24 char grid
  const term = document.getElementById('terminal');
  term.style.width  = `${CHAR_W * 80}px`;
  term.style.height = `${LINE_H * 24}px`;
}

/* ── 3. API client ────────────────────────────────────────── */
async function apiFetch(method, path, body) {
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401) {
      token = null;
      sessionStorage.removeItem('cd_token');
      sessionStorage.removeItem('cd_user');
      doNavigate('signin', {});
      return null;
    }
    let data = null;
    try { data = await res.json(); } catch (_) { /* empty body */ }
    return { status: res.status, data };
  } catch (err) {
    term.error('NETWORK ERROR - UNABLE TO REACH SERVER');
    return null;
  }
}

const api = {
  get:    (p)    => apiFetch('GET',    p),
  post:   (p, b) => apiFetch('POST',   p, b),
  put:    (p, b) => apiFetch('PUT',    p, b),
  delete: (p)    => apiFetch('DELETE', p),
};

/* ── 4. Terminal renderer ─────────────────────────────────── */
const term = {
  clear() {
    screenEl().innerHTML = '';
    handlers = {};
  },

  write(line, col, text, color) {
    if (text === null || text === undefined || text === '') return;
    const s = screenEl();
    const el = document.createElement('span');
    el.textContent = String(text);
    if (color) el.className = color;
    el.style.top  = px(line);
    el.style.left = px(col, true);
    s.appendChild(el);
    return el;
  },

  input(line, col, len, id, opts = {}) {
    const s   = screenEl();
    const el  = document.createElement('input');
    el.id         = id;
    el.maxLength  = len;
    el.type       = opts.password ? 'password' : 'text';
    el.readOnly   = !!opts.readonly;
    el.style.top  = px(line);
    el.style.left = px(col, true);
    el.style.width = `${len * CHAR_W}px`;
    if (opts.value !== undefined) el.value = opts.value;
    if (opts.upper) {
      el.addEventListener('input', () => {
        const p = el.selectionStart;
        el.value = el.value.toUpperCase();
        el.setSelectionRange(p, p);
      });
    }
    if (opts.autofocus) setTimeout(() => { el.focus(); el.select(); }, 30);
    s.appendChild(el);
    return el;
  },

  error(msg) {
    this._clearLine(23);
    if (msg) this.write(23, 1, (msg + ' '.repeat(78)).slice(0, 78), 'red');
  },

  status(msg) {
    this._clearLine(22);
    if (msg) this.write(22, 1, (msg + ' '.repeat(78)).slice(0, 78), 'bright');
  },

  fkeys(text) {
    this._clearLine(24);
    this.write(24, 1, text, 'dim');
  },

  _clearLine(line) {
    const top = `${(line - 1) * LINE_H}px`;
    [...screenEl().children].forEach(el => {
      if (el.style.top === top) el.remove();
    });
  },

  sep(line) {
    this.write(line, 1, '-'.repeat(79), 'dim');
  },
};

function px(line, isCol) {
  // line: 1-indexed row; isCol: treat as column
  return isCol
    ? `${(line - 1) * CHAR_W}px`
    : `${(line - 1) * LINE_H}px`;
}

/* ── 5. Standard header (all screens, lines 1–3) ─────────── */
function renderHeader(tran, prog) {
  const now  = new Date();
  const date = fmtDateHeader(now);
  const time = fmtTime(now);

  term.write(1, 2,  'Tran :',   'blue');
  term.write(1, 9,  tran.padEnd(4), 'turquoise');
  term.write(1, 21, 'AWS Mainframe Modernization', 'yellow');
  term.write(1, 67, 'Date:', 'blue');
  term.write(1, 73, date, 'green');

  term.write(2, 2,  'Prog :',   'blue');
  term.write(2, 9,  prog.padEnd(8), 'turquoise');
  term.write(2, 34, 'CardDemo', 'yellow');
  term.write(2, 67, 'Time:', 'blue');

  // Time element with stable id for live updates
  const tel = document.createElement('span');
  tel.id          = 'hdr-time';
  tel.textContent = time;
  tel.className   = 'green';
  tel.style.top   = px(2);
  tel.style.left  = px(73, true);
  screenEl().appendChild(tel);

  term.write(3, 2,  'AppID:', 'blue');
  term.write(3, 9,  'CICSAWSA', 'turquoise');
  term.write(3, 67, 'SysID:', 'blue');
  term.write(3, 74, 'AWSA', 'turquoise');
}

function startClock() {
  if (clockTick) clearInterval(clockTick);
  clockTick = setInterval(() => {
    const el = document.getElementById('hdr-time');
    if (el) el.textContent = fmtTime(new Date());
  }, 1000);
}

/* ── 6. Router ────────────────────────────────────────────── */
function navigate(screen, params = {}) {
  navHistory.push({ screen: curScreen, params: curParams });
  doNavigate(screen, params);
}

function navigateBack() {
  if (navHistory.length > 0) {
    const prev = navHistory.pop();
    doNavigate(prev.screen, prev.params);
  } else {
    doNavigate(token ? 'menu' : 'signin', {});
  }
}

function doNavigate(screen, params) {
  if (clockTick) clearInterval(clockTick);
  curScreen = screen;
  curParams = params;
  term.clear();

  const map = {
    'signin':          screenSignin,
    'menu':            screenMenu,
    'admin-menu':      screenAdminMenu,
    'account-view':    screenAccountView,
    'account-update':  screenAccountUpdate,
    'card-list':       screenCardList,
    'card-view':       screenCardView,
    'card-update':     screenCardUpdate,
    'txn-list':        screenTxnList,
    'txn-view':        screenTxnView,
    'txn-add':         screenTxnAdd,
    'user-list':       screenUserList,
    'user-add':        screenUserAdd,
    'user-update':     screenUserUpdate,
    'user-delete':     screenUserDelete,
    'auth-summary':    screenAuthSummary,
  };

  const fn = map[screen];
  if (fn) fn(params); else screenSignin({});
  startClock();
}

/* ── 7. Keyboard handler ──────────────────────────────────── */
function setupKeyboard() {
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); handlers.submit?.(); }
    if (e.key === 'F3')   { e.preventDefault(); navigateBack(); }
    if (e.key === 'F7')   { e.preventDefault(); handlers.pageBack?.(); }
    if (e.key === 'F8')   { e.preventDefault(); handlers.pageFwd?.(); }
    if (e.key === 'F12')  { e.preventDefault(); handlers.cancel?.(); }
  });
}

/* ── 8. Formatting helpers ────────────────────────────────── */
function fmtDateHeader(d) {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(2);
  return `${mm}/${dd}/${yy}`;
}
function fmtTime(d) {
  return [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map(n => String(n).padStart(2, '0')).join(':');
}
function fmtDate(v) {
  if (!v) return '';
  const d = new Date(v);
  return isNaN(d) ? String(v).slice(0, 10)
    : `${String(d.getMonth()+1).padStart(2,'0')}/${String(d.getDate()).padStart(2,'0')}/${d.getFullYear()}`;
}
function fmtMoney(v) {
  if (v === null || v === undefined) return '          0.00';
  const n = parseFloat(v);
  const s = isNaN(n) ? '0.00' : Math.abs(n).toFixed(2);
  const sign = n < 0 ? '-' : ' ';
  return (sign + s).padStart(14);
}
function fmtPad(v, len, right) {
  const s = (v === null || v === undefined) ? '' : String(v);
  return right ? s.padStart(len) : s.padEnd(len);
}
function val(id) {
  const el = document.getElementById(id);
  return el ? el.value.trim() : '';
}
function setVal(id, v) {
  const el = document.getElementById(id);
  if (el) el.value = (v === null || v === undefined) ? '' : String(v);
}

/* ── 9. CC00 — Signon (COSGN00C) ─────────────────────────── */
function screenSignin() {
  navHistory = [];
  token = null;
  currentUser = null;
  sessionStorage.clear();

  renderHeader('CC00', 'COSGN00C');
  term.write(4, 1, ' This is a Credit Card Demo Application for Mainframe Modernization', 'dim');

  // Dollar bill ASCII art (BMS INITIAL= values, lines 5-14)
  const art = [
    '           +=========================================+',
    '           !%%%%%8%%  NATIONAL RESERVE NOTE  %%8%%%%%!',
    '           !%(1)    THE UNITED STATES OF KICSLAND (1)%!',
    '           !%$$                        ***         $$%!',
    '           !%$   {x}            (o  o)              $%!',
    '           !%$   ******       (  V  )    O N E      $%!',
    '           !%$(1)             ---m-m---          (1)%!',
    '           !%~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~%!',
    '           !%               ONE DOLLAR                %!',
    '           +=========================================+',
  ];
  art.forEach((line, i) => term.write(5 + i, 1, line, 'art'));

  term.write(17, 9, 'Type your User ID and Password, then press ENTER:', 'white');

  term.write(19, 13, 'User ID  :', 'blue');
  term.input(19, 24, 8, 'userid', { autofocus: true, upper: true });
  term.write(19, 33, '(8 Char)', 'dim');

  term.write(20, 13, 'Password :', 'blue');
  term.input(20, 24, 8, 'passwd', { password: true });
  term.write(20, 33, '(8 Char)', 'dim');

  term.fkeys('ENTER=Sign-on   F3=Exit');

  handlers.submit = async () => {
    const userId   = val('userid');
    const password = document.getElementById('passwd').value;
    if (!userId || !password) {
      term.error('USERID AND PASSWORD ARE REQUIRED - PLEASE ENTER BOTH FIELDS');
      return;
    }
    term.error('');
    term.status('SIGNING ON TO SYSTEM ...');
    const r = await api.post('/api/auth/login', { userId, password });
    if (!r) return;
    if (r.status === 200) {
      token       = r.data.token;
      currentUser = r.data.user;
      sessionStorage.setItem('cd_token', token);
      sessionStorage.setItem('cd_user', JSON.stringify(currentUser));
      navigate('menu');
    } else if (r.status === 401) {
      term.error('INVALID USERID OR PASSWORD - PLEASE TRY AGAIN');
      term.status('');
      document.getElementById('passwd').value = '';
      document.getElementById('userid').focus();
      document.getElementById('userid').select();
    } else {
      term.error(`SYSTEM ERROR - RESPONSE CODE ${r.status}`);
      term.status('');
    }
  };
}

/* ── 10. CM00 — Main Menu (COMEN01C) ─────────────────────── */
function screenMenu() {
  if (!token) { doNavigate('signin', {}); return; }

  renderHeader('CM00', 'COMEN01C');
  term.write(4, 34, 'Main Menu', 'yellow');

  const opts = [
    '01.  Account View',
    '02.  Account Update',
    '03.  Credit Card List',
    '04.  Credit Card View',
    '05.  Credit Card Update',
    '06.  Transaction List',
    '07.  Transaction View',
    '08.  Transaction Add',
    '09.  Transaction Reports',
    '10.  Bill Payment',
    '11.  Pending Authorization View',
  ];
  opts.forEach((o, i) => term.write(6 + i, 20, o, 'blue'));

  let maxOpt = 11;
  if (currentUser?.userType === 'A') {
    term.write(18, 20, '12.  Admin Menu', 'blue');
    maxOpt = 12;
  }

  term.write(20, 17, 'Please select an option :', 'turquoise');
  term.input(20, 43, 2, 'option', { autofocus: true });

  term.fkeys('ENTER=Continue   F3=Exit');

  const dest = {
    '01': ['account-view',   {}],
    '02': ['account-update', {}],
    '03': ['card-list',      {}],
    '04': ['card-view',      {}],
    '05': ['card-update',    {}],
    '06': ['txn-list',       {}],
    '07': ['txn-view',       {}],
    '08': ['txn-add',        {}],
    '09': ['txn-list',       {}],       // reports → transaction list
    '10': ['txn-add',        { billPayment: true }],
    '11': ['auth-summary',   {}],
    '12': ['admin-menu',     {}],
  };

  handlers.submit = () => {
    const raw = val('option');
    const key = raw.padStart(2, '0');
    if (!dest[key] || (key === '12' && currentUser?.userType !== 'A')) {
      term.error(`INVALID OPTION - ENTER 01 THROUGH ${maxOpt}`);
      return;
    }
    navigate(dest[key][0], dest[key][1]);
  };
}

/* ── 11. CA00 — Admin Menu (COADM01C) ────────────────────── */
function screenAdminMenu() {
  if (!token || currentUser?.userType !== 'A') {
    term.error('UNAUTHORIZED - ADMIN ACCESS REQUIRED');
    doNavigate('menu', {});
    return;
  }

  renderHeader('CA00', 'COADM01C');
  term.write(4, 34, 'Admin Menu', 'yellow');

  const opts = [
    '01.  User List   (Security)',
    '02.  User Add    (Security)',
    '03.  User Update (Security)',
    '04.  User Delete (Security)',
  ];
  opts.forEach((o, i) => term.write(6 + i, 20, o, 'blue'));

  term.write(14, 17, 'Please select an option :', 'turquoise');
  term.input(14, 43, 2, 'option', { autofocus: true });
  term.fkeys('ENTER=Continue   F3=Exit');

  handlers.submit = () => {
    const key = val('option').padStart(2, '0');
    const map = { '01': 'user-list', '02': 'user-add', '03': 'user-update', '04': 'user-delete' };
    if (!map[key]) { term.error('INVALID OPTION - ENTER 01 THROUGH 04'); return; }
    navigate(map[key], {});
  };
}

/* ── 12. CAVW — Account View (COACTVWC) ──────────────────── */
function screenAccountView(params) {
  if (!token) { doNavigate('signin', {}); return; }

  renderHeader('CAVW', 'COACTVWC');
  term.sep(4);

  // Row 5: Account ID input + Status
  term.write(5, 2,  'Account ID     :', 'turquoise');
  term.input(5, 19, 11, 'acct-id', { autofocus: !params.accountId, upper: true, value: params.accountId || '' });
  term.write(5, 53, 'Status :', 'turquoise');
  term.write(5, 62, '        ', 'green');   // placeholder, overwritten after load

  // Financial labels (left column)
  term.write(6,  2, 'Account Opened :', 'turquoise');
  term.write(7,  2, 'Expiry Date    :', 'turquoise');
  term.write(8,  2, 'Reissue Date   :', 'turquoise');
  term.write(9,  2, 'Group ID       :', 'turquoise');
  term.write(10, 2, 'Zip Code       :', 'turquoise');

  // Financial labels (right column)
  term.write(6,  42, 'Credit Limit      :', 'turquoise');
  term.write(7,  42, 'Cash Credit Limit :', 'turquoise');
  term.write(8,  42, 'Current Balance   :', 'turquoise');
  term.write(9,  42, 'Cycle Credit      :', 'turquoise');
  term.write(10, 42, 'Cycle Debit       :', 'turquoise');

  term.sep(11);
  term.write(12, 25, 'Press ENTER to fetch account', 'dim');
  term.sep(13);

  term.fkeys('ENTER=Fetch   F3=Exit   F5=Update');

  const render = (a) => {
    // Status
    const active = a.activeStatus === 'A';
    setField(5, 62, active ? 'ACTIVE  ' : 'INACTIVE', active ? 'green' : 'red');

    // Left column dates
    setField(6,  19, fmtDate(a.openDate),    'green');
    setField(7,  19, fmtDate(a.expiryDate),  'green');
    setField(8,  19, fmtDate(a.reissueDate), 'green');
    setField(9,  19, a.groupId  || '',       'green');
    setField(10, 19, a.addrZip  || '',       'green');

    // Right column amounts (right-aligned, 14 chars)
    setField(6,  62, fmtMoney(a.creditLimit),    'green');
    setField(7,  62, fmtMoney(a.cashCreditLimit), 'green');
    setField(8,  62, fmtMoney(a.currentBalance),  'green');
    setField(9,  62, fmtMoney(a.currCycleCredit), 'green');
    setField(10, 62, fmtMoney(a.currCycleDebit),  'green');

    // Clear placeholder
    removeSpansOnLine(12);
    removeSpansOnLine(13);
    term.write(12, 2, 'Last Updated   :', 'turquoise');
    setField(12, 19, fmtDate(a.updatedAt), 'green');
    term.sep(13);

    term.status(`ACCOUNT ${a.accountId} LOADED - F5 TO UPDATE`);
    handlers.f5 = () => navigate('account-update', { accountId: a.accountId, account: a });
  };

  const load = async () => {
    const id = val('acct-id');
    if (!id) { term.error('ACCOUNT ID IS REQUIRED - PLEASE ENTER 11-DIGIT ACCOUNT NUMBER'); return; }
    term.error(''); term.status('FETCHING ACCOUNT DATA ...');
    const r = await api.get(`/api/accounts/${id}`);
    if (!r) return;
    if (r.status === 404) { term.error('ACCOUNT NOT FOUND - VERIFY ACCOUNT ID AND RETRY'); term.status(''); return; }
    if (r.status !== 200) { term.error(`SYSTEM ERROR - CODE ${r.status}`); term.status(''); return; }
    render(r.data);
  };

  handlers.submit = load;
  if (params.accountId) setTimeout(load, 50);
}

/* ── 13. CAUP — Account Update (COACTUPC) ────────────────── */
function screenAccountUpdate(params) {
  if (!token) { doNavigate('signin', {}); return; }

  renderHeader('CAUP', 'COACTUPC');
  term.sep(4);

  term.write(5, 2,  'Account ID     :', 'turquoise');
  term.input(5, 19, 11, 'acct-id', { autofocus: !params.accountId, upper: true, value: params.accountId || '' });
  term.write(5, 53, 'Status :', 'turquoise');

  term.write(7, 2,  'Active Status  :', 'turquoise');
  term.write(7, 30, '(A=Active  I=Inactive)', 'dim');
  term.input(7, 19, 1, 'status', { upper: true, value: params.account?.activeStatus || '' });

  term.write(9, 2,  'Credit Limit   :', 'turquoise');
  term.write(9, 30, '(Admin only)', 'dim');
  term.input(9, 19, 14, 'crlimit', { value: params.account?.creditLimit || '' });

  term.write(11, 2, 'Cash Cr. Limit :', 'turquoise');
  term.input(11, 19, 14, 'cashlim', { value: params.account?.cashCreditLimit || '' });

  term.write(13, 2, 'Group ID       :', 'turquoise');
  term.input(13, 19, 10, 'groupid', { upper: true, value: params.account?.groupId || '' });

  term.write(15, 2, 'Zip Code       :', 'turquoise');
  term.input(15, 19, 10, 'zip', { value: params.account?.addrZip || '' });

  term.sep(17);
  term.write(18, 2, 'Confirm changes? (Y/N) :', 'white');
  term.input(18, 26, 1, 'confirm', { autofocus: !!params.accountId, upper: true });

  term.fkeys('ENTER=Process   F3=Cancel   F12=Cancel');

  const submit = async () => {
    const acctId = val('acct-id');
    if (!acctId) { term.error('ACCOUNT ID IS REQUIRED'); return; }
    const confirmVal = val('confirm');
    if (confirmVal !== 'Y') { term.error('ENTER Y TO CONFIRM CHANGES OR F3 TO CANCEL'); return; }

    const body = {};
    const s = val('status');
    if (s) {
      if (s !== 'A' && s !== 'I') { term.error('STATUS MUST BE A (ACTIVE) OR I (INACTIVE)'); return; }
      body.activeStatus = s;
    }
    const cl = val('crlimit');
    if (cl) body.creditLimit = cl;
    const ca = val('cashlim');
    if (ca) body.cashCreditLimit = ca;
    const gi = val('groupid');
    if (gi) body.groupId = gi;
    const zp = val('zip');
    if (zp) body.addrZip = zp;

    term.status('UPDATING ACCOUNT ...');
    const r = await api.put(`/api/accounts/${acctId}`, body);
    if (!r) return;
    if (r.status === 200) {
      term.status(`ACCOUNT ${acctId} UPDATED SUCCESSFULLY`);
      term.error('');
    } else if (r.status === 403) {
      term.error('UNAUTHORIZED - CREDIT LIMIT UPDATE REQUIRES ADMIN PRIVILEGES');
      term.status('');
    } else if (r.status === 404) {
      term.error('ACCOUNT NOT FOUND');
      term.status('');
    } else {
      term.error(`UPDATE FAILED - CODE ${r.status}`);
      term.status('');
    }
  };

  handlers.submit  = submit;
  handlers.cancel  = navigateBack;
}

/* ── 14. CCLI — Card List (COCRDLIC) ─────────────────────── */
function screenCardList(params) {
  if (!token) { doNavigate('signin', {}); return; }

  let page = params.page || 1;
  let lastAcctId = params.accountId || '';

  renderHeader('CCLI', 'COCRDLIC');
  term.sep(4);

  term.write(5, 2,  'Account ID :', 'turquoise');
  term.input(5, 15, 11, 'acct-id', { autofocus: !lastAcctId, upper: true, value: lastAcctId });

  term.write(7, 2,  'Page :', 'turquoise');
  const pageEl = term.write(7, 9, String(page), 'green');

  // Column headers
  term.write(9,  2,  'Sel', 'white');
  term.write(9,  7,  'Account No.', 'white');
  term.write(9,  20, 'Card (Last 4)', 'white');
  term.write(9,  35, 'Embossed Name', 'white');
  term.write(9,  55, 'Expiry     ', 'white');
  term.write(9,  67, 'Stat', 'white');
  term.sep(10);

  const ROWS = 7;
  let rowData = [];

  const renderRows = (cards) => {
    rowData = cards;
    for (let i = 0; i < ROWS; i++) {
      removeRowSpans(11 + i);
      if (i < cards.length) {
        const c  = cards[i];
        const ln = 11 + i;
        term.write(ln, 2,  '_', 'green');         // selection field placeholder
        term.input(ln, 2, 1, `sel-${i}`, { upper: true });
        term.write(ln, 7,  c.accountId.padEnd(11), 'blue');
        term.write(ln, 20, `**** **** **** ${c.cardNumLast4}`, 'blue');
        term.write(ln, 35, (c.embossedName || '').padEnd(18).slice(0, 18), 'blue');
        term.write(ln, 55, fmtDate(c.expiryDate).padEnd(10), 'blue');
        term.write(ln, 67, c.activeStatus === 'A' ? 'ACTV' : 'INAC',
          c.activeStatus === 'A' ? 'green' : 'red');
      }
    }
  };

  const load = async () => {
    const acctId = val('acct-id');
    if (!acctId) { term.error('ACCOUNT ID IS REQUIRED'); return; }
    lastAcctId = acctId;
    term.status('FETCHING CARDS ...');
    const r = await api.get(`/api/accounts/${acctId}/cards?page=${page}&limit=${ROWS}`);
    if (!r) return;
    if (r.status === 404) { term.error('ACCOUNT NOT FOUND'); term.status(''); return; }
    if (r.status !== 200) { term.error(`SYSTEM ERROR - CODE ${r.status}`); term.status(''); return; }

    const { data, total, totalPages } = r.data;
    removeSpansOnLine(7);
    term.write(7, 2,  'Page :', 'turquoise');
    term.write(7, 9,  `${page} of ${totalPages} (${total} cards)`, 'green');
    renderRows(data);

    if (data.length === 0) {
      term.status('NO CARDS FOUND FOR THIS ACCOUNT');
    } else {
      term.status(`${data.length} CARD(S) DISPLAYED - TYPE S TO SELECT, F7/F8 TO PAGE`);
    }
    term.error('');
  };

  term.write(19, 2, "Type 'S' next to a card to view details", 'dim');
  term.fkeys('ENTER=Fetch   F3=Exit   F7=Backward   F8=Forward');

  handlers.submit = async () => {
    // Check if any 'S' was entered in a row
    let selected = null;
    for (let i = 0; i < ROWS; i++) {
      if (val(`sel-${i}`) === 'S' && rowData[i]) { selected = rowData[i]; break; }
    }
    if (selected) {
      navigate('card-view', { hash: selected.cardNumHash, accountId: lastAcctId });
    } else {
      await load();
    }
  };
  handlers.pageBack = () => { if (page > 1) { page--; load(); } };
  handlers.pageFwd  = () => { page++; load(); };

  if (lastAcctId) setTimeout(load, 50);
}

/* ── 15. CCDL — Card View (COCRDSLC) ─────────────────────── */
function screenCardView(params) {
  if (!token) { doNavigate('signin', {}); return; }

  renderHeader('CCDL', 'COCRDSLC');
  term.sep(4);

  term.write(5, 2,  'Account ID :', 'turquoise');
  term.input(5, 15, 11, 'acct-id', { upper: true, value: params.accountId || '', autofocus: !params.hash });

  term.write(7, 2,  'Card Hash  :', 'turquoise');
  term.input(7, 15, 64, 'hash', { value: params.hash || '' });

  term.sep(9);
  term.write(10, 2,  'Card Number  :', 'turquoise');
  term.write(11, 2,  'Embossed Name:', 'turquoise');
  term.write(12, 2,  'Expiry Date  :', 'turquoise');
  term.write(13, 2,  'Status       :', 'turquoise');
  term.write(14, 2,  'Account ID   :', 'turquoise');

  term.fkeys('ENTER=Fetch   F3=Exit   F5=Update Card');

  const render = (c) => {
    setField(10, 17, `**** **** **** ${c.cardNumLast4}`, 'green');
    setField(11, 17, c.embossedName || '(not set)', 'green');
    setField(12, 17, fmtDate(c.expiryDate) || '(not set)', 'green');
    const active = c.activeStatus === 'A';
    setField(13, 17, active ? 'ACTIVE' : 'INACTIVE', active ? 'green' : 'red');
    setField(14, 17, c.accountId, 'green');
    term.status('F5 TO UPDATE THIS CARD');
    handlers.f5 = () => navigate('card-update', { hash: c.cardNumHash, card: c });
  };

  const load = async () => {
    const hash = val('hash');
    if (!hash) { term.error('CARD HASH IS REQUIRED - PASTE THE SHA-256 HASH'); return; }
    term.status('FETCHING CARD ...');
    const r = await api.get(`/api/cards/${hash}`);
    if (!r) return;
    if (r.status === 404) { term.error('CARD NOT FOUND'); term.status(''); return; }
    if (r.status !== 200) { term.error(`SYSTEM ERROR - CODE ${r.status}`); term.status(''); return; }
    render(r.data);
    term.error('');
  };

  handlers.submit = load;
  if (params.hash) setTimeout(load, 50);
}

/* ── 16. CCUP — Card Update (COCRDUPC) — Admin only ─────── */
function screenCardUpdate(params) {
  if (!token) { doNavigate('signin', {}); return; }
  if (currentUser?.userType !== 'A') {
    term.error('UNAUTHORIZED - ADMIN ACCESS REQUIRED FOR CARD UPDATES');
    navigateBack();
    return;
  }

  renderHeader('CCUP', 'COCRDUPC');
  term.sep(4);

  term.write(5, 2,  'Card Hash    :', 'turquoise');
  term.input(5, 17, 64, 'hash', { value: params.hash || '', autofocus: !params.hash });

  term.sep(7);
  term.write(8,  2, 'Embossed Name :', 'turquoise');
  term.input(8,  18, 50, 'name', { upper: true, value: params.card?.embossedName || '' });

  term.write(10, 2, 'Expiry Date   :', 'turquoise');
  term.write(10, 30, '(YYYY-MM-DD)', 'dim');
  term.input(10, 18, 10, 'expiry', { value: params.card?.expiryDate ? String(params.card.expiryDate).slice(0, 10) : '' });

  term.write(12, 2, 'Active Status :', 'turquoise');
  term.write(12, 30, '(A=Active  I=Inactive)', 'dim');
  term.input(12, 18, 1, 'status', { upper: true, value: params.card?.activeStatus || '' });

  term.sep(14);
  term.write(15, 2, 'Confirm changes? (Y/N) :', 'white');
  term.input(15, 27, 1, 'confirm', { autofocus: !!params.hash, upper: true });

  term.fkeys('ENTER=Process   F3=Cancel   F12=Cancel');

  handlers.submit = async () => {
    const hash = val('hash');
    if (!hash) { term.error('CARD HASH IS REQUIRED'); return; }
    if (val('confirm') !== 'Y') { term.error('ENTER Y TO CONFIRM OR F3 TO CANCEL'); return; }

    const body = {};
    const n = val('name');        if (n) body.embossedName = n;
    const e = val('expiry');      if (e) body.expiryDate   = e;
    const s = val('status');
    if (s) {
      if (s !== 'A' && s !== 'I') { term.error('STATUS MUST BE A OR I'); return; }
      body.activeStatus = s;
    }

    term.status('UPDATING CARD ...');
    const r = await api.put(`/api/cards/${hash}`, body);
    if (!r) return;
    if (r.status === 200) {
      term.status('CARD UPDATED SUCCESSFULLY'); term.error('');
    } else if (r.status === 404) {
      term.error('CARD NOT FOUND'); term.status('');
    } else {
      term.error(`UPDATE FAILED - CODE ${r.status}`); term.status('');
    }
  };
  handlers.cancel = navigateBack;
}

/* ── 17. CT00 — Transaction List (COTRN00C) ──────────────── */
function screenTxnList(params) {
  if (!token) { doNavigate('signin', {}); return; }

  let page = params.page || 1;
  let lastAcctId = params.accountId || '';

  renderHeader('CT00', 'COTRN00C');
  term.sep(4);

  term.write(5, 2,  'Account ID :', 'turquoise');
  term.input(5, 15, 11, 'acct-id', { autofocus: !lastAcctId, upper: true, value: lastAcctId });

  // Column headers
  term.write(7,  2,  'Sel', 'white');
  term.write(7,  7,  'Transaction ID  ', 'white');
  term.write(7,  24, 'Date      ', 'white');
  term.write(7,  35, 'Type', 'white');
  term.write(7,  41, 'Description                  ', 'white');
  term.write(7,  70, 'Amount', 'white');
  term.sep(8);

  const ROWS = 10;
  let rowData = [];

  const renderRows = (txns) => {
    rowData = txns;
    for (let i = 0; i < ROWS; i++) {
      removeRowSpans(9 + i);
      if (i < txns.length) {
        const t  = txns[i];
        const ln = 9 + i;
        term.input(ln, 2, 1, `tsel-${i}`, { upper: true });
        term.write(ln, 7,  (t.transactionId || '').padEnd(16), 'blue');
        term.write(ln, 24, fmtDate(t.origTs || t.createdAt), 'blue');
        term.write(ln, 35, (t.typeCode || '').padEnd(4), 'blue');
        term.write(ln, 41, (t.description || t.merchantName || '').padEnd(28).slice(0, 28), 'blue');
        const amt = parseFloat(t.amount || 0);
        term.write(ln, 70, fmtMoney(t.amount).trim().padStart(10),
          amt < 0 ? 'red' : 'green');
      }
    }
  };

  const load = async () => {
    const acctId = val('acct-id');
    if (!acctId) { term.error('ACCOUNT ID IS REQUIRED'); return; }
    lastAcctId = acctId;
    term.status('FETCHING TRANSACTIONS ...');
    const r = await api.get(`/api/accounts/${acctId}/transactions?page=${page}&limit=${ROWS}`);
    if (!r) return;
    if (r.status !== 200) { term.error(`ERROR - CODE ${r.status}`); term.status(''); return; }

    const { data, total, totalPages } = r.data;
    removeSpansOnLine(6);
    term.write(6, 2, `Page ${page} of ${totalPages}  (${total} transactions total)`, 'dim');
    renderRows(data);

    if (data.length === 0) {
      term.status('NO TRANSACTIONS FOUND FOR THIS ACCOUNT');
    } else {
      term.status(`${data.length} TRANSACTION(S) SHOWN - TYPE S TO VIEW DETAIL`);
    }
    term.error('');
  };

  term.write(20, 2, "Type 'S' next to a transaction to view detail", 'dim');
  term.fkeys("ENTER=Fetch   F3=Exit   F7=Backward   F8=Forward");

  handlers.submit = async () => {
    for (let i = 0; i < ROWS; i++) {
      if (val(`tsel-${i}`) === 'S' && rowData[i]) {
        navigate('txn-view', { txnId: rowData[i].transactionId, accountId: lastAcctId });
        return;
      }
    }
    await load();
  };
  handlers.pageBack = () => { if (page > 1) { page--; load(); } };
  handlers.pageFwd  = () => { page++; load(); };

  if (lastAcctId) setTimeout(load, 50);
}

/* ── 18. CT01 — Transaction View (COTRN01C) ──────────────── */
function screenTxnView(params) {
  if (!token) { doNavigate('signin', {}); return; }

  renderHeader('CT01', 'COTRN01C');
  term.sep(4);

  term.write(5, 2,  'Transaction ID :', 'turquoise');
  term.input(5, 19, 16, 'txn-id', {
    autofocus: !params.txnId,
    upper:  true,
    value:  params.txnId || '',
  });

  term.sep(7);
  // Labels
  const L = [
    [8,  2,  'Transaction ID :'],
    [8,  42, 'Card (Last 4)  :'],
    [10, 2,  'Type Code      :'],
    [10, 29, 'Category       :'],
    [10, 53, 'Source         :'],
    [12, 2,  'Description    :'],
    [14, 2,  'Amount         :'],
    [14, 33, 'Origin Date    :'],
    [14, 58, 'Process Date   :'],
    [16, 2,  'Merchant ID    :'],
    [16, 33, 'Merchant Name  :'],
    [18, 2,  'Merchant City  :'],
    [18, 46, 'Merchant Zip   :'],
    [20, 2,  'Status         :'],
  ];
  L.forEach(([l, c, t]) => term.write(l, c, t, 'turquoise'));

  term.fkeys('ENTER=Fetch   F3=Exit   F4=Clear');

  const render = (t) => {
    setField(8,  19, t.transactionId || '', 'green');
    setField(8,  59, t.cardNumHash ? `**** **** **** ${(t.cardNumLast4 || t.cardNumHash.slice(-4))}` : '', 'green');
    setField(10, 19, t.typeCode || '', 'green');
    setField(10, 39, String(t.categoryCode || ''), 'green');
    setField(10, 63, t.source || 'ONLINE', 'green');
    setField(12, 19, (t.description || '').slice(0, 60), 'green');
    setField(14, 19, fmtMoney(t.amount), 'green');
    setField(14, 49, fmtDate(t.origTs  || t.createdAt), 'green');
    setField(14, 74, fmtDate(t.procTs  || t.createdAt), 'green');
    setField(16, 19, String(t.merchantId || ''), 'green');
    setField(16, 49, (t.merchantName  || '').slice(0, 30), 'green');
    setField(18, 19, (t.merchantCity  || '').slice(0, 25), 'green');
    setField(18, 61, (t.merchantZip   || '').slice(0, 10), 'green');
    const st = t.status || 'POSTED';
    setField(20, 19, st, st === 'REJECTED' ? 'red' : 'green');
    if (t.rejectReason) setField(20, 29, `(${t.rejectReason})`, 'red');
    term.status(`TRANSACTION ${t.transactionId} LOADED`);
  };

  const load = async () => {
    const id = val('txn-id');
    if (!id) { term.error('TRANSACTION ID IS REQUIRED'); return; }
    term.status('FETCHING TRANSACTION ...');
    const r = await api.get(`/api/transactions/${id}`);
    if (!r) return;
    if (r.status === 404) { term.error('TRANSACTION NOT FOUND'); term.status(''); return; }
    if (r.status !== 200) { term.error(`ERROR - CODE ${r.status}`); term.status(''); return; }
    render(r.data);
    term.error('');
  };

  handlers.submit = load;
  handlers.cancel = () => { setVal('txn-id', ''); term.status(''); term.error(''); };
  if (params.txnId) setTimeout(load, 50);
}

/* ── 19. CT02 — Transaction Add (COTRN02C) ───────────────── */
function screenTxnAdd(params) {
  if (!token) { doNavigate('signin', {}); return; }

  const isBillPayment = params.billPayment === true;

  renderHeader(isBillPayment ? 'CB00' : 'CT02',
               isBillPayment ? 'COBIL00C'  : 'COTRN02C');

  if (isBillPayment) {
    term.write(4, 28, '*** B I L L   P A Y M E N T ***', 'yellow');
  }
  term.sep(isBillPayment ? 5 : 4);

  const r0 = isBillPayment ? 6 : 5;

  term.write(r0, 2,  'Account ID :', 'turquoise');
  term.input(r0, 15, 11, 'acct-id', {
    autofocus: !params.accountId,
    upper: true,
    value: params.accountId || '',
  });
  term.write(r0, 35, 'Card Hash  :', 'turquoise');
  term.input(r0, 48, 30, 'card-hash', {
    value: params.cardHash || '',
    upper: true,
  });

  const r1 = r0 + 2;
  term.sep(r1);
  term.write(r1+1, 2,  'Type Code  :', 'turquoise');
  term.write(r1+1, 25, '(01=Purchase  02=Payment  07=Interest)', 'dim');
  term.input(r1+1, 15, 2, 'typecode', {
    upper: true,
    value: isBillPayment ? '02' : (params.typeCode || ''),
    readonly: isBillPayment,
  });

  term.write(r1+3, 2,  'Category   :', 'turquoise');
  term.write(r1+3, 25, '(01=Purchase, 02=Payment — run GET /api/transactions/categories/list)', 'dim');
  term.input(r1+3, 15, 4, 'catcode', { value: params.categoryCode || (isBillPayment ? '2001' : '') });

  term.write(r1+5, 2,  'Source     :', 'turquoise');
  term.input(r1+5, 15, 10, 'source', { upper: true, value: 'ONLINE' });

  term.write(r1+7, 2,  'Description:', 'turquoise');
  term.input(r1+7, 15, 60, 'desc', { upper: true });

  term.write(r1+9, 2,  'Amount     :', 'turquoise');
  term.write(r1+9, 30, '(99999999.99)', 'dim');
  term.input(r1+9, 15, 12, 'amount', { value: '' });

  term.write(r1+11, 2, 'Merchant   :', 'turquoise');
  term.input(r1+11, 15, 9,  'mid',   { value: '' });
  term.write(r1+11, 26, 'Name:', 'turquoise');
  term.input(r1+11, 32, 30, 'mname', { upper: true, value: '' });

  term.write(r1+13, 2, 'City       :', 'turquoise');
  term.input(r1+13, 15, 25, 'mcity', { upper: true, value: '' });
  term.write(r1+13, 42, 'Zip:', 'turquoise');
  term.input(r1+13, 47, 10, 'mzip',  { value: '' });

  const cr = r1 + 15;
  term.sep(cr);
  term.write(cr+1, 2, 'Confirm transaction? (Y/N) :', 'white');
  term.input(cr+1, 31, 1, 'confirm', {
    autofocus: !!(params.accountId && params.cardHash),
    upper: true,
  });

  term.fkeys('ENTER=Post Transaction   F3=Cancel   F4=Clear');

  handlers.submit = async () => {
    if (val('confirm') !== 'Y') {
      term.error('ENTER Y TO CONFIRM TRANSACTION OR F3 TO CANCEL');
      return;
    }
    const acctId  = val('acct-id');
    const hash    = val('card-hash');
    const amount  = val('amount');
    const type    = val('typecode');
    const cat     = val('catcode');

    if (!acctId)  { term.error('ACCOUNT ID IS REQUIRED'); return; }
    if (!hash)    { term.error('CARD HASH IS REQUIRED'); return; }
    if (!amount)  { term.error('AMOUNT IS REQUIRED'); return; }
    if (!type)    { term.error('TYPE CODE IS REQUIRED (01=Purchase 02=Payment)'); return; }
    if (!cat)     { term.error('CATEGORY CODE IS REQUIRED'); return; }

    const body = {
      cardNumHash:  hash,
      typeCode:     type,
      categoryCode: parseInt(cat),
      amount:       amount,
      source:       val('source') || 'ONLINE',
    };
    const d = val('desc');  if (d) body.description  = d;
    const m = val('mid');   if (m) body.merchantId    = parseInt(m);
    const n = val('mname'); if (n) body.merchantName  = n;
    const c = val('mcity'); if (c) body.merchantCity  = c;
    const z = val('mzip');  if (z) body.merchantZip   = z;

    term.status('POSTING TRANSACTION ...');
    const r = await api.post('/api/transactions', body);
    if (!r) return;

    if (r.status === 201) {
      const txn = r.data;
      term.status(`TRANSACTION POSTED: ${txn.transactionId}  AMOUNT: ${txn.amount}`);
      term.error('');
      // Clear form for next entry
      ['acct-id','card-hash','desc','amount','mid','mname','mcity','mzip','confirm']
        .forEach(id => setVal(id, ''));
      if (!isBillPayment) { setVal('typecode', ''); setVal('catcode', ''); }
      setVal('confirm', '');
    } else if (r.status === 422) {
      term.error('CREDIT LIMIT EXCEEDED - TRANSACTION REJECTED');
      term.status('');
    } else if (r.status === 404) {
      const msg = r.data?.error || 'NOT_FOUND';
      term.error(`${msg} - VERIFY ACCOUNT ID AND CARD HASH`);
      term.status('');
    } else if (r.status === 400) {
      const errs = r.data?.errors?.map(e => e.msg).join('; ') || 'VALIDATION ERROR';
      term.error(errs.slice(0, 78));
      term.status('');
    } else {
      term.error(`SYSTEM ERROR - CODE ${r.status}`);
      term.status('');
    }
  };

  handlers.cancel = navigateBack;
  handlers.f4 = () => {
    ['desc','amount','mid','mname','mcity','mzip','confirm'].forEach(id => setVal(id, ''));
    document.getElementById('amount')?.focus();
  };
}

/* ── 20. CU00 — User List (COUSR00C) — Admin ─────────────── */
function screenUserList(params) {
  if (!token || currentUser?.userType !== 'A') {
    term.error('UNAUTHORIZED - ADMIN REQUIRED'); navigateBack(); return;
  }

  let page = params.page || 1;

  renderHeader('CU00', 'COUSR00C');
  term.sep(4);
  term.write(5, 28, 'User List (Security)', 'yellow');
  term.sep(6);

  term.write(7, 2,  'Sel', 'white');
  term.write(7, 7,  'User ID ', 'white');
  term.write(7, 17, 'First Name          ', 'white');
  term.write(7, 37, 'Last Name           ', 'white');
  term.write(7, 57, 'Type', 'white');
  term.write(7, 63, 'Created', 'white');
  term.sep(8);

  const ROWS = 10;
  let rowData = [];

  const renderRows = (users) => {
    rowData = users;
    for (let i = 0; i < ROWS; i++) {
      removeRowSpans(9 + i);
      if (i < users.length) {
        const u  = users[i];
        const ln = 9 + i;
        term.input(ln, 2, 1, `usel-${i}`, { upper: true });
        term.write(ln, 7,  (u.userId    || '').padEnd(8),  'blue');
        term.write(ln, 17, (u.firstName || '').padEnd(18).slice(0, 18), 'blue');
        term.write(ln, 37, (u.lastName  || '').padEnd(18).slice(0, 18), 'blue');
        term.write(ln, 57, u.userType === 'A' ? 'ADMIN' : 'USER ', u.userType === 'A' ? 'yellow' : 'blue');
        term.write(ln, 63, fmtDate(u.createdAt), 'dim');
      }
    }
  };

  const load = async () => {
    term.status('FETCHING USER LIST ...');
    const r = await api.get(`/api/users?page=${page}&limit=${ROWS}`);
    if (!r) return;
    if (r.status !== 200) { term.error(`ERROR - CODE ${r.status}`); term.status(''); return; }

    const { data, total, totalPages } = r.data;
    removeSpansOnLine(20);
    term.write(20, 2, `Page ${page} of ${totalPages}  (${total} users total)`, 'dim');
    renderRows(data);
    term.status(`${data.length} USER(S) SHOWN - TYPE S=Update  D=Delete`);
    term.error('');
  };

  term.fkeys("ENTER=Refresh   F3=Exit   F7=Backward   F8=Forward");

  handlers.submit = async () => {
    for (let i = 0; i < ROWS; i++) {
      const sv = val(`usel-${i}`);
      if ((sv === 'S' || sv === 'D') && rowData[i]) {
        if (sv === 'S') navigate('user-update', { userId: rowData[i].userId, user: rowData[i] });
        else            navigate('user-delete', { userId: rowData[i].userId, user: rowData[i] });
        return;
      }
    }
    await load();
  };
  handlers.pageBack = () => { if (page > 1) { page--; load(); } };
  handlers.pageFwd  = () => { page++; load(); };
  setTimeout(load, 50);
}

/* ── 21. CU01 — User Add (COUSR01C) — Admin ──────────────── */
function screenUserAdd() {
  if (!token || currentUser?.userType !== 'A') {
    term.error('UNAUTHORIZED'); navigateBack(); return;
  }

  renderHeader('CU01', 'COUSR01C');
  term.sep(4);
  term.write(5, 30, 'Add User (Security)', 'yellow');
  term.sep(6);

  term.write(8,  2, 'User ID    :', 'turquoise');
  term.write(8,  24, '(8 characters, uppercase)', 'dim');
  term.input(8,  15, 8, 'userid', { autofocus: true, upper: true });

  term.write(10, 2, 'Password   :', 'turquoise');
  term.write(10, 24, '(8-20 characters)', 'dim');
  term.input(10, 15, 20, 'passwd', { password: true });

  term.write(12, 2, 'First Name :', 'turquoise');
  term.input(12, 15, 20, 'fname');

  term.write(14, 2, 'Last Name  :', 'turquoise');
  term.input(14, 15, 20, 'lname');

  term.write(16, 2, 'User Type  :', 'turquoise');
  term.write(16, 24, '(A=Admin  U=Regular User)', 'dim');
  term.input(16, 15, 1, 'utype', { upper: true, value: 'U' });

  term.sep(18);
  term.write(19, 2, 'Confirm? (Y/N) :', 'white');
  term.input(19, 19, 1, 'confirm', { upper: true });

  term.fkeys('ENTER=Create User   F3=Cancel');

  handlers.submit = async () => {
    if (val('confirm') !== 'Y') { term.error('ENTER Y TO CONFIRM OR F3 TO CANCEL'); return; }
    const uid = val('userid'), pw = document.getElementById('passwd').value,
          fn  = val('fname'), ln = val('lname'), ut = val('utype');
    if (!uid || !pw || !fn || !ln || !ut) {
      term.error('ALL FIELDS ARE REQUIRED'); return;
    }
    if (ut !== 'A' && ut !== 'U') { term.error('USER TYPE MUST BE A OR U'); return; }

    term.status('CREATING USER ...');
    const r = await api.post('/api/users', {
      userId: uid, password: pw, firstName: fn, lastName: ln, userType: ut,
    });
    if (!r) return;
    if (r.status === 201) {
      term.status(`USER ${uid} CREATED SUCCESSFULLY`); term.error('');
      ['userid','passwd','fname','lname','confirm'].forEach(id => setVal(id, ''));
      setVal('utype', 'U');
    } else if (r.status === 409) {
      term.error(`USER ID ${uid} ALREADY EXISTS`); term.status('');
    } else {
      term.error(`CREATE FAILED - CODE ${r.status}`); term.status('');
    }
  };
  handlers.cancel = navigateBack;
}

/* ── 22. CU02 — User Update (COUSR02C) — Admin ───────────── */
function screenUserUpdate(params) {
  if (!token || currentUser?.userType !== 'A') {
    term.error('UNAUTHORIZED'); navigateBack(); return;
  }

  renderHeader('CU02', 'COUSR02C');
  term.sep(4);
  term.write(5, 28, 'Update User (Security)', 'yellow');
  term.sep(6);

  term.write(8,  2, 'User ID    :', 'turquoise');
  term.input(8,  15, 8, 'userid', {
    autofocus: !params.userId,
    upper: true,
    value: params.userId || '',
    readonly: !!params.userId,
  });

  term.write(10, 2, 'First Name :', 'turquoise');
  term.input(10, 15, 20, 'fname', { value: params.user?.firstName || '' });

  term.write(12, 2, 'Last Name  :', 'turquoise');
  term.input(12, 15, 20, 'lname', { value: params.user?.lastName || '' });

  term.write(14, 2, 'User Type  :', 'turquoise');
  term.write(14, 24, '(A=Admin  U=Regular User)', 'dim');
  term.input(14, 15, 1, 'utype', { upper: true, value: params.user?.userType || 'U' });

  term.sep(16);
  term.write(17, 2, 'Confirm? (Y/N) :', 'white');
  term.input(17, 19, 1, 'confirm', { autofocus: !!params.userId, upper: true });

  term.fkeys('ENTER=Update   F3=Cancel');

  handlers.submit = async () => {
    const uid = val('userid');
    if (!uid) { term.error('USER ID IS REQUIRED'); return; }
    if (val('confirm') !== 'Y') { term.error('ENTER Y TO CONFIRM OR F3 TO CANCEL'); return; }
    const ut = val('utype');
    if (ut !== 'A' && ut !== 'U') { term.error('USER TYPE MUST BE A OR U'); return; }

    term.status('UPDATING USER ...');
    const r = await api.put(`/api/users/${uid}`, {
      firstName: val('fname'), lastName: val('lname'), userType: ut,
    });
    if (!r) return;
    if (r.status === 200) {
      term.status(`USER ${uid} UPDATED SUCCESSFULLY`); term.error('');
    } else if (r.status === 404) {
      term.error('USER NOT FOUND'); term.status('');
    } else {
      term.error(`UPDATE FAILED - CODE ${r.status}`); term.status('');
    }
  };
  handlers.cancel = navigateBack;
}

/* ── 23. CU03 — User Delete (COUSR03C) — Admin ───────────── */
function screenUserDelete(params) {
  if (!token || currentUser?.userType !== 'A') {
    term.error('UNAUTHORIZED'); navigateBack(); return;
  }

  renderHeader('CU03', 'COUSR03C');
  term.sep(4);
  term.write(5, 28, 'Delete User (Security)', 'yellow');
  term.sep(6);

  term.write(9,  2, 'User ID    :', 'turquoise');
  term.input(9,  15, 8, 'userid', {
    autofocus: !params.userId,
    upper: true,
    value: params.userId || '',
  });

  if (params.user) {
    term.write(11, 2, 'Name       :', 'turquoise');
    term.write(11, 15, `${params.user.firstName} ${params.user.lastName}`, 'green');
    term.write(12, 2, 'User Type  :', 'turquoise');
    term.write(12, 15, params.user.userType === 'A' ? 'ADMIN' : 'REGULAR USER', 'green');
  }

  term.sep(14);
  term.write(15, 2, '*** WARNING: THIS ACTION CANNOT BE UNDONE ***', 'red');
  term.write(17, 2, 'Confirm DELETE? (Y/N) :', 'white');
  term.input(17, 24, 1, 'confirm', { autofocus: !!params.userId, upper: true });

  term.fkeys('ENTER=Delete   F3=Cancel');

  handlers.submit = async () => {
    const uid = val('userid');
    if (!uid) { term.error('USER ID IS REQUIRED'); return; }
    if (val('confirm') !== 'Y') { term.error('ENTER Y TO CONFIRM DELETION OR F3 TO CANCEL'); return; }

    term.status('DELETING USER ...');
    const r = await api.delete(`/api/users/${uid}`);
    if (!r) return;
    if (r.status === 200) {
      term.status(`USER ${uid} DELETED SUCCESSFULLY`); term.error('');
      setVal('userid', ''); setVal('confirm', '');
    } else if (r.status === 404) {
      term.error('USER NOT FOUND'); term.status('');
    } else {
      term.error(`DELETE FAILED - CODE ${r.status}`); term.status('');
    }
  };
  handlers.cancel = navigateBack;
}

/* ── 24. CPVS — Authorization Summary (COPAUS0C) ─────────── */
function screenAuthSummary(params) {
  if (!token) { doNavigate('signin', {}); return; }

  renderHeader('CPVS', 'COPAUS0C');
  term.sep(4);
  term.write(5, 22, 'Pending Authorization Summary', 'yellow');
  term.sep(6);

  term.write(7, 2,  'Account ID :', 'turquoise');
  term.input(7, 15, 11, 'acct-id', {
    autofocus: !params.accountId,
    upper: true,
    value: params.accountId || '',
  });

  term.sep(9);
  // Summary labels
  term.write(10, 2,  'Account Status  :', 'turquoise');
  term.write(11, 2,  'Customer Name   :', 'turquoise');
  term.write(12, 2,  'Credit Balance  :', 'turquoise');

  term.sep(14);
  term.write(15, 2,  'Approved Auth Count  :', 'turquoise');
  term.write(15, 42, 'Approved Auth Amount :', 'turquoise');
  term.write(16, 2,  'Declined Auth Count  :', 'turquoise');
  term.write(16, 42, 'Declined Auth Amount :', 'turquoise');

  term.sep(18);

  term.fkeys('ENTER=Fetch   F3=Exit   F5=View Detail List');

  let lastAcctId = params.accountId || '';

  const load = async () => {
    const acctId = val('acct-id');
    if (!acctId) { term.error('ACCOUNT ID IS REQUIRED'); return; }
    lastAcctId = acctId;
    term.status('FETCHING AUTHORIZATION SUMMARY ...');
    const r = await api.get(`/api/authorizations/summary/${acctId}`);
    if (!r) return;
    if (r.status === 404) { term.error('NO AUTHORIZATION DATA FOUND FOR THIS ACCOUNT'); term.status(''); return; }
    if (r.status === 403) { term.error('UNAUTHORIZED - ADMIN ACCESS REQUIRED'); term.status(''); return; }
    if (r.status !== 200) { term.error(`ERROR - CODE ${r.status}`); term.status(''); return; }

    const d = r.data;
    const active = (d.account_status || d.accountStatus) === 'A';
    setField(10, 20, active ? 'ACTIVE' : 'CLOSED/INACTIVE', active ? 'green' : 'red');
    setField(11, 20, d.customer_name || d.customerName || 'N/A', 'green');
    setField(12, 20, fmtMoney(d.credit_balance || d.creditBalance), 'green');
    setField(15, 24, String(d.approved_auth_cnt || d.approvedAuthCnt || 0).padStart(6), 'green');
    setField(15, 65, fmtMoney(d.approved_auth_amt || d.approvedAuthAmt), 'green');
    setField(16, 24, String(d.declined_auth_cnt || d.declinedAuthCnt || 0).padStart(6), 'red');
    setField(16, 65, fmtMoney(d.declined_auth_amt || d.declinedAuthAmt), 'red');
    term.status('SUMMARY LOADED - F5 TO VIEW DETAIL LIST');
    term.error('');
    handlers.f5 = () => navigate('auth-detail-list', { accountId: acctId });
  };

  handlers.submit = load;
  if (params.accountId) setTimeout(load, 50);
}

/* ── Helpers ──────────────────────────────────────────────── */

/** Write a value span to a position (removes existing at same spot first) */
function setField(line, col, text, color) {
  const top  = `${(line - 1) * LINE_H}px`;
  const left = `${(col  - 1) * CHAR_W}px`;
  [...screenEl().children].forEach(el => {
    if (el.tagName === 'SPAN' && el.style.top === top && el.style.left === left) el.remove();
  });
  term.write(line, col, text, color);
}

/** Remove all child elements on a given terminal line */
function removeSpansOnLine(line) {
  const top = `${(line - 1) * LINE_H}px`;
  [...screenEl().children].forEach(el => {
    if (el.style.top === top) el.remove();
  });
}

/** Remove spans on a row (alias, used for table rows that contain inputs too) */
function removeRowSpans(line) {
  removeSpansOnLine(line);
}
