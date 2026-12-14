/* ============================================================
   Shared views: schedule, announcements, notifications, profile
   and entity profile modals used across roles.
   ============================================================ */
(function () {
  'use strict';

  window.Views = window.Views || {};
  const UI_ = window.UI;
  const esc = UI_.escape;
  const ECP = (window.ECP = window.ECP || {});

  /* ======================= domain helpers ======================= */
  ECP.currentMonth = () => DB.monthKey(new Date());

  ECP.studentFee = (student) => {
    if (!student) return 0;
    const course = DB.studentCourse(student.id);
    return course ? course.monthlyFee || course.fee : 0;
  };

  ECP.paidForMonth = (studentId, month) =>
    DB.raw('payments')
      .filter((p) => p.studentId === studentId && p.month === month)
      .reduce((s, p) => s + Number(p.amount || 0), 0);

  ECP.monthStatus = (studentId, month) => {
    const fee = ECP.studentFee(DB.student(studentId));
    const paid = ECP.paidForMonth(studentId, month);
    let status = 'unpaid';
    if (fee > 0 && paid >= fee) status = 'paid';
    else if (paid > 0) status = 'partial';
    return { status, paid, fee, due: Math.max(0, fee - paid) };
  };

  ECP.attendanceStats = (studentId) => {
    const recs = DB.raw('attendance').filter((a) => a.studentId === studentId);
    const total = recs.length;
    const present = recs.filter((r) => r.status === 'present').length;
    const late = recs.filter((r) => r.status === 'late').length;
    const excused = recs.filter((r) => r.status === 'excused').length;
    const absent = recs.filter((r) => r.status === 'absent').length;
    const pct = total ? Math.round(((present + late) / total) * 100) : 0;
    return { total, present, late, excused, absent, pct };
  };

  ECP.groupStats = (groupId) => {
    const members = DB.raw('students').filter((s) => s.groupId === groupId);
    const active = members.filter((s) => s.status === 'active');
    const recs = DB.raw('attendance').filter((a) => a.groupId === groupId);
    const present = recs.filter((r) => r.status === 'present' || r.status === 'late').length;
    return {
      members,
      active,
      pct: recs.length ? Math.round((present / recs.length) * 100) : 0,
      lessons: recs.length,
    };
  };

  ECP.studentAvgGrade = (studentId) => {
    const gs = DB.raw('grades').filter((g) => g.studentId === studentId);
    if (!gs.length) return null;
    return Math.round(gs.reduce((s, g) => s + g.score, 0) / gs.length);
  };

  /* ======================= coins & coin shop ======================= */
  ECP.COIN_RULES = { present: 10, late: 4, excused: 2 };

  ECP.coinBalance = (studentId) =>
    DB.raw('coinTx')
      .filter((c) => c.studentId === studentId)
      .reduce((sum, c) => sum + (c.type === 'spend' ? -Number(c.amount || 0) : Number(c.amount || 0)), 0);

  ECP.coinTotals = (studentId) => {
    const rows = DB.raw('coinTx').filter((c) => c.studentId === studentId);
    return {
      earned: rows.filter((c) => c.type !== 'spend').reduce((s, c) => s + Number(c.amount || 0), 0),
      spent: rows.filter((c) => c.type === 'spend').reduce((s, c) => s + Number(c.amount || 0), 0),
    };
  };

  ECP.coinHistory = (studentId, limit) =>
    DB.raw('coinTx')
      .filter((c) => c.studentId === studentId)
      .slice()
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, limit || 20);

  ECP.awardCoins = (studentId, amount, reason, refId, senderId) => {
    if (!studentId || !amount) return null;
    if (refId && DB.one('coinTx', (c) => c.refId === refId)) return null;
    return DB.insert('coinTx', {
      studentId,
      type: 'earn',
      amount: Number(amount),
      reason: reason || 'Bonus',
      createdAt: new Date().toISOString(),
      refId: refId || '',
      senderId: senderId || '',
    });
  };

  /* Davomat belgilanganda o'quvchiga coin yozib qo'yamiz (takrorlanmaydi) */
  ECP.awardAttendanceCoins = (rec) => {
    if (!rec) return null;
    const rule = ECP.COIN_RULES[rec.status];
    if (!rule) return null;
    const label = rec.status === 'present' ? 'Keldi' : rec.status === 'late' ? 'Kechikdi' : 'Sababli sabab';
    return ECP.awardCoins(rec.studentId, rule, `Davomat: ${label} (${UI_.date(rec.date)})`, `${rec.id}:${rec.status}`);
  };

  ECP.GRADE_RULES = [
    { min: 86, coins: 20 },
    { min: 70, coins: 10 },
  ];

  ECP.coinsForGrade = (score) => {
    const rule = ECP.GRADE_RULES.find((r) => Number(score) >= r.min);
    return rule ? rule.coins : 0;
  };

  /* Baho uchun coin (har bir baho uchun bir marta yoziladi) */
  ECP.awardGradeCoins = (grade) => {
    if (!grade || !grade.id) return null;
    const amount = ECP.coinsForGrade(grade.score);
    if (!amount) return null;
    const refId = 'gr:' + grade.id;
    if (DB.one('coinTx', (c) => c.refId === refId)) return null;
    return ECP.awardCoins(grade.studentId, amount, `Baho ${grade.score}/100 uchun bonus`, refId);
  };

  ECP.shopItems = () =>
    DB.raw('shopItems')
      .filter((i) => i.active !== false)
      .slice()
      .sort((a, b) => a.price - b.price);

  ECP.purchaseItem = (studentId, itemId) => {
    const item = DB.find('shopItems', itemId);
    const student = DB.student(studentId);
    if (!item || !student) return { ok: false, error: 'Mahsulot topilmadi.' };
    if (item.active === false) return { ok: false, error: 'Bu mahsulot hozir sotuvda emas.' };
    if (Number(item.stock) <= 0) return { ok: false, error: `«${item.name}» tugagan.` };
    const balance = ECP.coinBalance(studentId);
    if (balance < item.price) return { ok: false, error: `Coin yetarli emas. Kerak: ${item.price - balance} coin.` };

    const order = DB.insert('orders', {
      studentId,
      itemId,
      itemName: item.name,
      price: Number(item.price),
      status: 'new',
      createdAt: new Date().toISOString(),
    });
    DB.insert('coinTx', {
      studentId,
      type: 'spend',
      amount: Number(item.price),
      reason: item.name,
      createdAt: new Date().toISOString(),
      refId: order.id,
    });
    DB.update('shopItems', item.id, { stock: Math.max(0, Number(item.stock) - 1) });
    DB.log('Coin do\u2018konda xarid', `${student.firstName} ${student.lastName} — ${item.name} (${item.price} coin)`);
    DB.notifyRole('admin', 'student', 'Yangi coin buyurtmasi', `${student.firstName} ${student.lastName} — ${item.name}`, '#/shop');
    return { ok: true, order };
  };

  ECP.studentDebt = (student) => {
    if (!student || student.status !== 'active') return 0;
    return ECP.monthStatus(student.id, ECP.currentMonth()).due;
  };

  ECP.groupScheduleText = (group) => {
    if (!group) return '—';
    return group.days.map((d) => UI_.dayName(d, true)).join(', ') + ' · ' + group.time;
  };

  ECP.todayLessons = (groupFilter) => {
    const dow = new Date().getDay();
    return DB.raw('schedules')
      .filter((s) => s.day === dow && (!groupFilter || groupFilter(s)))
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  };

  ECP.debtors = () => {
    const month = ECP.currentMonth();
    return DB.raw('students')
      .filter((s) => s.status === 'active')
      .map((s) => ({ student: s, ...ECP.monthStatus(s.id, month) }))
      .filter((r) => r.due > 0);
  };

  ECP.monthlyRevenue = (month) =>
    DB.raw('payments')
      .filter((p) => p.month === month)
      .reduce((s, p) => s + Number(p.amount || 0), 0);

  ECP.monthlyExpenses = (month) =>
    DB.raw('expenses')
      .filter((e) => String(e.date).slice(0, 7) === month)
      .reduce((s, e) => s + Number(e.amount || 0), 0);

  ECP.lastMonths = (n) => {
    const out = [];
    const now = new Date();
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push({ key: DB.monthKey(d), label: UI_.UZ_MONTHS_SHORT[d.getMonth()] });
    }
    return out;
  };

  ECP.scheduleScope = () => {
    const u = Auth.current();
    if (!u) return [];
    if (u.role === 'admin') return DB.raw('schedules');
    if (u.role === 'teacher') return DB.raw('schedules').filter((s) => s.teacherId === u.linkedId);
    const st = Auth.studentSelf();
    return st ? DB.raw('schedules').filter((s) => s.groupId === st.groupId) : [];
  };

  ECP.conflicts = () => {
    const list = [];
    const all = DB.raw('schedules');
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i];
        const b = all[j];
        if (a.day !== b.day) continue;
        const overlap = a.startTime < b.endTime && b.startTime < a.endTime;
        if (!overlap) continue;
        if (a.room === b.room) list.push({ type: 'room', a, b, msg: `${a.room}-xona band: ${DB.group(a.groupId)?.name} va ${DB.group(b.groupId)?.name}` });
        if (a.teacherId === b.teacherId) list.push({ type: 'teacher', a, b, msg: `${DB.teacher(a.teacherId)?.firstName} ${DB.teacher(a.teacherId)?.lastName} bir vaqtda ikki guruhda` });
      }
    }
    return list;
  };

  /* ======================= SCHEDULE ======================= */
  const scheduleState = { mode: 'week', monthOffset: 0 };

  function scheduleGrid(items) {
    const days = [1, 2, 3, 4, 5, 6, 0];
    const starts = Array.from(new Set(items.map((s) => s.startTime))).sort();
    if (!items.length) {
      return UI_.empty({ icon: 'calendar-x', title: "Dars jadvali bo'sh", text: "Bu davr uchun darslar mavjud emas." });
    }
    const todayDow = new Date().getDay();
    let html = `<div style="overflow-x:auto"><div class="timetable">
      <div class="tt-cell tt-head">Vaqt</div>
      ${days.map((d) => `<div class="tt-cell tt-head ${d === todayDow ? 'today' : ''}">${UI_.dayName(d, true)}</div>`).join('')}`;
    starts.forEach((t) => {
      const itemsAt = items.filter((s) => s.startTime === t);
      const end = itemsAt[0].endTime;
      html += `<div class="tt-cell tt-time">${t}<br><span style="font-weight:400;opacity:.7">${end}</span></div>`;
      days.forEach((d) => {
        const cellItems = items.filter((s) => s.day === d && s.startTime === t);
        html += `<div class="tt-cell">${cellItems
          .map((s) => {
            const g = DB.group(s.groupId);
            const c = DB.course(s.courseId);
            const teacher = DB.teacher(s.teacherId);
            return `<div class="tt-item" data-lesson="${s.id}" style="background:linear-gradient(150deg,${c ? c.color : '#153D2B'},${shade(c ? c.color : '#153D2B')})">
              <div class="g">${esc(g ? g.name : '')}</div>
              <div class="m">${esc(teacher ? teacher.firstName + ' ' + teacher.lastName : '')}</div>
              <div class="m">${s.room}-xona · ${s.startTime}–${s.endTime}</div>
            </div>`;
          })
          .join('')}</div>`;
      });
    });
    html += '</div></div>';
    return html;
  }

  function shade(hex) {
    try {
      const n = parseInt(hex.replace('#', ''), 16);
      const r = Math.max(0, (n >> 16) - 30);
      const g = Math.max(0, ((n >> 8) & 0xff) - 30);
      const b = Math.max(0, (n & 0xff) - 30);
      return `rgb(${r},${g},${b})`;
    } catch (e) {
      return '#153D2B';
    }
  }

  function calendarHTML(items, offset) {
    const now = new Date();
    const base = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const y = base.getFullYear();
    const m = base.getMonth();
    const firstDow = (new Date(y, m, 1).getDay() + 6) % 7; // Monday-first
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const prevDays = new Date(y, m, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDow; i++) cells.push({ day: prevDays - firstDow + i + 1, out: true });
    for (let d = 1; d <= daysInMonth; d++) cells.push({ day: d, out: false });
    while (cells.length % 7 !== 0) cells.push({ day: cells.length - firstDow - daysInMonth + 1, out: true });

    const head = ['Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan', 'Yak']
      .map((d) => `<div class="tt-cell tt-head">${d}</div>`)
      .join('');

    const body = cells
      .map((c) => {
        const dateStr = c.out ? '' : `${y}-${String(m + 1).padStart(2, '0')}-${String(c.day).padStart(2, '0')}`;
        const dow = c.out ? -1 : new Date(y, m, c.day).getDay();
        const lessons = c.out ? [] : items.filter((s) => s.day === dow);
        const isToday = !c.out && dateStr === DB.iso(now);
        return `<div class="tt-cell ${isToday ? 'today' : ''}" style="min-height:96px;${c.out ? 'opacity:.32;' : ''}${isToday ? 'background:rgba(34,197,94,.05);' : ''}" ${lessons.length ? `data-calday="${dateStr}"` : ''}>
          <div class="flex items-center justify-between mb-1">
            <span class="text-[12px] font-bold ${isToday ? 'text-emerald-600' : ''}">${c.day}</span>
            ${lessons.length ? `<span class="badge badge-green badge-plain" style="font-size:9.5px;padding:1px 5px">${lessons.length} dars</span>` : ''}
          </div>
          ${lessons
            .slice(0, 2)
            .map((s) => {
              const g = DB.group(s.groupId);
              const co = DB.course(s.courseId);
              return `<div style="font-size:10px;border-radius:6px;padding:2px 5px;margin-bottom:2px;background:${co?.color}1f;color:${co?.color};font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${s.startTime} ${esc(g?.name || '')}</div>`;
            })
            .join('')}
          ${lessons.length > 2 ? `<div style="font-size:9.5px;color:var(--muted)">+${lessons.length - 2} ta</div>` : ''}
        </div>`;
      })
      .join('');

    return `<div class="card card-pad">
      <div class="flex items-center justify-between mb-4 flex-wrap gap-3">
        <div>
          <div class="card-title">${UI_.UZ_MONTHS[m]} ${y}</div>
          <div class="card-sub">Oylik dars kalendari</div>
        </div>
        <div class="flex items-center gap-2">
          <button class="icon-btn" data-cal-prev>${UI_.icon('chevron-left')}</button>
          <button class="btn btn-sm" data-cal-today>Bugun</button>
          <button class="icon-btn" data-cal-next>${UI_.icon('chevron-right')}</button>
        </div>
      </div>
      <div style="overflow-x:auto"><div class="timetable" style="min-width:760px">
        <div class="tt-cell tt-head">Dush</div>${head.slice(head.indexOf('<div class="tt-cell tt-head">Sesh'))}
        ${'</div>'}`;
  }

  const ScheduleView = {
    title: 'Dars jadvali',
    render() {
      const items = ECP.scheduleScope();
      const conflicts = Auth.role() === 'admin' ? ECP.conflicts() : [];
      return `
        <div class="page-head">
          <div>
            <h1 class="page-title">Dars jadvali</h1>
            <p class="page-sub">Haftalik dars jadvali va kalendar ko'rinishi</p>
          </div>
          <div class="page-actions">
            <div class="tabs">
              <button class="tab ${scheduleState.mode === 'week' ? 'active' : ''}" data-mode="week">Haftalik</button>
              <button class="tab ${scheduleState.mode === 'calendar' ? 'active' : ''}" data-mode="calendar">Kalendar</button>
            </div>
          </div>
        </div>
        ${
          conflicts.length
            ? `<div class="card card-pad mb-4" style="border-color:rgba(245,158,11,.4);background:rgba(245,158,11,.06)">
                <div class="flex gap-3 items-start">
                  <div style="color:#d97706" class="mt-0.5">${UI_.icon('alert-triangle', 20)}</div>
                  <div>
                    <div class="text-[13px] font-bold">${conflicts.length} ta jadval to‘qnashuvi aniqlandi</div>
                    <div class="text-[12px] mt-1 space-y-0.5" style="color:var(--muted)">${conflicts.slice(0, 4).map((c) => `<div>• ${esc(c.msg)}</div>`).join('')}</div>
                  </div>
                </div>
              </div>`
            : Auth.role() === 'admin'
            ? `<div class="mb-4 inline-flex items-center gap-2 rounded-xl px-3 py-2 text-[12px] font-medium" style="background:rgba(34,197,94,.08);color:#15803d;border:1px solid rgba(34,197,94,.2)">${UI_.icon('check-circle', 15)} Jadvalda to'qnashuvlar yo'q</div>`
            : ''
        }
        <div id="scheduleArea">
          <div class="card"><div class="card-head"><div><div class="card-title">Haftalik jadval</div><div class="card-sub">Darslar vaqti, guruh va xona</div></div><div class="flex items-center gap-3 text-[11px]" style="color:var(--muted)">${DB.raw('courses').slice(0, 4).map((c) => `<span class="flex items-center gap-1.5">${UI_.legendDot(c.color)}${esc(c.name)}</span>`).join('')}</div></div>
            <div class="p-4">${scheduleGrid(items)}</div>
          </div>
        </div>`;
    },
    mount(el) {
      const items = ECP.scheduleScope();
      const area = el.querySelector('#scheduleArea');
      el.querySelectorAll('[data-mode]').forEach((btn) =>
        btn.addEventListener('click', () => {
          scheduleState.mode = btn.dataset.mode;
          el.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b === btn));
          paint();
        })
      );

      function paint() {
        if (scheduleState.mode === 'week') {
          area.innerHTML = `<div class="card"><div class="card-head"><div><div class="card-title">Haftalik jadval</div><div class="card-sub">Darslar vaqti, guruh va xona</div></div></div><div class="p-4">${scheduleGrid(items)}</div></div>`;
          bindLessons();
          UI_.initIcons(area);
          return;
        }
        const now = new Date();
        const base = new Date(now.getFullYear(), now.getMonth() + scheduleState.monthOffset, 1);
        const y = base.getFullYear();
        const m = base.getMonth();
        const firstDow = (new Date(y, m, 1).getDay() + 6) % 7;
        const daysInMonth = new Date(y, m + 1, 0).getDate();
        const cells = [];
        for (let i = 0; i < firstDow; i++) cells.push(null);
        for (let d = 1; d <= daysInMonth; d++) cells.push(d);
        while (cells.length % 7 !== 0) cells.push(null);
        const days = ['Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan', 'Yak'];
        area.innerHTML = `<div class="card card-pad">
          <div class="flex items-center justify-between mb-4 flex-wrap gap-3">
            <div><div class="card-title">${UI_.UZ_MONTHS[m]} ${y}</div><div class="card-sub">Oylik dars kalendari</div></div>
            <div class="flex items-center gap-2">
              <button class="icon-btn" data-cal-prev>${UI_.icon('chevron-left')}</button>
              <button class="btn btn-sm" data-cal-today>Bugun</button>
              <button class="icon-btn" data-cal-next>${UI_.icon('chevron-right')}</button>
            </div>
          </div>
          <div style="overflow-x:auto"><div class="timetable" style="min-width:760px">
            ${days.map((d) => `<div class="tt-cell tt-head">${d}</div>`).join('')}
            ${cells
              .map((d) => {
                if (!d) return `<div class="tt-cell" style="background:var(--surface-2);opacity:.5"></div>`;
                const dow = new Date(y, m, d).getDay();
                const dateStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                const lessons = items.filter((s) => s.day === dow);
                const isToday = dateStr === DB.iso(new Date());
                return `<div class="tt-cell" style="min-height:100px;${isToday ? 'background:rgba(34,197,94,.05)' : ''}" ${lessons.length ? `data-calday="${dateStr}"` : ''}>
                  <div class="flex items-center justify-between mb-1">
                    <span class="text-[12px] font-bold ${isToday ? 'text-emerald-600' : ''}">${d}</span>
                    ${lessons.length ? `<span class="badge badge-green badge-plain" style="font-size:9.5px;padding:1px 5px">${lessons.length}</span>` : ''}
                  </div>
                  ${lessons
                    .slice(0, 2)
                    .map((s) => {
                      const g = DB.group(s.groupId);
                      const co = DB.course(s.courseId);
                      return `<div style="font-size:10px;border-radius:6px;padding:2px 5px;margin-bottom:2px;background:${co ? co.color : '#153D2B'}1f;color:${co ? co.color : '#153D2B'};font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${s.startTime} ${esc(g ? g.name : '')}</div>`;
                    })
                    .join('')}
                  ${lessons.length > 2 ? `<div style="font-size:9.5px;color:var(--muted)">+${lessons.length - 2} ta</div>` : ''}
                </div>`;
              })
              .join('')}
          </div></div>
        </div>`;
        UI_.initIcons(area);
        area.querySelector('[data-cal-prev]').addEventListener('click', () => {
          scheduleState.monthOffset--;
          paint();
        });
        area.querySelector('[data-cal-next]').addEventListener('click', () => {
          scheduleState.monthOffset++;
          paint();
        });
        area.querySelector('[data-cal-today]').addEventListener('click', () => {
          scheduleState.monthOffset = 0;
          paint();
        });
        area.querySelectorAll('[data-calday]').forEach((cell) => {
          cell.style.cursor = 'pointer';
          cell.addEventListener('click', () => dayLessons(cell.dataset.calday));
        });
      }

      function bindLessons() {
        area.querySelectorAll('[data-lesson]').forEach((n) => {
          n.addEventListener('click', () => {
            const s = DB.find('schedules', n.dataset.lesson);
            if (s) Views.openGroupProfile(s.groupId);
          });
        });
      }

      function dayLessons(dateStr) {
        const d = UI_.parseDate(dateStr);
        const dow = d.getDay();
        const lessons = items.filter((s) => s.day === dow).sort((a, b) => a.startTime.localeCompare(b.startTime));
        UI_.modal({
          title: UI_.date(dateStr),
          sub: `${UI_.dayName(dow)} kuni bo'lib o'tadigan darslar`,
          body: lessons.length
            ? `<div class="divide-list">${lessons
                .map((s) => {
                  const g = DB.group(s.groupId);
                  const t = DB.teacher(s.teacherId);
                  const c = DB.course(s.courseId);
                  return `<div class="flex items-center gap-3 py-3">
                    <div style="width:4px;height:38px;border-radius:4px;background:${c ? c.color : '#22c55e'}"></div>
                    <div class="min-w-0 flex-1">
                      <div class="text-[13px] font-semibold">${esc(g ? g.name : '')} <span class="muted font-normal">· ${esc(c ? c.name : '')}</span></div>
                      <div class="text-[11.5px]" style="color:var(--muted)">${esc(t ? t.firstName + ' ' + t.lastName : '')} · ${s.room}-xona</div>
                    </div>
                    <div class="text-[12px] font-semibold mono">${s.startTime}–${s.endTime}</div>
                  </div>`;
                })
                .join('')}</div>`
            : UI_.empty({ icon: 'calendar-x', title: "Bu kunda dars yo'q", text: "Dam olish kuni bo'lishi mumkin." }),
        });
      }

      paint();
    },
  };

  Views.schedule = ScheduleView;

  /* ======================= ANNOUNCEMENTS ======================= */
  Views.announcements = {
    title: "E'lonlar",
    render() {
      const role = Auth.role();
      const visible = DB.raw('announcements')
        .filter((a) => role === 'admin' || a.audience === 'all' || a.audience === role + 's')
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      return `
        <div class="page-head">
          <div><h1 class="page-title">E'lonlar</h1><p class="page-sub">Markaz bo'yicha muhim xabarlar</p></div>
          ${role === 'admin' ? `<div class="page-actions"><button class="btn btn-primary" id="newAnn">${UI_.icon('plus')} Yangi e'lon</button></div>` : ''}
        </div>
        ${
          visible.length
            ? `<div class="grid gap-4 md:grid-cols-2">${visible
                .map(
                  (a) => `<article class="card card-pad hover-lift">
                    <div class="flex items-start justify-between gap-3">
                      <div class="flex items-center gap-3 min-w-0">
                        <div class="stat-icon" style="--tint:#22c55e">${UI_.icon('megaphone')}</div>
                        <div class="min-w-0"><div class="text-[14px] font-bold truncate">${esc(a.title)}</div>
                        <div class="text-[11.5px]" style="color:var(--muted)">${UI_.date(a.createdAt)} · ${a.audience === 'all' ? 'Barchaga' : a.audience === 'students' ? "O'quvchilarga" : "O'qituvchilarga"}</div></div>
                      </div>
                      ${role === 'admin' ? `<button class="icon-btn" data-del="${a.id}" style="width:30px;height:30px;color:#dc2626;flex:none" title="O'chirish">${UI_.icon('trash-2', 15)}</button>` : ''}
                    </div>
                    <p class="mt-3 text-[12.5px] leading-relaxed" style="color:var(--muted)">${esc(a.body)}</p>
                  </article>`
                )
                .join('')}</div>`
            : UI_.empty({ icon: 'megaphone', title: "Hozircha e'lonlar yo'q", text: "Yangi e'lonlar shu yerda ko'rinadi." })
        }`;
    },
    mount(el) {
      el.querySelector('#newAnn')?.addEventListener('click', createAnnouncement);
      el.querySelectorAll('[data-del]').forEach((b) =>
        b.addEventListener('click', async () => {
          const ok = await UI_.confirm({ title: "E'lonni o'chirish", message: "Ushbu e'lon barcha foydalanuvchilardan o'chiriladi.", confirmText: "O'chirish" });
          if (!ok) return;
          DB.remove('announcements', b.dataset.del);
          DB.log("E'lon o'chirildi", b.dataset.del);
          UI_.toast("E'lon o'chirildi.");
          Views.announcements.mountRefresh(el);
        })
      );
    },
    mountRefresh(el) {
      const role = Auth.role();
      const visible = DB.raw('announcements')
        .filter((a) => role === 'admin' || a.audience === 'all' || a.audience === role + 's')
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      el.querySelector('.grid')?.remove();
      const wrap = document.createElement('div');
      wrap.innerHTML = this.render();
      el.innerHTML = wrap.innerHTML;
      UI_.initIcons(el);
      this.mount(el);
    },
  };

  function createAnnouncement() {
    UI_.formModal({
      title: "Yangi e'lon",
      sub: "Xabar tanlangan auditoriyaga ko'rinadi",
      submitText: "E'lon qilish",
      fields: [
        { name: 'title', label: 'Sarlavha', required: true, colSpan: 2, placeholder: "Masalan: Ota-onalar yig'ilishi", errorText: "Sarlavha kiritilishi shart." },
        { name: 'audience', label: 'Auditoriya', type: 'select', options: [{ value: 'all', label: 'Barchaga' }, { value: 'students', label: "O'quvchilarga" }, { value: 'teachers', label: "O'qituvchilarga" }], required: true },
        { name: 'date', label: 'Sana', type: 'date', value: DB.iso(new Date()), required: true },
        { name: 'body', label: 'Matn', type: 'textarea', required: true, colSpan: 2, placeholder: "E'lon matnini kiriting..." },
      ],
      onSubmit(data) {
        const ann = DB.insert('announcements', {
          title: data.title,
          body: data.body,
          audience: data.audience,
          createdAt: data.date,
          authorId: Auth.current().id,
        });
        DB.log("E'lon joylashtirildi", data.title);
        DB.notifyRole(data.audience === 'all' ? 'teacher' : data.audience === 'teachers' ? 'teacher' : 'student', 'announcement', "Yangi e'lon", data.title, '#/announcements');
        if (data.audience === 'all') DB.notifyRole('student', 'announcement', "Yangi e'lon", data.title, '#/announcements');
        DB.notifyRole('admin', 'announcement', "Yangi e'lon", data.title, '#/announcements');
        UI_.toast("E'lon muvaffaqiyatli joylashtirildi.");
        App.refresh();
      },
    });
  }

  /* ======================= NOTIFICATIONS ======================= */
  const notifFilter = { mode: 'all' };
  Views.notifications = {
    title: 'Bildirishnomalar',
    render() {
      const u = Auth.current();
      let items = DB.raw('notifications').filter((n) => n.userId === u.id);
      if (notifFilter.mode === 'unread') items = items.filter((n) => !n.read);
      items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      const unread = DB.raw('notifications').filter((n) => n.userId === u.id && !n.read).length;
      const tone = { payment: '#f59e0b', student: '#22c55e', attendance: '#0ea5e9', homework: '#8b5cf6', system: '#6b7280', announcement: '#ef4444' };
      return `
        <div class="page-head">
          <div><h1 class="page-title">Bildirishnomalar</h1><p class="page-sub">${unread} ta o'qilmagan xabar</p></div>
          <div class="page-actions">
            <div class="tabs"><button class="tab ${notifFilter.mode === 'all' ? 'active' : ''}" data-filter="all">Barchasi</button><button class="tab ${notifFilter.mode === 'unread' ? 'active' : ''}" data-filter="unread">O'qilmagan</button></div>
            <button class="btn" id="markAll">${UI_.icon('check-check')} Hammasini o'qish</button>
          </div>
        </div>
        <div class="card">
          ${
            items.length
              ? `<div class="divide-list">${items
                  .map(
                    (n) => `<div class="flex gap-3 px-5 py-4" style="background:${n.read ? 'transparent' : 'rgba(34,197,94,.035)'}" data-notifrow="${n.id}">
                      <div class="mt-1.5" style="width:9px;height:9px;border-radius:50%;flex:none;background:${n.read ? 'var(--border)' : tone[n.type] || '#22c55e'}"></div>
                      <div class="min-w-0 flex-1">
                        <div class="flex items-start justify-between gap-3">
                          <div class="text-[13.5px] font-semibold">${esc(n.title)}</div>
                          <div class="text-[11px] whitespace-nowrap" style="color:var(--muted)">${UI_.timeAgo(n.createdAt)}</div>
                        </div>
                        <div class="text-[12.5px] mt-1 leading-relaxed" style="color:var(--muted)">${esc(n.message)}</div>
                        <div class="flex gap-3 mt-2">
                          ${n.link ? `<button class="text-[11.5px] font-semibold" style="color:var(--brand-600)" data-open="${n.id}">Ko'rish</button>` : ''}
                          <button class="text-[11.5px] font-semibold" style="color:var(--muted)" data-toggle="${n.id}">${n.read ? "O'qilmagan qilish" : "O'qilgan qilish"}</button>
                          <button class="text-[11.5px] font-semibold" style="color:#dc2626" data-remove="${n.id}">O'chirish</button>
                        </div>
                      </div>
                    </div>`
                  )
                  .join('')}</div>`
              : UI_.empty({ icon: 'bell-off', title: "Bildirishnomalar yo'q", text: notifFilter.mode === 'unread' ? "Barcha xabarlar o'qilgan." : "Yangi xabarlar shu yerda paydo bo'ladi." })
          }
        </div>`;
    },
    mount(el) {
      el.querySelectorAll('[data-filter]').forEach((b) =>
        b.addEventListener('click', () => {
          notifFilter.mode = b.dataset.filter;
          App.refresh();
        })
      );
      el.querySelector('#markAll')?.addEventListener('click', () => {
        const u = Auth.current();
        DB.raw('notifications').filter((n) => n.userId === u.id && !n.read).forEach((n) => DB.update('notifications', n.id, { read: true }));
        UI_.toast("Barcha bildirishnomalar o'qildi.");
        App.refresh();
      });
      el.querySelectorAll('[data-toggle]').forEach((b) =>
        b.addEventListener('click', () => {
          const n = DB.find('notifications', b.dataset.toggle);
          DB.update('notifications', n.id, { read: !n.read });
          App.refresh();
        })
      );
      el.querySelectorAll('[data-remove]').forEach((b) =>
        b.addEventListener('click', () => {
          DB.remove('notifications', b.dataset.remove);
          UI_.toast("Bildirishnoma o'chirildi.", 'info');
          App.refresh();
        })
      );
      el.querySelectorAll('[data-open]').forEach((b) =>
        b.addEventListener('click', () => {
          const n = DB.find('notifications', b.dataset.open);
          if (!n) return;
          DB.update('notifications', n.id, { read: true });
          const r = (n.link || '').replace(/^#\//, '');
          if (r && Auth.can(r.split('?')[0])) App.go(r);
          else App.refresh();
        })
      );
    },
  };

  /* ======================= PROFILE ======================= */
  Views.profile = {
    title: 'Profilim',
    render() {
      const u = Auth.current();
      const role = u.role;
      let detail = '';
      if (role === 'teacher') {
        const t = Auth.teacherSelf();
        const groups = DB.teacherGroups(t.id);
        detail = `<div class="grid gap-4 md:grid-cols-3 mt-4">
          <div class="card card-pad"><div class="stat-label">Fan</div><div class="text-[15px] font-bold mt-1">${esc(t.subject)}</div></div>
          <div class="card card-pad"><div class="stat-label">Guruhlar</div><div class="text-[15px] font-bold mt-1">${groups.length} ta</div></div>
          <div class="card card-pad"><div class="stat-label">Ishga kirgan</div><div class="text-[15px] font-bold mt-1">${UI_.date(t.hireDate)}</div></div>
        </div>`;
      }
      if (role === 'student') {
        const s = Auth.studentSelf();
        const g = DB.group(s.groupId);
        const c = DB.course(g?.courseId);
        const att = ECP.attendanceStats(s.id);
        detail = `<div class="grid gap-4 md:grid-cols-3 mt-4">
          <div class="card card-pad"><div class="stat-label">Guruh</div><div class="text-[15px] font-bold mt-1">${esc(g?.name || '—')}</div></div>
          <div class="card card-pad"><div class="stat-label">Kurs</div><div class="text-[15px] font-bold mt-1">${esc(c?.name || '—')}</div></div>
          <div class="card card-pad"><div class="stat-label">Davomat</div><div class="text-[15px] font-bold mt-1">${att.pct}%</div></div>
        </div>`;
      }
      return `
        <div class="page-head"><div><h1 class="page-title">Profilim</h1><p class="page-sub">Shaxsiy ma'lumotlar va xavfsizlik</p></div></div>
        <div class="grid gap-5 lg:grid-cols-3 items-start">
          <div class="card card-pad lg:col-span-1">
            <div class="flex items-center gap-4">
              ${UI_.avatar(u.name, u.color, 'lg')}
              <div class="min-w-0"><div class="text-[16px] font-bold truncate">${esc(u.name)}</div><div class="text-[12px]" style="color:var(--muted)">${Auth.ROLE_LABEL[role]}</div></div>
            </div>
            <div class="mt-5 space-y-3 text-[12.5px]">
              <div class="flex justify-between gap-3"><span style="color:var(--muted)">Email</span><span class="font-medium truncate">${esc(u.email)}</span></div>
              <div class="flex justify-between gap-3"><span style="color:var(--muted)">Telefon</span><span class="font-medium">${esc(u.phone || '—')}</span></div>
              <div class="flex justify-between gap-3"><span style="color:var(--muted)">Holat</span>${UI_.statusBadge(u.status)}</div>
            </div>
            <div class="mt-5 pt-4" style="border-top:1px solid var(--border)">
              <div class="flex items-center justify-between">
                <div><div class="text-[12.5px] font-semibold">Tungi rejim</div><div class="text-[11px]" style="color:var(--muted)">Interfeys mavzusi</div></div>
                <button class="switch ${document.documentElement.classList.contains('dark') ? 'on' : ''}" id="themeSwitch" aria-label="Tungi rejim"></button>
              </div>
            </div>
          </div>
          <div class="lg:col-span-2 space-y-5">
            <div class="card">
              <div class="card-head"><div><div class="card-title">Shaxsiy ma'lumotlar</div><div class="card-sub">Ism va aloqa ma'lumotlarini yangilang</div></div></div>
              <form id="profileForm" class="card-pad grid gap-4 sm:grid-cols-2">
                <div class="field"><label class="label">To'liq ism</label><input class="input" name="name" value="${esc(u.name)}" required /></div>
                <div class="field"><label class="label">Telefon</label><input class="input" name="phone" value="${esc(u.phone || '')}" placeholder="+998 90 000 00 00" /></div>
                <div class="field sm:col-span-2"><label class="label">Elektron pochta</label><input class="input" value="${esc(u.email)}" disabled style="opacity:.7" /><span class="hint">Email o'zgartirish uchun administratorga murojaat qiling.</span></div>
                <div class="sm:col-span-2 flex justify-end"><button class="btn btn-primary" type="submit">${UI_.icon('save')} Saqlash</button></div>
              </form>
            </div>
            ${detail}
            <div class="card">
              <div class="card-head"><div><div class="card-title">Parolni o'zgartirish</div><div class="card-sub">Xavfsizlik uchun murakkab parol tanlang</div></div></div>
              <form id="passForm" class="card-pad grid gap-4 sm:grid-cols-2">
                <div class="field sm:col-span-2"><label class="label">Joriy parol</label><input class="input" type="password" name="current" required placeholder="••••••••" /></div>
                <div class="field"><label class="label">Yangi parol</label><input class="input" type="password" name="next" required minlength="6" placeholder="Kamida 6 belgi" /></div>
                <div class="field"><label class="label">Yangi parolni tasdiqlang</label><input class="input" type="password" name="confirm" required placeholder="Qayta kiriting" /></div>
                <div class="sm:col-span-2 flex justify-end"><button class="btn btn-dark" type="submit">${UI_.icon('shield-check')} Parolni yangilash</button></div>
              </form>
            </div>
          </div>
        </div>`;
    },
    mount(el) {
      const u = Auth.current();
      el.querySelector('#themeSwitch')?.addEventListener('click', () => {
        document.documentElement.classList.toggle('dark');
        const dark = document.documentElement.classList.contains('dark');
        try {
          localStorage.setItem('ecp_theme', dark ? 'dark' : 'light');
        } catch (e) {}
        DB.saveSettings({ theme: dark ? 'dark' : 'light' });
        App.refresh();
      });

      el.querySelector('#profileForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const f = e.target;
        const name = f.name.value.trim();
        const phone = f.phone.value.trim();
        if (name.length < 3) {
          UI_.toast("Ism kamida 3 belgidan iborat bo'lishi kerak.", 'error');
          f.name.classList.add('invalid');
          return;
        }
        if (phone && !/^[+\d][\d\s()-]{6,}$/.test(phone)) {
          UI_.toast("Telefon raqamini to'g'ri kiriting.", 'error');
          f.phone.classList.add('invalid');
          return;
        }
        DB.update('users', u.id, { name, phone });
        if (u.role === 'teacher') DB.update('teachers', u.linkedId, { phone, firstName: name.split(' ')[0], lastName: name.split(' ').slice(1).join(' ') });
        if (u.role === 'student') DB.update('students', u.linkedId, { phone, firstName: name.split(' ')[0], lastName: name.split(' ').slice(1).join(' ') });
        DB.log('Profil yangilandi', name);
        UI_.toast("Profil ma'lumotlari saqlandi.");
        setTimeout(() => window.location.reload(), 600);
      });

      el.querySelector('#passForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const f = e.target;
        const current = f.current.value;
        const next = f.next.value;
        const confirm = f.confirm.value;
        if (DB.hashPassword(current) !== u.password) {
          f.current.classList.add('invalid');
          UI_.toast("Joriy parol noto'g'ri.", 'error');
          return;
        }
        if (next.length < 6) {
          f.next.classList.add('invalid');
          UI_.toast("Yangi parol kamida 6 belgidan iborat bo'lishi kerak.", 'error');
          return;
        }
        if (next !== confirm) {
          f.confirm.classList.add('invalid');
          UI_.toast('Parollar bir-biriga mos kelmadi.', 'error');
          return;
        }
        DB.update('users', u.id, { password: DB.hashPassword(next) });
        DB.log("Parol o'zgartirildi", u.name);
        UI_.toast("Parol muvaffaqiyatli yangilandi.");
        f.reset();
      });
    },
  };

  /* ======================= PROFILE MODALS ======================= */
  Views.resetAccountCredentials = function (role, linkedId) {
    if (Auth.role() !== 'admin') return;
    const user = DB.userByLinked(role, linkedId);
    if (!user) {
      UI_.toast('Hisob topilmadi.', 'error');
      return;
    }
    UI_.formModal({
      title: 'Mars ID va parol',
      sub: user.name,
      submitText: 'Saqlash',
      fields: [
        { name: 'loginId', label: 'Mars ID / Login', required: true, value: user.loginId || '' },
        { name: 'password', label: 'Yangi parol', required: true, type: 'password', placeholder: 'Kamida 4 belgi', validate: (val) => val.length < 4 ? 'Parol kamida 4 belgidan iborat bo‘lsin.' : null },
      ],
      onSubmit(data) {
        const used = DB.one('users', (u) => u.id !== user.id && String(u.loginId || '').toLowerCase() === data.loginId.trim().toLowerCase());
        if (used) {
          UI_.toast('Bu Mars ID band.', 'error');
          return false;
        }
        DB.update('users', user.id, {
          loginId: data.loginId.trim(),
          password: DB.hashPassword(data.password),
        });
        DB.log('Mars hisob ma’lumotlari yangilandi', `${user.name} · ${data.loginId.trim()}`);
        UI_.toast(`Mars ID: ${data.loginId.trim()} · Parol: ${data.password}`, 'success');
      },
    });
  };

  Views.openStudentProfile = function (id) {
    const st = DB.student(id);
    if (!st) return;
    const role = Auth.role();
    const me = Auth.studentSelf();
    if (role === 'student' && (!me || me.id !== id)) return;
    if (role === 'teacher' && !Auth.ownsGroup(st.groupId)) {
      UI_.toast("Bu o'quvchi sizning guruhingizda emas.", 'error');
      return;
    }
    const group = DB.group(st.groupId);
    const course = DB.course(group?.courseId);
    const teacher = DB.teacher(group?.teacherId);
    const account = DB.userByLinked('student', id);
    const att = ECP.attendanceStats(st.id);
    const avg = ECP.studentAvgGrade(st.id);
    const month = ECP.currentMonth();
    const pay = ECP.monthStatus(st.id, month);
    const canFinance = role === 'admin';
    const canEdit = role === 'admin';
    const attRows = DB.raw('attendance')
      .filter((a) => a.studentId === st.id)
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, 14);
    const payments = DB.raw('payments')
      .filter((p) => p.studentId === st.id)
      .sort((a, b) => (a.date < b.date ? 1 : -1));
    const grades = DB.raw('grades')
      .filter((g) => g.studentId === st.id)
      .sort((a, b) => (a.gradedAt < b.gradedAt ? 1 : -1))
      .slice(0, 12);

    const infoTab = `
      <div class="grid gap-3 sm:grid-cols-2">
        ${[
          ["To'liq ism", st.firstName + ' ' + st.lastName],
          ['Telefon', st.phone],
          ['Ota-ona', st.parentName],
          ['Ota-ona telefoni', st.parentPhone],
          ["Tug'ilgan sana", UI_.date(st.birthDate)],
          ["Ro'yxatdan o'tgan", UI_.date(st.regDate)],
          ['Guruh', group ? group.name : '—'],
          ['Kurs', course ? course.name : '—'],
          ["O'qituvchi", teacher ? teacher.firstName + ' ' + teacher.lastName : '—'],
          ['Manzil', st.address],
        ]
          .map(
            ([k, v]) => `<div class="rounded-xl p-3" style="background:var(--surface-2);border:1px solid var(--border)">
              <div class="text-[10.5px] font-semibold uppercase tracking-wide" style="color:var(--muted)">${k}</div>
              <div class="text-[13px] font-medium mt-0.5">${esc(v || '—')}</div>
            </div>`
          )
          .join('')}
      </div>
      ${role === 'admin' ? `<div class="mt-4 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3" style="background:rgba(56,189,248,.07);border:1px solid rgba(56,189,248,.22)">
        <div>
          <div class="text-[10.5px] uppercase font-semibold" style="color:var(--muted)">Mars hisob</div>
          <div class="text-[13px] font-bold mt-0.5">Mars ID: ${esc(account?.loginId || '—')}</div>
        </div>
        <button class="btn btn-sm" data-reset-account>Mars ID / Parol</button>
      </div>` : ''}
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
        <div class="rounded-xl p-3" style="background:rgba(34,197,94,.07);border:1px solid rgba(34,197,94,.2)">
          <div class="text-[10.5px]" style="color:var(--muted)">Davomat</div><div class="text-[18px] font-extrabold">${att.pct}%</div>
        </div>
        <div class="rounded-xl p-3" style="background:rgba(245,158,11,.07);border:1px solid rgba(245,158,11,.2)">
          <div class="text-[10.5px]" style="color:var(--muted)">Coin balans</div><div class="text-[18px] font-extrabold">${UI_.num(ECP.coinBalance(st.id))}</div>
        </div>
        <div class="rounded-xl p-3" style="background:rgba(14,165,233,.07);border:1px solid rgba(14,165,233,.2)">
          <div class="text-[10.5px]" style="color:var(--muted)">O'rtacha baho</div><div class="text-[18px] font-extrabold">${avg == null ? '—' : avg}</div>
        </div>
        <div class="rounded-xl p-3" style="background:${pay.due > 0 ? 'rgba(239,68,68,.07)' : 'rgba(34,197,94,.07)'};border:1px solid ${pay.due > 0 ? 'rgba(239,68,68,.2)' : 'rgba(34,197,94,.2)'}">
          <div class="text-[10.5px]" style="color:var(--muted)">Joriy oy</div><div class="text-[13px] font-extrabold mt-1">${pay.due > 0 ? UI_.money(pay.due) : "To'langan"}</div>
        </div>
      </div>`;

    const attTab = `
      <div class="flex items-center justify-between mb-3">
        <div class="text-[12.5px]" style="color:var(--muted)">Jami ${att.total} ta dars · ${att.pct}% qatnashgan</div>
        <div class="flex gap-2 text-[11px]">
          <span class="badge badge-green badge-plain">Keldi ${att.present}</span>
          <span class="badge badge-amber badge-plain">Kechikdi ${att.late}</span>
          <span class="badge badge-red badge-plain">Kelmadi ${att.absent}</span>
        </div>
      </div>
      ${UI_.progress(att.pct)}
      <div class="mt-4 space-y-2">
        ${attRows.length
          ? attRows
              .map(
                (r) => `<div class="flex items-center justify-between rounded-lg px-3 py-2" style="background:var(--surface-2)">
                  <div class="text-[12px] font-medium">${UI_.date(r.date)}</div>
                  <div class="flex items-center gap-2">${UI_.statusBadge(r.status)}<span class="text-[11px]" style="color:var(--muted)">${esc(DB.group(r.groupId)?.name || '')}</span></div>
                </div>`
              )
              .join('')
          : '<div class="text-[12px] py-6 text-center" style="color:var(--muted)">Davomat yozuvlari topilmadi.</div>'}
      </div>`;

    const payTab = canFinance
      ? `<div class="space-y-2">
          ${ECP.lastMonths(6)
            .slice()
            .reverse()
            .map((m) => {
              const p = ECP.monthStatus(st.id, m.key);
              return `<div class="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2.5" style="background:var(--surface-2);border:1px solid var(--border)">
                <div class="text-[12.5px] font-semibold" style="min-width:110px">${UI_.monthLabel(m.key)}</div>
                <div class="text-[11.5px]" style="color:var(--muted)">Kutilgan: ${UI_.money(p.fee)}</div>
                <div class="text-[11.5px]" style="color:var(--muted)">To'langan: ${UI_.money(p.paid)}</div>
                ${p.status === 'unpaid' ? `<span class="badge badge-red badge-plain">Qarz ${UI_.money(p.due)}</span>` : p.status === 'partial' ? `<span class="badge badge-amber badge-plain">Qoldiq ${UI_.money(p.due)}</span>` : `<span class="badge badge-green badge-plain">To'langan</span>`}
              </div>`;
            })
            .join('')}
        </div>
        <div class="mt-4">
          <div class="text-[12px] font-bold mb-2">To'lovlar tarixi</div>
          ${
            payments.length
              ? `<div class="space-y-1.5">${payments
                  .map(
                    (p) => `<div class="flex items-center justify-between gap-2 text-[12px] py-1.5">
                      <div><div class="font-medium">${UI_.money(p.amount)}</div><div style="color:var(--muted);font-size:11px">${UI_.date(p.date)} · ${esc(p.method)} · ${UI_.monthLabel(p.month)}</div></div>
                      <span class="badge badge-green badge-plain">Qabul qilindi</span>
                    </div>`
                  )
                  .join('')}</div>`
              : '<div class="text-[12px] py-4 text-center" style="color:var(--muted)">To\'lovlar mavjud emas.</div>'
          }
        </div>`
      : `<div class="rounded-xl p-4 text-[12.5px]" style="background:var(--surface-2);color:var(--muted)">To'lov ma'lumotlari faqat administrator uchun ko'rinadi.</div>`;

    const gradeTab = `
      ${
        grades.length
          ? `<div class="space-y-2">${grades
              .map((g) => {
                const hw = DB.find('homework', g.homeworkId);
                const tone = g.score >= 86 ? 'green' : g.score >= 70 ? 'blue' : g.score >= 60 ? 'amber' : 'red';
                return `<div class="flex items-start justify-between gap-3 rounded-xl px-3 py-2.5" style="background:var(--surface-2);border:1px solid var(--border)">
                  <div><div class="text-[12.5px] font-semibold">${esc(hw ? hw.title : 'Topshiriq')}</div>
                  <div class="text-[11px] mt-0.5" style="color:var(--muted)">${UI_.date(g.gradedAt)} · ${esc(g.feedback || '')}</div></div>
                  <span class="badge badge-${tone}">${g.score}/100</span>
                </div>`;
              })
              .join('')}</div>`
          : `<div class="py-6 text-center text-[12.5px]" style="color:var(--muted)">Baholar hali qo'yilmagan.</div>`
      }`;

    const tabs = [
      { key: 'info', label: 'Umumiy', html: infoTab },
      { key: 'att', label: 'Davomat', html: attTab },
      ...(canFinance ? [{ key: 'pay', label: "To'lovlar", html: payTab }] : []),
      { key: 'grade', label: 'Baholar', html: gradeTab },
    ];

    UI_.modal({
      title: 'O‘quvchi profili',
      sub: `${st.firstName} ${st.lastName} · ${group ? group.name : ''}`,
      size: 'lg',
      body: `<div class="flex flex-wrap items-center gap-4 rounded-2xl p-4 mb-4" style="background:var(--surface-2);border:1px solid var(--border)">
          ${UI_.avatar(st.firstName + ' ' + st.lastName, st.color, 'lg')}
          <div class="min-w-0 flex-1">
            <div class="text-[17px] font-extrabold">${esc(st.firstName + ' ' + st.lastName)}</div>
            <div class="text-[12px]" style="color:var(--muted)">${esc(course ? course.name : '')} · ${esc(group ? group.name : '')}</div>
            <div class="mt-1.5 flex items-center gap-2">${UI_.statusBadge(st.status)}<span class="text-[11px]" style="color:var(--muted)">${esc(st.phone)}</span></div>
          </div>
          ${canEdit ? `<div class="flex gap-2"><button class="btn btn-sm" data-pedit>${UI_.icon('pencil', 14)} Tahrirlash</button></div>` : ''}
        </div>
        <div class="tabs mb-4" role="tablist">${tabs.map((t, i) => `<button class="tab ${i === 0 ? 'active' : ''}" data-ptab="${t.key}">${t.label}</button>`).join('')}</div>
        ${tabs.map((t, i) => `<div data-ppanel="${t.key}" class="${i === 0 ? '' : 'hidden'}">${t.html}</div>`).join('')}`,
      footer:
        `<button class="btn" data-close>Yopish</button>` +
        (canEdit ? `<button class="btn btn-danger" data-pdel>${UI_.icon('trash-2', 15)} O'chirish</button>` : '') +
        (role === 'admin' || role === 'teacher' ? `<button class="btn" data-pcoin>${UI_.icon('coins', 15)} Coin berish</button>` : '') +
        (canEdit ? `<button class="btn btn-primary" data-ppay>${UI_.icon('wallet', 15)} To'lov qabul qilish</button>` : ''),
      onMount(modal, close) {
        modal.querySelector('[data-reset-account]')?.addEventListener('click', () => {
          close();
          setTimeout(() => Views.resetAccountCredentials('student', id), 80);
        });
        modal.querySelectorAll('[data-ptab]').forEach((b) =>
          b.addEventListener('click', () => {
            modal.querySelectorAll('[data-ptab]').forEach((x) => x.classList.toggle('active', x === b));
            modal.querySelectorAll('[data-ppanel]').forEach((p) => p.classList.toggle('hidden', p.dataset.ppanel !== b.dataset.ptab));
          })
        );
        modal.querySelector('[data-pedit]')?.addEventListener('click', () => {
          close();
          setTimeout(() => Views.editStudent(id), 80);
        });
        modal.querySelector('[data-pdel]')?.addEventListener('click', async () => {
          close();
          setTimeout(() => Views.deleteStudent(id), 80);
        });
        modal.querySelector('[data-ppay]')?.addEventListener('click', () => {
          close();
          setTimeout(() => Views.openPaymentForm(st.id), 80);
        });
        modal.querySelector('[data-pcoin]')?.addEventListener('click', () => {
          close();
          setTimeout(() => Views.coinGiftForm(st.id), 80);
        });
      },
    });
  };

  /* Admin yoki o'qituvchi (o'z guruhi o'quvchisiga) qo'lda coin beradi */
  Views.coinGiftForm = function (studentId) {
    const st = DB.student(studentId);
    if (!st) return;
    const role = Auth.role();
    if (role === 'teacher' && !Auth.ownsGroup(st.groupId)) {
      UI_.toast("Bu o'quvchi sizning guruhingizda emas.", 'error');
      return;
    }
    if (role !== 'admin' && role !== 'teacher') return;
    UI_.formModal({
      title: 'Coin berish',
      sub: `${st.firstName} ${st.lastName} · balans ${ECP.coinBalance(st.id)} coin`,
      submitText: "Qo'shish",
      fields: [
        { name: 'amount', label: 'Miqdor (coin)', type: 'number', min: 1, required: true, value: 20 },
        {
          name: 'reason',
          label: 'Sabab',
          type: 'select',
          required: true,
          options: ['Faollik uchun bonus', 'Uy vazifasi uchun', "Darsdagi qatnashish uchun", 'Musobaqa g\u2018olibi', "O'qituvchi rag'bati"],
        },
      ],
      onSubmit(data) {
        const amount = Math.max(1, Number(data.amount) || 0);
        const sender = Auth.current();
        ECP.awardCoins(st.id, amount, data.reason, '', sender ? sender.id : '');
        DB.log('Coin berildi', `${st.firstName} ${st.lastName} \u2014 ${amount} coin (${data.reason})`);
        const u = DB.userByLinked('student', st.id);
        if (u) DB.notify(u.id, 'system', 'Coin berildi', `Sizga ${amount} coin qo'shildi: ${data.reason}`, '#/shop');
        UI_.toast(`${amount} coin qo'shildi.`);
        App.refresh();
      },
    });
  };

  Views.openGroupProfile = function (id) {
    const g = DB.group(id);
    if (!g) return;
    const role = Auth.role();
    const st = Auth.studentSelf();
    if (role === 'student' && (!st || st.groupId !== id)) return;
    if (role === 'teacher' && !Auth.ownsGroup(id)) {
      UI_.toast("Bu guruh sizga biriktirilmagan.", 'error');
      return;
    }
    const course = DB.course(g.courseId);
    const teacher = DB.teacher(g.teacherId);
    const stats = ECP.groupStats(id);
    const members = stats.members;
    const schedule = DB.raw('schedules').filter((s) => s.groupId === id);

    UI_.modal({
      title: 'Guruh ma’lumotlari',
      sub: g.name,
      size: 'lg',
      body: `<div class="flex flex-wrap items-center gap-4 rounded-2xl p-4 mb-4" style="background:var(--surface-2);border:1px solid var(--border)">
          <div style="width:52px;height:52px;border-radius:16px;display:grid;place-items:center;background:${course ? course.color : '#153D2B'}1f;color:${course ? course.color : '#153D2B'}">${UI_.icon('layers', 24)}</div>
          <div class="flex-1 min-w-0">
            <div class="text-[17px] font-extrabold">${esc(g.name)}</div>
            <div class="text-[12px]" style="color:var(--muted)">${esc(course ? course.name : '')} · ${esc(teacher ? teacher.firstName + ' ' + teacher.lastName : '')}</div>
          </div>
          ${UI_.statusBadge(g.status)}
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          ${[
            ['Xona', g.room + '-xona'],
            ["O'quvchilar", `${members.length} / ${g.capacity}`],
            ['Dars kunlari', g.days.map((d) => UI_.dayName(d)).join(', ')],
            ['Dars vaqti', g.time],
            ["O'rtacha davomat", stats.pct + '%'],
            ["Oylik to'lov", course ? UI_.money(course.monthlyFee || course.fee) : '—'],
          ]
            .map(
              ([k, v]) => `<div class="rounded-xl p-3" style="background:var(--surface-2);border:1px solid var(--border)">
                <div class="text-[10.5px] font-semibold uppercase tracking-wide" style="color:var(--muted)">${k}</div>
                <div class="text-[13px] font-medium mt-0.5">${esc(v)}</div>
              </div>`
            )
            .join('')}
        </div>
        <div class="mt-3">
          <div class="flex justify-between text-[11.5px] mb-1.5" style="color:var(--muted)"><span>Bandlik</span><span>${Math.round((members.length / g.capacity) * 100)}%</span></div>
          ${UI_.progress((members.length / g.capacity) * 100)}
        </div>
        <div class="mt-5">
          <div class="text-[12px] font-bold mb-2">Dars jadvali</div>
          <div class="flex flex-wrap gap-2">${schedule.map((s) => `<span class="chip">${UI_.dayName(s.day, true)} · ${s.startTime}–${s.endTime} · ${s.room}-xona</span>`).join('')}</div>
        </div>
        <div class="mt-5">
          <div class="flex items-center justify-between mb-2">
            <div class="text-[12px] font-bold">O'quvchilar (${members.length})</div>
          </div>
          ${
            members.length
              ? `<div class="space-y-1.5" style="max-height:220px;overflow:auto">${members
                  .map(
                    (s) => `<div class="flex items-center gap-3 rounded-lg px-2 py-1.5" data-pstudent="${s.id}" style="cursor:pointer">
                      ${UI_.avatar(s.firstName + ' ' + s.lastName, s.color, 'sm')}
                      <div class="min-w-0 flex-1"><div class="text-[12.5px] font-medium truncate">${esc(s.firstName + ' ' + s.lastName)}</div><div class="text-[10.5px]" style="color:var(--muted)">${esc(s.phone)}</div></div>
                      ${UI_.statusBadge(s.status)}
                    </div>`
                  )
                  .join('')}</div>`
              : `<div class="text-[12px] py-4 text-center" style="color:var(--muted)">Guruhda o'quvchilar yo'q.</div>`
          }
        </div>`,
      footer: `<button class="btn" data-close>Yopish</button>${role === 'admin' ? `<button class="btn btn-primary" data-gedit>${UI_.icon('pencil', 15)} Tahrirlash</button>` : ''}`,
      onMount(modal, close) {
        modal.querySelectorAll('[data-pstudent]').forEach((n) =>
          n.addEventListener('click', () => {
            close();
            setTimeout(() => Views.openStudentProfile(n.dataset.pstudent), 80);
          })
        );
        modal.querySelector('[data-gedit]')?.addEventListener('click', () => {
          close();
          setTimeout(() => Views.editGroup(id), 80);
        });
      },
    });
  };

  Views.openTeacherProfile = function (id) {
    const t = DB.teacher(id);
    if (!t) return;
    const role = Auth.role();
    const self = Auth.teacherSelf();
    if (role === 'student') {
      const st = Auth.studentSelf();
      const g = st ? DB.group(st.groupId) : null;
      if (!g || g.teacherId !== id) {
        UI_.toast("Bu o'qituvchi sizning guruhINGIZda dars bermaydi.", 'error');
        return;
      }
    }
    if (role === 'teacher' && (!self || self.id !== id)) {
      UI_.toast("Faqat o'z profilingizni ko'rishingiz mumkin.", 'error');
      return;
    }
    const groups = DB.teacherGroups(id);
    const totalStudents = groups.reduce((s, g) => s + DB.groupMembers(g.id).filter((x) => x.status === 'active').length, 0);
    const recs = DB.raw('attendance').filter((a) => a.teacherId === id);
    const present = recs.filter((r) => r.status === 'present' || r.status === 'late').length;
    const pct = recs.length ? Math.round((present / recs.length) * 100) : 0;
    const schedule = DB.raw('schedules').filter((s) => s.teacherId === id);
    const canEdit = role === 'admin';
    const account = DB.userByLinked('teacher', id);

    UI_.modal({
      title: "O'qituvchi profili",
      sub: t.subject,
      size: 'lg',
      body: `<div class="flex flex-wrap items-center gap-4 rounded-2xl p-4 mb-4" style="background:var(--surface-2);border:1px solid var(--border)">
          ${UI_.avatar(t.firstName + ' ' + t.lastName, t.color, 'lg')}
          <div class="flex-1 min-w-0">
            <div class="text-[17px] font-extrabold">${esc(t.firstName + ' ' + t.lastName)}</div>
            <div class="text-[12px]" style="color:var(--muted)">${esc(t.subject)} · ${esc(t.phone)}</div>
            <div class="mt-1.5">${UI_.statusBadge(t.status)}</div>
          </div>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          ${[
            ['Guruhlar', groups.length + ' ta'],
            ["O'quvchilar", totalStudents + ' ta'],
            ['Davomat', pct + '%'],
            ["Ish tajribasi", UI_.date(t.hireDate, 'short')],
          ]
            .map(
              ([k, v]) => `<div class="rounded-xl p-3" style="background:var(--surface-2);border:1px solid var(--border)"><div class="text-[10px] uppercase font-semibold" style="color:var(--muted)">${k}</div><div class="text-[14px] font-bold mt-1">${esc(v)}</div></div>`
            )
            .join('')}
        </div>
        ${
          canEdit
            ? `<div class="mt-4 grid gap-3 sm:grid-cols-2">
                <div class="rounded-xl p-3" style="background:var(--surface-2);border:1px solid var(--border)"><div class="text-[10.5px] uppercase font-semibold" style="color:var(--muted)">Oylik maosh</div><div class="text-[15px] font-bold mt-0.5">${UI_.money(t.salary)}</div></div>
                <div class="rounded-xl p-3" style="background:var(--surface-2);border:1px solid var(--border)"><div class="text-[10.5px] uppercase font-semibold" style="color:var(--muted)">Ma'lumoti</div><div class="text-[13px] font-medium mt-0.5">${esc(t.education || '—')}</div></div>
              </div>`
            : ''
        }
        ${canEdit ? `<div class="mt-4 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3" style="background:rgba(56,189,248,.07);border:1px solid rgba(56,189,248,.22)">
          <div><div class="text-[10.5px] uppercase font-semibold" style="color:var(--muted)">Mars hisob</div><div class="text-[13px] font-bold mt-0.5">Mars ID: ${esc(account?.loginId || '—')}</div></div>
          <button class="btn btn-sm" data-reset-account>Mars ID / Parol</button>
        </div>` : ''}
        <div class="mt-5">
          <div class="text-[12px] font-bold mb-2">Guruhlar</div>
          ${
            groups.length
              ? `<div class="space-y-1.5">${groups
                  .map((g) => {
                    const c = DB.course(g.courseId);
                    return `<div class="flex items-center gap-3 rounded-lg px-2 py-2" data-pgroup="${g.id}" style="cursor:pointer;background:var(--surface-2)">
                      <span style="width:3px;height:26px;border-radius:3px;background:${c ? c.color : '#22c55e'}"></span>
                      <div class="min-w-0 flex-1"><div class="text-[12.5px] font-semibold">${esc(g.name)}</div><div class="text-[10.5px]" style="color:var(--muted)">${esc(c ? c.name : '')} · ${DB.groupMembers(g.id).length} o'quvchi</div></div>
                      <span class="text-[11px]" style="color:var(--muted)">${esc(ECP.groupScheduleText(g))}</span>
                    </div>`;
                  })
                  .join('')}</div>`
              : '<div class="text-[12px] py-3 text-center" style="color:var(--muted)">Guruhlar biriktirilmagan.</div>'
          }
        </div>
        <div class="mt-5">
          <div class="text-[12px] font-bold mb-2">Dars jadvali</div>
          <div class="flex flex-wrap gap-2">${schedule.map((s) => `<span class="chip">${UI_.dayName(s.day, true)} · ${s.startTime} · ${DB.group(s.groupId)?.name} · ${s.room}</span>`).join('') || '<span class="text-[12px]" style="color:var(--muted)">Jadval mavjud emas.</span>'}</div>
        </div>`,
      footer: `<button class="btn" data-close>Yopish</button>${canEdit ? `<button class="btn btn-primary" data-tedit>${UI_.icon('pencil', 15)} Tahrirlash</button>` : ''}`,
      onMount(modal, close) {
        modal.querySelector('[data-reset-account]')?.addEventListener('click', () => {
          close();
          setTimeout(() => Views.resetAccountCredentials('teacher', id), 80);
        });
        modal.querySelectorAll('[data-pgroup]').forEach((n) =>
          n.addEventListener('click', () => {
            close();
            setTimeout(() => Views.openGroupProfile(n.dataset.pgroup), 80);
          })
        );
        modal.querySelector('[data-tedit]')?.addEventListener('click', () => {
          close();
          setTimeout(() => Views.editTeacher(id), 80);
        });
      },
    });
  };

  /* ======================= ROLE-AWARE ROUTES =======================
     Some routes share a name across roles (dashboard, students, groups,
     attendance, homework, payments) but look different for each role.
     Each role module registers its own implementation under Views.byRole
     and these shared route objects dispatch by the signed-in user's role. */
  Views.byRole = Views.byRole || {};

  function pickRoleView(route) {
    const map = Views.byRole[route] || {};
    return map[Auth.role()] || null;
  }

  [
    'dashboard',
    'students',
    'groups',
    'attendance',
    'homework',
    'payments',
    'shop',
    'grades',
    'teachers',
    'courses',
    'finance',
    'logs',
    'settings',
  ].forEach((route) => {
    Views[route] = {
      get title() {
        const v = pickRoleView(route);
        return v ? v.title : 'Boshqaruv';
      },
      render() {
        const v = pickRoleView(route);
        if (!v) {
          return `<div class="page-head"><div><h1 class="page-title">Modul topilmadi</h1><p class="page-sub">Bu bo'lim hozircha mavjud emas.</p></div></div>`;
        }
        return v.render();
      },
      mount(el) {
        const v = pickRoleView(route);
        if (v && v.mount) v.mount(el);
      },
    };
  });
})();
