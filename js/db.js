/* ============================================================
   Bilim Ziyo — Data layer
   Local, persistent "database" (localStorage) with a repository API.
   Every view reads/writes through DB, so all statistics are derived
   from stored records. The API mirrors a document store, making a
   Firebase/Supabase adapter straightforward.
   ============================================================ */
(function () {
  'use strict';

  const KEY = 'ecp_db_v1';
  const SETTINGS_KEY = 'ecp_theme';
  let state = null;

  /* ---------------- helpers ---------------- */
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  const addDays = (d, n) => {
    const x = new Date(d);
    x.setDate(x.getDate() + n);
    return x;
  };
  const startOfDay = (d) => {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  };
  const UID = (p) => `${p}_${Math.random().toString(36).slice(2, 7)}${Date.now().toString(36).slice(-4)}`;

  function hashPassword(p) {
    let h = 5381;
    const s = 'bilimziyo::' + p;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
    return 'h' + (h >>> 0).toString(16) + '_' + s.length;
  }

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const COLORS = ['#16A34A', '#0EA5E9', '#8B5CF6', '#F59E0B', '#EF4444', '#14B8A6', '#6366F1', '#DB2777'];

  /* ---------------- coin shop catalog ---------------- */
  function defaultShopItems() {
    return [
      { id: 'si1', name: 'Markaz krujkasi', desc: "Bilim Ziyo logotipi tushirilgan krujka. Issiq choy uchun.", price: 120, stock: 30, icon: 'coffee', color: '#0EA5E9', active: true },
      { id: 'si2', name: 'Bloknot + ruchka', desc: "Brendlangan daftar va qalam to'plami.", price: 150, stock: 40, icon: 'pencil', color: '#8B5CF6', active: true },
      { id: 'si3', name: 'Bepul qo\'shimcha dars', desc: "Istalgan fan bo'yicha 1 ta bepul qo'shimcha dars.", price: 250, stock: 20, icon: 'book-open', color: '#16A34A', active: true },
      { id: 'si4', name: 'Markaz futbolkasi', desc: "Bilim Ziyo logotipi tushirilgan futbolka.", price: 400, stock: 12, icon: 'shirt', color: '#F59E0B', active: true },
      { id: 'si5', name: 'IELTS mock imtihon', desc: "To'liq mock imtihon va natija tahlili.", price: 500, stock: 15, icon: 'award', color: '#6366F1', active: true },
      { id: 'si6', name: 'Kino bileti (2 kishi)', desc: "Do'stingiz bilan birga kinoga bilet.", price: 600, stock: 8, icon: 'ticket', color: '#DB2777', active: true },
      { id: 'si7', name: "1 oylik 10% chegirma", desc: "Keyingi oy to'loviga 10% chegirma.", price: 800, stock: 10, icon: 'percent', color: '#14B8A6', active: true },
      { id: 'si8', name: 'Powerbank', desc: '10 000 mAh quvvat bank.', price: 1200, stock: 4, icon: 'battery-charging', color: '#EF4444', active: true },
    ];
  }

  /* ---------------- seed data ---------------- */
  function seed() {
    const rnd = mulberry32(20261204);
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    const today = startOfDay(new Date());

    /* --- courses --- */
    const courses = [
      { id: 'c1', name: 'Ingliz tili', fee: 450000, duration: 9, color: '#16A34A', desc: "A1 dan B2 gacha umumiy ingliz tili kursi" },
      { id: 'c2', name: 'IELTS tayyorlov', fee: 700000, duration: 4, color: '#0EA5E9', desc: 'IELTS 6.5+ uchun intensiv tayyorlov' },
      { id: 'c3', name: 'Matematika', fee: 500000, duration: 9, color: '#8B5CF6', desc: "Maktab dasturi va olimpiada masalalari" },
      { id: 'c4', name: 'Ona tili va adabiyot', fee: 400000, duration: 9, color: '#F59E0B', desc: "Milliy sertifikat va imtihonga tayyorlov" },
      { id: 'c5', name: 'Informatika', fee: 600000, duration: 6, color: '#6366F1', desc: 'Kompyuter savodxonligi va dasturlash asoslari' },
      { id: 'c6', name: 'Rus tili', fee: 450000, duration: 9, color: '#14B8A6', desc: "So'zlashuv va grammatika kursi" },
      { id: 'c7', name: 'Kimyo', fee: 500000, duration: 9, color: '#EF4444', desc: 'Umumta’lim va tibbiyot yo‘nalishi uchun' },
      { id: 'c8', name: 'Biologiya', fee: 500000, duration: 9, color: '#DB2777', desc: 'Tibbiyot universitetlariga tayyorlov' },
      { id: 'c9', name: 'Grafik dizayn', fee: 800000, duration: 6, color: '#22C55E', desc: 'Figma, Photoshop va brending asoslari' },
    ];

    /* --- teachers --- */
    const teacherSeed = [
      { first: 'Sardor', last: 'Tursunov', subject: 'Ingliz tili', salary: 5200000, courseId: 'c1' },
      { first: 'Dilnoza', last: 'Yusupova', subject: 'Matematika', salary: 4800000, courseId: 'c3' },
      { first: 'Aziz', last: 'Norov', subject: 'Informatika', salary: 5000000, courseId: 'c5' },
      { first: 'Nilufar', last: 'Sattorova', subject: 'Rus tili', salary: 4200000, courseId: 'c6' },
      { first: 'Bekzod', last: 'Hamidov', subject: 'Kimyo', salary: 4500000, courseId: 'c7' },
      { first: 'Madina', last: 'Sobirova', subject: 'Ona tili va adabiyot', salary: 4100000, courseId: 'c4' },
      { first: 'Jasmina', last: 'Karimova', subject: 'Biologiya', salary: 4400000, courseId: 'c8' },
      { first: 'Sevinch', last: 'Odilova', subject: 'Grafik dizayn', salary: 5500000, courseId: 'c9' },
    ];

    const teachers = teacherSeed.map((t, i) => ({
      id: 't' + (i + 1),
      firstName: t.first,
      lastName: t.last,
      phone: '+998 90 ' + String(100 + i * 7).padStart(3, '0') + ' ' + String(10 + i).padStart(2, '0') + ' ' + String(20 + i).padStart(2, '0'),
      subject: t.subject,
      salary: t.salary,
      hireDate: iso(new Date(2023 + (i % 3), (i * 2) % 12, 5 + i)),
      status: 'active',
      courseId: t.courseId,
      birthDate: iso(new Date(1985 + (i % 9), (i * 3) % 12, 8 + (i % 17))),
      education: i % 2 === 0 ? 'Oliy' : "O'rta maxsus",
      address: 'Toshkent sh., Yunusobod tumani',
      bio: `${t.subject} bo'yicha ${3 + (i % 6)} yillik tajribaga ega o'qituvchi.`,
      color: COLORS[i % COLORS.length],
    }));

    /* --- groups --- */
    const groupSeed = [
      { id: 'g1', name: 'ING-A1-01', courseId: 'c1', teacherId: 't1', room: '101', days: [1, 3, 5], time: '09:00', cap: 16, status: 'active' },
      { id: 'g2', name: 'ING-B1-02', courseId: 'c1', teacherId: 't1', room: '102', days: [2, 4, 6], time: '11:00', cap: 14, status: 'active' },
      { id: 'g3', name: 'IELTS-01', courseId: 'c2', teacherId: 't1', room: '103', days: [1, 3, 5], time: '14:00', cap: 12, status: 'active' },
      { id: 'g4', name: 'MAT-01', courseId: 'c3', teacherId: 't2', room: '201', days: [2, 4], time: '10:00', cap: 18, status: 'active' },
      { id: 'g5', name: 'MAT-02', courseId: 'c3', teacherId: 't2', room: '201', days: [1, 4], time: '15:00', cap: 18, status: 'inactive' },
      { id: 'g6', name: 'INF-01', courseId: 'c5', teacherId: 't3', room: '301', days: [1, 4], time: '16:00', cap: 14, status: 'active' },
      { id: 'g7', name: 'RUS-01', courseId: 'c6', teacherId: 't4', room: '202', days: [3, 5], time: '15:00', cap: 16, status: 'active' },
      { id: 'g8', name: 'KIM-01', courseId: 'c7', teacherId: 't5', room: '302', days: [2, 5], time: '13:00', cap: 14, status: 'active' },
      { id: 'g9', name: 'ONAT-01', courseId: 'c4', teacherId: 't6', room: '203', days: [2, 6], time: '09:00', cap: 16, status: 'active' },
      { id: 'g10', name: 'BIO-01', courseId: 'c8', teacherId: 't7', room: '204', days: [3, 6], time: '11:00', cap: 14, status: 'active' },
      { id: 'g11', name: 'DIZ-01', courseId: 'c9', teacherId: 't8', room: '303', days: [1, 3], time: '17:00', cap: 12, status: 'active' },
    ];

    /* --- students (120) --- */
    const male = ['Aziz', 'Jasur', 'Bekzod', 'Otabek', 'Islom', 'Doniyor', 'Shohruh', 'Timur', 'Ulug‘bek', 'Rustam', 'Jahongir', 'Farrux', 'Doston', 'Sanjar', 'Anvar', 'Diyor', 'Bobur', 'Kamron', 'Sardor', 'Islombek'];
    const female = ['Dilnoza', 'Malika', 'Nilufar', 'Zulfiya', 'Sevinch', 'Madina', 'Gulnora', 'Dildora', 'Kamola', 'Zarina', 'Mohira', 'Nargiza', 'Shahnoza', 'Feruza', 'Ozoda', 'Munisa', 'Diyora', 'Aziza', 'Sevara', 'Lola'];
    const surnames = ['Karimov', 'Yusupov', 'Rahimov', 'Abdullayev', 'Qodirov', 'Ismoilov', 'Nazarov', 'Yo‘ldoshev', 'Ergashev', 'Sattorov', 'Xolmatov', 'Rasulov', 'Tursunov', 'Mirzayev', 'Sultonov', 'Aliyev', 'Norqulov', 'Yoqubov', 'Qosimov', 'Ashurov', 'Xudoyberdiyev', 'Ruziyev', 'Sobirov', 'Erkinov'];
    const fathers = ['Karim', 'Bahodir', 'Shavkat', 'Rustam', 'Ulug‘bek', 'Olim', 'Jasur', 'Sanjar', 'Farhod', 'Bahrom', 'Timur', 'Anvar'];

    const groupPlan = [
      { g: 'g1', n: 12 }, { g: 'g2', n: 11 }, { g: 'g3', n: 10 }, { g: 'g4', n: 12 },
      { g: 'g5', n: 6 }, { g: 'g6', n: 11 }, { g: 'g7', n: 11 }, { g: 'g8', n: 11 },
      { g: 'g9', n: 12 }, { g: 'g10', n: 12 }, { g: 'g11', n: 12 },
    ];

    const students = [];
    const usedNames = new Set();
    let idx = 0;
    groupPlan.forEach((plan) => {
      for (let k = 0; k < plan.n; k++) {
        let first, last, full;
        let guard = 0;
        do {
          const isMale = idx % 2 === 0;
          first = isMale ? male[(idx * 3 + k) % male.length] : female[(idx * 3 + k) % female.length];
          last = surnames[(idx * 5 + k * 3) % surnames.length];
          full = first + ' ' + last;
          idx++;
          guard++;
        } while (usedNames.has(full) && guard < 80);
        usedNames.add(full);
        const gender = ['Dilnoza', 'Malika', 'Nilufar', 'Zulfiya', 'Sevinch', 'Madina', 'Gulnora', 'Dildora', 'Kamola', 'Zarina', 'Mohira', 'Nargiza', 'Shahnoza', 'Feruza', 'Ozoda', 'Munisa', 'Diyora', 'Aziza', 'Sevara', 'Lola'].includes(first) ? 'f' : 'm';
        const surnameG = gender === 'f' ? last + 'a' : last;
        const reg = k < 2 && plan === groupPlan[0] ? addDays(today, -int(3, 24)) : addDays(today, -int(40, 320));
        const phone = '+998 9' + int(0, 9) + ' ' + String(int(100, 999)) + ' ' + String(int(10, 99)) + ' ' + String(int(10, 99));
        students.push({
          id: 'st' + String(students.length + 1).padStart(3, '0'),
          firstName: first,
          lastName: surnameG,
          gender,
          groupId: plan.g,
          phone,
          parentName: pick(fathers) + ' ' + surnameG,
          parentPhone: '+998 9' + int(0, 9) + ' ' + String(int(100, 999)) + ' ' + String(int(10, 99)) + ' ' + String(int(10, 99)),
          birthDate: iso(new Date(int(2004, 2013), int(0, 11), int(1, 27))),
          regDate: iso(reg),
          status: rnd() < 0.045 ? 'inactive' : 'active',
          address: pick(['Toshkent sh., Chilonzor tumani', 'Toshkent sh., Yunusobod tumani', 'Toshkent sh., Mirzo Ulug‘bek tumani', 'Toshkent sh., Sergeli tumani', 'Toshkent vil., Qibray tumani']),
          note: '',
          color: COLORS[students.length % COLORS.length],
        });
      }
    });

    /* --- student & teacher user accounts --- */
    const users = [];

    /* --- schedules --- */
    const schedules = [];
    groupSeed.forEach((g) => {
      g.days.forEach((d) => {
        schedules.push({
          id: 'sc_' + g.id + '_' + d,
          groupId: g.id,
          teacherId: g.teacherId,
          day: d,
          startTime: g.time,
          endTime: addMinutes(g.time, 90),
          room: g.room,
          courseId: g.courseId,
        });
      });
    });

    function addMinutes(t, m) {
      const [h, mm] = t.split(':').map(Number);
      const total = h * 60 + mm + m;
      return pad(Math.floor(total / 60)) + ':' + pad(total % 60);
    }

    /* --- attendance: last 60 days --- */
    const attendance = [];
    const statuses = ['present', 'present', 'present', 'present', 'present', 'present', 'present', 'present', 'present', 'present', 'present', 'present', 'late', 'absent', 'excused'];
    const start = addDays(today, -60);
    for (let i = 0; i <= 60; i++) {
      const d = addDays(start, i);
      const dow = d.getDay();
      groupSeed.forEach((g) => {
        if (!g.days.includes(dow)) return;
        const members = students.filter((s) => s.groupId === g.id && s.status === 'active');
        members.forEach((s) => {
          attendance.push({
            id: 'at_' + g.id + '_' + iso(d) + '_' + s.id,
            studentId: s.id,
            groupId: g.id,
            teacherId: g.teacherId,
            date: iso(d),
            status: pick(statuses),
            note: '',
          });
        });
      });
    }

    /* --- payments: last 6 months --- */
    const payments = [];
    const methods = ['Naqd', 'Plastik karta', "Bank o'tkazmasi", 'Click', 'Payme'];
    const fees = {};
    courses.forEach((c) => (fees[c.id] = c.fee));
    const studentFee = {};
    students.forEach((s) => {
      const g = groupSeed.find((x) => x.id === s.groupId);
      studentFee[s.id] = fees[g.courseId];
    });

    for (let m = 5; m >= 0; m--) {
      const md = new Date(today.getFullYear(), today.getMonth() - m, 1);
      const mk = monthKey(md);
      const isCurrent = m === 0;
      students.forEach((s) => {
        if (s.status !== 'active') return;
        const fee = studentFee[s.id];
        const roll = rnd();
        let amount = 0;
        if (isCurrent) {
          if (roll < 0.62) amount = fee;
          else if (roll < 0.82) amount = Math.round((fee * (0.3 + rnd() * 0.4)) / 50000) * 50000;
        } else if (roll < 0.9) amount = fee;
        else if (roll < 0.95) amount = Math.round((fee * 0.5) / 50000) * 50000;
        if (!amount) return;
        const day = isCurrent ? int(1, Math.max(1, today.getDate())) : int(2, 12);
        payments.push({
          id: 'pm_' + mk + '_' + s.id,
          studentId: s.id,
          amount,
          month: mk,
          date: iso(new Date(md.getFullYear(), md.getMonth(), day)),
          method: pick(methods),
          note: amount < fee ? "Qismiy to'lov" : '',
          receivedBy: 'u_admin',
        });
      });
    }

    /* --- expenses: last 6 months --- */
    const expenses = [];
    const expensePlan = [
      ['Bino ijarasi', 'Ijara', 6000000],
      ["Kommunal to'lovlar", 'Kommunal', 1900000],
      ['Reklama va marketing', 'Marketing', 2400000],
      ["O'quv qurollari", 'Jihozlar', 900000],
    ];
    for (let m = 5; m >= 0; m--) {
      const md = new Date(today.getFullYear(), today.getMonth() - m, 1);
      expensePlan.forEach(([title, cat, base], i) => {
        expenses.push({
          id: 'ex_' + monthKey(md) + '_' + i,
          title,
          category: cat,
          amount: base + int(-1, 3) * 100000,
          date: iso(new Date(md.getFullYear(), md.getMonth(), 3 + i)),
          note: '',
        });
      });
      if (rnd() < 0.5) {
        expenses.push({
          id: 'ex_' + monthKey(md) + '_x',
          title: 'Kanselyariya xarajatlari',
          category: 'Boshqa',
          amount: int(4, 12) * 100000,
          date: iso(new Date(md.getFullYear(), md.getMonth(), 16)),
          note: '',
        });
      }
    }

    /* --- homework & grades --- */
    const homework = [];
    const homeworkTitles = {
      c1: ['Unit 4: Present Perfect', 'Writing: My hometown', 'Listening practice — BBC'],
      c2: ['Task 2: Opinion essay', 'Reading: Cambridge Test 3', 'Speaking Part 2 tayyorlash'],
      c3: ['Kvadrat tenglamalar — 20 misol', 'Funksiya grafigi', 'Uchburchaklar geometriyasi'],
      c4: ['Badiiy matn tahlili', 'Insho: Vatan tuyg‘usi', 'Imlo mashqlari'],
      c5: ['Python: tsikl operatorlari', 'HTML/CSS mini loyiha', 'Algoritm tuzish'],
      c6: ['Падежи — упражнения', 'Сочинение: Мой город', 'Диалог: В магазине'],
      c7: ['Davriy jadval mashqi', 'Kimyoviy reaksiyalar', 'Molyar massa masalalari'],
      c8: ['Hujayra tuzilishi', 'Irsiyat qonunlari', 'Organizm sistemalari'],
      c9: ['Figma: mobil ilova maketi', 'Brend logotip ishlab chiqish', 'Portfolio sahifasi'],
    };
    const grades = [];
    groupSeed.forEach((g) => {
      const titles = homeworkTitles[g.courseId] || ['Amaliy mashg‘ulot'];
      titles.forEach((title, ti) => {
        const offset = ti === 0 ? -int(8, 20) : ti === 1 ? -int(1, 6) : int(2, 15);
        const createdAt = iso(addDays(today, offset - 7));
        const deadline = iso(addDays(today, offset));
        const hw = {
          id: 'hw_' + g.id + '_' + ti,
          groupId: g.id,
          teacherId: g.teacherId,
          courseId: g.courseId,
          title,
          description: `${title} mavzusi bo'yicha topshiriq. Batafsil yo'riqnoma guruh chatida yuborildi. Topshiriqni belgilangan muddatgacha yuklash talab etiladi.`,
          deadline,
          maxScore: 100,
          createdAt,
        };
        homework.push(hw);
        if (new Date(deadline) < today) {
          students
            .filter((s) => s.groupId === g.id && s.status === 'active')
            .forEach((s) => {
              if (rnd() < 0.82) {
                grades.push({
                  id: 'gr_' + hw.id + '_' + s.id,
                  homeworkId: hw.id,
                  studentId: s.id,
                  groupId: g.id,
                  score: int(58, 100),
                  feedback: pick(['Yaxshi natija!', "Davom eting, yanada yaxshi bo'lishi mumkin.", 'Ajoyib ish!', "Ba'zi xatolarga e'tibor bering."]),
                  gradedAt: iso(addDays(new Date(deadline), 2)),
                  gradedBy: g.teacherId,
                });
              }
            });
        }
      });
    });

    /* --- announcements --- */
    const announcements = [
      { id: 'an1', title: 'Yangi o‘quv semestri boshlandi', body: "Hurmatli o'quvchilar va o'qituvchilar! 2026-yilning qishki semestri rasman boshlandi. Dars jadvali yangilangan, iltimos shaxsiy kabinetingizdan tekshiring.", audience: 'all', createdAt: iso(addDays(today, -6)), authorId: 'u_admin' },
      { id: 'an2', title: 'Ota-onalar yig‘ilishi', body: "Joriy oyning shanba kuni soat 11:00 da ota-onalar yig'ilishi bo'lib o'tadi. Barcha ota-onalarni kutib qolamiz. Manzil: 2-qavat, konferens-zal.", audience: 'students', createdAt: iso(addDays(today, -3)), authorId: 'u_admin' },
      { id: 'an3', title: 'IELTS mock imtihon', body: 'IELTS guruhi o‘quvchilari uchun bepul mock imtihon o‘tkaziladi. Ro‘yxatdan o‘tish uchun o‘qituvchingizga murojaat qiling.', audience: 'students', createdAt: iso(addDays(today, -2)), authorId: 'u_admin' },
      { id: 'an4', title: 'O‘qituvchilar uchun metodik seminar', body: "Barcha o'qituvchilar uchun zamonaviy o'qitish metodikasi bo'yicha seminar o'tkaziladi. Qatnashish majburiy.", audience: 'teachers', createdAt: iso(addDays(today, -1)), authorId: 'u_admin' },
      { id: 'an5', title: 'To‘lovlar bo‘yicha eslatma', body: "Joriy oy uchun o'quv to'lovlarini oyning 10-sanasigacha amalga oshirishni so'raymiz. To'lovni naqd, plastik karta yoki Click/Payme orqali amalga oshirish mumkin.", audience: 'students', createdAt: iso(today), authorId: 'u_admin' },
    ];

    /* --- notifications --- */
    const notifications = [
      { id: 'nt1', userId: 'u_admin', type: 'payment', title: "To'lanmagan o'quv to'lovlari", message: "Joriy oy uchun bir nechta o'quvchida qarzdorlik mavjud. Moliyaviy hisobotni tekshiring.", createdAt: new Date(Date.now() - 1000 * 60 * 18).toISOString(), read: false, link: '#/finance' },
      { id: 'nt2', userId: 'u_admin', type: 'student', title: 'Yangi o‘quvchilar ro‘yxatdan o‘tdi', message: "So'nggi 24 soatda 2 ta yangi o'quvchi qo'shildi.", createdAt: new Date(Date.now() - 1000 * 60 * 92).toISOString(), read: false, link: '#/students' },
      { id: 'nt3', userId: 'u_admin', type: 'attendance', title: 'Davomat yangilandi', message: "Bugungi darslar bo'yicha davomat belgilandi.", createdAt: new Date(Date.now() - 1000 * 60 * 200).toISOString(), read: false, link: '#/attendance' },
      { id: 'nt4', userId: 'u_admin', type: 'system', title: 'Tizim yangilandi', message: 'Boshqaruv panelining yangi versiyasi ishga tushirildi.', createdAt: new Date(Date.now() - 1000 * 60 * 60 * 20).toISOString(), read: true, link: '#/dashboard' },
    ];
    students.slice(0, 12).forEach((s, i) => {
      notifications.push({
        id: 'nt_s' + i,
        userId: s.userId,
        type: 'homework',
        title: 'Yangi uy vazifasi',
        message: "Guruhingizga yangi uy vazifasi qo'shildi. Muddatni tekshiring.",
        createdAt: new Date(Date.now() - 1000 * 60 * (30 + i * 17)).toISOString(),
        read: i % 3 === 0,
        link: '#/homework',
      });
    });

    /* --- logs --- */
    const logs = [
      { id: 'lg1', userId: 'u_admin', userName: 'Nodira Alimova', action: "Yangi o'quvchi qo'shildi", detail: students[0].firstName + ' ' + students[0].lastName, createdAt: iso(addDays(today, -1)) + 'T10:24:00' },
      { id: 'lg2', userId: 'u_t1', userName: 'Sardor Tursunov', action: 'Davomat belgilandi', detail: 'ING-A1-01 guruhi', createdAt: iso(addDays(today, -1)) + 'T09:12:00' },
      { id: 'lg3', userId: 'u_admin', userName: 'Nodira Alimova', action: "To'lov qabul qilindi", detail: "1 200 000 UZS — " + students[3].firstName + ' ' + students[3].lastName, createdAt: iso(addDays(today, -2)) + 'T16:41:00' },
      { id: 'lg4', userId: 'u_t2', userName: 'Dilnoza Yusupova', action: 'Uy vazifasi baholandi', detail: 'MAT-01 guruhi', createdAt: iso(addDays(today, -2)) + 'T14:05:00' },
      { id: 'lg5', userId: 'u_admin', userName: 'Nodira Alimova', action: 'Yangi guruh yaratildi', detail: 'DIZ-01', createdAt: iso(addDays(today, -4)) + 'T11:30:00' },
      { id: 'lg6', userId: 'u_admin', userName: 'Nodira Alimova', action: "E'lon joylashtirildi", detail: "To'lovlar bo'yicha eslatma", createdAt: iso(addDays(today, -5)) + 'T09:00:00' },
    ];

    const settings = {
      centerName: 'Bilim Ziyo',
      legalName: "Bilim Ziyo o'quv markazi",
      phone: '+998 71 200 12 34',
      address: "Toshkent sh., Amir Temur ko'chasi 108",
      logo: null,
      currency: 'UZS',
      theme: 'light',
      locale: 'uz',
      emailNotifications: true,
      smsNotifications: false,
      academicYear: '2026-2027',
    };

    /* --- coin shop: catalog + opening coin bonus --- */
    const shopItems = defaultShopItems();
    const coinTx = [];
    students
      .filter((s) => s.status === 'active')
      .forEach((s) => {
        const bonus = coinBonusFor(s.id, attendance, grades);
        if (bonus > 0) {
          coinTx.push({
            id: 'ct_bonus_' + s.id,
            studentId: s.id,
            type: 'earn',
            amount: bonus,
            reason: 'Davomat va baholar uchun bonus',
            createdAt: iso(addDays(today, -1)),
            refId: 'bonus_' + s.id,
          });
        }
      });

    return {
      meta: { version: 1, seededAt: new Date().toISOString(), coinsSeeded: true },
      settings,
      users,
      courses,
      teachers,
      groups: groupSeed,
      students,
      schedules,
      attendance,
      payments,
      expenses,
      homework,
      grades,
      announcements,
      notifications,
      logs,
      shopItems,
      coinTx,
      orders: [],
    };
  }

  /* Coin bonus for the history already in the database (present 10, late 4, excused 2,
     plus a bonus for high grades). Used once when the coin shop is first introduced. */
  function coinBonusFor(studentId, attendance, grades) {
    const rule = { present: 10, late: 4, excused: 2 };
    const attBonus = attendance
      .filter((a) => a.studentId === studentId)
      .reduce((sum, a) => sum + (rule[a.status] || 0), 0);
    const gradeBonus = grades
      .filter((g) => g.studentId === studentId)
      .reduce((sum, g) => sum + (g.score >= 86 ? 20 : g.score >= 70 ? 10 : 0), 0);
    return attBonus + gradeBonus;
  }

  /* Keep databases created before the coin shop working */
  function migrate(s) {
    if (!Array.isArray(s.shopItems) || !s.shopItems.length) s.shopItems = defaultShopItems();
    if (!Array.isArray(s.orders)) s.orders = [];
    if (!Array.isArray(s.coinTx)) s.coinTx = [];
    if (!Array.isArray(s.users)) s.users = [];
    const ensureAccount = (role, linkedId, name, phone, status, color) => {
      let user = s.users.find((u) => u.role === role && u.linkedId === linkedId);
      if (user) return user;
      const index = s.users.filter((u) => u.role === role).length + 1;
      const loginId = role === 'teacher'
        ? '99010' + String(index).padStart(2, '0')
        : '99020' + String(index).padStart(3, '0');
      user = {
        id: role === 'teacher' ? 'u_t' + linkedId.replace(/[^0-9]/g, '') : 'u_' + linkedId,
        name,
        email: '',
        loginId,
        password: hashPassword(role === 'teacher' ? 'teacher123' : 'student123'),
        role,
        phone: phone || '',
        status: status || 'active',
        linkedId,
        color: color || '#16A34A',
        createdAt: iso(new Date()),
      };
      s.users.push(user);
      return user;
    };
    (s.teachers || []).forEach((t, i) => {
      ensureAccount('teacher', t.id, `${t.firstName} ${t.lastName}`, t.phone, t.status, t.color);
    });
    (s.students || []).forEach((st, i) => {
      ensureAccount('student', st.id, `${st.firstName} ${st.lastName}`, st.phone, st.status, st.color);
    });
    if (Array.isArray(s.users)) {
      s.users.forEach((u) => {
        if (!u.loginId) {
          if (u.role === 'admin') u.loginId = 'admin';
          if (u.role === 'teacher' && u.linkedId) {
            u.loginId = '99010' + String(u.linkedId).replace(/[^0-9]/g, '').padStart(2, '0');
          }
          if (u.role === 'student' && u.linkedId) {
            u.loginId = '99020' + String(u.linkedId).replace(/[^0-9]/g, '').padStart(3, '0');
          }
        }
      });
    }
    if (!s.meta.coinsSeeded) {
      const attendance = s.attendance || [];
      const grades = s.grades || [];
      (s.students || [])
        .filter((st) => st.status === 'active')
        .forEach((st) => {
          const bonus = coinBonusFor(st.id, attendance, grades);
          if (bonus > 0) {
            s.coinTx.push({
              id: 'ct_bonus_' + st.id,
              studentId: st.id,
              type: 'earn',
              amount: bonus,
              reason: 'Davomat va baholar uchun bonus',
              createdAt: iso(new Date()),
              refId: 'bonus_' + st.id,
            });
          }
        });
      s.meta.coinsSeeded = true;
    }
    return s;
  }

  /* ---------------- persistence ---------------- */
  function load() {
    if (state) return state;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.meta && parsed.meta.version === 1 && parsed.students) {
          state = migrate(parsed);
          syncFromServer();
          persist();
          startServerSync();
          return state;
        }
      }
    } catch (e) {
      console.warn('DB load failed, re-seeding', e);
    }
    state = seed();
    syncFromServer();
    persist();
    startServerSync();
    return state;
  }

  let lastError = null;
  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      lastError = null;
      pushToServer();
      return true;
    } catch (e) {
      lastError = e;
      console.error('DB persist failed', e);
      return false;
    }
  }

  let pushTimer = null;
  let syncTimer = null;

  function pushToServer() {
    if (!window.fetch) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(async () => {
      try {
        await fetch('/api/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(state),
        });
      } catch (e) {}
    }, 300);
  }

  async function syncFromServer() {
    if (!window.fetch) return;
    try {
      const response = await fetch('/api/state', { cache: 'no-store' });
      if (!response.ok) return;
      const server = await response.json();
      if (!server || !server.meta || !server.students) return;
      const changed = JSON.stringify(server) !== JSON.stringify(state);
      if (changed) {
        state = migrate(server);
        localStorage.setItem(KEY, JSON.stringify(state));
        document.dispatchEvent(new CustomEvent('ecp-state-sync'));
      }
    } catch (e) {}
  }

  function startServerSync() {
    if (syncTimer) return;
    syncTimer = setInterval(syncFromServer, 5000);
  }

  const TABLES = ['users', 'students', 'teachers', 'groups', 'courses', 'attendance', 'payments', 'expenses', 'schedules', 'homework', 'grades', 'notifications', 'announcements', 'logs', 'shopItems', 'coinTx', 'orders'];
  const PREFIX = { users: 'u', students: 'st', teachers: 't', groups: 'g', courses: 'c', attendance: 'at', payments: 'pm', expenses: 'ex', schedules: 'sc', homework: 'hw', grades: 'gr', notifications: 'nt', announcements: 'an', logs: 'lg', shopItems: 'si', coinTx: 'ct', orders: 'ord' };

  const DB = {
    KEY,
    ready: load,
    hashPassword,
    uid: UID,
    iso,
    monthKey,
    addDays,
    startOfDay,
    lastError: () => lastError,

    all(table) {
      return (load()[table] || []).slice();
    },
    raw(table) {
      return load()[table] || [];
    },
    find(table, id) {
      return (load()[table] || []).find((r) => r.id === id) || null;
    },
    where(table, fn) {
      return (load()[table] || []).filter(fn);
    },
    one(table, fn) {
      return (load()[table] || []).find(fn) || null;
    },
    insert(table, row) {
      const s = load();
      if (!s[table]) s[table] = [];
      const rec = Object.assign({}, row);
      if (!rec.id) rec.id = UID(PREFIX[table] || 'r');
      s[table].push(rec);
      persist();
      return rec;
    },
    update(table, id, patch) {
      const s = load();
      const row = (s[table] || []).find((r) => r.id === id);
      if (!row) return null;
      Object.assign(row, patch);
      persist();
      return row;
    },
    remove(table, id) {
      const s = load();
      const before = (s[table] || []).length;
      s[table] = (s[table] || []).filter((r) => r.id !== id);
      persist();
      return before !== s[table].length;
    },
    removeWhere(table, fn) {
      const s = load();
      const before = (s[table] || []).length;
      s[table] = (s[table] || []).filter((r) => !fn(r));
      persist();
      return before - s[table].length;
    },

    settings() {
      return load().settings;
    },
    saveSettings(patch) {
      Object.assign(load().settings, patch);
      persist();
    },

    log(action, detail) {
      const user = (typeof Auth !== 'undefined' && Auth.current && Auth.current()) || null;
      return DB.insert('logs', {
        userId: user ? user.id : 'system',
        userName: user ? user.name : 'Tizim',
        action,
        detail: detail || '',
        createdAt: new Date().toISOString(),
      });
    },

    notify(userId, type, title, message, link) {
      if (!userId) return null;
      return DB.insert('notifications', {
        userId,
        type: type || 'system',
        title,
        message: message || '',
        createdAt: new Date().toISOString(),
        read: false,
        link: link || '',
      });
    },

    notifyRole(role, type, title, message, link) {
      DB.raw('users')
        .filter((u) => u.role === role && u.status === 'active')
        .forEach((u) => DB.notify(u.id, type, title, message, link));
    },

    /* Domain lookups */
    student(id) {
      return DB.find('students', id);
    },
    teacher(id) {
      return DB.find('teachers', id);
    },
    group(id) {
      return DB.find('groups', id);
    },
    course(id) {
      return DB.find('courses', id);
    },
    groupCourse(groupId) {
      const g = DB.group(groupId);
      return g ? DB.course(g.courseId) : null;
    },
    studentGroup(studentId) {
      const s = DB.student(studentId);
      return s ? DB.group(s.groupId) : null;
    },
    studentCourse(studentId) {
      const g = DB.studentGroup(studentId);
      return g ? DB.course(g.courseId) : null;
    },
    groupMembers(groupId) {
      return DB.raw('students').filter((s) => s.groupId === groupId);
    },
    teacherGroups(teacherId) {
      return DB.raw('groups').filter((g) => g.teacherId === teacherId);
    },
    userByLinked(role, linkedId) {
      return DB.one('users', (u) => u.role === role && u.linkedId === linkedId);
    },

    resetDemo() {
      state = seed();
      persist();
      return state;
    },
    exportAll() {
      return JSON.parse(JSON.stringify(load()));
    },
    importAll(obj) {
      if (!obj || !obj.meta || !obj.students) throw new Error("Noto'g'ri zaxira fayli");
      state = obj;
      persist();
      return state;
    },
    storageBytes() {
      try {
        return new Blob([localStorage.getItem(KEY) || '']).size;
      } catch (e) {
        return 0;
      }
    },
  };

  window.DB = DB;
  window.DB_COLORS = COLORS;
  window.DB_SETTINGS_KEY = SETTINGS_KEY;
})();
