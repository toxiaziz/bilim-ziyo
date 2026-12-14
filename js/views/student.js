/* ============================================================
   Student views: dashboard, homework, grades, attendance, payments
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

  function self() {
    return Auth.studentSelf();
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

  function myHomework() {
    const st = self();
    if (!st) return [];
    return DB.raw('homework')
      .filter((h) => h.groupId === st.groupId)
      .slice()
      .sort((a, b) => (a.deadline < b.deadline ? 1 : -1));
  }

  function myGrades() {
    const st = self();
    if (!st) return [];
    return DB.raw('grades')
      .filter((g) => g.studentId === st.id)
      .slice()
      .sort((a, b) => (a.gradedAt < b.gradedAt ? 1 : -1));
  }

  function scoreTone(score) {
    if (score >= 86) return 'green';
    if (score >= 70) return 'blue';
    if (score >= 60) return 'amber';
    return 'red';
  }

  /* ======================= DASHBOARD ======================= */
  reg('dashboard', 'student', {
    title: 'Boshqaruv paneli',
    render() {
      const st = self();
      if (!st) return UI_.empty({ icon: 'user-x', title: "Profil topilmadi", text: "Administrator bilan bog'laning." });

      const group = DB.group(st.groupId);
      const course = DB.course(group ? group.courseId : null);
      const att = ECP.attendanceStats(st.id);
      const avg = ECP.studentAvgGrade(st.id);
      const month = ECP.currentMonth();
      const pay = ECP.monthStatus(st.id, month);

      const schedule = DB.raw('schedules').filter((s) => s.groupId === st.groupId);
      const todayDow = new Date().getDay();
      const todayLessons = schedule.filter((s) => s.day === todayDow).sort((a, b) => a.startTime.localeCompare(b.startTime));
      const nextLesson = schedule
        .filter((s) => s.day !== todayDow)
        .sort((a, b) => a.day - b.day)[0];

      const homework = myHomework();
      const grades = myGrades();
      const pending = homework.filter((h) => !DB.one('grades', (g) => g.homeworkId === h.id && g.studentId === st.id));
      const announcements = DB.raw('announcements')
        .filter((a) => a.audience === 'all' || a.audience === 'students')
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 2);

      return `
        <div class="page-head">
          <div>
            <h1 class="page-title">Salom, ${esc(st.firstName)}!</h1>
            <p class="page-sub">${esc(course ? course.name : '')} · ${esc(group ? group.name : 'Guruhsiz')} · ${UI_.date(new Date())}</p>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="goHomework">${UI_.icon('clipboard-list')} Uy vazifalari</button>
          </div>
        </div>

        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-5">
          ${statCard({ label: 'Davomat', value: att.pct + '%', icon: 'calendar-check-2', tint: '#22C55E', foot: `${att.total} ta dars · ${att.absent} kelmagan` })}
          ${statCard({ label: "O'rtacha baho", value: avg == null ? '—' : avg, icon: 'award', tint: '#0EA5E9', foot: `${grades.length} ta baho` })}
          ${statCard({
            label: "Joriy oy to'lovi",
            value: pay.due > 0 ? UI_.compact(pay.due) : "To'langan",
            unit: pay.due > 0 ? 'UZS' : '',
            icon: 'wallet',
            tint: pay.due > 0 ? '#EF4444' : '#22C55E',
            foot: pay.due > 0 ? `${UI_.monthLabel(month)} uchun qarz` : UI_.monthLabel(month),
          })}
          ${statCard({ label: 'Kutilayotgan vazifa', value: pending.length, unit: 'ta', icon: 'clipboard-list', tint: '#F59E0B', foot: 'Topshirilmagan ishlar' })}
        </div>

        <div class="grid gap-5 lg:grid-cols-3 mb-5">
          <div class="card lg:col-span-2">
            <div class="card-head">
              <div><div class="card-title">Bugungi darslar</div><div class="card-sub">${UI_.dayName(todayDow)} · ${todayLessons.length} ta dars</div></div>
              <a class="btn btn-sm" href="#/schedule">Jadval ${UI_.icon('arrow-right', 14)}</a>
            </div>
            <div class="p-4">
              ${
                todayLessons.length
                  ? `<div class="divide-list">${todayLessons
                      .map(
                        (l) => `<div class="flex items-center gap-3 py-2.5">
                          <div style="width:4px;height:36px;border-radius:4px;background:${course ? course.color : '#22c55e'}"></div>
                          <div class="min-w-0 flex-1">
                            <div class="text-[13px] font-semibold truncate">${esc(group ? group.name : '')}</div>
                            <div class="text-[11.5px] muted">${esc(DB.teacher(l.teacherId) ? DB.teacher(l.teacherId).firstName + ' ' + DB.teacher(l.teacherId).lastName : '')} · ${esc(l.room)}-xona</div>
                          </div>
                          <div class="text-[12px] font-semibold mono">${l.startTime}–${l.endTime}</div>
                        </div>`
                      )
                      .join('')}</div>`
                  : `<div class="rounded-xl p-4" style="background:var(--surface-2)">
                      <div class="text-[12.5px] muted">Bugun darsingiz yo'q.</div>
                      ${
                        nextLesson
                          ? `<div class="text-[13px] font-semibold mt-1">Keyingi dars: ${UI_.dayName(nextLesson.day)}, ${nextLesson.startTime}</div>`
                          : ''
                      }
                    </div>`
              }
            </div>
          </div>

          <div class="card">
            <div class="card-head"><div><div class="card-title">So'nggi baholar</div><div class="card-sub">Oxirgi topshiriqlar</div></div></div>
            <div class="p-4">
              ${
                grades.length
                  ? `<div class="divide-list">${grades
                      .slice(0, 4)
                      .map((g) => {
                        const hw = DB.find('homework', g.homeworkId);
                        return `<div class="flex items-center justify-between gap-2 py-2">
                          <div class="min-w-0"><div class="text-[12.5px] font-medium truncate">${esc(hw ? hw.title : 'Topshiriq')}</div>
                          <div class="text-[10.5px] muted">${UI_.date(g.gradedAt)}</div></div>
                          <span class="badge badge-${scoreTone(g.score)}">${g.score}</span>
                        </div>`;
                      })
                      .join('')}</div>`
                  : `<div class="text-[12px] py-4 text-center muted">Baholar hali yo'q.</div>`
              }
              <a class="btn btn-sm w-full mt-3" href="#/grades">Barcha baholar</a>
            </div>
          </div>
        </div>

        <div class="grid gap-5 md:grid-cols-2">
          <div class="card">
            <div class="card-head"><div><div class="card-title">Uy vazifalari</div><div class="card-sub">${pending.length} ta topshirilmagan</div></div></div>
            <div class="p-4">
              ${
                homework.length
                  ? `<div class="divide-list">${homework
                      .slice(0, 4)
                      .map((h) => {
                        const gr = DB.one('grades', (g) => g.homeworkId === h.id && g.studentId === st.id);
                        return `<div class="flex items-center justify-between gap-3 py-2.5" data-hw="${h.id}" style="cursor:pointer">
                          <div class="min-w-0"><div class="text-[12.5px] font-semibold truncate">${esc(h.title)}</div>
                          <div class="text-[10.5px] muted">Muddat: ${UI_.date(h.deadline)}</div></div>
                          ${gr ? `<span class="badge badge-${scoreTone(gr.score)}">${gr.score}</span>` : `<span class="badge badge-amber">Kutilmoqda</span>`}
                        </div>`;
                      })
                      .join('')}</div>`
                  : `<div class="text-[12px] py-4 text-center muted">Topshiriqlar yo'q.</div>`
              }
              <a class="btn btn-sm w-full mt-3" href="#/homework">Barchasi</a>
            </div>
          </div>

          <div class="card">
            <div class="card-head"><div><div class="card-title">E'lonlar</div><div class="card-sub">Markaz yangiliklari</div></div></div>
            <div class="p-4">
              ${
                announcements.length
                  ? `<div class="divide-list">${announcements
                      .map(
                        (a) => `<div class="py-2.5">
                          <div class="text-[12.5px] font-semibold">${esc(a.title)}</div>
                          <div class="text-[11px] muted mt-0.5">${UI_.date(a.createdAt)}</div>
                          <div class="text-[11.5px] mt-1" style="color:var(--muted);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(a.body)}</div>
                        </div>`
                      )
                      .join('')}</div>`
                  : `<div class="text-[12px] py-4 text-center muted">E'lonlar yo'q.</div>`
              }
              <a class="btn btn-sm w-full mt-3" href="#/announcements">Barcha e'lonlar</a>
            </div>
          </div>
        </div>`;
    },
    mount(el) {
      el.querySelector('#goHomework')?.addEventListener('click', () => App.go('homework'));
      el.querySelectorAll('[data-hw]').forEach((n) =>
        n.addEventListener('click', () => Views.openHomeworkDetail(n.dataset.hw))
      );
    },
  });

  /* ======================= HOMEWORK ======================= */
  reg('homework', 'student', {
    title: 'Uy vazifalari',
    render() {
      const st = self();
      if (!st) return UI_.empty({ icon: 'user-x', title: 'Profil topilmadi' });
      const items = myHomework();
      const today = DB.iso(new Date());

      return `
        <div class="page-head">
          <div><h1 class="page-title">Uy vazifalari</h1><p class="page-sub">${esc(DB.group(st.groupId)?.name || '')} guruhi uchun ${items.length} ta topshiriq</p></div>
        </div>
        ${
          items.length
            ? `<div class="grid gap-4 md:grid-cols-2">${items
                .map((h) => {
                  const gr = DB.one('grades', (g) => g.homeworkId === h.id && g.studentId === st.id);
                  const overdue = !gr && h.deadline < today;
                  return `<article class="card card-pad hover-lift" data-hw="${h.id}" style="cursor:pointer">
                    <div class="flex items-start justify-between gap-3">
                      <div class="min-w-0">
                        <div class="text-[14px] font-bold">${esc(h.title)}</div>
                        <div class="text-[11.5px] muted mt-0.5">Muddat: ${UI_.date(h.deadline)}</div>
                      </div>
                      ${
                        gr
                          ? `<span class="badge badge-${scoreTone(gr.score)}">${gr.score}/${h.maxScore}</span>`
                          : overdue
                          ? `<span class="badge badge-red">Muddat o'tgan</span>`
                          : `<span class="badge badge-amber">Kutilmoqda</span>`
                      }
                    </div>
                    <p class="mt-2 text-[12px] leading-relaxed muted" style="display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(h.description)}</p>
                    ${
                      gr && gr.feedback
                        ? `<div class="mt-2 text-[11.5px] rounded-lg px-2.5 py-2" style="background:var(--surface-2);color:var(--muted)">${esc(gr.feedback)}</div>`
                        : ''
                    }
                    <div class="mt-3 pt-3 flex items-center justify-between text-[11.5px] muted" style="border-top:1px solid var(--border)">
                      <span>${esc(DB.teacher(h.teacherId) ? DB.teacher(h.teacherId).firstName + ' ' + DB.teacher(h.teacherId).lastName : '')}</span>
                      <span style="color:var(--brand-600);font-weight:600">Batafsil ${UI_.icon('arrow-right', 12)}</span>
                    </div>
                  </article>`;
                })
                .join('')}</div>`
            : UI_.empty({ icon: 'clipboard-list', title: "Vazifalar yo'q", text: "Guruhingizga hali topshiriq qo'shilmagan." })
        }`;
    },
    mount(el) {
      el.querySelectorAll('[data-hw]').forEach((n) =>
        n.addEventListener('click', () => Views.openHomeworkDetail(n.dataset.hw))
      );
    },
  });

  Views.openHomeworkDetail = function (id) {
    const st = self();
    const hw = DB.find('homework', id);
    if (!hw || !st || hw.groupId !== st.groupId) return;
    const gr = DB.one('grades', (g) => g.homeworkId === id && g.studentId === st.id);
    const teacher = DB.teacher(hw.teacherId);
    const overdue = !gr && hw.deadline < DB.iso(new Date());

    UI_.modal({
      title: hw.title,
      sub: `${DB.group(hw.groupId)?.name || ''} · ${esc(teacher ? teacher.firstName + ' ' + teacher.lastName : '')}`,
      body: `<div class="grid grid-cols-3 gap-3 mb-4">
          <div class="rounded-xl p-3" style="background:var(--surface-2);border:1px solid var(--border)">
            <div class="text-[10.5px] uppercase font-semibold muted">Muddat</div>
            <div class="text-[13px] font-bold mt-0.5">${UI_.date(hw.deadline)}</div>
          </div>
          <div class="rounded-xl p-3" style="background:var(--surface-2);border:1px solid var(--border)">
            <div class="text-[10.5px] uppercase font-semibold muted">Maksimal ball</div>
            <div class="text-[13px] font-bold mt-0.5">${hw.maxScore}</div>
          </div>
          <div class="rounded-xl p-3" style="background:${gr ? 'rgba(34,197,94,.08)' : 'rgba(245,158,11,.08)'};border:1px solid ${gr ? 'rgba(34,197,94,.2)' : 'rgba(245,158,11,.2)'}">
            <div class="text-[10.5px] uppercase font-semibold muted">Natija</div>
            <div class="text-[13px] font-bold mt-0.5">${gr ? gr.score + ' ball' : overdue ? "Muddat o'tgan" : 'Kutilmoqda'}</div>
          </div>
        </div>
        <div class="text-[12px] font-bold mb-1.5">Topshiriq matni</div>
        <p class="text-[13px] leading-relaxed" style="color:var(--muted)">${esc(hw.description)}</p>
        ${
          gr
            ? `<div class="mt-4 rounded-xl p-3" style="background:var(--surface-2);border:1px solid var(--border)">
                <div class="text-[12px] font-bold">O'qituvchi izohi</div>
                <div class="text-[12.5px] mt-1" style="color:var(--muted)">${esc(gr.feedback || 'Izoh qoldirilmagan.')}</div>
                <div class="text-[11px] mt-1" style="color:var(--muted)">Baholangan: ${UI_.date(gr.gradedAt)}</div>
              </div>`
            : ''
        }`,
      footer: `<button class="btn" data-close>Yopish</button>`,
    });
  };

  /* ======================= GRADES ======================= */
  reg('grades', 'student', {
    title: 'Baholar',
    render() {
      const st = self();
      if (!st) return UI_.empty({ icon: 'user-x', title: 'Profil topilmadi' });
      const grades = myGrades();
      const avg = ECP.studentAvgGrade(st.id);
      const best = grades.length ? Math.max(...grades.map((g) => g.score)) : null;
      const lowest = grades.length ? Math.min(...grades.map((g) => g.score)) : null;
      const passed = grades.filter((g) => g.score >= 60).length;

      return `
        <div class="page-head">
          <div><h1 class="page-title">Baholar</h1><p class="page-sub">Topshiriqlar bo'yicha natijalar</p></div>
        </div>
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-5">
          ${statCard({ label: "O'rtacha baho", value: avg == null ? '—' : avg, icon: 'award', tint: '#22C55E', foot: `${grades.length} ta baho` })}
          ${statCard({ label: 'Eng yuqori', value: best == null ? '—' : best, icon: 'arrow-up-right', tint: '#0EA5E9', foot: '100 ballik tizim' })}
          ${statCard({ label: 'Eng past', value: lowest == null ? '—' : lowest, icon: 'arrow-down-right', tint: '#F59E0B', foot: '100 ballik tizim' })}
          ${statCard({ label: "O'tgan topshiriqlar", value: passed, unit: `/ ${grades.length}`, icon: 'check-circle', tint: '#8B5CF6', foot: '60 balldan yuqori' })}
        </div>

        <div class="card">
          <div class="card-head"><div><div class="card-title">Baholar tarixi</div><div class="card-sub">Muddat va o'qituvchi izohlari bilan</div></div></div>
          <div class="p-4">
            ${
              grades.length
                ? `<div class="space-y-2">${grades
                    .map((g) => {
                      const hw = DB.find('homework', g.homeworkId);
                      return `<div class="flex flex-wrap items-center gap-3 rounded-xl px-3 py-2.5" style="background:var(--surface-2);border:1px solid var(--border)">
                        <div class="min-w-0 flex-1">
                          <div class="text-[12.5px] font-semibold">${esc(hw ? hw.title : 'Topshiriq')}</div>
                          <div class="text-[11px] muted">${UI_.date(g.gradedAt)}${g.feedback ? ' · ' + esc(g.feedback) : ''}</div>
                        </div>
                        <div style="width:130px">${UI_.progress(g.score)}</div>
                        <span class="badge badge-${scoreTone(g.score)}">${g.score}/${hw ? hw.maxScore : 100}</span>
                      </div>`;
                    })
                    .join('')}</div>`
                : UI_.empty({ icon: 'award', title: "Baholar yo'q", text: "O'qituvchi topshiriqlarni baholagach shu yerda ko'rinadi." })
            }
          </div>
        </div>`;
    },
  });

  /* ======================= ATTENDANCE ======================= */
  reg('attendance', 'student', {
    title: 'Davomatim',
    render() {
      const st = self();
      if (!st) return UI_.empty({ icon: 'user-x', title: 'Profil topilmadi' });
      const att = ECP.attendanceStats(st.id);
      const rows = DB.raw('attendance')
        .filter((a) => a.studentId === st.id)
        .sort((a, b) => (a.date < b.date ? 1 : -1))
        .slice(0, 40);

      return `
        <div class="page-head">
          <div><h1 class="page-title">Davomatim</h1><p class="page-sub">${esc(DB.group(st.groupId)?.name || '')} guruhi bo'yicha</p></div>
        </div>
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-5">
          ${statCard({ label: 'Umumiy davomat', value: att.pct + '%', icon: 'calendar-check-2', tint: '#22C55E', foot: `${att.total} ta dars` })}
          ${statCard({ label: 'Keldi', value: att.present, unit: 'ta', icon: 'check-circle', tint: '#0EA5E9', foot: `${att.late} marta kechikkan` })}
          ${statCard({ label: 'Kelmadi', value: att.absent, unit: 'ta', icon: 'x-circle', tint: '#EF4444', foot: 'Sababsiz yo\'qlik' })}
          ${statCard({ label: 'Sababli', value: att.excused, unit: 'ta', icon: 'file-text', tint: '#8B5CF6', foot: 'Uzrli sabab' })}
        </div>

        <div class="grid gap-5 lg:grid-cols-3 items-start">
          <div class="card lg:col-span-2">
            <div class="card-head"><div><div class="card-title">Davomat yozuvlari</div><div class="card-sub">Oxirgi ${rows.length} ta dars</div></div></div>
            <div class="p-4">
              ${
                rows.length
                  ? `<div class="space-y-1.5">${rows
                      .map(
                        (r) => `<div class="flex items-center justify-between rounded-lg px-3 py-2" style="background:var(--surface-2)">
                          <div class="flex items-center gap-3">
                            <div class="text-[12px] font-medium" style="min-width:96px">${UI_.date(r.date, 'short')}</div>
                            <div class="text-[11px] muted">${UI_.dayName(UI_.parseDate(r.date).getDay())}</div>
                          </div>
                          ${UI_.statusBadge(r.status)}
                        </div>`
                      )
                      .join('')}</div>`
                  : UI_.empty({ icon: 'calendar-x', title: "Yozuvlar yo'q", text: "Davomat hali belgilanmagan." })
              }
            </div>
          </div>
          <div class="card">
            <div class="card-head"><div><div class="card-title">Umumiy holat</div><div class="card-sub">Qatnashish foizi</div></div></div>
            <div class="card-pad">
              <div class="text-center mb-3">
                <div class="text-[38px] font-extrabold" style="letter-spacing:-1.5px">${att.pct}%</div>
                <div class="text-[12px] muted">${att.total} darsdan ${att.present + att.late} tasida qatnashgan</div>
              </div>
              ${UI_.progress(att.pct)}
              <div class="mt-4 space-y-2 text-[12px]">
                ${[
                  ['Keldi', att.present, '#16a34a'],
                  ['Kechikdi', att.late, '#d97706'],
                  ['Kelmadi', att.absent, '#dc2626'],
                  ['Sababli', att.excused, '#2563eb'],
                ]
                  .map(
                    ([label, val, color]) => `<div class="flex items-center justify-between">
                      <span class="flex items-center gap-2 muted">${UI_.legendDot(color)} ${label}</span>
                      <span class="font-semibold">${val}</span>
                    </div>`
                  )
                  .join('')}
              </div>
            </div>
          </div>
        </div>`;
    },
  });

  /* ======================= COIN SHOP ======================= */
  const ORDER_STATUS = {
    new: { label: 'Yangi', tone: 'amber' },
    ready: { label: 'Tayyor', tone: 'blue' },
    done: { label: 'Berildi', tone: 'green' },
  };

  reg('shop', 'student', {
    title: "Coin do'kon",
    render() {
      const st = self();
      if (!st) return UI_.empty({ icon: 'user-x', title: 'Profil topilmadi' });
      const balance = ECP.coinBalance(st.id);
      const totals = ECP.coinTotals(st.id);
      const items = ECP.shopItems();
      const orders = DB.raw('orders')
        .filter((o) => o.studentId === st.id)
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .slice(0, 6);
      const history = ECP.coinHistory(st.id, 8);
      const att = ECP.attendanceStats(st.id);

      return `
        <div class="page-head">
          <div><h1 class="page-title">Coin do'kon</h1><p class="page-sub">Davomat va natijalar uchun yig'ilgan coinlarni almashtiring</p></div>
          <div class="page-actions">
            <a class="btn" href="#/attendance">${UI_.icon('calendar-check-2')} Davomatim</a>
          </div>
        </div>

        <div class="card card-pad mb-5" style="background:linear-gradient(135deg,#153D2B,#1f6b45);border:0;color:#fff">
          <div class="flex flex-wrap items-center gap-5">
            <div style="width:56px;height:56px;border-radius:18px;display:grid;place-items:center;background:rgba(255,255,255,.14)">${UI_.icon('coins', 28)}</div>
            <div class="min-w-0">
              <div class="text-[11px] uppercase font-semibold" style="opacity:.7;letter-spacing:.08em">Mening coinlarim</div>
              <div class="text-[34px] font-extrabold leading-none" style="letter-spacing:-1px">${UI_.num(balance)}</div>
            </div>
            <div class="flex flex-wrap gap-6 ml-auto text-[12px]">
              <div><div style="opacity:.7">Jami yig'ilgan</div><div class="text-[15px] font-bold">${UI_.num(totals.earned)}</div></div>
              <div><div style="opacity:.7">Sarflangan</div><div class="text-[15px] font-bold">${UI_.num(totals.spent)}</div></div>
              <div><div style="opacity:.7">Davomat</div><div class="text-[15px] font-bold">${att.pct}%</div></div>
            </div>
          </div>
        </div>

        <div class="grid gap-5 lg:grid-cols-3 items-start">
          <div class="lg:col-span-2">
            <div class="card">
              <div class="card-head"><div><div class="card-title">Do'kon</div><div class="card-sub">${items.length} ta mahsulot mavjud</div></div></div>
              <div class="p-4">
                ${
                  items.length
                    ? `<div class="grid gap-4 sm:grid-cols-2">${items
                        .map((item) => {
                          const canBuy = balance >= item.price && Number(item.stock) > 0;
                          return `<article class="card card-pad flex flex-col gap-3" style="box-shadow:none">
                            <div class="flex items-start gap-3">
                              <div class="stat-icon" style="--tint:${item.color || '#22c55e'};flex:none">${UI_.icon(item.icon || 'gift')}</div>
                              <div class="min-w-0 flex-1">
                                <div class="text-[13.5px] font-bold">${esc(item.name)}</div>
                                <div class="text-[11.5px] muted mt-0.5">${esc(item.desc || '')}</div>
                              </div>
                            </div>
                            <div class="mt-auto flex items-center justify-between gap-2 pt-2.5" style="border-top:1px solid var(--border)">
                              <div>
                                <div class="text-[13.5px] font-extrabold" style="color:var(--brand-600)">${item.price} <span class="text-[10.5px] font-semibold">coin</span></div>
                                <div class="text-[10.5px] muted">${Number(item.stock) > 0 ? `${item.stock} ta qoldi` : 'Tugagan'}</div>
                              </div>
                              <button class="btn btn-sm ${canBuy ? 'btn-primary' : ''}" data-buy="${item.id}" ${canBuy ? '' : 'disabled'}>
                                ${UI_.icon('shopping-bag', 14)} Sotib olish
                              </button>
                            </div>
                          </article>`;
                        })
                        .join('')}</div>`
                    : UI_.empty({ icon: 'shopping-bag', title: "Do'kon bo'sh", text: "Tez orada yangi mahsulotlar qo'shiladi." })
                }
              </div>
            </div>
          </div>

          <div class="space-y-5">
            <div class="card">
              <div class="card-head"><div><div class="card-title">Coin qanday ishlaydi?</div><div class="card-sub">Davomat uchun bonus</div></div></div>
              <div class="card-pad space-y-2 text-[12px]">
                ${[
                  ['check-circle', 'Darsga keldi', '+10 coin', '#16a34a'],
                  ['clock', 'Kechikdi', '+4 coin', '#d97706'],
                  ['file-text', 'Sababli', '+2 coin', '#2563eb'],
                  ['award', 'Bahosi 86+', '+20 coin', '#8b5cf6'],
                ]
                  .map(
                    ([icon, label, bonus, color]) => `<div class="flex items-center justify-between gap-2 rounded-lg px-3 py-2" style="background:var(--surface-2)">
                      <span class="flex items-center gap-2"><span style="color:${color}">${UI_.icon(icon, 15)}</span>${label}</span>
                      <span class="font-bold" style="color:var(--brand-600)">${bonus}</span>
                    </div>`
                  )
                  .join('')}
                <div class="text-[11px] muted pt-1">Coinlar davomat belgilanganda avtomatik qo'shiladi.</div>
              </div>
            </div>

            <div class="card">
              <div class="card-head"><div><div class="card-title">Xaridlar tarixi</div><div class="card-sub">${orders.length} ta buyurtma</div></div></div>
              <div class="p-4">
                ${
                  orders.length
                    ? `<div class="space-y-1.5">${orders
                        .map((o) => {
                          const stt = ORDER_STATUS[o.status] || ORDER_STATUS.new;
                          return `<div class="flex items-center justify-between gap-2 rounded-lg px-3 py-2" style="background:var(--surface-2)">
                            <div class="min-w-0"><div class="text-[12px] font-semibold truncate">${esc(o.itemName || (DB.find('shopItems', o.itemId) || {}).name || 'Mahsulot')}</div>
                            <div class="text-[10.5px] muted">${UI_.date(o.createdAt)} · ${o.price} coin</div></div>
                            <span class="badge badge-${stt.tone}">${stt.label}</span>
                          </div>`;
                        })
                        .join('')}</div>`
                    : `<div class="text-[12px] py-4 text-center muted">Hali xarid qilmagansiz.</div>`
                }
              </div>
            </div>

            <div class="card">
              <div class="card-head"><div><div class="card-title">Coinlar harakati</div><div class="card-sub">Oxirgi yozuvlar</div></div></div>
              <div class="p-4">
                ${
                  history.length
                    ? `<div class="space-y-1.5">${history
                        .map((c) => {
                          const earn = c.type !== 'spend';
                          return `<div class="flex items-center justify-between gap-2 rounded-lg px-3 py-2" style="background:var(--surface-2)">
                            <div class="min-w-0"><div class="text-[11.5px] font-medium truncate">${esc(c.reason || 'Bonus')}</div>
                            <div class="text-[10.5px] muted">${UI_.date(c.createdAt)}</div></div>
                            <span class="badge badge-${earn ? 'green' : 'red'} badge-plain">${earn ? '+' : '−'}${c.amount}</span>
                          </div>`;
                        })
                        .join('')}</div>`
                    : `<div class="text-[12px] py-4 text-center muted">Harakatlar yo'q.</div>`
                }
              </div>
            </div>
          </div>
        </div>`;
    },
    mount(el) {
      const st = self();
      el.querySelectorAll('[data-buy]').forEach((btn) =>
        btn.addEventListener('click', async () => {
          const item = DB.find('shopItems', btn.dataset.buy);
          if (!item || !st) return;
          const balance = ECP.coinBalance(st.id);
          const ok = await UI_.confirm({
            title: 'Xaridni tasdiqlash',
            message: `«${item.name}» uchun ${item.price} coin sarflanadi. Qoldiq: ${balance - item.price} coin.`,
            confirmText: 'Sotib olish',
            danger: false,
          });
          if (!ok) return;
          const res = ECP.purchaseItem(st.id, item.id);
          if (!res.ok) {
            UI_.toast(res.error, 'error');
            return;
          }
          UI_.toast(`«${item.name}» sotib olindi. Administratorga xabar yuborildi.`);
          App.refresh();
        })
      );
    },
  });

  /* ======================= PAYMENTS ======================= */
  reg('payments', 'student', {
    title: "To'lovlar",
    render() {
      const st = self();
      if (!st) return UI_.empty({ icon: 'user-x', title: 'Profil topilmadi' });
      const month = ECP.currentMonth();
      const cur = ECP.monthStatus(st.id, month);
      const payments = DB.raw('payments')
        .filter((p) => p.studentId === st.id)
        .sort((a, b) => (a.date < b.date ? 1 : -1));
      const totalPaid = payments.reduce((s, p) => s + Number(p.amount || 0), 0);

      return `
        <div class="page-head">
          <div><h1 class="page-title">To'lovlar</h1><p class="page-sub">O'quv to'lovlari tarixi va qarzdorlik</p></div>
        </div>
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-5">
          ${statCard({ label: "Oylik to'lov", value: UI_.compact(cur.fee), unit: 'UZS', icon: 'receipt', tint: '#0EA5E9', foot: UI_.monthLabel(month) })}
          ${statCard({ label: "To'langan (oy)", value: UI_.compact(cur.paid), unit: 'UZS', icon: 'wallet', tint: '#22C55E', foot: cur.status === 'paid' ? "To'liq to'langan" : 'Qismiy to\'lov' })}
          ${statCard({ label: 'Qarzdorlik', value: cur.due > 0 ? UI_.compact(cur.due) : '0', unit: 'UZS', icon: 'alert-triangle', tint: cur.due > 0 ? '#EF4444' : '#22C55E', foot: cur.due > 0 ? "To'lov qilinishi kerak" : "Qarz yo'q" })}
          ${statCard({ label: "Jami to'langan", value: UI_.compact(totalPaid), unit: 'UZS', icon: 'trending-up', tint: '#8B5CF6', foot: `${payments.length} ta to'lov` })}
        </div>

        <div class="grid gap-5 lg:grid-cols-3 items-start">
          <div class="card lg:col-span-2">
            <div class="card-head"><div><div class="card-title">To'lovlar tarixi</div><div class="card-sub">Barcha qayd etilgan to'lovlar</div></div></div>
            <div class="p-4">
              ${
                payments.length
                  ? `<div class="space-y-1.5">${payments
                      .map(
                        (p) => `<div class="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2.5" style="background:var(--surface-2);border:1px solid var(--border)">
                          <div>
                            <div class="text-[13px] font-semibold">${UI_.money(p.amount)}</div>
                            <div class="text-[11px] muted">${UI_.date(p.date)} · ${esc(p.method)} · ${UI_.monthLabel(p.month)}</div>
                          </div>
                          <span class="badge badge-green badge-plain">Qabul qilindi</span>
                        </div>`
                      )
                      .join('')}</div>`
                  : UI_.empty({ icon: 'wallet', title: "To'lovlar yo'q", text: "To'lovlar qayd etilgach shu yerda ko'rinadi." })
              }
            </div>
          </div>

          <div class="card">
            <div class="card-head"><div><div class="card-title">Oylik holat</div><div class="card-sub">So'nggi 6 oy</div></div></div>
            <div class="card-pad space-y-2">
              ${ECP.lastMonths(6)
                .slice()
                .reverse()
                .map((m) => {
                  const p = ECP.monthStatus(st.id, m.key);
                  return `<div class="flex items-center justify-between gap-2 rounded-lg px-3 py-2" style="background:var(--surface-2)">
                    <span class="text-[12px] font-medium">${UI_.monthLabel(m.key)}</span>
                    ${p.status === 'paid' ? `<span class="badge badge-green">To'langan</span>` : p.status === 'partial' ? `<span class="badge badge-amber">${UI_.money(p.due)} qoldi</span>` : `<span class="badge badge-red">${UI_.money(p.due)}</span>`}
                  </div>`;
                })
                .join('')}
            </div>
          </div>
        </div>`;
    },
  });
})();
