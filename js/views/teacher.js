/* ============================================================
   Teacher views: dashboard, my groups, my students
   (attendance and homework are shared with the admin module)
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

  function me() {
    return Auth.teacherSelf() || {};
  }

  function myGroups() {
    return DB.teacherGroups(Auth.current().linkedId);
  }

  function myStudents() {
    const ids = myGroups().map((g) => g.id);
    return DB.raw('students').filter((s) => ids.includes(s.groupId));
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

  /* ======================= DASHBOARD ======================= */
  reg('dashboard', 'teacher', {
    title: 'Boshqaruv paneli',
    render() {
      const t = me();
      const groups = myGroups();
      const groupIds = groups.map((g) => g.id);
      const students = myStudents().filter((s) => s.status === 'active');
      const recs = DB.raw('attendance').filter((a) => a.teacherId === t.id);
      const ok = recs.filter((r) => r.status === 'present' || r.status === 'late').length;
      const pct = recs.length ? Math.round((ok / recs.length) * 100) : 0;

      const myHw = DB.raw('homework').filter((h) => groupIds.includes(h.groupId));
      const pending = myHw.reduce((sum, h) => {
        const members = DB.groupMembers(h.groupId).filter((s) => s.status === 'active').length;
        const graded = DB.raw('grades').filter((g) => g.homeworkId === h.id).length;
        return sum + Math.max(0, members - graded);
      }, 0);

      const lessons = ECP.todayLessons((s) => s.teacherId === t.id);
      const upcoming = myHw.filter((h) => h.deadline >= DB.iso(new Date())).sort((a, b) => (a.deadline < b.deadline ? -1 : 1)).slice(0, 4);
      const topGroups = groups.slice(0, 4);

      return `
        <div class="page-head">
          <div>
            <h1 class="page-title">Salom, ${esc(t.firstName || Auth.current().name)}!</h1>
            <p class="page-sub">${UI_.date(new Date())} · ${esc(t.subject || '')} o'qituvchisi</p>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="teacherAtt">${UI_.icon('calendar-check-2')} Davomat belgilash</button>
          </div>
        </div>

        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-5">
          ${statCard({ label: 'Guruhlarim', value: groups.length, unit: 'ta', icon: 'layers', tint: '#0EA5E9', foot: `${groups.filter((g) => g.status === 'active').length} faol` })}
          ${statCard({ label: "O'quvchilarim", value: students.length, unit: 'ta', icon: 'users', tint: '#22C55E', foot: "Faol o'quvchilar" })}
          ${statCard({ label: 'Davomat', value: pct + '%', icon: 'calendar-check-2', tint: '#8B5CF6', foot: `${UI_.num(recs.length)} ta yozuv asosida` })}
          ${statCard({ label: 'Baholanmagan', value: pending, unit: 'ta', icon: 'clipboard-list', tint: pending ? '#F59E0B' : '#22C55E', foot: 'Topshiriq javoblari' })}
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
                        return `<div class="flex items-center gap-3 py-2.5" data-group-open="${l.groupId}" style="cursor:pointer">
                          <div style="width:4px;height:36px;border-radius:4px;background:${c ? c.color : '#22c55e'}"></div>
                          <div class="min-w-0 flex-1">
                            <div class="text-[13px] font-semibold truncate">${esc(g ? g.name : '')}</div>
                            <div class="text-[11.5px] muted">${esc(c ? c.name : '')} · ${esc(l.room)}-xona</div>
                          </div>
                          <div class="text-[12px] font-semibold mono">${l.startTime}–${l.endTime}</div>
                        </div>`;
                      })
                      .join('')}</div>`
                  : UI_.empty({ icon: 'calendar-x', title: "Bugun dars yo'q", text: "Keyingi darslar jadval bo'limida." })
              }
            </div>
          </div>

          <div class="card">
            <div class="card-head">
              <div><div class="card-title">Guruhlarim</div><div class="card-sub">O'quvchilar va davomat</div></div>
              <a class="btn btn-sm" href="#/groups">Barchasi ${UI_.icon('arrow-right', 14)}</a>
            </div>
            <div class="p-4">
              ${
                topGroups.length
                  ? `<div class="divide-list">${topGroups
                      .map((g) => {
                        const stats = ECP.groupStats(g.id);
                        return `<div class="flex items-center gap-3 py-2.5" data-group-open="${g.id}" style="cursor:pointer">
                          <div class="min-w-0 flex-1">
                            <div class="text-[13px] font-semibold truncate">${esc(g.name)}</div>
                            <div class="text-[11px] muted">${stats.members.length}/${g.capacity} o'quvchi · ${stats.pct}% davomat</div>
                          </div>
                          ${UI_.statusBadge(g.status)}
                        </div>`;
                      })
                      .join('')}</div>`
                  : UI_.empty({ icon: 'layers', title: "Guruhlar biriktirilmagan", text: "Administrator guruh biriktirgach ko'rinadi." })
              }
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div><div class="card-title">Yaqin muddatli topshiriqlar</div><div class="card-sub">Baholashni kutayotgan ishlar</div></div>
            <a class="btn btn-sm" href="#/homework">Uy vazifalari ${UI_.icon('arrow-right', 14)}</a>
          </div>
          <div class="p-4">
            ${
              upcoming.length
                ? `<div class="divide-list">${upcoming
                    .map((h) => {
                      const members = DB.groupMembers(h.groupId).filter((s) => s.status === 'active').length;
                      const graded = DB.raw('grades').filter((g) => g.homeworkId === h.id).length;
                      const pctG = members ? Math.round((graded / members) * 100) : 0;
                      return `<div class="py-2.5">
                        <div class="flex items-center justify-between gap-3">
                          <div class="min-w-0">
                            <div class="text-[13px] font-semibold truncate">${esc(h.title)}</div>
                            <div class="text-[11px] muted">${esc(DB.group(h.groupId)?.name || '')} · muddat ${UI_.date(h.deadline)}</div>
                          </div>
                          <span class="text-[11.5px] font-semibold muted">${graded}/${members}</span>
                        </div>
                        <div class="mt-1.5">${UI_.progress(pctG)}</div>
                      </div>`;
                    })
                    .join('')}</div>`
                : UI_.empty({ icon: 'clipboard-list', title: "Topshiriqlar yo'q", text: "Yangi topshiriq qo'shishingiz mumkin." })
            }
          </div>
        </div>`;
    },
    mount(el) {
      el.querySelector('#teacherAtt')?.addEventListener('click', () => App.go('attendance'));
      el.querySelectorAll('[data-group-open]').forEach((n) =>
        n.addEventListener('click', () => Views.openGroupProfile(n.dataset.groupOpen))
      );
    },
  });

  /* ======================= MY GROUPS ======================= */
  reg('groups', 'teacher', {
    title: 'Mening guruhlarim',
    render() {
      const groups = myGroups().sort((a, b) => a.name.localeCompare(b.name));
      return `
        <div class="page-head">
          <div><h1 class="page-title">Mening guruhlarim</h1><p class="page-sub">${groups.length} ta guruh biriktirilgan</p></div>
        </div>
        ${
          groups.length
            ? `<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">${groups
                .map((g) => {
                  const c = DB.course(g.courseId);
                  const stats = ECP.groupStats(g.id);
                  const fill = Math.min(100, Math.round((stats.members.length / g.capacity) * 100));
                  return `<article class="card card-pad hover-lift" data-group="${g.id}" style="cursor:pointer">
                    <div class="flex items-start justify-between gap-2">
                      <div class="flex items-center gap-3 min-w-0">
                        <div style="width:42px;height:42px;border-radius:13px;display:grid;place-items:center;background:${c ? c.color : '#153D2B'}1f;color:${c ? c.color : '#153D2B'}">${UI_.icon('layers', 20)}</div>
                        <div class="min-w-0">
                          <div class="text-[14px] font-bold truncate">${esc(g.name)}</div>
                          <div class="text-[11.5px] muted truncate">${esc(c ? c.name : '')}</div>
                        </div>
                      </div>
                      ${UI_.statusBadge(g.status)}
                    </div>
                    <div class="mt-3">
                      <div class="flex justify-between text-[11px] muted mb-1"><span>Bandlik</span><span>${stats.members.length}/${g.capacity}</span></div>
                      ${UI_.progress(fill)}
                    </div>
                    <div class="mt-3 pt-3 flex flex-wrap gap-1.5" style="border-top:1px solid var(--border)">
                      <span class="chip">${g.days.map((d) => UI_.dayName(d, true)).join(' ')}</span>
                      <span class="chip">${esc(g.time)}</span>
                      <span class="chip">${esc(g.room)}-xona</span>
                      <span class="chip">${stats.pct}% davomat</span>
                    </div>
                  </article>`;
                })
                .join('')}</div>`
            : UI_.empty({ icon: 'layers', title: "Guruhlar biriktirilmagan", text: "Administrator sizga guruh biriktirgach bu yerda ko'rinadi." })
        }`;
    },
    mount(el) {
      el.querySelectorAll('[data-group]').forEach((n) =>
        n.addEventListener('click', () => Views.openGroupProfile(n.dataset.group))
      );
    },
  });

  /* ======================= MY STUDENTS ======================= */
  reg('students', 'teacher', {
    title: "O'quvchilarim",
    render() {
      const students = myStudents()
        .filter((s) => s.status === 'active')
        .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));

      const pctMap = {};
      DB.raw('attendance').forEach((a) => {
        if (!students.some((s) => s.id === a.studentId)) return;
        const r = (pctMap[a.studentId] = pctMap[a.studentId] || { total: 0, ok: 0 });
        r.total++;
        if (a.status === 'present' || a.status === 'late') r.ok++;
      });

      const columns = [
        {
          head: "O'quvchi",
          cell: (s) => `<div class="flex items-center gap-3">
              ${UI_.avatar(s.firstName + ' ' + s.lastName, s.color, 'sm')}
              <div class="min-w-0"><div class="text-[13px] font-semibold truncate">${esc(s.firstName + ' ' + s.lastName)}</div>
              <div class="text-[11px] muted">${esc(s.phone)}</div></div>
            </div>`,
        },
        { head: 'Guruh', cell: (s) => esc(DB.group(s.groupId)?.name || '—') },
        {
          head: 'Davomat',
          align: 'right',
          cell: (s) => {
            const r = pctMap[s.id];
            const pct = r && r.total ? Math.round((r.ok / r.total) * 100) : 0;
            return `<span class="font-semibold" style="color:${pct >= 85 ? '#16a34a' : pct >= 70 ? '#d97706' : '#dc2626'}">${pct}%</span>`;
          },
        },
        {
          head: "O'rtacha baho",
          align: 'right',
          cell: (s) => {
            const avg = ECP.studentAvgGrade(s.id);
            return avg == null ? '<span class="muted">—</span>' : `<span class="font-semibold">${avg}</span>`;
          },
        },
        {
          head: 'Coin',
          align: 'right',
          cell: (s) => `<span class="font-semibold" style="color:#d97706">${UI_.num(ECP.coinBalance(s.id))}</span>`,
        },
        {
          head: "Qarz",
          align: 'right',
          cell: (s) => {
            const st = ECP.monthStatus(s.id, ECP.currentMonth());
            return st.due > 0 ? `<span class="font-semibold" style="color:#dc2626">${UI_.money(st.due)}</span>` : '<span class="muted">—</span>';
          },
        },
      ];

      return `
        <div class="page-head">
          <div><h1 class="page-title">O'quvchilarim</h1><p class="page-sub">${students.length} ta faol o'quvchi</p></div>
          <div class="page-actions">
            <button class="btn" id="exportStudents">${UI_.icon('file-spreadsheet')} Excel</button>
          </div>
        </div>
        <div class="card">
          ${UI_.table({ columns, rows: students })}
        </div>`;
    },
    mount(el) {
      el.querySelectorAll('[data-row-id]').forEach((row) => {
        row.style.cursor = 'pointer';
        row.addEventListener('click', () => Views.openStudentProfile(row.dataset.rowId));
      });
      el.querySelector('#exportStudents')?.addEventListener('click', () => {
        const students = myStudents().filter((s) => s.status === 'active');
        UI_.exportExcel(
          'oquvchilarim',
          [
            { head: "O'quvchi", exportValue: (s) => `${s.firstName} ${s.lastName}` },
            { head: 'Guruh', exportValue: (s) => DB.group(s.groupId)?.name || '' },
            { head: 'Telefon', exportValue: (s) => s.phone },
          ],
          students
        );
      });
    },
  });
})();
