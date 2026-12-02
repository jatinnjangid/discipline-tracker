(function () {
  var BLOCKS_LS = 'disciplineTracker.blocks.v1';
  var DEFAULT_BLOCKS = [
    { id: 'nx', time: '3:00–4:00 PM', s: 900, e: 960, title: 'NxtWave learning', purpose: 'Builds your technical knowledge.',
      items: [['nxLesson', "Completed today's NxtWave lesson"]],
      nums: [['lessons', 'Lessons completed']],
      notes: [['nxNote', 'What did you learn? Notes, quiz results.']] },
    { id: 'work', time: '4:00–6:00 PM', s: 960, e: 1080, title: 'Travel company remote work', purpose: 'Builds professional experience and communication.',
      items: [['work', 'Completed assigned travel-company work']],
      nums: [['tasks', 'Tasks completed']],
      notes: [['workNote', 'What did you deliver today?']] },
    { id: 'rest', time: '6:00–7:00 PM', s: 1080, e: 1140, title: 'Break', purpose: 'Rest, eat, recharge.',
      items: [], nums: [], notes: [], tip: 'Nothing to log. Keep your phone away before the coding block.' },
    { id: 'code', time: '7:00–7:45 PM', s: 1140, e: 1185, title: 'Coding practice', purpose: 'Turns learning into practical skill.',
      items: [['concept', 'Practised or revised a coding concept'], ['github', 'Updated GitHub or a project']],
      nums: [['commits', 'Commits pushed']],
      notes: [['codeNote', 'What did you build or fix?']] },
    { id: 'studio', time: '8:00–8:30 PM', s: 1200, e: 1230, title: 'Personal Development Studio', purpose: 'Builds your portfolio and client pipeline.',
      items: [['research', 'Researched potential clients'], ['outreach', 'Sent client introductions or follow-ups']],
      nums: [['leads', 'Leads researched'], ['sent', 'Messages sent']],
      notes: [] },
    { id: 'review', time: '8:30–8:40 PM', s: 1230, e: 1240, title: 'Daily review', purpose: 'Shows what needs improving.',
      items: [['review', "Reviewed today's progress"], ['tomorrow', "Prepared tomorrow's priorities"]],
      nums: [],
      notes: [['wins', "Today's achievements"], ['next', "Tomorrow's top priorities"]] }
  ];
  var BLOCKS = [];
  var ITEMS = [];
  var THRESH = 6;
  function syncItemsFromBlocks() {
    ITEMS = [];
    BLOCKS.forEach(function (b) { (b.items || []).forEach(function (i) { ITEMS.push(i[0]); }); });
    THRESH = ITEMS.length ? Math.max(1, Math.ceil(ITEMS.length * 0.75)) : 1;
  }
  function loadBlocks() {
    try {
      var saved = JSON.parse(localStorage.getItem(BLOCKS_LS) || 'null');
      if (Array.isArray(saved) && saved.length) { BLOCKS = saved; syncItemsFromBlocks(); return; }
    } catch (e) {}
    BLOCKS = JSON.parse(JSON.stringify(DEFAULT_BLOCKS));
    syncItemsFromBlocks();
  }
  loadBlocks();
  var NUMS = ['lessons', 'tasks', 'commits', 'leads', 'sent'];
  var NUM_LABEL = { lessons: 'Lessons', tasks: 'Tasks', commits: 'Commits', leads: 'Leads researched', sent: 'Messages sent' };
  var WEEKQ = [
    ['lessons', 'Which lessons did you complete?', function (t) { return t.lessons + ' lessons logged this week'; }],
    ['built', 'What did you build or improve?', function (t) { return t.commits + ' commits logged this week'; }],
    ['delivered', 'What work did you deliver?', function (t) { return t.tasks + ' tasks logged this week'; }],
    ['contacted', 'How many potential clients did you contact?', function (t) { return t.leads + ' researched, ' + t.sent + ' messaged'; }],
    ['blockers', 'What stopped you from completing tasks?', null],
    ['priority', 'What is your priority for next week?', null]
  ];
  var DAYN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  var days = {}, weeks = {};
  var dirty = new Set(), timers = {}, vers = {}, chains = {};
  var db = null, base = null, loadTimer = null;
  var LS = 'disciplineTracker.v1';

  function pad(n) { return String(n).padStart(2, '0'); }
  function keyOf(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function mondayOf(d) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  function realToday() { return keyOf(new Date()); }
  var viewKey = realToday();

  function emptyDay() { return { done: {}, nums: {}, notes: {}, status: 'active' }; }
  function norm(d) { d = d || {}; return { done: d.done || {}, nums: d.nums || {}, notes: d.notes || {}, status: d.status || 'active' }; }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function score(d) { if (!d) return 0; return ITEMS.filter(function (k) { return d.done && d.done[k]; }).length; }
  function $(id) { return document.getElementById(id); }
  function h(tag, attrs) {
    var e = document.createElement(tag);
    for (var k in (attrs || {})) {
      var v = attrs[k];
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (v === true) e.setAttribute(k, '');
      else if (v !== false && v != null) e.setAttribute(k, v);
    }
    for (var i = 2; i < arguments.length; i++) { if (arguments[i] != null) e.append(arguments[i]); }
    return e;
  }
  function setSync(t) { $('sync').textContent = t; }

  /* ---------- build static structure ---------- */
  function build() {
    var root = $('blocks'); root.textContent = '';
    BLOCKS.forEach(function (b) {
      var head = h('div', { class: 'bhead' },
        h('span', { class: 'time', text: b.time }),
        h('h3', { text: b.title }),
        h('span', { class: 'pill-now', 'data-now': b.id, hidden: true, text: 'Now' }));
      if (b.items.length) head.append(h('span', { class: 'chip', 'data-chip': b.id, text: '0/' + b.items.length }));
      var el = h('article', { class: 'card block', 'data-block': b.id }, head, h('p', { class: 'purpose', text: b.purpose }));
      if (b.tip) el.append(h('p', { class: 'tip', text: b.tip }));
      b.items.forEach(function (it) {
        el.append(h('label', { class: 'check' },
          h('input', { type: 'checkbox', id: 'c-' + it[0], 'data-item': it[0] }),
          h('span', { class: 'box' }),
          h('span', { class: 'txt', text: it[1] })));
      });
      if (b.nums.length || b.notes.length) {
        var f = h('div', { class: 'fields' });
        b.nums.forEach(function (n) {
          f.append(h('label', { class: 'num' }, h('span', { text: n[1] }),
            h('input', { type: 'number', min: '0', max: '999', inputmode: 'numeric', id: 'n-' + n[0], 'data-num': n[0] })));
        });
        b.notes.forEach(function (n) {
          f.append(h('label', { class: 'note' }, h('span', { text: n[1] }),
            h('textarea', { rows: '2', maxlength: '600', id: 't-' + n[0], 'data-note': n[0] })));
        });
        el.append(f);
      }
      root.append(el);
    });
    var wk = $('wk'); wk.textContent = '';
    WEEKQ.forEach(function (q) {
      var lab = h('label', { class: 'q' }, h('span', { text: q[1] }));
      if (q[2]) lab.append(h('span', { class: 'hint', 'data-hint': q[0] }));
      lab.append(h('textarea', { rows: '2', maxlength: '800', id: 'w-' + q[0], 'data-wk': q[0] }));
      wk.append(lab);
    });
  }

  /* ---------- paint ---------- */
  function curDay() { return days[viewKey] || emptyDay(); }
  var toastTimer = null;
  function showToast(msg) {
    var t = $('toast'); if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2600);
  }
  function timeGreeting() {
    var hr = new Date().getHours();
    if (hr >= 5 && hr < 12) return 'Good morning';
    if (hr >= 12 && hr < 17) return 'Good afternoon';
    if (hr >= 17 && hr < 21) return 'Good evening';
    return 'Good night';
  }
  function paintDay() {
    var d = curDay(), ae = document.activeElement;
    document.querySelectorAll('[data-item]').forEach(function (el) { el.checked = !!d.done[el.dataset.item]; });
    document.querySelectorAll('[data-num]').forEach(function (el) {
      if (el === ae) return;
      var v = d.nums[el.dataset.num]; el.value = v == null ? '' : v;
    });
    document.querySelectorAll('[data-note]').forEach(function (el) {
      if (el === ae) return;
      el.value = d.notes[el.dataset.note] || '';
    });
    document.querySelectorAll('#seg button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.status === d.status)); });
    var dt = new Date(viewKey + 'T00:00:00');
    $('dateLine').textContent = 'Personal workspace · ' + dt.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    var sec = getSec(), rawName = (sec && sec.name) ? sec.name.trim() : '';
    var niceName = rawName ? rawName.charAt(0).toUpperCase() + rawName.slice(1) : '';
    $('workspaceGreeting').textContent = niceName ? timeGreeting() + ', ' + niceName + '.' : timeGreeting() + '.';
    $('backBtn').hidden = viewKey === realToday();
  }
  function paintStats() {
    var d = curDay(), sc = score(d), total = ITEMS.length || 1;
    var pct = Math.round((sc / total) * 100);
    $('score').innerHTML = pct + '<small>%</small>';
    var m = $('meter'); m.firstElementChild.style.width = (sc / total * 100) + '%';
    m.classList.toggle('hit', sc >= THRESH);
    $('scoreSub').textContent = sc + '/' + ITEMS.length + ' tasks completed · ' + (sc >= THRESH
      ? 'Day achieved!'
      : (THRESH - sc) + ' more needed (' + THRESH + '/' + ITEMS.length + ')');
    BLOCKS.forEach(function (b) {
      var chip = document.querySelector('[data-chip="' + b.id + '"]'); if (!chip) return;
      var n = b.items.filter(function (i) { return d.done[i[0]]; }).length;
      chip.textContent = n + '/' + b.items.length; chip.classList.toggle('full', n === b.items.length);
    });
    var n = streak();
    $('streak').innerHTML = n + '<small> day' + (n === 1 ? '' : 's') + '</small>';
  }
  function streak() {
    var d = new Date(), n = 0, t = realToday();
    for (var i = 0; i < 800; i++) {
      var k = keyOf(d), dd = days[k];
      if (dd && dd.status !== 'active') { /* skip */ }
      else if (dd && score(dd) >= THRESH) n++;
      else if (k === t) { /* today still open */ }
      else break;
      d.setDate(d.getDate() - 1);
    }
    return n;
  }
  function viewDate() { return new Date(viewKey + 'T00:00:00'); }
  function weekKey() { return keyOf(mondayOf(viewDate())); }
  function paintWeek() {
    var mon = mondayOf(viewDate()), rt = realToday(), tot = { lessons: 0, tasks: 0, commits: 0, leads: 0, sent: 0 };
    var wrap = $('week'); wrap.textContent = '';
    for (var i = 0; i < 7; i++) {
      var dt = new Date(mon); dt.setDate(mon.getDate() + i);
      var k = keyOf(dt), dd = days[k], sc = score(dd), st = dd ? dd.status : 'active';
      NUMS.forEach(function (n) { tot[n] += (dd && dd.nums && +dd.nums[n]) || 0; });
      var cls = st !== 'active' ? 'off' : (sc >= THRESH ? 'hit' : '');
      var fill = h('span', { class: 'fill ' + cls });
      fill.style.height = (st !== 'active' ? 100 : sc / ITEMS.length * 100) + '%';
      var btn = h('button', { type: 'button', class: 'col' + (k === viewKey ? ' sel' : '') + (k === rt ? ' is-today' : ''), 'data-day': k, disabled: k > rt,
        'aria-label': DAYN[i] + ', ' + (st !== 'active' ? st : sc + ' of ' + ITEMS.length + ' done') },
        h('span', { class: 'bar' }, fill), h('span', { class: 'dl', text: DAYN[i] }),
        h('span', { class: 'dn', text: st === 'holiday' ? 'off' : st === 'paused' ? 'hold' : sc + '/' + ITEMS.length }));
      wrap.append(btn);
    }
    var ul = $('totals'); ul.textContent = '';
    NUMS.forEach(function (n) { ul.append(h('li', null, h('b', { class: 'mono', text: String(tot[n]) }), h('span', { text: NUM_LABEL[n] }))); });
    var ae = document.activeElement, w = weeks[weekKey()] || {};
    document.querySelectorAll('[data-wk]').forEach(function (el) { if (el !== ae) el.value = w[el.dataset.wk] || ''; });
    document.querySelectorAll('[data-hint]').forEach(function (el) {
      var q = WEEKQ.filter(function (x) { return x[0] === el.dataset.hint; })[0]; el.textContent = q[2](tot);
    });
    var sun = new Date().getDay() === 0;
    $('reviewCard').classList.toggle('due', sun); $('dueTag').hidden = !sun;
  }

  /* ---------- monthly report ---------- */
  var nowD = new Date();
  var viewMonth = { y: nowD.getFullYear(), m: nowD.getMonth() };
  function monthStats(y, m) {
    var daysInMonth = new Date(y, m + 1, 0).getDate(), rt = realToday();
    var tot = { lessons: 0, tasks: 0, commits: 0, leads: 0, sent: 0 };
    var achieved = 0, activeElapsed = 0, offDays = 0, bestStreak = 0, curStreak = 0, winsList = [];
    for (var day = 1; day <= daysInMonth; day++) {
      var dt = new Date(y, m, day), k = keyOf(dt), dd = days[k], sc = score(dd), st = dd ? dd.status : 'active';
      NUMS.forEach(function (n) { tot[n] += (dd && dd.nums && +dd.nums[n]) || 0; });
      if (dd && dd.notes && dd.notes.wins && dd.notes.wins.trim()) {
        winsList.push(k + ': ' + dd.notes.wins.trim());
      }
      if (k <= rt) {
        if (st !== 'active') {
          offDays++;
        } else {
          activeElapsed++;
          if (sc >= THRESH) {
            achieved++; curStreak++;
            if (curStreak > bestStreak) bestStreak = curStreak;
          } else {
            curStreak = 0;
          }
        }
      }
    }
    var rate = activeElapsed ? Math.round((achieved / activeElapsed) * 100) : 0;
    return { daysInMonth: daysInMonth, tot: tot, achieved: achieved, activeElapsed: activeElapsed, offDays: offDays, bestStreak: bestStreak, rate: rate, winsList: winsList };
  }
  function paintMonth() {
    var y = viewMonth.y, m = viewMonth.m, rt = realToday();
    var first = new Date(y, m, 1), label = first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    $('monthTitle').textContent = label;
    var curNow = new Date();
    $('nextMonthBtn').disabled = (y > curNow.getFullYear()) || (y === curNow.getFullYear() && m >= curNow.getMonth());
    var stData = monthStats(y, m);
    var kpis = $('monthKpis'); kpis.textContent = '';
    [
      ['Achieved days', stData.achieved + '/' + stData.activeElapsed, stData.rate + '% consistency'],
      ['Best month streak', stData.bestStreak + ' day' + (stData.bestStreak === 1 ? '' : 's'), 'Within ' + first.toLocaleDateString('en-GB', { month: 'short' })],
      ['Holiday / Paused', String(stData.offDays), 'Protected days off'],
      ['Days with wins', String(stData.winsList.length), 'Logged in Daily review']
    ].forEach(function (it) {
      kpis.append(h('div', { class: 'kpi' },
        h('p', { class: 'eyebrow', text: it[0] }),
        h('b', { class: 'mono', text: it[1] }),
        h('span', { text: it[2] })));
    });
    var ul = $('monthTotals'); ul.textContent = '';
    NUMS.forEach(function (n) {
      ul.append(h('li', null, h('b', { class: 'mono', text: String(stData.tot[n]) }), h('span', { text: NUM_LABEL[n] })));
    });
    var grid = $('calGrid'); grid.textContent = '';
    var offset = (first.getDay() + 6) % 7;
    for (var b = 0; b < offset; b++) grid.append(h('div', { class: 'cal-cell blank', 'aria-hidden': 'true' }));
    for (var day = 1; day <= stData.daysInMonth; day++) {
      var dt = new Date(y, m, day), k = keyOf(dt), dd = days[k], sc = score(dd), st = dd ? dd.status : 'active';
      var cls = 'cal-cell';
      if (st !== 'active') cls += ' off';
      else if (sc >= THRESH) cls += ' hit';
      if (k === viewKey) cls += ' sel';
      if (k === rt) cls += ' is-today';
      var sub = st === 'holiday' ? 'off' : st === 'paused' ? 'hold' : (k > rt ? '' : sc + '/' + ITEMS.length);
      var btn = h('button', { type: 'button', class: cls, 'data-day': k, disabled: k > rt,
        'aria-label': dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ': ' + (st !== 'active' ? st : sc + ' of ' + ITEMS.length) },
        h('span', { class: 'cal-num', text: String(day) }),
        h('span', { class: 'cal-sc', text: sub }));
      grid.append(btn);
    }
    paintMonthInsights(y, m, stData);
  }
  function paintMonthInsights(y, m, stData) {
    var box = $('monthInsights'); if (!box) return;
    box.textContent = '';
    var rt = realToday(), missCounts = {};
    BLOCKS.forEach(function (b) {
      (b.items || []).forEach(function (it) { missCounts[it[0]] = { label: it[1], count: 0 }; });
    });
    for (var day = 1; day <= stData.daysInMonth; day++) {
      var k = keyOf(new Date(y, m, day));
      if (k > rt) break;
      var dd = days[k];
      if (!dd || dd.status !== 'active') continue;
      Object.keys(missCounts).forEach(function (itemKey) {
        if (!dd.done || !dd.done[itemKey]) missCounts[itemKey].count++;
      });
    }
    var missedSorted = Object.keys(missCounts).map(function (k) { return missCounts[k]; })
      .filter(function (x) { return x.count > 0; })
      .sort(function (a, b) { return b.count - a.count; });
    var missedText = missedSorted.length
      ? missedSorted.slice(0, 2).map(function (x) { return x.label + ' (' + x.count + '×)'; }).join(', ')
      : 'No missed activities recorded this month.';
    var tipText = stData.activeElapsed === 0
      ? 'Start logging today to generate personalized consistency insights.'
      : stData.rate >= 80
        ? 'Strong ' + stData.rate + '% consistency! Keep protecting your evening review habit.'
        : missedSorted.length
          ? 'Focus on "' + missedSorted[0].label + '" first — completing it earlier raises your monthly rate.'
          : 'Aim for ' + THRESH + '/' + ITEMS.length + ' daily tasks to lock in your streak.';
    box.append(
      h('div', { class: 'insight-card' }, h('p', { class: 'eyebrow', text: 'Most missed activities' }), h('p', { text: missedText })),
      h('div', { class: 'insight-card' }, h('p', { class: 'eyebrow', text: 'Improvement suggestion' }), h('p', { text: tipText }))
    );
  }
  function monthSummaryText() {
    var y = viewMonth.y, m = viewMonth.m, first = new Date(y, m, 1);
    var label = first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    var st = monthStats(y, m), L = [];
    L.push('Discipline Tracker — Monthly Report (' + label + ')');
    L.push('Achieved days: ' + st.achieved + '/' + st.activeElapsed + ' (' + st.rate + '%)');
    L.push('Best streak in month: ' + st.bestStreak + ' days | Holiday/Paused: ' + st.offDays + ' days');
    L.push('Totals: ' + NUMS.map(function (n) { return NUM_LABEL[n] + ': ' + st.tot[n]; }).join(', '));
    if (st.winsList.length) {
      L.push('Highlights / Achievements:');
      st.winsList.slice(0, 10).forEach(function (w) { L.push('- ' + w); });
      if (st.winsList.length > 10) L.push('...and ' + (st.winsList.length - 10) + ' more days logged.');
    }
    return L.join('\n');
  }
  function fullMonthlyReportText() {
    var y = viewMonth.y, m = viewMonth.m, first = new Date(y, m, 1), rt = realToday();
    var label = first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    var st = monthStats(y, m), L = [];
    L.push('DISCIPLINE TRACKER — MONTHLY REPORT (' + label + ')');
    L.push('====================================================');
    L.push('Achieved days : ' + st.achieved + '/' + st.activeElapsed + ' (' + st.rate + '%)');
    L.push('Best streak   : ' + st.bestStreak + ' day' + (st.bestStreak === 1 ? '' : 's'));
    L.push('Holiday/Paused: ' + st.offDays + ' day' + (st.offDays === 1 ? '' : 's'));
    L.push('Totals        : ' + NUMS.map(function (n) { return NUM_LABEL[n] + ': ' + st.tot[n]; }).join(', '));
    L.push('');
    L.push('DAY-BY-DAY SUMMARY');
    L.push('------------------');
    for (var day = 1; day <= st.daysInMonth; day++) {
      var dt = new Date(y, m, day), k = keyOf(dt);
      if (k > rt) break;
      var dd = days[k], sc = score(dd), stDay = dd ? dd.status : 'active';
      var dayName = dt.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' });
      var line = dayName + ' (' + k + ') — ';
      if (stDay !== 'active') line += stDay.toUpperCase();
      else line += sc + '/' + ITEMS.length + (sc >= THRESH ? ' [Achieved]' : '');
      var numsOut = dd ? NUMS.filter(function (n) { return dd.nums && dd.nums[n] != null; }).map(function (n) { return NUM_LABEL[n] + ': ' + dd.nums[n]; }) : [];
      if (numsOut.length) line += ' | ' + numsOut.join(', ');
      L.push(line);
      if (dd && dd.notes && dd.notes.wins && dd.notes.wins.trim()) L.push('   Achievements: ' + dd.notes.wins.trim());
      if (dd && dd.notes && dd.notes.next && dd.notes.next.trim()) L.push('   Next priorities: ' + dd.notes.next.trim());
    }
    return L.join('\n');
  }
  function downloadMonthlyReport(btn) {
    var y = viewMonth.y, m = viewMonth.m;
    var fname = 'discipline-monthly-report-' + y + '-' + pad(m + 1) + '.txt';
    var blob = new Blob([fullMonthlyReportText()], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fname;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    if (btn) {
      var prev = btn.textContent;
      btn.textContent = 'Downloaded';
      setTimeout(function () { btn.textContent = prev; }, 1800);
    }
  }
  function copyMonthSummary() {
    var text = monthSummaryText(), box = $('copyMonthBox'), btn = $('copyMonthBtn');
    function fallback() { box.value = text; box.hidden = false; box.focus(); box.select(); }
    try {
      navigator.clipboard.writeText(text).then(function () {
        box.hidden = true; btn.textContent = 'Copied';
        setTimeout(function () { btn.textContent = 'Copy monthly report'; }, 1800);
      }, fallback);
    } catch (e) { fallback(); }
  }
  function paintNow() {
    var now = new Date(), m = now.getHours() * 60 + now.getMinutes(), live = viewKey === realToday();
    BLOCKS.forEach(function (b) {
      var on = live && m >= b.s && m < b.e;
      document.querySelector('[data-block="' + b.id + '"]').classList.toggle('now', on);
      document.querySelector('[data-now="' + b.id + '"]').hidden = !on;
    });
    var card = $('nowCard'); card.hidden = !live;
    if (!live) return;
    var d = curDay(), list = $('nowTodo'), behind = $('nowBehind'); list.textContent = '';
    if (d.status !== 'active') {
      $('nowLabel').textContent = d.status === 'holiday' ? 'Holiday' : 'Paused';
      $('nowTitle').textContent = d.status === 'holiday' ? 'Planned day off' : 'Day paused';
      $('nowSub').textContent = 'Your streak is protected. Rest and recharge.';
      behind.hidden = true;
      return;
    }
    function dur(x) { return x >= 60 ? Math.floor(x / 60) + ' h ' + (x % 60) + ' min' : x + ' min'; }
    var cur = BLOCKS.filter(function (b) { return m >= b.s && m < b.e; })[0];
    var nxt = BLOCKS.filter(function (b) { return b.s > m; })[0];
    var open = BLOCKS.filter(function (b) {
      return b.e <= m && b.items.some(function (i) { return !d.done[i[0]]; });
    }).map(function (b) { return b.title; });
    var b = cur || nxt;
    if (!b) {
      $('nowLabel').textContent = 'Day complete';
      $('nowTitle').textContent = 'All blocks are finished';
      $('nowSub').textContent = open.length ? 'Log what you finished, then rest.' : 'Everything is ticked. Rest.';
    } else {
      $('nowLabel').textContent = cur ? 'Right now' : 'Up next';
      $('nowTitle').textContent = b.title;
      $('nowSub').textContent = cur ? dur(b.e - m) + ' left, ends ' + b.time.split('–')[1]
        : 'Starts ' + b.time.split('–')[0] + ' PM, in ' + dur(b.s - m);
      var todo = b.items.filter(function (i) { return !d.done[i[0]]; });
      todo.forEach(function (i) { list.append(h('li', { text: i[1] })); });
      if (!b.items.length) list.append(h('li', { text: 'Rest and recharge.' }));
      else if (!todo.length) list.append(h('li', { text: 'Everything in this block is done.' }));
    }
    behind.hidden = !open.length;
    if (open.length) behind.textContent = 'Still open from earlier: ' + open.join(', ') + '.';
  }
  function summaryText() {
    var d = curDay(), L = [];
    L.push('Discipline Tracker, ' + $('dateLine').textContent);
    L.push('Done: ' + score(d) + '/' + ITEMS.length + (d.status !== 'active' ? ' (' + d.status + ')' : ''));
    BLOCKS.forEach(function (b) { b.items.forEach(function (i) { L.push((d.done[i[0]] ? '[x] ' : '[ ] ') + i[1]); }); });
    var out = NUMS.filter(function (n) { return d.nums[n] != null; }).map(function (n) { return NUM_LABEL[n] + ': ' + d.nums[n]; });
    if (out.length) L.push(out.join(', '));
    if (d.notes.wins) L.push('Achievements: ' + d.notes.wins);
    if (d.notes.next) L.push('Tomorrow: ' + d.notes.next);
    L.push('Streak: ' + streak() + ' days');
    return L.join('\n');
  }
  function copySummary() {
    var text = summaryText(), box = $('copyBox'), btn = $('copyBtn');
    function fallback() { box.value = text; box.hidden = false; box.focus(); box.select(); }
    try {
      navigator.clipboard.writeText(text).then(function () {
        box.hidden = true; btn.textContent = 'Copied';
        setTimeout(function () { btn.textContent = "Copy today's summary"; }, 1800);
      }, fallback);
    } catch (e) { fallback(); }
  }
  function paint() { paintDay(); paintStats(); paintWeek(); paintNow(); paintMonth(); }

  /* ---------- saving ---------- */
  function lsSave() { try { localStorage.setItem(LS, JSON.stringify({ days: days, weeks: weeks })); } catch (e) {} }
  function lsLoad() { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } }
  function queue(kind, key) {
    var id = kind + '/' + key; dirty.add(id); vers[id] = (vers[id] || 0) + 1;
    clearTimeout(timers[id]); timers[id] = setTimeout(function () { flush(kind, key); }, 500);
  }
  function flush(kind, key) {
    var id = kind + '/' + key, v = vers[id], data = clone((kind === 'days' ? days : weeks)[key] || {});
    if (!base) { lsSave(); dirty.delete(id); return; }
    chains[id] = (chains[id] || Promise.resolve()).then(function () {
      return base.collection(kind).doc(key).set(data);
    }).then(function () {
      if (vers[id] === v) dirty.delete(id);
    }).catch(function () { setSync('Could not save the last change. It is still on this screen; try again in a moment.'); });
  }
  function mut(fn) {
    var d = days[viewKey] || (days[viewKey] = emptyDay()); fn(d); paintStats(); paintWeek(); paintNow(); paintMonth(); queue('days', viewKey);
  }

  /* ---------- theme ---------- */
  var THEME_LS = 'disciplineTracker.theme.v1';
  var THEME_MODES = ['auto', 'light', 'dark'];
  function applyTheme(mode) {
    if (mode === 'light' || mode === 'dark') document.documentElement.setAttribute('data-theme', mode);
    else document.documentElement.removeAttribute('data-theme');
    $('themeBtn').textContent = 'Theme: ' + mode.charAt(0).toUpperCase() + mode.slice(1);
    try { localStorage.setItem(THEME_LS, mode); } catch (e) {}
  }
  function initTheme() {
    var saved = 'auto';
    try { saved = localStorage.getItem(THEME_LS) || 'auto'; } catch (e) {}
    if (THEME_MODES.indexOf(saved) === -1) saved = 'auto';
    applyTheme(saved);
  }

  /* ---------- secret key lock ---------- */
  var SEC_LS = 'disciplineTracker.secret.v1';
  var SEC_SESS = 'disciplineTracker.unlocked.v1';
  function getSec() {
    try { return JSON.parse(localStorage.getItem(SEC_LS) || 'null'); } catch (e) { return null; }
  }
  function setSec(obj) {
    try {
      if (obj) localStorage.setItem(SEC_LS, JSON.stringify(obj));
      else localStorage.removeItem(SEC_LS);
    } catch (e) {}
  }
  function fallbackHash(str) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return 'fb:' + (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
  }
  async function hashKey(str) {
    try {
      if (window.crypto && window.crypto.subtle && window.TextEncoder) {
        var buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode('dt-v1:' + str));
        return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
      }
    } catch (e) {}
    return fallbackHash('dt-v1:' + str);
  }
  function updateLockUi() {
    var sec = getSec(), hasKey = !!(sec && sec.hash);
    $('secBtn').textContent = hasKey ? 'Secret key: On' : 'Set secret key';
    $('lockNowBtn').hidden = !hasKey;
  }
  var lockMode = 'setup';
  function renderLockMode(mode) {
    var sec = getSec(), hasKey = !!(sec && sec.hash);
    lockMode = mode || (hasKey ? 'login' : 'setup');
    $('tabSignIn').setAttribute('aria-pressed', String(lockMode === 'login'));
    $('tabSignUp').setAttribute('aria-pressed', String(lockMode === 'setup'));
    $('lockErr').hidden = true;
    $('unlockInput').value = '';
    $('confirmKeyInput').value = '';
    if (lockMode === 'login') {
      $('lockEyebrow').textContent = hasKey ? 'Personal workspace' : 'Login';
      var displayName = (hasKey && sec.name) ? sec.name.charAt(0).toUpperCase() + sec.name.slice(1) : '';
      $('lockTitle').textContent = displayName ? 'Welcome back, ' + displayName : 'Login';
      $('lockSub').textContent = hasKey
        ? 'Enter your secret key to open your Discipline Tracker.'
        : 'No account is saved in this browser yet. Switch to Create account to set one up.';
      $('unlockLabel').textContent = 'Secret key';
      $('unlockInput').placeholder = 'Enter your secret key';
      $('lockSubmitBtn').textContent = 'Login';
      $('setupNameRow').hidden = true;
      $('setupConfirmRow').hidden = true;
      setTimeout(function () { $('unlockInput').focus(); }, 30);
    } else {
      $('lockEyebrow').textContent = hasKey ? 'New secret key' : 'First-time setup';
      $('lockTitle').textContent = 'Create account';
      $('lockSub').textContent = hasKey
        ? 'An account already exists in this browser. Switch to Login to open it.'
        : 'Set your name and secret key to protect your local workspace.';
      $('unlockLabel').textContent = 'Create secret key';
      $('unlockInput').placeholder = 'At least 4 characters';
      $('lockSubmitBtn').textContent = 'Create account & open';
      $('setupNameRow').hidden = false;
      $('setupConfirmRow').hidden = false;
      setTimeout(function () { $('setupNameInput').focus(); }, 30);
    }
  }
  function showLockScreen() {
    var sec = getSec(), hasKey = !!(sec && sec.hash);
    $('appWrap').hidden = true;
    $('lockScreen').hidden = false;
    renderLockMode(hasKey ? 'login' : 'setup');
  }
  function unlockApp(msg) {
    try { sessionStorage.setItem(SEC_SESS, '1'); } catch (e) {}
    $('lockScreen').hidden = true;
    $('appWrap').hidden = false;
    updateLockUi();
    paintDay();
    if (msg) showToast(msg);
  }
  function checkInitialLock() {
    updateLockUi();
    var unlocked = false;
    try { unlocked = sessionStorage.getItem(SEC_SESS) === '1'; } catch (e) {}
    if (!unlocked) showLockScreen();
  }
  function openSecModal() {
    var sec = getSec(), hasKey = !!(sec && sec.hash);
    $('secStatusText').textContent = hasKey
      ? 'Secret key protection is active. Anyone opening this page in a new session must enter the key.'
      : 'No secret key is set yet. Add one to lock your Discipline Tracker.';
    $('curKeyRow').hidden = !hasKey;
    $('removeKeyBtn').hidden = !hasKey;
    $('curKeyInput').value = '';
    $('newKeyInput').value = '';
    $('secErr').hidden = true;
    $('backupMsg').hidden = true;
    $('secModal').hidden = false;
    setTimeout(function () { (hasKey ? $('curKeyInput') : $('newKeyInput')).focus(); }, 30);
  }

  /* ---------- smart reminders ---------- */
  var REM_LS = 'disciplineTracker.reminders.v1';
  var remDismissedDate = '';
  function getRem() {
    try {
      var r = JSON.parse(localStorage.getItem(REM_LS) || 'null');
      if (r && typeof r === 'object') return { enabled: !!r.enabled, time: r.time || '20:00', lastNotified: r.lastNotified || '' };
    } catch (e) {}
    return { enabled: true, time: '20:00', lastNotified: '' };
  }
  function setRem(r) {
    try { localStorage.setItem(REM_LS, JSON.stringify(r)); } catch (e) {}
  }
  function openRemModal() {
    var r = getRem();
    $('remEnabled').checked = r.enabled;
    $('remTime').value = r.time || '20:00';
    var perm = ('Notification' in window) ? Notification.permission : 'unsupported';
    $('remPermText').textContent = perm === 'granted'
      ? 'Browser notifications are allowed.'
      : perm === 'denied'
        ? 'Browser notifications are blocked in browser settings; in-app reminders will still appear.'
        : perm === 'unsupported'
          ? 'Browser notifications are not supported here; in-app reminders will still appear.'
          : 'Click "Allow browser notifications" for desktop alerts, or use in-app reminders.';
    $('remPermBtn').hidden = (perm === 'granted' || perm === 'unsupported');
    $('remModal').hidden = false;
  }
  function checkReminder() {
    var r = getRem(), rt = realToday();
    if (!r.enabled || remDismissedDate === rt) { $('remBanner').hidden = true; return; }
    var parts = (r.time || '20:00').split(':'), rh = parseInt(parts[0], 10) || 20, rm = parseInt(parts[1], 10) || 0;
    var now = new Date(), curM = now.getHours() * 60 + now.getMinutes(), targetM = rh * 60 + rm;
    var dd = days[rt], sc = score(dd), st = dd ? dd.status : 'active';
    if (st !== 'active' || sc >= ITEMS.length || curM < targetM) { $('remBanner').hidden = true; return; }
    $('remBannerText').textContent = 'It is past ' + r.time + ' — ' + (ITEMS.length - sc) + ' task' + (ITEMS.length - sc === 1 ? '' : 's') + ' left today. Complete your daily review!';
    $('remBanner').hidden = false;
    if (r.lastNotified !== rt && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification('Discipline Tracker', { body: $('remBannerText').textContent });
        r.lastNotified = rt;
        setRem(r);
      } catch (e) {}
    }
  }

  /* ---------- task & schedule editor ---------- */
  var draftBlocks = [];
  function renderTasksEditor() {
    var body = $('tasksEditorBody'); body.textContent = '';
    draftBlocks.forEach(function (b, bi) {
      var wrap = h('div', { class: 'task-block-edit' });
      var top = h('div', { class: 'task-block-top' });
      var titleIn = h('input', { type: 'text', value: b.title || '', placeholder: 'Block title', 'aria-label': 'Block title' });
      titleIn.addEventListener('input', function () { b.title = titleIn.value; });
      var timeIn = h('input', { type: 'text', value: b.time || '', placeholder: 'e.g. 9:00–10:00 AM', 'aria-label': 'Time range' });
      timeIn.addEventListener('input', function () { b.time = timeIn.value; });
      var delBlockBtn = h('button', { type: 'button', class: 'back btn-danger', text: 'Delete' });
      delBlockBtn.addEventListener('click', function () { draftBlocks.splice(bi, 1); renderTasksEditor(); });
      top.append(titleIn, timeIn, delBlockBtn);
      var purpIn = h('input', { type: 'text', value: b.purpose || '', placeholder: 'Short purpose / description', 'aria-label': 'Block purpose' });
      purpIn.addEventListener('input', function () { b.purpose = purpIn.value; });
      var itemsWrap = h('div', { class: 'task-items-edit' });
      (b.items || []).forEach(function (it, ii) {
        var row = h('div', { class: 'task-item-row' });
        var itemIn = h('input', { type: 'text', value: it[1] || '', placeholder: 'Task description', 'aria-label': 'Task description' });
        itemIn.addEventListener('input', function () { it[1] = itemIn.value; });
        var rmBtn = h('button', { type: 'button', class: 'back btn-danger', text: '×', title: 'Remove task' });
        rmBtn.addEventListener('click', function () { b.items.splice(ii, 1); renderTasksEditor(); });
        row.append(itemIn, rmBtn);
        itemsWrap.append(row);
      });
      var addItemBtn = h('button', { type: 'button', class: 'back', text: '+ Add task', style: 'justify-self:start' });
      addItemBtn.addEventListener('click', function () {
        if (!b.items) b.items = [];
        b.items.push(['t_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5), 'New task']);
        renderTasksEditor();
      });
      wrap.append(top, purpIn, itemsWrap, addItemBtn);
      body.append(wrap);
    });
  }
  function openTasksModal() {
    draftBlocks = clone(BLOCKS);
    renderTasksEditor();
    $('tasksModal').hidden = false;
  }

  /* ---------- events ---------- */
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.dataset && t.dataset.item) mut(function (d) { d.done[t.dataset.item] = t.checked; });
  });
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t.dataset) return;
    if (t.dataset.num) mut(function (d) {
      var n = parseInt(t.value, 10);
      if (isNaN(n) || n < 0) delete d.nums[t.dataset.num]; else d.nums[t.dataset.num] = Math.min(n, 999);
    });
    else if (t.dataset.note) mut(function (d) { d.notes[t.dataset.note] = t.value; });
    else if (t.dataset.wk) {
      var wkk = weekKey(); var w = weeks[wkk] || (weeks[wkk] = {}); w[t.dataset.wk] = t.value; queue('weeks', wkk);
    }
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.status) { mut(function (d) { d.status = b.dataset.status; }); paintDay(); }
    else if (b.dataset.day) {
      viewKey = b.dataset.day;
      var vd = viewDate();
      viewMonth = { y: vd.getFullYear(), m: vd.getMonth() };
      paint();
    }
    else if (b.id === 'backBtn') {
      viewKey = realToday();
      var td = new Date();
      viewMonth = { y: td.getFullYear(), m: td.getMonth() };
      paint();
    }
    else if (b.id === 'downloadReportBtn' || b.id === 'downloadMonthBtn') downloadMonthlyReport(b);
    else if (b.id === 'copyMonthBtn') copyMonthSummary();
    else if (b.id === 'prevMonthBtn') {
      viewMonth.m--;
      if (viewMonth.m < 0) { viewMonth.m = 11; viewMonth.y--; }
      paintMonth();
    }
    else if (b.id === 'nextMonthBtn') {
      viewMonth.m++;
      if (viewMonth.m > 11) { viewMonth.m = 0; viewMonth.y++; }
      paintMonth();
    }
    else if (b.id === 'themeBtn') {
      var curT = 'auto';
      try { curT = localStorage.getItem(THEME_LS) || 'auto'; } catch (err) {}
      var nextT = THEME_MODES[(THEME_MODES.indexOf(curT) + 1) % THEME_MODES.length];
      applyTheme(nextT);
    }
    else if (b.id === 'tasksBtn') openTasksModal();
    else if (b.id === 'closeTasksModal') $('tasksModal').hidden = true;
    else if (b.id === 'addBlockBtn') {
      draftBlocks.push({
        id: 'b_' + Date.now().toString(36),
        time: '9:00–10:00 PM', s: 1260, e: 1320,
        title: 'New block', purpose: 'Focus block.',
        items: [['t_' + Date.now().toString(36), 'Completed task']], nums: [], notes: []
      });
      renderTasksEditor();
    }
    else if (b.id === 'resetBlocksBtn') {
      draftBlocks = clone(DEFAULT_BLOCKS);
      renderTasksEditor();
    }
    else if (b.id === 'saveTasksBtn') {
      BLOCKS = draftBlocks.filter(function (bl) { return (bl.title || '').trim() || (bl.items && bl.items.length); });
      if (!BLOCKS.length) BLOCKS = clone(DEFAULT_BLOCKS);
      BLOCKS.forEach(function (bl) {
        bl.title = (bl.title || 'Untitled block').trim();
        bl.time = (bl.time || '').trim();
        bl.purpose = (bl.purpose || '').trim();
        bl.items = (bl.items || []).filter(function (it) { return (it[1] || '').trim(); }).map(function (it) { return [it[0], it[1].trim()]; });
        bl.nums = bl.nums || [];
        bl.notes = bl.notes || [];
      });
      try { localStorage.setItem(BLOCKS_LS, JSON.stringify(BLOCKS)); } catch (err) {}
      syncItemsFromBlocks();
      build();
      paint();
      $('tasksModal').hidden = true;
    }
    else if (b.id === 'remBtn') openRemModal();
    else if (b.id === 'closeRemModal') $('remModal').hidden = true;
    else if (b.id === 'dismissRemBanner') { remDismissedDate = realToday(); $('remBanner').hidden = true; }
    else if (b.id === 'remPermBtn') {
      if ('Notification' in window) {
        Notification.requestPermission().then(function () { openRemModal(); });
      }
    }
    else if (b.id === 'secBtn') openSecModal();
    else if (b.id === 'closeSecModal') $('secModal').hidden = true;
    else if (b.id === 'lockNowBtn') {
      try { sessionStorage.removeItem(SEC_SESS); } catch (err) {}
      showLockScreen();
    }
    else if (b.dataset.eye) {
      var einp = $(b.dataset.eye), eshow = einp.type === 'password';
      einp.type = eshow ? 'text' : 'password';
      b.setAttribute('aria-label', eshow ? 'Hide secret key' : 'Show secret key');
      b.innerHTML = eshow
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
    }
    else if (b.id === 'removeKeyBtn') {
      (async function () {
        var sec = getSec(), err = $('secErr'); err.hidden = true;
        if (sec && sec.hash) {
          var curH = await hashKey($('curKeyInput').value);
          if (curH !== sec.hash) { err.textContent = 'Enter your current secret key to remove it.'; err.hidden = false; return; }
        }
        setSec(null);
        try { sessionStorage.removeItem(SEC_SESS); } catch (err2) {}
        updateLockUi();
        $('secModal').hidden = true;
      })();
    }
    else if (b.id === 'tabSignIn') renderLockMode('login');
    else if (b.id === 'tabSignUp') renderLockMode('setup');
    else if (b.id === 'exportBtn') {
      var blob = new Blob([JSON.stringify({ days: days, weeks: weeks, exportedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'discipline-tracker-backup-' + realToday() + '.json';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      $('backupMsg').textContent = 'Backup downloaded.';
      $('backupMsg').hidden = false;
    }
    else if (b.id === 'importBtn') $('importFile').click();
  });
  $('lockForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var sec = getSec(), err = $('lockErr'), box = $('lockForm');
    err.hidden = true;
    box.classList.remove('shake');
    function failLock(msg, focusEl) {
      err.textContent = msg;
      err.hidden = false;
      void box.offsetWidth;
      box.classList.add('shake');
      if (focusEl) focusEl.focus();
    }
    if (lockMode === 'setup') {
      if (sec && sec.hash) {
        failLock('An account already exists in this browser. Switch to Login to unlock.');
        return;
      }
      var k1 = $('unlockInput').value, k2 = $('confirmKeyInput').value;
      if (!k1 || k1.length < 4) {
        failLock('Secret key must be at least 4 characters.', $('unlockInput'));
        return;
      }
      if (k1 !== k2) {
        failLock('Secret keys do not match.', $('confirmKeyInput'));
        return;
      }
      var nh = await hashKey(k1);
      setSec({ hash: nh, name: $('setupNameInput').value.trim() });
      unlockApp('Account created! Welcome to your workspace.');
      return;
    }
    if (!sec || !sec.hash) {
      failLock('No account found in this browser yet. Switch to Create account first.');
      return;
    }
    var hVal = await hashKey($('unlockInput').value);
    if (hVal === sec.hash) unlockApp('Signed in successfully.');
    else {
      failLock('Incorrect secret key. Please try again.', $('unlockInput'));
      $('unlockInput').select();
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (!$('secModal').hidden) $('secModal').hidden = true;
      if (!$('tasksModal').hidden) $('tasksModal').hidden = true;
      if (!$('remModal').hidden) $('remModal').hidden = true;
    }
  });
  $('tasksModal').addEventListener('click', function (e) {
    if (e.target === $('tasksModal')) $('tasksModal').hidden = true;
  });
  $('remModal').addEventListener('click', function (e) {
    if (e.target === $('remModal')) $('remModal').hidden = true;
  });
  $('remForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var r = getRem();
    r.enabled = $('remEnabled').checked;
    r.time = $('remTime').value || '20:00';
    setRem(r);
    $('remModal').hidden = true;
    checkReminder();
    showToast('Reminder settings saved.');
  });
  $('secForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var sec = getSec(), hasKey = !!(sec && sec.hash), err = $('secErr');
    err.hidden = true;
    if (hasKey) {
      var curH = await hashKey($('curKeyInput').value);
      if (curH !== sec.hash) { err.textContent = 'Current secret key is incorrect.'; err.hidden = false; return; }
    }
    var nk = $('newKeyInput').value;
    if (!nk || nk.length < 4) { err.textContent = 'Secret key must be at least 4 characters.'; err.hidden = false; return; }
    var nh = await hashKey(nk);
    setSec({ hash: nh, name: (sec && sec.name) || '' });
    try { sessionStorage.setItem(SEC_SESS, '1'); } catch (err2) {}
    updateLockUi();
    $('secModal').hidden = true;
    showToast('Secret key updated.');
  });
  $('importFile').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0]; if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var parsed = JSON.parse(r.result);
        if (!parsed || typeof parsed !== 'object' || !parsed.days) throw new Error('Invalid format');
        Object.keys(parsed.days).forEach(function (k) { days[k] = norm(parsed.days[k]); queue('days', k); });
        if (parsed.weeks) Object.keys(parsed.weeks).forEach(function (k) { weeks[k] = parsed.weeks[k]; queue('weeks', k); });
        lsSave(); paint();
        $('backupMsg').textContent = 'Backup imported successfully.';
        $('backupMsg').hidden = false;
      } catch (err) {
        $('backupMsg').textContent = 'Could not import: invalid JSON backup file.';
        $('backupMsg').hidden = false;
      }
      e.target.value = '';
    };
    r.readAsText(f);
  });
  $('secModal').addEventListener('click', function (e) {
    if (e.target === $('secModal')) $('secModal').hidden = true;
  });
  setInterval(function () {
    if (!document.querySelector('.col.is-today') || document.querySelector('.col.is-today').dataset.day !== realToday()) {
      var wasToday = viewKey === lastToday; lastToday = realToday(); if (wasToday) viewKey = lastToday; paint();
    } else paintNow();
  }, 60000);
  var lastToday = realToday();

  /* ---------- storage connection ---------- */
  function merged(kind, snap) {
    var m = {}, cur = kind === 'days' ? days : weeks;
    snap.docs.forEach(function (d) { m[d.id] = dirty.has(kind + '/' + d.id) ? cur[d.id] : (kind === 'days' ? norm(clone(d.data())) : clone(d.data())); });
    dirty.forEach(function (id) { if (id.indexOf(kind + '/') === 0) { var k = id.slice(kind.length + 1); if (cur[k]) m[k] = cur[k]; } });
    return m;
  }
  function ready(snap) {
    if (!snap.metadata.fromCache) { clearTimeout(loadTimer); setSync('Saved to your account. Only you can see this.'); }
  }
  function fail(e) { clearTimeout(loadTimer); setSync('Could not load saved data (' + (e && e.code ? e.code : 'error') + '). Showing an empty day.'); }
  function useLocal(why) {
    var s = lsLoad(); days = {}; Object.keys(s.days || {}).forEach(function (k) { days[k] = norm(s.days[k]); }); weeks = s.weeks || {};
    setSync(why + ' Changes are saved in this browser only.'); paint();
  }
  async function connect() {
    loadTimer = setTimeout(function () { setSync('Saved data is taking a while to load. You can keep logging; changes sync when it answers.'); }, 10000);
    var ns = null, uid = null;
    try {
      if (window.claude && window.claude.use) {
        ns = await window.claude.use('db');
        var user = await window.claude.use('user');
        uid = user ? await user.id() : null;
      }
    } catch (e) { ns = null; }
    if (!ns || !uid) { clearTimeout(loadTimer); useLocal('Local workspace active.'); return; }
    db = ns; base = db.doc('data/users/' + uid + '/tracker');
    base.collection('days').onSnapshot(function (snap) { days = merged('days', snap); ready(snap); paint(); }, fail);
    base.collection('weeks').onSnapshot(function (snap) { weeks = merged('weeks', snap); paintWeek(); }, fail);
  }

  try {
    initTheme(); checkInitialLock(); build(); paint(); connect(); checkReminder();
    setInterval(checkReminder, 60000);
  } catch (err) {
    console.error(err);
    setSync('Startup error: ' + (err && err.message ? err.message : err));
  }
})();
