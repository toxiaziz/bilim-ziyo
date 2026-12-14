/* ============================================================
   Administrator views
   dashboard, students, teachers, groups, courses, attendance,
   payments, finance, homework, logs, settings
   ============================================================ */
(function () {
  'use strict';

  window.Views = window.Views || {};
  Views.byRole = Views.byRole || {};

  const UI_ = window.UI;
  const esc = UI_.escape;
  const ECP = window.ECP;
  const reg = (route, role, view) => {
    Views.byRole[route] = Views.byRole[route] || {};
    Views.byRole[route][role] = view;
  };

  /* ======================= state ======================= */
  const S = {
    students: { q: '', group: 'all', status: 'all', page: 1 },
    teachers: { q: '', status: 'all' },
    groups: { q: '', status: 'all' },
    courses: { q: '' },
    att: { groupId: null, date: DB.iso(new Date()), marks: {} },
    payments: { q: '', month: ECP.currentMonth(), method: 'all', page: 1 },
    finance: { month: ECP.currentMonth() },
    homework: { group: 'all' },
    logs: { q: '', page: 1 },
  };

  /* ======================= helpers ======================= */
  const PER = 10;

  function prevMonthKey() {
    const d = new Date();
    return DB.monthKey(new Date(d.getFullYear(), d.getMonth() - 1, 1));
  }

  function monthOptions() {
    return ECP.lastMonths(6)
      .slice()
      .reverse()
      .map((m) => ({ value: m.key, label: UI_.monthLabel(m.key) }));
  }

  function groupSelectOptions(includeAll) {
    const groups = DB.raw('groups').slice().sort((a, b) => a.name.localeCompare(b.name));
    const opts = groups.map((g) => ({ value: g.id, label: g.name }));
    if (includeAll) opts.unshift({ value: 'all', label: 'Barcha guruhlar' });
    return opts;
  }

  function scopedGroups() {
    if (Auth.role() === 'teacher') return DB.teacherGroups(Auth.current().linkedId);
    return DB.raw('groups');
  }

  function statCard(o) {
    return `<div class="stat-card">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <div class="stat-label">${esc(o.label)}</div>
          <div class="stat-value">${o.value}${o.unit ? ` <small>${o.unit}</small>` : ''}</div>
        </div>
        <div class="stat-icon" style="--tint:${o.tint || '#22c55e'}">${UI_.icon(o.icon || 'activity')}</div>
      </div>
      <div class="stat-foot">${o.foot || ''}</div>
    </div>`;
  }

  function trendBadge(pct) {
    if (!isFinite(pct)) return '';
    const up = pct >= 0;
    return `<span class="trend ${up ? 'up' : 'down'}">${UI_.icon(up ? 'arrow-up-right' : 'arrow-down-right', 12)} ${Math.abs(pct)}%</span>`;
  }

  function attendancePctMap() {
    const map = {};
    DB.raw('attendance').forEach((a) => {
      const r = (map[a.studentId] = map[a.studentId] || { total: 0, ok: 0 });
      r.total++;
      if (a.status === 'present' || a.status === 'late') r.ok++;
    });
    return map;
  }

  function methodOptions() {
    return ['Naqd', 'Plastik karta', "Bank o'tkazmasi", 'Click', 'Payme'].map((m) => ({ value: m, label: m }));
  }

  function activeStudents() {
    return DB.raw('students').filter((s) => s.status === 'active');
  }

  /* ======================= DASHBOARD ======================= */
  reg('dashboard', 'admin', {
    title: 'Boshqaruv paneli',
    render() {
      const month = ECP.currentMonth();
      const prev = prevMonthKey();
      const students = DB.raw('students');
      const active = students.filter((s) => s.status === 'active');
      const groups = DB.raw('groups');
      const teachers = DB.raw('teachers');
      const revenue = ECP.monthlyRevenue(month);
      const prevRevenue = ECP.monthlyRevenue(prev);
      const growth = prevRevenue ? Math.round(((revenue - prevRevenue) / prevRevenue) * 100) : 0;

      const monthRecs = DB.raw('attendance').filter((a) => String(a.date).slice(0, 7) === month);
      const present = monthRecs.filter((a) => a.status === 'present' || a.status === 'late').length;
      const attPct = monthRecs.length ? Math.round((present / monthRecs.length) * 100) : 0;

      const debts = ECP.debtors();
      const debtSum = debts.reduce((s, d) => s + d.due, 0);
      const lessons = ECP.todayLessons();

      const recentLogs = DB.raw('logs')
        .slice()
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 6);

      const topDebtors = debts.sort((a, b) => b.due - a.due).slice(0, 5);

      return `
        <div class="page-head">
          <div>
            <h1 class="page-title">Boshqaruv paneli</h1>
            <p class="page-sub">${esc(DB.settings().centerName)} · ${UI_.date(new Date())} holatiga umumiy ko'rsatkichlar</p>
          </div>
          <div class="page-actions">
            <button class="btn" id="dashAnn">${UI_.icon('megaphone')} E'lon</button>
            <button class="btn btn-primary" id="dashAddStudent">${UI_.icon('user-plus')} Yangi o'quvchi</button>
          </div>
        </div>

        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-5">
          ${statCard({ label: "Faol o'quvchilar", value: UI_.num(active.length), unit: `/ ${students.length}`, icon: 'users', tint: '#22C55E', foot: `<span class="trend up">${UI_.icon('user-check', 12)} ${students.filter((s) => s.status === 'inactive').length} nofaol</span>` })}
          ${statCard({ label: "Oylik tushum", value: UI_.compact(revenue), unit: 'UZS', icon: 'wallet', tint: '#0EA5E9', foot: `${trendBadge(growth)} o'tgan oyga nisbatan` })}
          ${statCard({ label: 'Davomat (oy)', value: attPct + '%', icon: 'calendar-check-2', tint: '#8B5CF6', foot: `${UI_.num(monthRecs.length)} ta yozuv asosida` })}
          ${statCard({ label: 'Qarzdorlik', value: UI_.compact(debtSum), unit: 'UZS', icon: 'alert-triangle', tint: '#EF4444', foot: `${debts.length} ta o'quvchi to'lamagan` })}
        </div>

        <div class="grid gap-5 lg:grid-cols-3 mb-5">
          <div class="card lg:col-span-2">
            <div class="card-head">
              <div><div class="card-title">Moliyaviy dinamika</div><div class="card-sub">Oxirgi 6 oy tushum va xarajatlar</div></div>
              <a class="btn btn-sm" href="#/finance">Batafsil ${UI_.icon('arrow-right', 14)}</a>
            </div>
            <div class="p-4" style="height:300px"><canvas id="revChart"></canvas></div>
          </div>
          <div class="card">
            <div class="card-head">
              <div><div class="card-title">Kurslar bo'yicha</div><div class="card-sub">Faol o'quvchilar taqsimoti</div></div>
            </div>
            <div class="p-4" style="height:236px"><canvas id="courseChart"></canvas></div>
            <div class="px-4 pb-4 flex items-center justify-between text-[12px] muted">
              <span>${groups.filter((g) => g.status === 'active').length} ta faol guruh</span>
              <span>${teachers.length} ta o'qituvchi</span>
            </div>
          </div>
        </div>

        <div class="grid gap-5 lg:grid-cols-2 mb-5">
          <div class="card">
            <div class="card-head">
              <div><div class="card-title">Bugungi darslar</div><div class="card-sub">${UI_.dayName(new Date().getDay())} · ${lessons.length} ta dars</div></div>
              <a class="btn btn-sm" href="#/schedule">Jadval ${UI_.icon('arrow-right', 14)}</a>
            </div>
            <div class="p-4">
              ${
                lessons.length
                  ? `<div class="divide-list">${lessons
                      .map((l) => {
                        const g = DB.group(l.groupId);
                        const c = DB.course(l.courseId);
                        const t = DB.teacher(l.teacherId);
                        return `<div class="flex items-center gap-3 py-2.5" data-lesson-group="${l.groupId}" style="cursor:pointer">
                          <div style="width:4px;height:36px;border-radius:4px;background:${c ? c.color : '#22c55e'}"></div>
                          <div class="min-w-0 flex-1">
                            <div class="text-[13px] font-semibold truncate">${esc(g ? g.name : '')}</div>
                            <div class="text-[11.5px] muted truncate">${esc(t ? t.firstName + ' ' + t.lastName : '')} · ${esc(l.room)}-xona</div>
                          </div>
                          <div class="text-[12px] font-semibold mono">${l.startTime}–${l.endTime}</div>
                        </div>`;
                      })
                      .join('')}</div>`
                  : UI_.empty({ icon: 'calendar-x', title: "Bugun dars yo'q", text: "Dam olish kuni bo'lishi mumkin." })
              }
            </div>
          </div>

          <div class="card">
            <div class="card-head">
              <div><div class="card-title">Eng katta qarzdorlar</div><div class="card-sub">Joriy oy uchun to'lanmagan summalar</div></div>
              <a class="btn btn-sm" href="#/payments">To'lovlar ${UI_.icon('arrow-right', 14)}</a>
            </div>
            <div class="p-4">
              ${
                topDebtors.length
                  ? `<div class="divide-list">${topDebtors
                      .map(
                        (d) => `<div class="flex items-center gap-3 py-2.5" data-student-open="${d.student.id}" style="cursor:pointer">
                          ${UI_.avatar(d.student.firstName + ' ' + d.student.lastName, d.student.color, 'sm')}
                          <div class="min-w-0 flex-1">
                            <div class="text-[13px] font-semibold truncate">${esc(d.student.firstName + ' ' + d.student.lastName)}</div>
                            <div class="text-[11.5px] muted">${esc(DB.group(d.student.groupId)?.name || '')}</div>
                          </div>
                          <div class="text-[12.5px] font-bold" style="color:#dc2626">${UI_.money(d.due)}</div>
                        </div>`
                      )
                      .join('')}</div>`
                  : UI_.empty({ icon: 'check-circle', title: "Qarzdorlar yo'q", text: "Barcha o'quvchilar joriy oyni to'lagan." })
              }
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div><div class="card-title">So'nggi faoliyat</div><div class="card-sub">Tizimda amalga oshirilgan oxirgi amallar</div></div>
            <a class="btn btn-sm" href="#/logs">Barchasi ${UI_.icon('arrow-right', 14)}</a>
          </div>
          <div class="divide-list px-4 pb-2">
            ${recentLogs
              .map(
                (l) => `<div class="flex items-center gap-3 py-3">
                  <div class="stat-icon" style="--tint:#0EA5E9;width:32px;height:32px;border-radius:10px">${UI_.icon('history', 15)}</div>
                  <div class="min-w-0 flex-1">
                    <div class="text-[12.5px] font-semibold truncate">${esc(l.action)}</div>
                    <div class="text-[11px] muted truncate">${esc(l.userName)} · ${esc(l.detail || '')}</div>
                  </div>
                  <div class="text-[11px] muted whitespace-nowrap">${UI_.timeAgo(l.createdAt)}</div>
                </div>`
              )
              .join('')}
          </div>
        </div>`;
    },
    mount(el) {
      const theme = UI_.chartTheme();
      const months = ECP.lastMonths(6);

      const revCtx = el.querySelector('#revChart');
      if (revCtx && window.Chart) {
        UI_.trackChart(
          new Chart(revCtx, {
            type: 'line',
            data: {
              labels: months.map((m) => m.label),
              datasets: [
                {
                  label: 'Tushum',
                  data: months.map((m) => ECP.monthlyRevenue(m.key)),
                  borderColor: '#22C55E',
                  backgroundColor: 'rgba(34,197,94,.14)',
                  fill: true,
                  tension: 0.35,
                  borderWidth: 2.5,
                  pointRadius: 0,
                },
                {
                  label: 'Xarajat',
                  data: months.map((m) => ECP.monthlyExpenses(m.key)),
                  borderColor: '#94a3b8',
                  borderDash: [5, 4],
                  tension: 0.35,
                  borderWidth: 2,
                  pointRadius: 0,
                },
              ],
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              plugins: {
                legend: { labels: { color: theme.text, boxWidth: 10, usePointStyle: true, font: { size: 11 } } },
                tooltip: { backgroundColor: theme.tooltipBg, titleColor: theme.tooltipText, bodyColor: theme.tooltipText, callbacks: { label: (c) => ` ${c.dataset.label}: ${UI_.money(c.parsed.y)}` } },
              },
              scales: {
                x: { grid: { display: false }, ticks: { color: theme.text, font: { size: 11 } } },
                y: { grid: { color: theme.grid }, ticks: { color: theme.text, font: { size: 11 }, callback: (v) => UI_.compact(v) } },
              },
            },
          })
        );
      }

      const courseCtx = el.querySelector('#courseChart');
      if (courseCtx && window.Chart) {
        const active = activeStudents();
        const courses = DB.raw('courses');
        const data = courses.map((c) => active.filter((s) => (DB.studentCourse(s.id) || {}).id === c.id).length);
        UI_.trackChart(
          new Chart(courseCtx, {
            type: 'doughnut',
            data: {
              labels: courses.map((c) => c.name),
              datasets: [{ data, backgroundColor: courses.map((c) => c.color), borderWidth: 0, hoverOffset: 6 }],
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              cutout: '62%',
              plugins: {
                legend: { position: 'bottom', labels: { color: theme.text, boxWidth: 8, usePointStyle: true, font: { size: 10.5 }, padding: 10 } },
                tooltip: { backgroundColor: theme.tooltipBg, titleColor: theme.tooltipText, bodyColor: theme.tooltipText },
              },
            },
          })
        );
      }

      el.querySelector('#dashAddStudent')?.addEventListener('click', () => Views.addStudent());
      el.querySelector('#dashAnn')?.addEventListener('click', () => App.go('announcements'));
      el.querySelectorAll('[data-student-open]').forEach((n) =>
        n.addEventListener('click', () => Views.openStudentProfile(n.dataset.studentOpen))
      );
      el.querySelectorAll('[data-lesson-group]').forEach((n) =>
        n.addEventListener('click', () => Views.openGroupProfile(n.dataset.lessonGroup))
      );
    },
  });

  /* ======================= STUDENTS ======================= */
  function filteredStudents() {
    const q = S.students.q.trim().toLowerCase();
    return DB.raw('students')
      .filter((s) => {
        if (S.students.group !== 'all' && s.groupId !== S.students.group) return false;
        if (S.students.status !== 'all' && s.status !== S.students.status) return false;
        if (q && !`${s.firstName} ${s.lastName} ${s.phone} ${s.parentName}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
  }

  function studentColumns(pctMap) {
    const month = ECP.currentMonth();
    return [
      {
        head: "O'quvchi",
        cell: (s) => `<div class="flex items-center gap-3">
            ${UI_.avatar(s.firstName + ' ' + s.lastName, s.color, 'sm')}
            <div class="min-w-0"><div class="text-[13px] font-semibold truncate">${esc(s.firstName + ' ' + s.lastName)}</div>
            <div class="text-[11px] muted">${esc(s.phone)}</div></div>
          </div>`,
        exportValue: (s) => `${s.firstName} ${s.lastName}`,
      },
      { head: 'Guruh', cell: (s) => esc(DB.group(s.groupId)?.name || '—'), exportValue: (s) => DB.group(s.groupId)?.name || '' },
      { head: 'Kurs', cell: (s) => esc(DB.course(DB.group(s.groupId)?.courseId)?.name || '—'), exportValue: (s) => DB.course(DB.group(s.groupId)?.courseId)?.name || '' },
      { head: 'Holat', cell: (s) => UI_.statusBadge(s.status), exportValue: (s) => (s.status === 'active' ? 'Faol' : 'Nofaol') },
      {
        head: 'Davomat',
        align: 'right',
        cell: (s) => {
          const r = pctMap[s.id];
          const pct = r && r.total ? Math.round((r.ok / r.total) * 100) : 0;
          return `<span class="font-semibold" style="color:${pct >= 85 ? '#16a34a' : pct >= 70 ? '#d97706' : '#dc2626'}">${pct}%</span>`;
        },
        exportValue: (s) => {
          const r = pctMap[s.id];
          return r && r.total ? Math.round((r.ok / r.total) * 100) + '%' : '0%';
        },
      },
      {
        head: 'Qarz',
        align: 'right',
        cell: (s) => {
          const st = ECP.monthStatus(s.id, month);
          return st.due > 0 ? `<span class="font-semibold" style="color:#dc2626">${UI_.money(st.due)}</span>` : `<span class="muted">—</span>`;
        },
        exportValue: (s) => ECP.monthStatus(s.id, month).due,
      },
      {
        head: '',
        align: 'right',
        cell: (s) => `<div class="row-actions">
            <button class="icon-btn" style="width:30px;height:30px" data-sedit="${s.id}" title="Tahrirlash">${UI_.icon('pencil', 14)}</button>
            <button class="icon-btn" style="width:30px;height:30px;color:#dc2626" data-sdel="${s.id}" title="O'chirish">${UI_.icon('trash-2', 14)}</button>
          </div>`,
      },
    ];
  }

  reg('students', 'admin', {
    title: "O'quvchilar",
    render() {
      const pctMap = attendancePctMap();
      const all = filteredStudents();
      const total = all.length;
      const page = Math.min(S.students.page, Math.max(1, Math.ceil(total / PER)));
      const rows = all.slice((page - 1) * PER, page * PER);
      const columns = studentColumns(pctMap);

      return `
        <div class="page-head">
          <div><h1 class="page-title">O'quvchilar</h1><p class="page-sub">${UI_.num(total)} ta o'quvchi · ${UI_.num(DB.raw('students').filter((s) => s.status === 'active').length)} faol</p></div>
          <div class="page-actions">
            <button class="btn" id="expExcel">${UI_.icon('file-spreadsheet')} Excel</button>
            <button class="btn" id="expPdf">${UI_.icon('file-text')} PDF</button>
            <button class="btn btn-primary" id="addStudent">${UI_.icon('user-plus')} Yangi o'quvchi</button>
          </div>
        </div>

        <div class="card mb-5">
          <div class="card-pad flex flex-wrap gap-3 items-end">
            <div class="field" style="min-width:220px;flex:1">
              <label class="label">Qidiruv</label>
              <input class="input" id="sq" value="${esc(S.students.q)}" placeholder="Ism, familiya yoki telefon..." />
            </div>
            <div class="field" style="min-width:170px">
              <label class="label">Guruh</label>
              <select class="select" id="sgroup">
                <option value="all">Barcha guruhlar</option>
                ${groupSelectOptions(false).map((o) => `<option value="${o.value}" ${S.students.group === o.value ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
              </select>
            </div>
            <div class="field" style="min-width:150px">
              <label class="label">Holat</label>
              <select class="select" id="sstatus">
                <option value="all">Barchasi</option>
                <option value="active" ${S.students.status === 'active' ? 'selected' : ''}>Faol</option>
                <option value="inactive" ${S.students.status === 'inactive' ? 'selected' : ''}>Nofaol</option>
              </select>
            </div>
            <button class="btn" id="sreset">Tozalash</button>
          </div>
        </div>

        <div class="card">
          ${UI_.table({ columns, rows })}
          ${UI_.pager(total, page, PER)}
        </div>`;
    },
    mount(el) {
      const refresh = () => App.refresh();
      const q = el.querySelector('#sq');
      q?.addEventListener(
        'input',
        UI_.debounce(() => {
          S.students.q = q.value;
          S.students.page = 1;
          refresh();
        }, 260)
      );
      el.querySelector('#sgroup')?.addEventListener('change', (e) => {
        S.students.group = e.target.value;
        S.students.page = 1;
        refresh();
      });
      el.querySelector('#sstatus')?.addEventListener('change', (e) => {
        S.students.status = e.target.value;
        S.students.page = 1;
        refresh();
      });
      el.querySelector('#sreset')?.addEventListener('click', () => {
        S.students = { q: '', group: 'all', status: 'all', page: 1 };
        refresh();
      });
      el.querySelectorAll('[data-page]').forEach((b) =>
        b.addEventListener('click', () => {
          S.students.page = Number(b.dataset.page);
          refresh();
        })
      );
      el.querySelectorAll('[data-row-id]').forEach((row) => {
        row.style.cursor = 'pointer';
        row.addEventListener('click', (e) => {
          if (e.target.closest('[data-sedit]') || e.target.closest('[data-sdel]')) return;
          Views.openStudentProfile(row.dataset.rowId);
        });
      });
      el.querySelectorAll('[data-sedit]').forEach((b) =>
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          Views.editStudent(b.dataset.sedit);
        })
      );
      el.querySelectorAll('[data-sdel]').forEach((b) =>
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          Views.deleteStudent(b.dataset.sdel);
        })
      );
      el.querySelector('#addStudent')?.addEventListener('click', () => Views.addStudent());

      const exportRows = filteredStudents();
      const columns = studentColumns(attendancePctMap());
      el.querySelector('#expExcel')?.addEventListener('click', () =>
        UI_.exportExcel('oquvchilar-' + DB.iso(new Date()), columns, exportRows)
      );
      el.querySelector('#expPdf')?.addEventListener('click', () =>
        UI_.exportPDF('oquvchilar-' + DB.iso(new Date()), "O'quvchilar ro'yxati", columns, exportRows)
      );
    },
  });

  Views.addStudent = function () {
    UI_.formModal({
      title: "Yangi o'quvchi",
      sub: "O'quvchi ma'lumotlari va tizim hisobi birga yaratiladi",
      size: 'lg',
      submitText: "Qo'shish",
      fields: [
        { name: 'firstName', label: 'Ism', required: true, placeholder: 'Aziz' },
        { name: 'lastName', label: 'Familiya', required: true, placeholder: 'Karimov' },
        { name: 'loginId', label: 'Login / Mars ID', required: true, placeholder: '990000118', inputmode: 'text', hint: 'Email o’rnida login sifatida ishlatiladi', validate: (val) => { const used = DB.one('users', (u) => String(u.loginId || '').toLowerCase() === val.toLowerCase()); return used ? 'Bu login band.' : (val.length < 3 ? 'Login kamida 3 belgidan iborat bo‘lsin.' : null); } },
        { name: 'password', label: 'Parol', required: true, type: 'password', value: 'student123', validate: (val) => val.length < 4 ? 'Parol kamida 4 belgidan iborat bo‘lsin.' : null },
        { name: 'phone', label: 'Telefon', required: true, value: '+998 ', placeholder: '+998 90 000 00 00' },
        { name: 'parentName', label: 'Ota-ona ismi', required: true, placeholder: 'Karim Karimov' },
        { name: 'parentPhone', label: 'Ota-ona telefoni', value: '+998 ' },
        { name: 'birthDate', label: "Tug'ilgan sana", type: 'date' },
        { name: 'groupId', label: 'Guruh', type: 'select', options: groupSelectOptions(false), required: true },
        { name: 'status', label: 'Holat', type: 'select', options: [{ value: 'active', label: 'Faol' }, { value: 'inactive', label: 'Nofaol' }] },
        { name: 'address', label: 'Manzil', colSpan: 2, placeholder: 'Toshkent sh., Chilonzor tumani' },
        { name: 'note', label: 'Izoh', type: 'textarea', colSpan: 2 },
      ],
      onSubmit(data) {
        const g = DB.group(data.groupId);
        if (!g) {
          UI_.toast('Guruhni tanlang.', 'error');
          return false;
        }
        const color = window.DB_COLORS[DB.raw('students').length % window.DB_COLORS.length];
        const student = DB.insert('students', {
          firstName: data.firstName,
          lastName: data.lastName,
          gender: 'm',
          groupId: data.groupId,
          phone: data.phone,
          parentName: data.parentName,
          parentPhone: data.parentPhone,
          birthDate: data.birthDate,
          regDate: DB.iso(new Date()),
          status: data.status || 'active',
          address: data.address,
          note: data.note,
          color,
        });
        let slug = `${data.firstName}.${data.lastName}`.toLowerCase().replace(/[^a-z0-9.]/g, '');
        if (slug.replace(/\./g, '').length < 2) slug = 'student';
        let email = slug + '@bilimziyo.uz';
        let n = 2;
        while (DB.one('users', (u) => u.email === email)) {
          email = slug + n + '@bilimziyo.uz';
          n++;
        }
        DB.insert('users', {
          name: data.firstName + ' ' + data.lastName,
          email,
          loginId: data.loginId,
          password: DB.hashPassword(data.password),
          role: 'student',
          phone: data.phone,
          status: student.status,
          linkedId: student.id,
          color,
          createdAt: student.regDate,
        });
        DB.log("Yangi o'quvchi qo'shildi", `${student.firstName} ${student.lastName} (${g.name})`);
        DB.notifyRole('admin', 'student', "Yangi o'quvchi", `${student.firstName} ${student.lastName} ro'yxatga olindi.`, '#/students');
        UI_.toast(`Hisob: ${data.loginId} · Parol: ${data.password}`, 'success');
        App.refresh();
      },
    });
  };

  Views.editStudent = function (id) {
    const st = DB.student(id);
    if (!st) return;
    UI_.formModal({
      title: "O'quvchini tahrirlash",
      sub: `${st.firstName} ${st.lastName}`,
      size: 'lg',
      submitText: 'Saqlash',
      fields: [
        { name: 'firstName', label: 'Ism', required: true, value: st.firstName },
        { name: 'lastName', label: 'Familiya', required: true, value: st.lastName },
        { name: 'loginId', label: 'Login / Mars ID', required: true, value: (DB.userByLinked('student', id) || {}).loginId || '', validate: (val) => { const used = DB.one('users', (u) => u.role === 'student' && u.linkedId !== id && String(u.loginId || '').toLowerCase() === val.toLowerCase()); return used ? 'Bu login band.' : null; } },
        { name: 'password', label: 'Yangi parol', type: 'password', placeholder: 'O‘zgarmasa bo‘sh qoldiring', hint: '4 belgidan kam bo‘lmasin', validate: (val) => val && val.length < 4 ? 'Parol kamida 4 belgidan iborat bo‘lsin.' : null },
        { name: 'phone', label: 'Telefon', required: true, value: st.phone },
        { name: 'parentName', label: 'Ota-ona ismi', value: st.parentName },
        { name: 'parentPhone', label: 'Ota-ona telefoni', value: st.parentPhone },
        { name: 'birthDate', label: "Tug'ilgan sana", type: 'date', value: st.birthDate },
        { name: 'groupId', label: 'Guruh', type: 'select', options: groupSelectOptions(false), value: st.groupId, required: true },
        { name: 'status', label: 'Holat', type: 'select', options: [{ value: 'active', label: 'Faol' }, { value: 'inactive', label: 'Nofaol' }], value: st.status },
        { name: 'address', label: 'Manzil', colSpan: 2, value: st.address },
        { name: 'note', label: 'Izoh', type: 'textarea', colSpan: 2, value: st.note },
      ],
      onSubmit(data) {
        DB.update('students', id, {
          firstName: data.firstName,
          lastName: data.lastName,
          phone: data.phone,
          parentName: data.parentName,
          parentPhone: data.parentPhone,
          birthDate: data.birthDate,
          groupId: data.groupId,
          status: data.status,
          address: data.address,
          note: data.note,
        });
        const user = DB.one('users', (u) => u.role === 'student' && u.linkedId === id);
        if (user) {
          const patch = { name: data.firstName + ' ' + data.lastName, phone: data.phone, status: data.status, loginId: data.loginId };
          if (data.password) patch.password = DB.hashPassword(data.password);
          DB.update('users', user.id, patch);
        }
        DB.log("O'quvchi ma'lumotlari yangilandi", `${data.firstName} ${data.lastName}`);
        UI_.toast("Ma'lumotlar saqlandi.");
        App.refresh();
      },
    });
  };

  Views.deleteStudent = async function (id) {
    const st = DB.student(id);
    if (!st) return;
    const ok = await UI_.confirm({
      title: "O'quvchini o'chirish",
      message: `${st.firstName} ${st.lastName} va unga tegishli davomat, baholar va to'lovlar butunlay o'chiriladi.`,
      confirmText: "O'chirish",
    });
    if (!ok) return;
    DB.removeWhere('attendance', (a) => a.studentId === id);
    DB.removeWhere('grades', (g) => g.studentId === id);
    DB.removeWhere('payments', (p) => p.studentId === id);
    DB.removeWhere('users', (u) => u.role === 'student' && u.linkedId === id);
    DB.remove('students', id);
    DB.log("O'quvchi o'chirildi", `${st.firstName} ${st.lastName}`);
    UI_.toast("O'quvchi o'chirildi.", 'info');
    App.refresh();
  };

  /* ======================= TEACHERS ======================= */
  reg('teachers', 'admin', {
    title: "O'qituvchilar",
    render() {
      const q = S.teachers.q.trim().toLowerCase();
      const rows = DB.raw('teachers')
        .filter((t) => {
          if (S.teachers.status !== 'all' && t.status !== S.teachers.status) return false;
          if (q && !`${t.firstName} ${t.lastName} ${t.subject} ${t.phone}`.toLowerCase().includes(q)) return false;
          return true;
        })
        .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));

      return `
        <div class="page-head">
          <div><h1 class="page-title">O'qituvchilar</h1><p class="page-sub">${rows.length} ta o'qituvchi</p></div>
          <div class="page-actions">
            <div class="field" style="min-width:220px">
              <input class="input" id="tq" value="${esc(S.teachers.q)}" placeholder="Ism yoki fan bo'yicha qidirish..." />
            </div>
            <button class="btn btn-primary" id="addTeacher">${UI_.icon('user-plus')} Yangi o'qituvchi</button>
          </div>
        </div>
        ${
          rows.length
            ? `<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">${rows
                .map((t) => {
                  const groups = DB.teacherGroups(t.id);
                  const studentsCount = groups.reduce((s, g) => s + DB.groupMembers(g.id).filter((x) => x.status === 'active').length, 0);
                  const recs = DB.raw('attendance').filter((a) => a.teacherId === t.id);
                  const ok = recs.filter((r) => r.status === 'present' || r.status === 'late').length;
                  const pct = recs.length ? Math.round((ok / recs.length) * 100) : 0;
                  return `<article class="card card-pad hover-lift" data-teacher="${t.id}" style="cursor:pointer">
                    <div class="flex items-start gap-3">
                      ${UI_.avatar(t.firstName + ' ' + t.lastName, t.color, 'lg')}
                      <div class="min-w-0 flex-1">
                        <div class="text-[14px] font-bold truncate">${esc(t.firstName + ' ' + t.lastName)}</div>
                        <div class="text-[11.5px] muted truncate">${esc(t.subject)}</div>
                        <div class="mt-1.5">${UI_.statusBadge(t.status)}</div>
                      </div>
                      <div class="flex gap-1">
                        <button class="icon-btn" style="width:28px;height:28px" data-tedit="${t.id}" title="Tahrirlash">${UI_.icon('pencil', 13)}</button>
                        <button class="icon-btn" style="width:28px;height:28px;color:#dc2626" data-tdel="${t.id}" title="O'chirish">${UI_.icon('trash-2', 13)}</button>
                      </div>
                    </div>
                    <div class="grid grid-cols-3 gap-2 mt-4 text-center">
                      <div><div class="text-[16px] font-extrabold">${groups.length}</div><div class="text-[10.5px] muted">Guruh</div></div>
                      <div><div class="text-[16px] font-extrabold">${studentsCount}</div><div class="text-[10.5px] muted">O'quvchi</div></div>
                      <div><div class="text-[16px] font-extrabold">${pct}%</div><div class="text-[10.5px] muted">Davomat</div></div>
                    </div>
                    <div class="mt-3 pt-3 flex items-center justify-between text-[11.5px] muted" style="border-top:1px solid var(--border)">
                      <span>${esc(t.phone)}</span>
                      <span>${UI_.money(t.salary)}</span>
                    </div>
                  </article>`;
                })
                .join('')}</div>`
            : UI_.empty({ icon: 'graduation-cap', title: "O'qituvchilar topilmadi", text: "Qidiruvni o'zgartirib ko'ring yoki yangi o'qituvchi qo'shing." })
        }`;
    },
    mount(el) {
      const q = el.querySelector('#tq');
      q?.addEventListener(
        'input',
        UI_.debounce(() => {
          S.teachers.q = q.value;
          App.refresh();
        }, 260)
      );
      el.querySelector('#addTeacher')?.addEventListener('click', () => Views.addTeacher());
      el.querySelectorAll('[data-teacher]').forEach((n) => {
        n.addEventListener('click', (e) => {
          if (e.target.closest('[data-tedit]') || e.target.closest('[data-tdel]')) return;
          Views.openTeacherProfile(n.dataset.teacher);
        });
      });
      el.querySelectorAll('[data-tedit]').forEach((b) =>
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          Views.editTeacher(b.dataset.tedit);
        })
      );
      el.querySelectorAll('[data-tdel]').forEach((b) =>
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          Views.deleteTeacher(b.dataset.tdel);
        })
      );
    },
  });

  function teacherFields(t) {
    const courses = DB.raw('courses').map((c) => ({ value: c.id, label: c.name }));
    const user = t ? DB.userByLinked('teacher', t.id) : null;
    const assignedGroup = t ? DB.raw('groups').find((g) => g.teacherId === t.id) : null;
    const groups = DB.raw('groups').map((g) => ({ value: g.id, label: g.name }));
    groups.unshift({ value: '', label: 'Guruhsiz' });
    return [
      { name: 'firstName', label: 'Ism', required: true, value: t ? t.firstName : '' },
      { name: 'lastName', label: 'Familiya', required: true, value: t ? t.lastName : '' },
      { name: 'loginId', label: 'Login / Mars ID', required: true, value: user ? user.loginId || '' : '', placeholder: '990000118', hint: 'Email o’rnida login sifatida ishlatiladi', validate: (val) => { const used = DB.one('users', (u) => u.role === 'teacher' && (!t || u.linkedId !== t.id) && String(u.loginId || '').toLowerCase() === val.toLowerCase()); return used ? 'Bu login band.' : (val.length < 3 ? 'Login kamida 3 belgidan iborat bo‘lsin.' : null); } },
      { name: 'password', label: t ? 'Yangi parol' : 'Parol', required: !t, type: 'password', value: t ? '' : 'teacher123', placeholder: t ? 'O‘zgarmasa bo‘sh qoldiring' : '', hint: t ? '4 belgidan kam bo‘lmasin' : '', validate: (val) => val && val.length < 4 ? 'Parol kamida 4 belgidan iborat bo‘lsin.' : null },
      { name: 'phone', label: 'Telefon', required: true, value: t ? t.phone : '+998 ' },
      { name: 'subject', label: 'Fan', required: true, value: t ? t.subject : '' },
      { name: 'groupId', label: 'Biriktiriladigan guruh', type: 'select', options: groups, value: assignedGroup ? assignedGroup.id : '' },
      { name: 'salary', label: 'Oylik maosh (UZS)', type: 'number', min: 0, step: 50000, value: t ? t.salary : '' },
      { name: 'hireDate', label: 'Ishga kirgan sana', type: 'date', value: t ? t.hireDate : DB.iso(new Date()) },
      { name: 'education', label: "Ma'lumoti", type: 'select', options: [{ value: 'Oliy', label: 'Oliy' }, { value: "O'rta maxsus", label: "O'rta maxsus" }, { value: "O'rta", label: "O'rta" }], value: t ? t.education : 'Oliy' },
      { name: 'status', label: 'Holat', type: 'select', options: [{ value: 'active', label: 'Faol' }, { value: 'inactive', label: 'Nofaol' }], value: t ? t.status : 'active' },
      { name: 'address', label: 'Manzil', colSpan: 2, value: t ? t.address : '' },
      { name: 'bio', label: 'Tavsif', type: 'textarea', colSpan: 2, value: t ? t.bio : '' },
    ];
  }

  Views.addTeacher = function () {
    UI_.formModal({
      title: "Yangi o'qituvchi",
      sub: "O'qituvchi profili va tizim hisobi yaratiladi",
      size: 'lg',
      submitText: "Qo'shish",
      fields: teacherFields(null),
      onSubmit(data) {
        const color = window.DB_COLORS[DB.raw('teachers').length % window.DB_COLORS.length];
        const teacher = DB.insert('teachers', {
          firstName: data.firstName,
          lastName: data.lastName,
          phone: data.phone,
          subject: data.subject,
          salary: Number(data.salary) || 0,
          hireDate: data.hireDate,
          status: data.status,
          birthDate: '',
          education: data.education,
          address: data.address,
          bio: data.bio,
          color,
        });
        let slug = `${data.firstName}.${data.lastName}`.toLowerCase().replace(/[^a-z0-9.]/g, '');
        if (slug.replace(/\./g, '').length < 2) slug = 'teacher';
        let email = slug + '@bilimziyo.uz';
        let n = 2;
        while (DB.one('users', (u) => u.email === email)) {
          email = slug + n + '@bilimziyo.uz';
          n++;
        }
        DB.insert('users', {
          name: data.firstName + ' ' + data.lastName,
          email,
          loginId: data.loginId,
          password: DB.hashPassword(data.password),
          role: 'teacher',
          phone: data.phone,
          status: teacher.status,
          linkedId: teacher.id,
          color,
          createdAt: teacher.hireDate,
        });
        if (data.groupId) DB.update('groups', data.groupId, { teacherId: teacher.id });
        if (data.groupId) {
          DB.raw('schedules').filter((s) => s.groupId === data.groupId).forEach((s) => DB.update('schedules', s.id, { teacherId: teacher.id }));
        }
        DB.log("Yangi o'qituvchi qo'shildi", `${teacher.firstName} ${teacher.lastName}`);
        UI_.toast(`Hisob: ${data.loginId} · Parol: ${data.password}`, 'success');
        App.refresh();
      },
    });
  };

  Views.editTeacher = function (id) {
    const t = DB.teacher(id);
    if (!t) return;
    UI_.formModal({
      title: "O'qituvchini tahrirlash",
      sub: `${t.firstName} ${t.lastName}`,
      size: 'lg',
      submitText: 'Saqlash',
      fields: teacherFields(t),
      onSubmit(data) {
        DB.update('teachers', id, {
          firstName: data.firstName,
          lastName: data.lastName,
          phone: data.phone,
          subject: data.subject,
          salary: Number(data.salary) || 0,
          hireDate: data.hireDate,
          education: data.education,
          status: data.status,
          address: data.address,
          bio: data.bio,
        });
        const user = DB.one('users', (u) => u.role === 'teacher' && u.linkedId === id);
        if (user) {
          const patch = { name: data.firstName + ' ' + data.lastName, phone: data.phone, status: data.status, loginId: data.loginId };
          if (data.password) patch.password = DB.hashPassword(data.password);
          DB.update('users', user.id, patch);
        }
        if (data.groupId) {
          DB.update('groups', data.groupId, { teacherId: id });
          DB.raw('schedules').filter((s) => s.groupId === data.groupId).forEach((s) => DB.update('schedules', s.id, { teacherId: id }));
        } else {
          DB.raw('groups').filter((g) => g.teacherId === id).forEach((g) => DB.update('groups', g.id, { teacherId: null }));
          DB.raw('schedules').filter((s) => s.teacherId === id).forEach((s) => DB.update('schedules', s.id, { teacherId: null }));
        }
        DB.log("O'qituvchi ma'lumotlari yangilandi", `${data.firstName} ${data.lastName}`);
        UI_.toast("Ma'lumotlar saqlandi.");
        App.refresh();
      },
    });
  };

  Views.deleteTeacher = async function (id) {
    const t = DB.teacher(id);
    if (!t) return;
    const groups = DB.teacherGroups(id);
    const ok = await UI_.confirm({
      title: "O'qituvchini o'chirish",
      message: groups.length
        ? `${t.firstName} ${t.lastName} o'chiriladi. Unga biriktirilgan ${groups.length} ta guruhda o'qituvchi ko'rsatilmagan bo'lib qoladi.`
        : `${t.firstName} ${t.lastName} butunlay o'chiriladi.`,
      confirmText: "O'chirish",
    });
    if (!ok) return;
    groups.forEach((g) => DB.update('groups', g.id, { teacherId: null }));
    DB.removeWhere('users', (u) => u.role === 'teacher' && u.linkedId === id);
    DB.remove('teachers', id);
    DB.log("O'qituvchi o'chirildi", `${t.firstName} ${t.lastName}`);
    UI_.toast("O'qituvchi o'chirildi.", 'info');
    App.refresh();
  };

  /* ======================= GROUPS ======================= */
  reg('groups', 'admin', {
    title: 'Guruhlar',
    render() {
      const q = S.groups.q.trim().toLowerCase();
      const groups = DB.raw('groups')
        .filter((g) => {
          if (S.groups.status !== 'all' && g.status !== S.groups.status) return false;
          if (q && !g.name.toLowerCase().includes(q)) return false;
          return true;
        })
        .sort((a, b) => a.name.localeCompare(b.name));

      return `
        <div class="page-head">
          <div><h1 class="page-title">Guruhlar</h1><p class="page-sub">${groups.length} ta guruh · ${DB.raw('groups').filter((g) => g.status === 'active').length} faol</p></div>
          <div class="page-actions">
            <div class="field" style="min-width:200px"><input class="input" id="gq" value="${esc(S.groups.q)}" placeholder="Guruh nomi..." /></div>
            <button class="btn btn-primary" id="addGroup">${UI_.icon('plus')} Yangi guruh</button>
          </div>
        </div>
        ${
          groups.length
            ? `<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">${groups
                .map((g) => {
                  const c = DB.course(g.courseId);
                  const t = DB.teacher(g.teacherId);
                  const stats = ECP.groupStats(g.id);
                  const fill = Math.min(100, Math.round((stats.members.length / g.capacity) * 100));
                  return `<article class="card card-pad hover-lift" data-group="${g.id}" style="cursor:pointer">
                    <div class="flex items-start justify-between gap-2">
                      <div class="flex items-center gap-3 min-w-0">
                        <div style="width:42px;height:42px;border-radius:13px;display:grid;place-items:center;background:${c ? c.color : '#153D2B'}1f;color:${c ? c.color : '#153D2B'}">${UI_.icon('layers', 20)}</div>
                        <div class="min-w-0">
                          <div class="text-[14px] font-bold truncate">${esc(g.name)}</div>
                          <div class="text-[11.5px] muted truncate">${esc(c ? c.name : '—')}</div>
                        </div>
                      </div>
                      <div class="flex gap-1">
                        <button class="icon-btn" style="width:28px;height:28px" data-gedit="${g.id}" title="Tahrirlash">${UI_.icon('pencil', 13)}</button>
                        <button class="icon-btn" style="width:28px;height:28px;color:#dc2626" data-gdel="${g.id}" title="O'chirish">${UI_.icon('trash-2', 13)}</button>
                      </div>
                    </div>
                    <div class="mt-3 flex items-center justify-between text-[11.5px] muted">
                      <span>${esc(t ? t.firstName + ' ' + t.lastName : "O'qituvchi yo'q")}</span>
                      ${UI_.statusBadge(g.status)}
                    </div>
                    <div class="mt-3">
                      <div class="flex justify-between text-[11px] muted mb-1"><span>Bandlik</span><span>${stats.members.length}/${g.capacity}</span></div>
                      ${UI_.progress(fill)}
                    </div>
                    <div class="mt-3 pt-3 flex flex-wrap gap-1.5 text-[10.5px] muted" style="border-top:1px solid var(--border)">
                      <span class="chip">${g.days.map((d) => UI_.dayName(d, true)).join(' ')}</span>
                      <span class="chip">${esc(g.time)}</span>
                      <span class="chip">${esc(g.room)}-xona</span>
                      <span class="chip">${stats.pct}% davomat</span>
                    </div>
                  </article>`;
                })
                .join('')}</div>`
            : UI_.empty({ icon: 'layers', title: "Guruhlar topilmadi", text: "Yangi guruh yaratib boshlang." })
        }`;
    },
    mount(el) {
      const q = el.querySelector('#gq');
      q?.addEventListener(
        'input',
        UI_.debounce(() => {
          S.groups.q = q.value;
          App.refresh();
        }, 260)
      );
      el.querySelector('#addGroup')?.addEventListener('click', () => Views.addGroup());
      el.querySelectorAll('[data-group]').forEach((n) =>
        n.addEventListener('click', (e) => {
          if (e.target.closest('[data-gedit]') || e.target.closest('[data-gdel]')) return;
          Views.openGroupProfile(n.dataset.group);
        })
      );
      el.querySelectorAll('[data-gedit]').forEach((b) =>
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          Views.editGroup(b.dataset.gedit);
        })
      );
      el.querySelectorAll('[data-gdel]').forEach((b) =>
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          Views.deleteGroup(b.dataset.gdel);
        })
      );
    },
  });

  function groupFields(g) {
    const courses = DB.raw('courses').map((c) => ({ value: c.id, label: c.name }));
    const teachers = DB.raw('teachers').filter((t) => t.status === 'active').map((t) => ({ value: t.id, label: `${t.firstName} ${t.lastName} — ${t.subject}` }));
    const days = [1, 2, 3, 4, 5, 6, 0];
    const fields = [
      { name: 'name', label: 'Guruh nomi', required: true, value: g ? g.name : '', placeholder: 'MAS-01' },
      { name: 'courseId', label: 'Kurs', type: 'select', options: courses, value: g ? g.courseId : (courses[0] || {}).value, required: true },
      { name: 'teacherId', label: "O'qituvchi", type: 'select', options: teachers, value: g ? g.teacherId : (teachers[0] || {}).value, required: true },
      { name: 'room', label: 'Xona', required: true, value: g ? g.room : '' },
      { name: 'time', label: 'Dars boshlanish vaqti', type: 'time', required: true, value: g ? g.time : '09:00' },
      { name: 'capacity', label: "Sig'im", type: 'number', min: 1, max: 60, value: g ? g.capacity : 16, required: true },
      { name: 'status', label: 'Holat', type: 'select', options: [{ value: 'active', label: 'Faol' }, { value: 'inactive', label: 'Nofaol' }], value: g ? g.status : 'active' },
    ];
    days.forEach((d) =>
      fields.push({
        name: 'day' + d,
        label: UI_.dayName(d, true),
        type: 'checkbox',
        value: g ? g.days.includes(d) : d === 1 || d === 3 || d === 5,
        checkLabel: 'Dars kuni',
      })
    );
    fields.push({ name: 'startDate', label: 'Boshlanish sanasi', type: 'date', value: g ? g.startDate || '' : DB.iso(new Date()) });
    return fields;
  }

  function daysFromForm(data) {
    return [1, 2, 3, 4, 5, 6, 0].filter((d) => data['day' + d]).sort((a, b) => ((a === 0 ? 7 : a) - (b === 0 ? 7 : b)));
  }

  function syncSchedules(groupId, days, startTime, room, teacherId, courseId) {
    DB.removeWhere('schedules', (s) => s.groupId === groupId);
    days.forEach((d) => {
      const [h, m] = startTime.split(':').map(Number);
      const total = h * 60 + m + 90;
      const endTime = String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
      DB.insert('schedules', { groupId, teacherId, day: d, startTime, endTime, room, courseId });
    });
  }

  Views.addGroup = function () {
    UI_.formModal({
      title: 'Yangi guruh yaratish',
      sub: "Guruh uchun dars jadvali avtomatik shakllanadi",
      size: 'lg',
      submitText: 'Yaratish',
      fields: groupFields(null),
      onSubmit(data) {
        const days = daysFromForm(data);
        if (!days.length) {
          UI_.toast("Kamida bitta dars kunini tanlang.", 'error');
          return false;
        }
        if (!data.teacherId) {
          UI_.toast("O'qituvchini tanlang.", 'error');
          return false;
        }
        const created = DB.insert('groups', {
          name: data.name,
          courseId: data.courseId,
          teacherId: data.teacherId,
          room: data.room,
          days,
          time: data.time,
          capacity: Number(data.capacity) || 16,
          status: data.status,
          startDate: data.startDate,
        });
        syncSchedules(created.id, days, data.time, data.room, data.teacherId, data.courseId);
        DB.log('Yangi guruh yaratildi', data.name);
        UI_.toast('Guruh yaratildi.');
        App.refresh();
      },
    });
  };

  Views.editGroup = function (id) {
    const g = DB.group(id);
    if (!g) return;
    UI_.formModal({
      title: 'Guruhni tahrirlash',
      sub: g.name,
      size: 'lg',
      submitText: 'Saqlash',
      fields: groupFields(g),
      onSubmit(data) {
        const days = daysFromForm(data);
        if (!days.length) {
          UI_.toast("Kamida bitta dars kunini tanlang.", 'error');
          return false;
        }
        DB.update('groups', id, {
          name: data.name,
          courseId: data.courseId,
          teacherId: data.teacherId,
          room: data.room,
          days,
          time: data.time,
          capacity: Number(data.capacity) || g.capacity,
          status: data.status,
          startDate: data.startDate,
        });
        syncSchedules(id, days, data.time, data.room, data.teacherId, data.courseId);
        DB.log("Guruh ma'lumotlari yangilandi", data.name);
        UI_.toast('Guruh saqlandi.');
        App.refresh();
      },
    });
  };

  Views.deleteGroup = async function (id) {
    const g = DB.group(id);
    if (!g) return;
    const members = DB.groupMembers(id);
    const ok = await UI_.confirm({
      title: "Guruhni o'chirish",
      message: `Guruh o'chiriladi. ${members.length} ta o'quvchi guruhsiz qoladi, ularning davomat va baholari saqlanadi.`,
      confirmText: "O'chirish",
    });
    if (!ok) return;
    members.forEach((s) => DB.update('students', s.id, { groupId: '' }));
    DB.removeWhere('schedules', (s) => s.groupId === id);
    DB.remove('groups', id);
    DB.log("Guruh o'chirildi", g.name);
    UI_.toast("Guruh o'chirildi.", 'info');
    App.refresh();
  };

  /* ======================= COURSES ======================= */
  reg('courses', 'admin', {
    title: 'Kurslar',
    render() {
      const q = S.courses.q.trim().toLowerCase();
      const courses = DB.raw('courses').filter((c) => !q || c.name.toLowerCase().includes(q));
      return `
        <div class="page-head">
          <div><h1 class="page-title">Kurslar</h1><p class="page-sub">${courses.length} ta o'quv yo'nalishi</p></div>
          <div class="page-actions">
            <div class="field" style="min-width:200px"><input class="input" id="cq" value="${esc(S.courses.q)}" placeholder="Kurs nomi..." /></div>
            <button class="btn btn-primary" id="addCourse">${UI_.icon('plus')} Yangi kurs</button>
          </div>
        </div>
        ${
          courses.length
            ? `<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">${courses
                .map((c) => {
                  const groups = DB.raw('groups').filter((g) => g.courseId === c.id);
                  const students = DB.raw('students').filter((s) => s.status === 'active' && (DB.studentGroup(s.id) || {}).courseId === c.id);
                  return `<article class="card card-pad hover-lift">
                    <div class="flex items-start justify-between gap-2">
                      <div class="flex items-center gap-3 min-w-0">
                        <div style="width:42px;height:42px;border-radius:13px;display:grid;place-items:center;background:${c.color}1f;color:${c.color}">${UI_.icon('book-open', 20)}</div>
                        <div class="min-w-0">
                          <div class="text-[14px] font-bold truncate">${esc(c.name)}</div>
                          <div class="text-[11.5px] muted">${c.duration} oy · ${UI_.money(c.monthlyFee || c.fee)}/oy</div>
                        </div>
                      </div>
                      <div class="flex gap-1">
                        <button class="icon-btn" style="width:28px;height:28px" data-cedit="${c.id}" title="Tahrirlash">${UI_.icon('pencil', 13)}</button>
                        <button class="icon-btn" style="width:28px;height:28px;color:#dc2626" data-cdel="${c.id}" title="O'chirish">${UI_.icon('trash-2', 13)}</button>
                      </div>
                    </div>
                    <p class="mt-3 text-[12px] leading-relaxed muted">${esc(c.desc)}</p>
                    <div class="mt-3 pt-3 grid grid-cols-2 gap-2 text-center" style="border-top:1px solid var(--border)">
                      <div><div class="text-[15px] font-extrabold">${groups.length}</div><div class="text-[10.5px] muted">Guruh</div></div>
                      <div><div class="text-[15px] font-extrabold">${students.length}</div><div class="text-[10.5px] muted">O'quvchi</div></div>
                    </div>
                  </article>`;
                })
                .join('')}</div>`
            : UI_.empty({ icon: 'book-open', title: "Kurslar topilmadi", text: "Yangi kurs qo'shib boshlang." })
        }`;
    },
    mount(el) {
      const q = el.querySelector('#cq');
      q?.addEventListener(
        'input',
        UI_.debounce(() => {
          S.courses.q = q.value;
          App.refresh();
        }, 260)
      );
      el.querySelector('#addCourse')?.addEventListener('click', () => Views.addCourse());
      el.querySelectorAll('[data-cedit]').forEach((b) => b.addEventListener('click', () => Views.editCourse(b.dataset.cedit)));
      el.querySelectorAll('[data-cdel]').forEach((b) => b.addEventListener('click', () => Views.deleteCourse(b.dataset.cdel)));
    },
  });

  function courseFields(c) {
    return [
      { name: 'name', label: 'Kurs nomi', required: true, value: c ? c.name : '' },
      { name: 'fee', label: "Oylik to'lov (UZS)", type: 'number', min: 0, step: 50000, required: true, value: c ? c.monthlyFee || c.fee : '' },
      { name: 'duration', label: 'Davomiyligi (oy)', type: 'number', min: 1, max: 36, required: true, value: c ? c.duration : 9 },
      { name: 'color', label: 'Rang', type: 'color', value: c ? c.color : '#22C55E' },
      { name: 'desc', label: 'Tavsif', type: 'textarea', colSpan: 2, value: c ? c.desc : '' },
    ];
  }

  Views.addCourse = function () {
    UI_.formModal({
      title: 'Yangi kurs',
      submitText: 'Yaratish',
      fields: courseFields(null),
      onSubmit(data) {
        DB.insert('courses', {
          name: data.name,
          fee: Number(data.fee) || 0,
          duration: Number(data.duration) || 9,
          color: data.color || '#22C55E',
          desc: data.desc,
        });
        DB.log('Yangi kurs yaratildi', data.name);
        UI_.toast('Kurs yaratildi.');
        App.refresh();
      },
    });
  };

  Views.editCourse = function (id) {
    const c = DB.course(id);
    if (!c) return;
    UI_.formModal({
      title: 'Kursni tahrirlash',
      sub: c.name,
      submitText: 'Saqlash',
      fields: courseFields(c),
      onSubmit(data) {
        DB.update('courses', id, { name: data.name, fee: Number(data.fee) || 0, duration: Number(data.duration) || 9, color: data.color, desc: data.desc });
        DB.log('Kurs yangilandi', data.name);
        UI_.toast('Kurs saqlandi.');
        App.refresh();
      },
    });
  };

  Views.deleteCourse = async function (id) {
    const c = DB.course(id);
    if (!c) return;
    const groups = DB.raw('groups').filter((g) => g.courseId === id);
    if (groups.length) {
      UI_.toast(`Bu kursga ${groups.length} ta guruh bog'langan. Avval guruhlarni o'chiring.`, 'error');
      return;
    }
    const ok = await UI_.confirm({ title: "Kursni o'chirish", message: `${c.name} kursi butunlay o'chiriladi.`, confirmText: "O'chirish" });
    if (!ok) return;
    DB.remove('courses', id);
    DB.log("Kurs o'chirildi", c.name);
    UI_.toast("Kurs o'chirildi.", 'info');
    App.refresh();
  };

  /* ======================= ATTENDANCE ======================= */
  const ATT_STATUSES = [
    { key: 'present', label: 'Keldi', icon: 'check' },
    { key: 'late', label: 'Kechikdi', icon: 'clock' },
    { key: 'absent', label: 'Kelmadi', icon: 'x' },
    { key: 'excused', label: 'Sababli', icon: 'file-text' },
  ];

  function attGroupId() {
    const groups = scopedGroups();
    if (!groups.length) return null;
    if (!S.att.groupId || !groups.some((g) => g.id === S.att.groupId)) S.att.groupId = groups[0].id;
    return S.att.groupId;
  }

  function loadMarks(groupId, date) {
    const marks = {};
    DB.raw('attendance')
      .filter((a) => a.groupId === groupId && a.date === date)
      .forEach((a) => (marks[a.studentId] = a.status));
    return marks;
  }

  const attendanceView = {
    title: 'Davomat',
    render() {
      const groups = scopedGroups();
      const gid = attGroupId();
      if (!gid) {
        return `<div class="page-head"><div><h1 class="page-title">Davomat</h1><p class="page-sub">Guruhlar mavjud emas</p></div></div>` +
          UI_.empty({ icon: 'layers', title: "Guruhlar topilmadi", text: "Davomat belgilash uchun avval guruh yarating." });
      }
      S.att.marks = loadMarks(gid, S.att.date);
      const members = DB.groupMembers(gid)
        .filter((s) => s.status === 'active')
        .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
      const group = DB.group(gid);
      const saved = Object.keys(S.att.marks).length;

      return `
        <div class="page-head">
          <div><h1 class="page-title">Davomat</h1><p class="page-sub">Guruh va sana bo'yicha davomat belgilash</p></div>
          <div class="page-actions">
            <button class="btn" id="attAllPresent">${UI_.icon('check-check')} Hammasi keldi</button>
            <button class="btn btn-primary" id="attSave">${UI_.icon('save')} Saqlash</button>
          </div>
        </div>
        <div class="card mb-5">
          <div class="card-pad flex flex-wrap gap-3 items-end">
            <div class="field" style="min-width:190px">
              <label class="label">Guruh</label>
              <select class="select" id="attGroup">
                ${groups.map((g) => `<option value="${g.id}" ${g.id === gid ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}
              </select>
            </div>
            <div class="field" style="min-width:170px">
              <label class="label">Sana</label>
              <input class="input" type="date" id="attDate" value="${S.att.date}" max="${DB.iso(new Date())}" />
            </div>
            <button class="btn" id="attToday">Bugun</button>
            <div class="ml-auto flex items-center gap-4 text-[12px] muted">
              <span>${esc(group ? group.name : '')} · ${members.length} o'quvchi</span>
              <span>Saqlangan: <b>${saved}</b></span>
            </div>
          </div>
        </div>
        <div class="card">
          <div class="card-head">
            <div><div class="card-title">${UI_.date(S.att.date)}</div><div class="card-sub">${UI_.dayName(UI_.parseDate(S.att.date).getDay())}</div></div>
            <div class="flex items-center gap-2 text-[11px] muted">
              <span id="attSummary"></span>
            </div>
          </div>
          <div class="p-4" id="attRows">
            ${
              members.length
                ? members
                    .map((s) => {
                      const status = S.att.marks[s.id] || '';
                      return `<div class="flex flex-wrap items-center gap-3 py-2.5" style="border-bottom:1px solid var(--border)" data-att-row="${s.id}">
                      ${UI_.avatar(s.firstName + ' ' + s.lastName, s.color, 'sm')}
                      <div class="min-w-0 flex-1">
                        <div class="text-[13px] font-semibold truncate">${esc(s.firstName + ' ' + s.lastName)}</div>
                        <div class="text-[11px] muted">${esc(s.phone)}</div>
                      </div>
                      <div class="flex flex-wrap gap-1.5">
                        ${ATT_STATUSES.map(
                          (st) =>
                            `<button class="chip ${status === st.key ? 'active' : ''}" data-mark="${s.id}" data-status="${st.key}">${UI_.icon(st.icon, 13)} ${st.label}</button>`
                        ).join('')}
                      </div>
                    </div>`;
                    })
                    .join('')
                : UI_.empty({ icon: 'users', title: "Guruhda o'quvchilar yo'q", text: "Bu guruhga o'quvchi qo'shing." })
            }
          </div>
        </div>`;
    },
    mount(el) {
      const gid = attGroupId();
      const summary = () => {
        const counts = { present: 0, late: 0, absent: 0, excused: 0, none: 0 };
        el.querySelectorAll('[data-att-row]').forEach((row) => {
          const st = S.att.marks[row.dataset.attRow];
          if (st && counts[st] != null) counts[st]++;
          else counts.none++;
        });
        const box = el.querySelector('#attSummary');
        if (box) box.innerHTML = `Keldi ${counts.present} · Kechikdi ${counts.late} · Kelmadi ${counts.absent} · Sababli ${counts.excused}${counts.none ? ` · Belgilanmagan ${counts.none}` : ''}`;
      };

      el.querySelector('#attGroup')?.addEventListener('change', (e) => {
        S.att.groupId = e.target.value;
        S.att.marks = loadMarks(S.att.groupId, S.att.date);
        App.refresh();
      });
      el.querySelector('#attDate')?.addEventListener('change', (e) => {
        S.att.date = e.target.value || DB.iso(new Date());
        S.att.marks = loadMarks(attGroupId(), S.att.date);
        App.refresh();
      });
      el.querySelector('#attToday')?.addEventListener('click', () => {
        S.att.date = DB.iso(new Date());
        S.att.marks = loadMarks(attGroupId(), S.att.date);
        App.refresh();
      });

      el.querySelectorAll('[data-mark]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const sid = btn.dataset.mark;
          S.att.marks[sid] = btn.dataset.status;
          const row = btn.closest('[data-att-row]');
          row.querySelectorAll('[data-mark]').forEach((b) => b.classList.toggle('active', b === btn));
          summary();
        });
      });

      el.querySelector('#attAllPresent')?.addEventListener('click', () => {
        el.querySelectorAll('[data-att-row]').forEach((row) => {
          S.att.marks[row.dataset.attRow] = 'present';
          row.querySelectorAll('[data-mark]').forEach((b) => b.classList.toggle('active', b.dataset.status === 'present'));
        });
        summary();
      });

      el.querySelector('#attSave')?.addEventListener('click', () => {
        const groupId = attGroupId();
        if (!groupId) return;
        const group = DB.group(groupId);
        const members = DB.groupMembers(groupId).filter((s) => s.status === 'active');
        let updated = 0;
        const date = S.att.date;
        const touched = [];
        DB.raw('attendance')
          .filter((a) => a.groupId === groupId && a.date === date)
          .slice()
          .forEach((rec) => {
            const status = S.att.marks[rec.studentId];
            if (status && status !== rec.status) {
              DB.update('attendance', rec.id, { status });
              touched.push(Object.assign({}, rec, { status }));
              updated++;
            }
          });
        members.forEach((s) => {
          const status = S.att.marks[s.id];
          if (!status) return;
          const exists = DB.one('attendance', (a) => a.groupId === groupId && a.date === date && a.studentId === s.id);
          if (!exists) {
            const rec = DB.insert('attendance', {
              studentId: s.id,
              groupId,
              teacherId: group ? group.teacherId : null,
              date,
              status,
              note: '',
            });
            touched.push(rec);
            updated++;
          }
        });
        if (!updated) {
          UI_.toast("O'zgarishlar yo'q.", 'info');
          return;
        }
        const coined = touched.filter((rec) => ECP.awardAttendanceCoins(rec)).length;
        DB.log('Davomat belgilandi', `${group ? group.name : ''} — ${UI_.date(date)}`);
        UI_.toast(`Davomat saqlandi (${updated} ta yozuv)${coined ? `, ${coined} ta o'quvchiga coin qo'shildi` : ''}.`);
        App.refresh();
      });

      summary();
    },
  };

  reg('attendance', 'admin', attendanceView);
  reg('attendance', 'teacher', attendanceView);

  /* ======================= PAYMENTS ======================= */
  function filteredPayments() {
    const q = S.payments.q.trim().toLowerCase();
    return DB.raw('payments')
      .filter((p) => {
        if (S.payments.month !== 'all' && p.month !== S.payments.month) return false;
        if (S.payments.method !== 'all' && p.method !== S.payments.method) return false;
        if (q) {
          const st = DB.student(p.studentId);
          const hay = `${st ? st.firstName + ' ' + st.lastName : ''} ${p.note || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  reg('payments', 'admin', {
    title: "To'lovlar",
    render() {
      const month = S.payments.month === 'all' ? ECP.currentMonth() : S.payments.month;
      const expected = activeStudents().reduce((s, st) => s + ECP.studentFee(st), 0);
      const collected = ECP.monthlyRevenue(month);
      const debts = ECP.debtors();

      const all = filteredPayments();
      const page = Math.min(S.payments.page, Math.max(1, Math.ceil(all.length / PER)));
      const rows = all.slice((page - 1) * PER, page * PER);

      const columns = [
        {
          head: "O'quvchi",
          cell: (p) => {
            const st = DB.student(p.studentId);
            return st
              ? `<div class="flex items-center gap-2.5">${UI_.avatar(st.firstName + ' ' + st.lastName, st.color, 'sm')}
                  <div class="min-w-0"><div class="text-[13px] font-semibold truncate">${esc(st.firstName + ' ' + st.lastName)}</div>
                  <div class="text-[11px] muted">${esc(DB.group(st.groupId)?.name || '—')}</div></div></div>`
              : '<span class="muted">—</span>';
          },
          exportValue: (p) => {
            const st = DB.student(p.studentId);
            return st ? `${st.firstName} ${st.lastName}` : '';
          },
        },
        { head: 'Oy', cell: (p) => esc(UI_.monthLabel(p.month)), exportValue: (p) => UI_.monthLabel(p.month) },
        { head: 'Summa', align: 'right', cell: (p) => `<span class="font-semibold">${UI_.money(p.amount)}</span>`, exportValue: (p) => p.amount },
        { head: "To'lov usuli", cell: (p) => `<span class="badge badge-gray badge-plain">${esc(p.method)}</span>`, exportValue: (p) => p.method },
        { head: 'Sana', cell: (p) => esc(UI_.date(p.date)), exportValue: (p) => UI_.date(p.date) },
        { head: 'Izoh', cell: (p) => `<span class="muted">${esc(p.note || '—')}</span>`, exportValue: (p) => p.note || '' },
        {
          head: '',
          align: 'right',
          cell: (p) => `<button class="icon-btn" style="width:30px;height:30px;color:#dc2626" data-pdel="${p.id}" title="O'chirish">${UI_.icon('trash-2', 14)}</button>`,
        },
      ];

      return `
        <div class="page-head">
          <div><h1 class="page-title">To'lovlar</h1><p class="page-sub">${UI_.monthLabel(month)} uchun ${UI_.money(collected)} yig'ildi</p></div>
          <div class="page-actions">
            <button class="btn" id="payExcel">${UI_.icon('file-spreadsheet')} Excel</button>
            <button class="btn" id="payPdf">${UI_.icon('file-text')} PDF</button>
            <button class="btn btn-primary" id="addPayment">${UI_.icon('wallet')} To'lov qabul qilish</button>
          </div>
        </div>
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-5">
          ${statCard({ label: 'Yig\'ilgan (oy)', value: UI_.compact(collected), unit: 'UZS', icon: 'wallet', tint: '#22C55E', foot: 'Joriy oy uchun' })}
          ${statCard({ label: 'Kutilgan summa', value: UI_.compact(expected), unit: 'UZS', icon: 'target', tint: '#0EA5E9', foot: `${UI_.compact(expected - collected)} qoldiq` })}
          ${statCard({ label: 'Qarzdorlar', value: debts.length, unit: 'ta', icon: 'alert-triangle', tint: '#EF4444', foot: `${UI_.money(debts.reduce((s, d) => s + d.due, 0))}` })}
          ${statCard({ label: "To'lovlar soni", value: DB.raw('payments').filter((p) => p.month === month).length, unit: 'ta', icon: 'receipt', tint: '#8B5CF6', foot: UI_.monthLabel(month) })}
        </div>
        <div class="card mb-5">
          <div class="card-pad flex flex-wrap gap-3 items-end">
            <div class="field" style="min-width:200px;flex:1">
              <label class="label">Qidiruv</label>
              <input class="input" id="pq" value="${esc(S.payments.q)}" placeholder="O'quvchi ismi..." />
            </div>
            <div class="field" style="min-width:160px">
              <label class="label">Oy</label>
              <select class="select" id="pmonth">
                <option value="all">Barchasi</option>
                ${monthOptions().map((o) => `<option value="${o.value}" ${S.payments.month === o.value ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
              </select>
            </div>
            <div class="field" style="min-width:150px">
              <label class="label">Usul</label>
              <select class="select" id="pmethod">
                <option value="all">Barchasi</option>
                ${methodOptions().map((o) => `<option value="${o.value}" ${S.payments.method === o.value ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
              </select>
            </div>
          </div>
        </div>
        <div class="card">
          ${UI_.table({ columns, rows })}
          ${UI_.pager(all.length, page, PER)}
        </div>`;
    },
    mount(el) {
      const q = el.querySelector('#pq');
      q?.addEventListener(
        'input',
        UI_.debounce(() => {
          S.payments.q = q.value;
          S.payments.page = 1;
          App.refresh();
        }, 260)
      );
      el.querySelector('#pmonth')?.addEventListener('change', (e) => {
        S.payments.month = e.target.value;
        S.payments.page = 1;
        App.refresh();
      });
      el.querySelector('#pmethod')?.addEventListener('change', (e) => {
        S.payments.method = e.target.value;
        S.payments.page = 1;
        App.refresh();
      });
      el.querySelectorAll('[data-page]').forEach((b) =>
        b.addEventListener('click', () => {
          S.payments.page = Number(b.dataset.page);
          App.refresh();
        })
      );
      el.querySelector('#addPayment')?.addEventListener('click', () => Views.openPaymentForm());
      el.querySelectorAll('[data-pdel]').forEach((b) => b.addEventListener('click', () => Views.deletePayment(b.dataset.pdel)));

      const rows = filteredPayments();
      const columns = [
        { head: "O'quvchi", exportValue: (p) => { const st = DB.student(p.studentId); return st ? `${st.firstName} ${st.lastName}` : ''; } },
        { head: 'Guruh', exportValue: (p) => DB.group(DB.student(p.studentId)?.groupId)?.name || '' },
        { head: 'Oy', exportValue: (p) => UI_.monthLabel(p.month) },
        { head: 'Summa', exportValue: (p) => p.amount },
        { head: 'Usul', exportValue: (p) => p.method },
        { head: 'Sana', exportValue: (p) => UI_.date(p.date) },
        { head: 'Izoh', exportValue: (p) => p.note || '' },
      ];
      el.querySelector('#payExcel')?.addEventListener('click', () => UI_.exportExcel('tolovlar', columns, rows));
      el.querySelector('#payPdf')?.addEventListener('click', () => UI_.exportPDF('tolovlar', "To'lovlar ro'yxati", columns, rows));
    },
  });

  Views.openPaymentForm = function (studentId) {
    const students = DB.raw('students')
      .filter((s) => s.status === 'active')
      .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
    if (!students.length) {
      UI_.toast("Faol o'quvchilar mavjud emas.", 'error');
      return;
    }
    const initial = DB.student(studentId) || students[0];
    const fee = ECP.studentFee(initial);
    UI_.formModal({
      title: "To'lov qabul qilish",
      sub: "To'lov o'quvchi hisobiga qayd etiladi",
      submitText: "Qabul qilish",
      fields: [
        { name: 'studentId', label: "O'quvchi", type: 'select', options: students.map((s) => ({ value: s.id, label: `${s.firstName} ${s.lastName} — ${DB.group(s.groupId)?.name || ''}` })), value: initial.id, required: true },
        { name: 'month', label: 'Qaysi oy uchun', type: 'select', options: monthOptions(), value: ECP.currentMonth(), required: true },
        { name: 'amount', label: 'Summa (UZS)', type: 'number', min: 0, step: 10000, value: fee, required: true },
        { name: 'method', label: "To'lov usuli", type: 'select', options: methodOptions(), value: 'Naqd', required: true },
        { name: 'date', label: 'Sana', type: 'date', value: DB.iso(new Date()), required: true },
        { name: 'note', label: 'Izoh', type: 'textarea', colSpan: 2 },
      ],
      onSubmit(data) {
        const amount = Number(data.amount);
        if (!amount || amount <= 0) {
          UI_.toast("To'lov summasini to'g'ri kiriting.", 'error');
          return false;
        }
        const st = DB.student(data.studentId);
        DB.insert('payments', {
          studentId: data.studentId,
          amount,
          month: data.month,
          date: data.date,
          method: data.method,
          note: data.note,
          receivedBy: Auth.current().id,
        });
        const user = st ? DB.one('users', (u) => u.role === 'student' && u.linkedId === st.id) : null;
        if (user) {
          DB.notify(user.id, 'payment', "To'lov qabul qilindi", `${UI_.money(amount)} — ${UI_.monthLabel(data.month)} uchun.`, '#/payments');
        }
        DB.log("To'lov qabul qilindi", `${st ? st.firstName + ' ' + st.lastName : ''} — ${UI_.money(amount)}`);
        UI_.toast("To'lov muvaffaqiyatli qayd etildi.");
        App.refresh();
      },
    });
  };

  Views.deletePayment = async function (id) {
    const p = DB.find('payments', id);
    if (!p) return;
    const st = DB.student(p.studentId);
    const ok = await UI_.confirm({
      title: "To'lovni o'chirish",
      message: `${st ? st.firstName + ' ' + st.lastName : ''} uchun ${UI_.money(p.amount)} miqdoridagi to'lov o'chiriladi.`,
      confirmText: "O'chirish",
    });
    if (!ok) return;
    DB.remove('payments', id);
    DB.log("To'lov o'chirildi", st ? st.firstName + ' ' + st.lastName : '');
    UI_.toast("To'lov o'chirildi.", 'info');
    App.refresh();
  };

  /* ======================= FINANCE ======================= */
  reg('finance', 'admin', {
    title: 'Moliyaviy tahlil',
    render() {
      const month = S.finance.month;
      const revenue = ECP.monthlyRevenue(month);
      const expenses = ECP.monthlyExpenses(month);
      const profit = revenue - expenses;
      const debts = ECP.debtors().reduce((s, d) => s + d.due, 0);
      const monthExpenses = DB.raw('expenses').filter((e) => String(e.date).slice(0, 7) === month);
      const byCategory = {};
      monthExpenses.forEach((e) => (byCategory[e.category] = (byCategory[e.category] || 0) + Number(e.amount || 0)));

      return `
        <div class="page-head">
          <div><h1 class="page-title">Moliyaviy tahlil</h1><p class="page-sub">${UI_.monthLabel(month)} holatiga moliyaviy ko'rsatkichlar</p></div>
          <div class="page-actions">
            <div class="field" style="min-width:170px">
              <select class="select" id="fmonth">
                ${monthOptions().map((o) => `<option value="${o.value}" ${month === o.value ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
              </select>
            </div>
            <button class="btn btn-primary" id="addExpense">${UI_.icon('plus')} Xarajat qo'shish</button>
          </div>
        </div>
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-5">
          ${statCard({ label: 'Umumiy tushum', value: UI_.compact(revenue), unit: 'UZS', icon: 'arrow-down-left', tint: '#22C55E', foot: UI_.monthLabel(month) })}
          ${statCard({ label: 'Umumiy xarajat', value: UI_.compact(expenses), unit: 'UZS', icon: 'arrow-up-right', tint: '#EF4444', foot: `${monthExpenses.length} ta yozuv` })}
          ${statCard({ label: 'Sof foyda', value: UI_.compact(profit), unit: 'UZS', icon: 'trending-up', tint: profit >= 0 ? '#0EA5E9' : '#EF4444', foot: revenue ? `Rentabellik ${Math.round((profit / revenue) * 100)}%` : '—' })}
          ${statCard({ label: 'Kutilayotgan qarz', value: UI_.compact(debts), unit: 'UZS', icon: 'alert-circle', tint: '#F59E0B', foot: 'Joriy oy uchun' })}
        </div>

        <div class="grid gap-5 lg:grid-cols-3 mb-5">
          <div class="card lg:col-span-2">
            <div class="card-head"><div><div class="card-title">Tushum va xarajat</div><div class="card-sub">Oxirgi 6 oy dinamikasi</div></div></div>
            <div class="p-4" style="height:290px"><canvas id="finChart"></canvas></div>
          </div>
          <div class="card">
            <div class="card-head"><div><div class="card-title">Xarajatlar tarkibi</div><div class="card-sub">${UI_.monthLabel(month)}</div></div></div>
            <div class="p-4" style="height:240px"><canvas id="expChart"></canvas></div>
          </div>
        </div>

        <div class="grid gap-5 lg:grid-cols-2">
          <div class="card">
            <div class="card-head"><div><div class="card-title">Oylik hisobot</div><div class="card-sub">So'nggi 6 oy</div></div></div>
            <div class="p-4">
              <div class="table-wrap"><table class="data"><thead><tr><th>Oy</th><th style="text-align:right">Tushum</th><th style="text-align:right">Xarajat</th><th style="text-align:right">Foyda</th></tr></thead>
              <tbody>
                ${ECP.lastMonths(6)
                  .slice()
                  .reverse()
                  .map((m) => {
                    const r = ECP.monthlyRevenue(m.key);
                    const e = ECP.monthlyExpenses(m.key);
                    const p = r - e;
                    return `<tr><td class="font-semibold">${UI_.monthLabel(m.key)}</td>
                      <td class="num" style="text-align:right">${UI_.money(r)}</td>
                      <td class="num" style="text-align:right">${UI_.money(e)}</td>
                      <td class="num" style="text-align:right;font-weight:700;color:${p >= 0 ? '#16a34a' : '#dc2626'}">${UI_.money(p)}</td></tr>`;
                  })
                  .join('')}
              </tbody></table></div>
            </div>
          </div>

          <div class="card">
            <div class="card-head"><div><div class="card-title">Xarajatlar</div><div class="card-sub">${UI_.monthLabel(month)}</div></div></div>
            <div class="p-4">
              ${
                monthExpenses.length
                  ? `<div class="divide-list">${monthExpenses
                      .map(
                        (ex) => `<div class="flex items-center gap-3 py-2.5">
                          <div class="stat-icon" style="--tint:#EF4444;width:32px;height:32px;border-radius:10px">${UI_.icon('receipt', 15)}</div>
                          <div class="min-w-0 flex-1"><div class="text-[12.5px] font-semibold truncate">${esc(ex.title)}</div>
                          <div class="text-[11px] muted">${esc(ex.category)} · ${UI_.date(ex.date)}</div></div>
                          <div class="text-[12.5px] font-bold">${UI_.money(ex.amount)}</div>
                          <button class="icon-btn" style="width:28px;height:28px;color:#dc2626" data-exdel="${ex.id}">${UI_.icon('trash-2', 13)}</button>
                        </div>`
                      )
                      .join('')}</div>`
                  : UI_.empty({ icon: 'receipt', title: "Xarajatlar yo'q", text: "Bu oy uchun xarajat kiritilmagan." })
              }
            </div>
          </div>
        </div>`;
    },
    mount(el) {
      el.querySelector('#fmonth')?.addEventListener('change', (e) => {
        S.finance.month = e.target.value;
        App.refresh();
      });
      el.querySelector('#addExpense')?.addEventListener('click', () => Views.addExpense());
      el.querySelectorAll('[data-exdel]').forEach((b) => b.addEventListener('click', () => Views.deleteExpense(b.dataset.exdel)));

      const theme = UI_.chartTheme();
      const months = ECP.lastMonths(6);
      const finCtx = el.querySelector('#finChart');
      if (finCtx && window.Chart) {
        UI_.trackChart(
          new Chart(finCtx, {
            type: 'bar',
            data: {
              labels: months.map((m) => m.label),
              datasets: [
                { label: 'Tushum', data: months.map((m) => ECP.monthlyRevenue(m.key)), backgroundColor: '#22C55E', borderRadius: 7, maxBarThickness: 26 },
                { label: 'Xarajat', data: months.map((m) => ECP.monthlyExpenses(m.key)), backgroundColor: 'rgba(239,68,68,.55)', borderRadius: 7, maxBarThickness: 26 },
              ],
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              plugins: {
                legend: { labels: { color: theme.text, boxWidth: 10, usePointStyle: true, font: { size: 11 } } },
                tooltip: { backgroundColor: theme.tooltipBg, titleColor: theme.tooltipText, bodyColor: theme.tooltipText, callbacks: { label: (c) => ` ${c.dataset.label}: ${UI_.money(c.parsed.y)}` } },
              },
              scales: {
                x: { grid: { display: false }, ticks: { color: theme.text, font: { size: 11 } } },
                y: { grid: { color: theme.grid }, ticks: { color: theme.text, font: { size: 11 }, callback: (v) => UI_.compact(v) } },
              },
            },
          })
        );
      }

      const expCtx = el.querySelector('#expChart');
      if (expCtx && window.Chart) {
        const month = S.finance.month;
        const byCategory = {};
        DB.raw('expenses')
          .filter((e) => String(e.date).slice(0, 7) === month)
          .forEach((e) => (byCategory[e.category] = (byCategory[e.category] || 0) + Number(e.amount || 0)));
        const labels = Object.keys(byCategory);
        const colors = ['#EF4444', '#F59E0B', '#8B5CF6', '#0EA5E9', '#14B8A6', '#6B7280'];
        if (!labels.length) {
          expCtx.parentElement.innerHTML = UI_.empty({ icon: 'pie-chart', title: "Ma'lumot yo'q", text: "Bu oy uchun xarajat kiritilmagan." });
        } else {
          UI_.trackChart(
            new Chart(expCtx, {
              type: 'doughnut',
              data: { labels, datasets: [{ data: labels.map((l) => byCategory[l]), backgroundColor: labels.map((_, i) => colors[i % colors.length]), borderWidth: 0 }] },
              options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '60%',
                plugins: {
                  legend: { position: 'bottom', labels: { color: theme.text, boxWidth: 8, usePointStyle: true, font: { size: 10.5 }, padding: 10 } },
                  tooltip: { backgroundColor: theme.tooltipBg, titleColor: theme.tooltipText, bodyColor: theme.tooltipText, callbacks: { label: (c) => ` ${UI_.money(c.parsed)}` } },
                },
              },
            })
          );
        }
      }
    },
  });

  Views.addExpense = function () {
    UI_.formModal({
      title: "Xarajat qo'shish",
      submitText: "Qo'shish",
      fields: [
        { name: 'title', label: 'Nomi', required: true, colSpan: 2, placeholder: 'Bino ijarasi' },
        { name: 'category', label: 'Kategoriya', type: 'select', options: ['Ijara', 'Kommunal', 'Marketing', 'Jihozlar', "Maosh", 'Boshqa'].map((c) => ({ value: c, label: c })), required: true },
        { name: 'amount', label: 'Summa (UZS)', type: 'number', min: 0, step: 10000, required: true },
        { name: 'date', label: 'Sana', type: 'date', value: DB.iso(new Date()), required: true },
        { name: 'note', label: 'Izoh', type: 'textarea', colSpan: 2 },
      ],
      onSubmit(data) {
        const amount = Number(data.amount);
        if (!amount) {
          UI_.toast("Summani to'g'ri kiriting.", 'error');
          return false;
        }
        DB.insert('expenses', { title: data.title, category: data.category, amount, date: data.date, note: data.note });
        DB.log("Xarajat qo'shildi", `${data.title} — ${UI_.money(amount)}`);
        UI_.toast("Xarajat qo'shildi.");
        App.refresh();
      },
    });
  };

  Views.deleteExpense = async function (id) {
    const ex = DB.find('expenses', id);
    if (!ex) return;
    const ok = await UI_.confirm({ title: "Xarajatni o'chirish", message: `${ex.title} — ${UI_.money(ex.amount)} o'chiriladi.`, confirmText: "O'chirish" });
    if (!ok) return;
    DB.remove('expenses', id);
    DB.log("Xarajat o'chirildi", ex.title);
    UI_.toast("Xarajat o'chirildi.", 'info');
    App.refresh();
  };

  /* ======================= HOMEWORK ======================= */
  function hwGroups() {
    return scopedGroups().slice().sort((a, b) => a.name.localeCompare(b.name));
  }

  const homeworkView = {
    title: 'Uy vazifalari',
    render() {
      const role = Auth.role();
      const groups = hwGroups();
      const groupIds = groups.map((g) => g.id);
      let items = DB.raw('homework').filter((h) => groupIds.includes(h.groupId));
      if (S.homework.group !== 'all') items = items.filter((h) => h.groupId === S.homework.group);
      items = items.slice().sort((a, b) => (a.deadline < b.deadline ? 1 : -1));
      const today = DB.iso(new Date());

      return `
        <div class="page-head">
          <div><h1 class="page-title">Uy vazifalari</h1><p class="page-sub">${items.length} ta topshiriq</p></div>
          <div class="page-actions">
            <div class="field" style="min-width:180px">
              <select class="select" id="hwGroup">
                <option value="all">Barcha guruhlar</option>
                ${groups.map((g) => `<option value="${g.id}" ${S.homework.group === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}
              </select>
            </div>
            <button class="btn btn-primary" id="addHw">${UI_.icon('plus')} Yangi topshiriq</button>
          </div>
        </div>
        ${
          items.length
            ? `<div class="grid gap-4 md:grid-cols-2">${items
                .map((h) => {
                  const g = DB.group(h.groupId);
                  const members = DB.groupMembers(h.groupId).filter((s) => s.status === 'active');
                  const grades = DB.raw('grades').filter((gr) => gr.homeworkId === h.id);
                  const overdue = h.deadline < today;
                  const done = grades.length;
                  const pct = members.length ? Math.round((done / members.length) * 100) : 0;
                  return `<article class="card card-pad hover-lift">
                    <div class="flex items-start justify-between gap-3">
                      <div class="min-w-0">
                        <div class="text-[14px] font-bold">${esc(h.title)}</div>
                        <div class="text-[11.5px] muted mt-0.5">${esc(g ? g.name : '')} · muddat ${UI_.date(h.deadline)}</div>
                      </div>
                      <span class="badge badge-${overdue ? 'red' : 'amber'}">${overdue ? 'Muddat o‘tgan' : 'Faol'}</span>
                    </div>
                    <p class="mt-2 text-[12px] leading-relaxed muted" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(h.description)}</p>
                    <div class="mt-3">
                      <div class="flex justify-between text-[11px] muted mb-1"><span>Baholangan</span><span>${done}/${members.length}</span></div>
                      ${UI_.progress(pct)}
                    </div>
                    <div class="mt-3 pt-3 flex items-center justify-between gap-2" style="border-top:1px solid var(--border)">
                      <span class="text-[11px] muted">Maksimal ${h.maxScore} ball</span>
                      <div class="flex gap-2">
                        <button class="btn btn-sm" data-hwgrade="${h.id}">${UI_.icon('award', 14)} Baholash</button>
                        <button class="icon-btn" style="width:30px;height:30px;color:#dc2626" data-hwdel="${h.id}" title="O'chirish">${UI_.icon('trash-2', 14)}</button>
                      </div>
                    </div>
                  </article>`;
                })
                .join('')}</div>`
            : UI_.empty({ icon: 'clipboard-list', title: "Topshiriqlar yo'q", text: "Yangi uy vazifasi qo'shib boshlang." })
        }`;
    },
    mount(el) {
      el.querySelector('#hwGroup')?.addEventListener('change', (e) => {
        S.homework.group = e.target.value;
        App.refresh();
      });
      el.querySelector('#addHw')?.addEventListener('click', () => Views.createHomework());
      el.querySelectorAll('[data-hwgrade]').forEach((b) => b.addEventListener('click', () => Views.gradeHomework(b.dataset.hwgrade)));
      el.querySelectorAll('[data-hwdel]').forEach((b) => b.addEventListener('click', () => Views.deleteHomework(b.dataset.hwdel)));
    },
  };

  reg('homework', 'admin', homeworkView);
  reg('homework', 'teacher', homeworkView);

  Views.createHomework = function () {
    const groups = hwGroups();
    if (!groups.length) {
      UI_.toast("Guruhlar mavjud emas.", 'error');
      return;
    }
    UI_.formModal({
      title: 'Yangi uy vazifasi',
      sub: "Topshiriq tanlangan guruh o'quvchilariga ko'rinadi",
      size: 'lg',
      submitText: "Qo'shish",
      fields: [
        { name: 'groupId', label: 'Guruh', type: 'select', options: groups.map((g) => ({ value: g.id, label: g.name })), required: true },
        { name: 'deadline', label: 'Topshirish muddati', type: 'date', value: DB.iso(DB.addDays(new Date(), 7)), required: true },
        { name: 'title', label: 'Mavzu / sarlavha', required: true, colSpan: 2 },
        { name: 'description', label: 'Topshiriq matni', type: 'textarea', colSpan: 2, required: true },
        { name: 'maxScore', label: 'Maksimal ball', type: 'number', min: 1, max: 100, value: 100, required: true },
      ],
      onSubmit(data) {
        const g = DB.group(data.groupId);
        const hw = DB.insert('homework', {
          groupId: data.groupId,
          teacherId: g ? g.teacherId : null,
          courseId: g ? g.courseId : null,
          title: data.title,
          description: data.description,
          deadline: data.deadline,
          maxScore: Number(data.maxScore) || 100,
          createdAt: DB.iso(new Date()),
        });
        DB.groupMembers(data.groupId)
          .filter((s) => s.status === 'active')
          .forEach((s) => {
            const user = DB.one('users', (u) => u.role === 'student' && u.linkedId === s.id);
            if (user) DB.notify(user.id, 'homework', 'Yangi uy vazifasi', `${data.title} — muddat ${UI_.date(data.deadline)}`, '#/homework');
          });
        DB.log("Uy vazifasi qo'shildi", `${data.title} (${g ? g.name : ''})`);
        UI_.toast("Uy vazifasi qo'shildi.");
        App.refresh();
      },
    });
  };

  Views.gradeHomework = function (id) {
    const hw = DB.find('homework', id);
    if (!hw) return;
    const members = DB.groupMembers(hw.groupId)
      .filter((s) => s.status === 'active')
      .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));

    UI_.modal({
      title: 'Vazifani baholash',
      sub: `${hw.title} · ${DB.group(hw.groupId)?.name || ''}`,
      size: 'lg',
      body: members.length
        ? `<div class="space-y-2" style="max-height:52vh;overflow:auto">
            ${members
              .map((s) => {
                const gr = DB.one('grades', (g) => g.homeworkId === id && g.studentId === s.id);
                return `<div class="flex items-center gap-3 rounded-xl px-3 py-2" style="background:var(--surface-2);border:1px solid var(--border)">
                  ${UI_.avatar(s.firstName + ' ' + s.lastName, s.color, 'sm')}
                  <div class="min-w-0 flex-1"><div class="text-[12.5px] font-semibold truncate">${esc(s.firstName + ' ' + s.lastName)}</div>
                  <div class="text-[10.5px] muted">${gr ? 'Baholangan: ' + UI_.date(gr.gradedAt) : 'Baholanmagan'}</div></div>
                  <input class="input" type="number" min="0" max="${hw.maxScore}" value="${gr ? gr.score : ''}" placeholder="0–${hw.maxScore}" data-score="${s.id}" style="width:90px;height:36px;text-align:center" />
                </div>`;
              })
              .join('')}
          </div>`
        : UI_.empty({ icon: 'users', title: "O'quvchilar yo'q", text: "Guruhda faol o'quvchilar mavjud emas." }),
      footer: `<button class="btn" data-close>Bekor qilish</button><button class="btn btn-primary" id="saveGrades">${UI_.icon('save')} Saqlash</button>`,
      onMount(modal, close) {
        modal.querySelector('#saveGrades')?.addEventListener('click', () => {
          let saved = 0;
          let coined = 0;
          modal.querySelectorAll('[data-score]').forEach((input) => {
            const sid = input.dataset.score;
            const raw = input.value.trim();
            if (raw === '') return;
            const score = Math.max(0, Math.min(Number(hw.maxScore) || 100, Number(raw) || 0));
            const existing = DB.one('grades', (g) => g.homeworkId === id && g.studentId === sid);
            const grade = existing
              ? DB.update('grades', existing.id, { score, gradedAt: DB.iso(new Date()) })
              : DB.insert('grades', {
                  homeworkId: id,
                  studentId: sid,
                  groupId: hw.groupId,
                  score,
                  feedback: '',
                  gradedAt: DB.iso(new Date()),
                  gradedBy: Auth.current().linkedId || Auth.current().id,
                });
            if (ECP.awardGradeCoins(grade)) coined++;
            saved++;
          });
          DB.log("Uy vazifasi baholandi", `${hw.title} (${saved} o'quvchi)`);
          UI_.toast(`Baholar saqlandi (${saved})${coined ? `, ${coined} ta o'quvchiga coin qo'shildi` : ''}.`);
          close();
          App.refresh();
        });
      },
    });
  };

  Views.deleteHomework = async function (id) {
    const hw = DB.find('homework', id);
    if (!hw) return;
    const ok = await UI_.confirm({ title: "Topshiriqni o'chirish", message: `${hw.title} va unga qo'yilgan baholar o'chiriladi.`, confirmText: "O'chirish" });
    if (!ok) return;
    DB.removeWhere('grades', (g) => g.homeworkId === id);
    DB.remove('homework', id);
    DB.log("Uy vazifasi o'chirildi", hw.title);
    UI_.toast("Topshiriq o'chirildi.", 'info');
    App.refresh();
  };

  /* ======================= COIN SHOP ======================= */
  const ORDER_STATUS = {
    new: { label: 'Yangi', tone: 'amber' },
    ready: { label: 'Tayyor', tone: 'blue' },
    done: { label: 'Berildi', tone: 'green' },
  };

  reg('shop', 'admin', {
    title: "Coin do'kon",
    render() {
      const items = DB.raw('shopItems').slice().sort((a, b) => a.price - b.price);
      const orders = DB.raw('orders')
        .slice()
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      const newOrders = orders.filter((o) => o.status === 'new');
      const ledger = DB.raw('coinTx');
      const earned = ledger.filter((c) => c.type !== 'spend').reduce((s, c) => s + Number(c.amount || 0), 0);
      const spent = ledger.filter((c) => c.type === 'spend').reduce((s, c) => s + Number(c.amount || 0), 0);

      return `
        <div class="page-head">
          <div><h1 class="page-title">Coin do'kon</h1><p class="page-sub">Mahsulotlar, buyurtmalar va o'quvchi coinlari</p></div>
          <div class="page-actions">
            <button class="btn" id="shopBonus">${UI_.icon('gift')} Bonus berish</button>
            <button class="btn btn-primary" id="shopNewItem">${UI_.icon('plus')} Yangi mahsulot</button>
          </div>
        </div>

        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-5">
          ${statCard({ label: 'Muomaladagi coin', value: UI_.num(earned - spent), unit: 'coin', icon: 'coins', tint: '#22C55E', foot: `Jami yig'ilgan ${UI_.num(earned)}` })}
          ${statCard({ label: 'Sarflangan coin', value: UI_.num(spent), unit: 'coin', icon: 'shopping-bag', tint: '#0EA5E9', foot: `${orders.length} ta buyurtma` })}
          ${statCard({ label: 'Yangi buyurtma', value: newOrders.length, unit: 'ta', icon: 'package', tint: newOrders.length ? '#F59E0B' : '#22C55E', foot: newOrders.length ? 'Tayyorlash kerak' : 'Barchasi ko\'rib chiqilgan' })}
          ${statCard({ label: 'Mahsulotlar', value: items.filter((i) => i.active !== false).length, unit: ` ${items.length} tadan`, icon: 'store', tint: '#8B5CF6', foot: "Do'kondagi faol pozitsiyalar" })}
        </div>

        <div class="card mb-5">
          <div class="card-head">
            <div><div class="card-title">Do'kon mahsulotlari</div><div class="card-sub">Narxlar coin hisobida</div></div>
            <span class="badge badge-green badge-plain">${items.length} ta</span>
          </div>
          <div class="p-4">
            ${
              items.length
                ? `<div class="space-y-2">${items
                    .map(
                      (i) => `<div class="flex flex-wrap items-center gap-3 rounded-xl px-3 py-2.5" style="background:var(--surface-2);border:1px solid var(--border)">
                        <div class="stat-icon" style="--tint:${i.color || '#22c55e'};flex:none;width:36px;height:36px">${UI_.icon(i.icon || 'gift')}</div>
                        <div class="min-w-0 flex-1">
                          <div class="text-[13px] font-semibold">${esc(i.name)}</div>
                          <div class="text-[11px] muted truncate">${esc(i.desc || '')}</div>
                        </div>
                        <div class="text-[12px]" style="min-width:84px"><b>${i.price}</b> <span class="muted">coin</span></div>
                        <div class="text-[11.5px] muted" style="min-width:74px">${Number(i.stock) > 0 ? `${i.stock} ta qoldi` : 'Tugagan'}</div>
                        ${i.active === false ? '<span class="badge badge-red badge-plain">Nofaol</span>' : '<span class="badge badge-green badge-plain">Faol</span>'}
                        <div class="flex gap-1.5">
                          <button class="icon-btn" style="width:30px;height:30px" data-item-edit="${i.id}" title="Tahrirlash">${UI_.icon('pencil', 15)}</button>
                          <button class="icon-btn" style="width:30px;height:30px;color:#dc2626" data-item-del="${i.id}" title="O'chirish">${UI_.icon('trash-2', 15)}</button>
                        </div>
                      </div>`
                    )
                    .join('')}</div>`
                : UI_.empty({ icon: 'store', title: "Do'kon bo'sh", text: "Yangi mahsulot qo'shing." })
            }
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div><div class="card-title">Buyurtmalar</div><div class="card-sub">O'quvchilar xaridlari</div></div>
            <span class="badge badge-amber badge-plain">${newOrders.length} yangi</span>
          </div>
          <div class="p-4">
            ${
              orders.length
                ? `<div class="space-y-2">${orders
                    .slice(0, 40)
                    .map((o) => {
                      const student = DB.student(o.studentId);
                      const stt = ORDER_STATUS[o.status] || ORDER_STATUS.new;
                      return `<div class="flex flex-wrap items-center gap-3 rounded-xl px-3 py-2.5" style="background:var(--surface-2);border:1px solid var(--border)">
                        ${UI_.avatar(student ? student.firstName + ' ' + student.lastName : 'O‘quvchi', student ? student.color : '#153D2B', 'sm')}
                        <div class="min-w-0 flex-1">
                          <div class="text-[12.5px] font-semibold truncate">${esc(student ? student.firstName + ' ' + student.lastName : 'O\u2018quvchi')}</div>
                          <div class="text-[11px] muted">${esc(o.itemName || (DB.find('shopItems', o.itemId) || {}).name || 'Mahsulot')} · ${o.price} coin · ${UI_.date(o.createdAt)}</div>
                        </div>
                        <span class="badge badge-${stt.tone}">${stt.label}</span>
                        ${o.status !== 'done' ? `<button class="btn btn-sm" data-order-next="${o.id}">${o.status === 'new' ? 'Tayyorlash' : 'Berildi'}</button>` : ''}
                      </div>`;
                    })
                    .join('')}</div>`
                : UI_.empty({ icon: 'package', title: "Buyurtmalar yo'q", text: "O'quvchilar xarid qilgach shu yerda ko'rinadi." })
            }
          </div>
        </div>`;
    },
    mount(el) {
      el.querySelector('#shopNewItem')?.addEventListener('click', () => Views.shopItemForm());
      el.querySelector('#shopBonus')?.addEventListener('click', () => Views.shopBonusForm());
      el.querySelectorAll('[data-item-edit]').forEach((b) =>
        b.addEventListener('click', () => Views.shopItemForm(b.dataset.itemEdit))
      );
      el.querySelectorAll('[data-item-del]').forEach((b) =>
        b.addEventListener('click', async () => {
          const item = DB.find('shopItems', b.dataset.itemDel);
          if (!item) return;
          const ok = await UI_.confirm({ title: "Mahsulotni o'chirish", message: `«${item.name}» do'kondan olib tashlanadi.` });
          if (!ok) return;
          DB.remove('shopItems', item.id);
          DB.log("Do'kon mahsuloti o'chirildi", item.name);
          UI_.toast("Mahsulot o'chirildi.", 'info');
          App.refresh();
        })
      );
      el.querySelectorAll('[data-order-next]').forEach((b) =>
        b.addEventListener('click', () => {
          const o = DB.find('orders', b.dataset.orderNext);
          if (!o) return;
          const next = o.status === 'new' ? 'ready' : 'done';
          DB.update('orders', o.id, { status: next });
          const student = DB.student(o.studentId);
          if (student) {
            const u = DB.userByLinked('student', student.id);
            if (u) DB.notify(u.id, 'system', 'Buyurtma holati', `«${o.itemName}» — ${ORDER_STATUS[next].label.toLowerCase()}`, '#/shop');
          }
          UI_.toast(`Buyurtma: ${ORDER_STATUS[next].label.toLowerCase()}.`);
          App.refresh();
        })
      );
    },
  });

  Views.shopItemForm = function (id) {
    const item = id ? DB.find('shopItems', id) : null;
    UI_.formModal({
      title: item ? 'Mahsulotni tahrirlash' : 'Yangi mahsulot',
      sub: 'Narx coin hisobida belgilanadi',
      submitText: item ? 'Saqlash' : "Qo'shish",
      fields: [
        { name: 'name', label: 'Nomi', required: true, colSpan: 2, value: item ? item.name : '', placeholder: 'Masalan: Markaz futbolkasi' },
        { name: 'desc', label: 'Tavsif', type: 'textarea', colSpan: 2, value: item ? item.desc : '', placeholder: 'Qisqa tavsif' },
        { name: 'price', label: 'Narxi (coin)', type: 'number', min: 1, required: true, value: item ? item.price : 100 },
        { name: 'stock', label: 'Soni', type: 'number', min: 0, required: true, value: item ? item.stock : 10 },
        { name: 'active', label: 'Holat', type: 'checkbox', checkboxLabel: 'Sotuvda faol', value: item ? item.active !== false : true },
      ],
      onSubmit(data) {
        const patch = {
          name: data.name,
          desc: data.desc,
          price: Math.max(1, Number(data.price) || 1),
          stock: Math.max(0, Number(data.stock) || 0),
          active: data.active !== false && data.active !== 'false',
        };
        if (item) {
          DB.update('shopItems', item.id, patch);
          DB.log('Do\u2018kon mahsuloti yangilandi', patch.name);
          UI_.toast('Mahsulot saqlandi.');
        } else {
          DB.insert('shopItems', Object.assign({ icon: 'gift', color: '#22C55E' }, patch));
          DB.log("Do'kon mahsuloti qo'shildi", patch.name);
          UI_.toast("Mahsulot qo'shildi.");
        }
        App.refresh();
      },
    });
  };

  Views.shopBonusForm = function () {
    const students = activeStudents().sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
    if (!students.length) {
      UI_.toast("Faol o'quvchilar topilmadi.", 'error');
      return;
    }
    UI_.formModal({
      title: 'Coin bonus',
      sub: "O'quvchiga qo'lda coin qo'shish",
      submitText: "Qo'shish",
      fields: [
        {
          name: 'studentId',
          label: "O'quvchi",
          type: 'select',
          required: true,
          colSpan: 2,
          options: students.map((s) => ({ value: s.id, label: `${s.firstName} ${s.lastName} — ${ECP.coinBalance(s.id)} coin` })),
        },
        { name: 'amount', label: 'Miqdor (coin)', type: 'number', min: 1, required: true, value: 50 },
        { name: 'reason', label: 'Sabab', value: 'Faollik uchun bonus', required: true },
      ],
      onSubmit(data) {
        const amount = Math.max(1, Number(data.amount) || 0);
        const sender = Auth.current();
        ECP.awardCoins(data.studentId, amount, data.reason, '', sender ? sender.id : '');
        const st = DB.student(data.studentId);
        DB.log('Coin bonus berildi', `${st ? st.firstName + ' ' + st.lastName : ''} — ${amount}`);
        const u = st ? DB.userByLinked('student', st.id) : null;
        if (u) DB.notify(u.id, 'system', 'Coin bonus', `Sizga ${amount} coin qo'shildi: ${data.reason}`, '#/shop');
        UI_.toast(`${amount} coin qo'shildi.`);
        App.refresh();
      },
    });
  };

  /* ======================= LOGS ======================= */
  reg('logs', 'admin', {
    title: 'Faoliyat tarixi',
    render() {
      const q = S.logs.q.trim().toLowerCase();
      const all = DB.raw('logs')
        .filter((l) => !q || `${l.action} ${l.detail} ${l.userName}`.toLowerCase().includes(q))
        .slice()
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      const page = Math.min(S.logs.page, Math.max(1, Math.ceil(all.length / 15)));
      const rows = all.slice((page - 1) * 15, page * 15);

      return `
        <div class="page-head">
          <div><h1 class="page-title">Faoliyat tarixi</h1><p class="page-sub">${all.length} ta yozuv</p></div>
          <div class="page-actions">
            <div class="field" style="min-width:240px"><input class="input" id="lq" value="${esc(S.logs.q)}" placeholder="Amal, foydalanuvchi yoki izoh..." /></div>
          </div>
        </div>
        <div class="card">
          ${
            rows.length
              ? `<div class="divide-list px-5">
                  ${rows
                    .map(
                      (l) => `<div class="flex items-start gap-3 py-3.5">
                        <div class="stat-icon" style="--tint:#0EA5E9;width:34px;height:34px;border-radius:11px">${UI_.icon('history', 16)}</div>
                        <div class="min-w-0 flex-1">
                          <div class="text-[13px] font-semibold">${esc(l.action)}</div>
                          <div class="text-[11.5px] muted">${esc(l.detail || '')}</div>
                          <div class="text-[11px] muted mt-0.5">${esc(l.userName)}</div>
                        </div>
                        <div class="text-[11px] muted whitespace-nowrap">${UI_.timeAgo(l.createdAt)}<div class="text-[10.5px] mt-0.5">${UI_.date(l.createdAt, 'short')}</div></div>
                      </div>`
                    )
                    .join('')}
                </div>`
              : UI_.empty({ icon: 'history', title: "Yozuvlar topilmadi", text: "Faoliyat tarixi bo'sh." })
          }
          ${UI_.pager(all.length, page, 15)}
        </div>`;
    },
    mount(el) {
      const q = el.querySelector('#lq');
      q?.addEventListener(
        'input',
        UI_.debounce(() => {
          S.logs.q = q.value;
          S.logs.page = 1;
          App.refresh();
        }, 260)
      );
      el.querySelectorAll('[data-page]').forEach((b) =>
        b.addEventListener('click', () => {
          S.logs.page = Number(b.dataset.page);
          App.refresh();
        })
      );
    },
  });

  /* ======================= SETTINGS ======================= */
  reg('settings', 'admin', {
    title: 'Sozlamalar',
    render() {
      const s = DB.settings();
      const bytes = DB.storageBytes();
      return `
        <div class="page-head">
          <div><h1 class="page-title">Sozlamalar</h1><p class="page-sub">Markaz ma'lumotlari, bildirishnomalar va zaxira nusxa</p></div>
        </div>
        <div class="grid gap-5 lg:grid-cols-3 items-start">
          <div class="card lg:col-span-2">
            <div class="card-head"><div><div class="card-title">Markaz ma'lumotlari</div><div class="card-sub">Hisobot va chekda ko'rinadigan ma'lumotlar</div></div></div>
            <form class="card-pad grid gap-4 sm:grid-cols-2" id="centerForm">
              <div class="field"><label class="label">Markaz nomi</label><input class="input" name="centerName" value="${esc(s.centerName)}" required /></div>
              <div class="field"><label class="label">Yuridik nomi</label><input class="input" name="legalName" value="${esc(s.legalName || '')}" /></div>
              <div class="field"><label class="label">Telefon</label><input class="input" name="phone" value="${esc(s.phone || '')}" /></div>
              <div class="field"><label class="label">Manzil</label><input class="input" name="address" value="${esc(s.address || '')}" /></div>
              <div class="field"><label class="label">O'quv yili</label><input class="input" name="academicYear" value="${esc(s.academicYear || '')}" /></div>
              <div class="field"><label class="label">Valyuta</label><input class="input" name="currency" value="${esc(s.currency || 'UZS')}" disabled style="opacity:.7" /></div>
              <div class="sm:col-span-2 flex justify-end"><button class="btn btn-primary" type="submit">${UI_.icon('save')} Saqlash</button></div>
            </form>
          </div>

          <div class="space-y-5">
            <div class="card">
              <div class="card-head"><div><div class="card-title">Bildirishnomalar</div><div class="card-sub">Xabar yuborish kanallari</div></div></div>
              <div class="card-pad space-y-4">
                <div class="flex items-center justify-between gap-3">
                  <div><div class="text-[12.5px] font-semibold">Email xabarnomalar</div><div class="text-[11px] muted">Muhim voqealar bo'yicha email</div></div>
                  <button class="switch ${s.emailNotifications ? 'on' : ''}" data-toggle="emailNotifications" aria-label="Email"></button>
                </div>
                <div class="flex items-center justify-between gap-3">
                  <div><div class="text-[12.5px] font-semibold">SMS xabarnomalar</div><div class="text-[11px] muted">Ota-onalarga SMS yuborish</div></div>
                  <button class="switch ${s.smsNotifications ? 'on' : ''}" data-toggle="smsNotifications" aria-label="SMS"></button>
                </div>
              </div>
            </div>

            <div class="card">
              <div class="card-head"><div><div class="card-title">Zaxira nusxa</div><div class="card-sub">Ma'lumotlar lokal saqlanadi (${(bytes / 1024).toFixed(0)} KB)</div></div></div>
              <div class="card-pad space-y-2">
                <button class="btn w-full" id="backupExport">${UI_.icon('download')} JSON zaxira yuklab olish</button>
                <button class="btn w-full" id="backupImport">${UI_.icon('upload')} Zaxiradan tiklash</button>
                <button class="btn btn-danger w-full" id="resetDemo">${UI_.icon('rotate-ccw')} Demoni qayta yuklash</button>
                <input type="file" id="backupFile" accept="application/json" class="hidden" />
              </div>
            </div>
          </div>
        </div>`;
    },
    mount(el) {
      const s = DB.settings();
      el.querySelector('#centerForm')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const f = e.target;
        DB.saveSettings({
          centerName: f.centerName.value.trim() || s.centerName,
          legalName: f.legalName.value.trim(),
          phone: f.phone.value.trim(),
          address: f.address.value.trim(),
          academicYear: f.academicYear.value.trim(),
        });
        DB.log("Markaz sozlamalari yangilandi", f.centerName.value.trim());
        UI_.toast('Sozlamalar saqlandi.');
        App.refresh();
      });

      el.querySelectorAll('[data-toggle]').forEach((btn) =>
        btn.addEventListener('click', () => {
          const key = btn.dataset.toggle;
          const next = !DB.settings()[key];
          DB.saveSettings({ [key]: next });
          btn.classList.toggle('on', next);
          UI_.toast(next ? 'Yoqildi.' : "O'chirildi.", 'info');
        })
      );

      el.querySelector('#backupExport')?.addEventListener('click', () => {
        const data = JSON.stringify(DB.exportAll(), null, 2);
        const blob = new Blob([data], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `bilimziyo-zaxira-${DB.iso(new Date())}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
        UI_.toast('Zaxira fayli yuklab olindi.');
      });

      const file = el.querySelector('#backupFile');
      el.querySelector('#backupImport')?.addEventListener('click', () => file.click());
      file?.addEventListener('change', () => {
        const f = file.files && file.files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            DB.importAll(JSON.parse(reader.result));
            UI_.toast("Ma'lumotlar tiklandi. Sahifa yangilanadi.");
            setTimeout(() => window.location.reload(), 700);
          } catch (err) {
            UI_.toast("Zaxira fayli noto'g'ri: " + err.message, 'error');
          }
        };
        reader.readAsText(f);
      });

      el.querySelector('#resetDemo')?.addEventListener('click', async () => {
        const ok = await UI_.confirm({
          title: 'Demoni qayta yuklash',
          message: "Barcha kiritilgan ma'lumotlar o'chiriladi va boshlang'ich demo ma'lumotlar tiklanadi.",
          confirmText: 'Qayta yuklash',
        });
        if (!ok) return;
        DB.resetDemo();
        window.location.reload();
      });
    },
  });
})();
