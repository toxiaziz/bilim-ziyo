/* ============================================================
   App shell: navigation, router, topbar, global search, theme
   ============================================================ */
(function () {
  'use strict';

  const user = Auth.current();
  if (!user) {
    window.location.replace('index.html');
    return;
  }
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = UI.escape;
  const t = (key, vars) => I18N.t(key, vars);

  const NAV = {
    admin: [
      { key: 'nav.main', items: [{ route: 'dashboard', key: 'nav.items.dashboard', icon: 'layout-dashboard' }] },
      {
        key: 'nav.manage',
        items: [
          { route: 'students', key: 'nav.items.students', icon: 'users' },
          { route: 'teachers', key: 'nav.items.teachers', icon: 'graduation-cap' },
          { route: 'groups', key: 'nav.items.groups', icon: 'layers' },
          { route: 'courses', key: 'nav.items.courses', icon: 'book-open' },
        ],
      },
      {
        key: 'nav.learning',
        items: [
          { route: 'attendance', key: 'nav.items.attendance', icon: 'calendar-check-2' },
          { route: 'schedule', key: 'nav.items.schedule', icon: 'calendar-days' },
          { route: 'homework', key: 'nav.items.homework', icon: 'clipboard-list' },
          { route: 'shop', key: 'nav.items.shop', icon: 'store' },
          { route: 'announcements', key: 'nav.items.announcements', icon: 'megaphone' },
        ],
      },
      {
        key: 'nav.finance',
        items: [
          { route: 'payments', key: 'nav.items.payments', icon: 'wallet' },
          { route: 'finance', key: 'nav.items.finance', icon: 'chart-pie' },
        ],
      },
      {
        key: 'nav.system',
        items: [
          { route: 'notifications', key: 'nav.items.notifications', icon: 'bell', badge: 'notif' },
          { route: 'logs', key: 'nav.items.logs', icon: 'history' },
          { route: 'settings', key: 'nav.items.settings', icon: 'settings' },
        ],
      },
    ],
    teacher: [
      { key: 'nav.main', items: [{ route: 'dashboard', key: 'nav.items.dashboard', icon: 'layout-dashboard' }] },
      {
        key: 'nav.learning',
        items: [
          { route: 'groups', key: 'nav.items.myGroups', icon: 'layers' },
          { route: 'students', key: 'nav.items.myStudents', icon: 'users' },
          { route: 'attendance', key: 'nav.items.attendance', icon: 'calendar-check-2' },
          { route: 'homework', key: 'nav.items.homework', icon: 'clipboard-list' },
          { route: 'schedule', key: 'nav.items.schedule', icon: 'calendar-days' },
        ],
      },
      {
        key: 'nav.other',
        items: [
          { route: 'announcements', key: 'nav.items.announcements', icon: 'megaphone' },
          { route: 'notifications', key: 'nav.items.notifications', icon: 'bell', badge: 'notif' },
          { route: 'profile', key: 'nav.items.profile', icon: 'user-round' },
        ],
      },
    ],
    student: [
      { key: 'nav.main', items: [{ route: 'dashboard', key: 'nav.items.dashboard', icon: 'layout-dashboard' }] },
      {
        key: 'nav.study',
        items: [
          { route: 'schedule', key: 'nav.items.schedule', icon: 'calendar-days' },
          { route: 'homework', key: 'nav.items.homework', icon: 'clipboard-list' },
          { route: 'grades', key: 'nav.items.grades', icon: 'award' },
          { route: 'attendance', key: 'nav.items.myAttendance', icon: 'calendar-check-2' },
          { route: 'shop', key: 'nav.items.shop', icon: 'store' },
          { route: 'payments', key: 'nav.items.payments', icon: 'wallet' },
        ],
      },
      {
        key: 'nav.other',
        items: [
          { route: 'announcements', key: 'nav.items.announcements', icon: 'megaphone' },
          { route: 'notifications', key: 'nav.items.notifications', icon: 'bell', badge: 'notif' },
          { route: 'profile', key: 'nav.items.profile', icon: 'user-round' },
        ],
      },
    ],
  };

  const App = {
    user,
    route: 'dashboard',
    go(route) {
      window.location.hash = '#/' + route;
    },
    refresh() {
      renderTopbar();
      renderRoute();
    },
  };
  window.App = App;

  /* ---------------- sidebar ---------------- */
  function unreadCount() {
    return DB.raw('notifications').filter((n) => n.userId === user.id && !n.read).length;
  }

  function renderSidebar(active) {
    const groups = NAV[user.role] || NAV.admin;
    const settings = DB.settings();
    const sidebar = $('#sidebar');
    sidebar.innerHTML = `
      <div class="sidebar-brand">
        <div class="brand-mark">${settings.logo ? `<img src="${esc(settings.logo)}" alt="" onerror="this.style.display='none';this.parentElement.classList.add('brand-mark-fallback')" style="width:100%;height:100%;object-fit:cover;border-radius:14px" /><svg class="brand-fallback-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 21 7.2 12 11.4 3 7.2 12 3Z"/><path d="M21 7.2v4.4"/><circle cx="21" cy="13" r="1" fill="currentColor" stroke="none"/><path d="M12 13.6c-1.8-1.1-4.2-1.5-6.5-1.2V20c2.3-.3 4.7.1 6.5 1.2"/><path d="M12 13.6c1.8-1.1 4.2-1.5 6.5-1.2V20c-2.3-.3-4.7.1-6.5 1.2"/><path d="M12 13.6v7.6"/></svg>` : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 21 7.2 12 11.4 3 7.2 12 3Z"/><path d="M21 7.2v4.4"/><circle cx="21" cy="13" r="1" fill="currentColor" stroke="none"/><path d="M12 13.6c-1.8-1.1-4.2-1.5-6.5-1.2V20c2.3-.3 4.7.1 6.5 1.2"/><path d="M12 13.6c1.8-1.1 4.2-1.5 6.5-1.2V20c-2.3-.3-4.7.1-6.5 1.2"/><path d="M12 13.6v7.6"/></svg>'}</div>
        <div class="min-w-0">
          <div class="brand-name truncate">${esc(settings.centerName)}</div>
          <div class="brand-sub">${t('brand.system')}</div>
        </div>
        <button class="ml-auto lg:hidden text-white/50 hover:text-white" id="closeSidebar" style="padding:6px">${UI.icon('x')}</button>
      </div>
      <nav class="sidebar-nav">
        ${groups
          .map(
            (grp) => `<div class="nav-label">${esc(t(grp.key))}</div>
            ${grp.items
              .map((it) => {
                let badge = '';
                if (it.badge === 'notif') {
                  const c = unreadCount();
                  if (c) badge = `<span class="nav-badge">${c}</span>`;
                }
                return `<a class="nav-item ${active === it.route ? 'active' : ''}" href="#/${it.route}" data-nav>
                  ${UI.icon(it.icon)}<span>${esc(t(it.key))}</span>${badge}
                </a>`;
              })
              .join('')}`
          )
          .join('')}
        <div class="nav-label">${t('nav.help')}</div>
        <button class="nav-item" id="helpBtn" style="width:100%;text-align:left;background:transparent;border:0;font:inherit">
          ${UI.icon('life-buoy')}<span>${t('nav.guide')}</span>
        </button>
      </nav>
      <div class="sidebar-footer">
        ${UI.avatar(user.name, user.color)}
        <div class="min-w-0 flex-1">
          <div class="name truncate">${esc(user.name)}</div>
          <div class="role">${t('roles.' + user.role)}</div>
        </div>
        <button class="text-white/40 hover:text-white transition" id="sideLogout" data-i18n-title="topbar.logout" style="padding:4px">${UI.icon('log-out')}</button>
      </div>`;
    UI.initIcons(sidebar);

    $('#closeSidebar')?.addEventListener('click', closeSidebar);
    $('#sideLogout')?.addEventListener('click', logout);
    $('#helpBtn')?.addEventListener('click', showHelp);
    sidebar.querySelectorAll('[data-nav]').forEach((a) => a.addEventListener('click', closeSidebar));
  }

  /* O'quvchining yuqori panelidagi coin balansi */
  function coinChip() {
    if (user.role !== 'student' || !window.ECP) return '';
    const st = Auth.studentSelf();
    if (!st) return '';
    return `<a href="#/shop" class="coin-chip" title="${esc(t('topbar.coins'))}" aria-label="${esc(t('topbar.coins'))}">
      ${UI.icon('coins', 16)}<span>${UI.num(ECP.coinBalance(st.id))}</span><small>coin</small>
    </a>`;
  }

  /* ---------------- topbar ---------------- */
  function pageTitle() {
    const view = window.Views && Views[App.route];
    return (view && view.title) || t('nav.items.dashboard');
  }

  function syncTopbarTitle() {
    const el = $('#topbar .topbar-title');
    if (el) el.textContent = pageTitle();
  }

  function renderTopbar() {
    const dark = document.documentElement.classList.contains('dark');
    const count = unreadCount();
    $('#topbar').innerHTML = `
      <button class="icon-btn lg:!hidden" id="menuBtn" aria-label="${t('topbar.menu')}">${UI.icon('menu')}</button>
      <div class="min-w-0">
        <div class="topbar-title">${esc(pageTitle())}</div>
      </div>
      <div class="relative flex-1 max-w-[440px]" id="searchWrap">
        <span style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--muted);pointer-events:none">${UI.icon('search', 17)}</span>
        <input id="globalSearch" class="input" placeholder="${t('topbar.searchPlaceholder')}" autocomplete="off"
          style="height:40px;padding-left:37px;padding-right:56px;background:var(--surface-2);border-color:transparent" />
        <span style="position:absolute;right:10px;top:50%;transform:translateY(-50%);font-size:10.5px;font-weight:700;color:var(--muted);border:1px solid var(--border);border-radius:6px;padding:2px 6px;pointer-events:none">Ctrl K</span>
        <div id="searchDrop" class="search-drop hidden"></div>
      </div>
      <div class="ml-auto flex items-center gap-2">
        ${coinChip()}
        ${I18N.switcher('shrink-0')}
        <button class="icon-btn" id="themeBtn" title="${dark ? t('topbar.light') : t('topbar.dark')}">${UI.icon(dark ? 'sun' : 'moon')}</button>
        <div class="relative">
          <button class="icon-btn" id="notifBtn" title="${t('topbar.notifications')}">
            ${UI.icon('bell')}
            ${count ? `<span style="position:absolute;top:-4px;right:-4px;min-width:17px;height:17px;border-radius:999px;background:#22c55e;color:#04250f;font-size:10px;font-weight:800;display:grid;place-items:center;padding:0 4px;border:2px solid var(--surface)">${count}</span>` : ''}
          </button>
          <div id="notifDrop" class="hidden" style="position:absolute;right:0;top:46px;width:min(360px,calc(100vw - 28px));background:var(--surface);border:1px solid var(--border);border-radius:16px;box-shadow:var(--shadow-lg);z-index:80;overflow:hidden">
            <div class="flex items-center justify-between px-4 py-3" style="border-bottom:1px solid var(--border)">
              <div class="text-[13px] font-bold">${t('topbar.notifications')} ${count ? `<span class="badge badge-green badge-plain ml-1">${count} ${t('topbar.newCount')}</span>` : ''}</div>
              <button class="text-[11.5px] font-semibold" style="color:var(--brand-600)" id="readAll">${t('topbar.readAll')}</button>
            </div>
            <div style="max-height:330px;overflow:auto">${notifItems(6)}</div>
            <a href="#/notifications" class="block px-4 py-2.5 text-center text-[12px] font-semibold" style="border-top:1px solid var(--border);color:var(--brand-600)">${t('topbar.viewAll')}</a>
          </div>
        </div>
        <div class="relative">
          <button id="userBtn" class="flex items-center gap-2 rounded-xl p-1 pr-2 transition hover:bg-[color:var(--surface-2)]">
            ${UI.avatar(user.name, user.color)}
            <div class="hidden sm:block text-left leading-tight">
              <div class="text-[12.5px] font-semibold truncate" style="max-width:120px">${esc(user.name)}</div>
              <div class="text-[10.5px]" style="color:var(--muted)">${t('roles.' + user.role)}</div>
            </div>
            ${UI.icon('chevron-down', 14)}
          </button>
          <div id="userDrop" class="hidden" style="position:absolute;right:0;top:48px;width:220px;background:var(--surface);border:1px solid var(--border);border-radius:14px;box-shadow:var(--shadow-lg);padding:6px;z-index:80">
            <div class="px-3 py-2 mb-1" style="border-bottom:1px solid var(--border)">
              <div class="text-[12.5px] font-semibold truncate">${esc(user.name)}</div>
              <div class="text-[11px] truncate" style="color:var(--muted)">${esc(user.email)}</div>
            </div>
            <a class="nav-item" style="color:var(--text)" href="#/profile">${UI.icon('user-round')} <span>${t('topbar.profile')}</span></a>
            ${user.role === 'admin' ? `<a class="nav-item" style="color:var(--text)" href="#/settings">${UI.icon('settings')} <span>${t('topbar.settings')}</span></a>` : ''}
            <button class="nav-item" id="userLogout" style="color:#dc2626;width:100%;text-align:left;background:transparent;border:0;font:inherit">${UI.icon('log-out')} <span>${t('topbar.logout')}</span></button>
          </div>
        </div>
      </div>`;
    UI.initIcons($('#topbar'));
    I18N.mountSwitcher($('#topbar'));

    $('#menuBtn')?.addEventListener('click', openSidebar);
    $('#themeBtn')?.addEventListener('click', toggleTheme);
    $('#notifBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleMenu('#notifDrop');
    });
    $('#readAll')?.addEventListener('click', (e) => {
      e.stopPropagation();
      DB.raw('notifications').filter((n) => n.userId === user.id && !n.read).forEach((n) => DB.update('notifications', n.id, { read: true }));
      UI.toast(t('topbar.markAllRead'), 'success');
      renderTopbar();
      if (App.route === 'notifications') renderRoute();
    });
    $('#userBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleMenu('#userDrop');
    });
    $('#userLogout')?.addEventListener('click', logout);
    bindSearch();
    bindNotifItems();
  }

  function notifItems(limit) {
    const items = DB.raw('notifications')
      .filter((n) => n.userId === user.id)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, limit || 20);
    if (!items.length) return `<div class="search-empty">${esc(t('topbar.noNotifications'))}</div>`;
    const tone = { payment: '#f59e0b', student: '#22c55e', attendance: '#0ea5e9', homework: '#8b5cf6', system: '#6b7280', announcement: '#ef4444' };
    return items
      .map(
        (n) => `<button class="w-full text-left px-4 py-3 flex gap-3 transition hover:bg-[color:var(--surface-2)]" data-notif="${n.id}" style="border-bottom:1px solid var(--border);background:${n.read ? 'transparent' : 'rgba(34,197,94,.045)'}">
          <span style="width:8px;height:8px;border-radius:50%;margin-top:6px;flex:none;background:${n.read ? 'var(--border)' : tone[n.type] || '#22c55e'}"></span>
          <span class="min-w-0 flex-1">
            <span class="block text-[12.5px] font-semibold truncate">${esc(n.title)}</span>
            <span class="block text-[11.5px] leading-snug mt-0.5" style="color:var(--muted)">${esc(n.message)}</span>
            <span class="block text-[10.5px] mt-1" style="color:var(--muted)">${UI.timeAgo(n.createdAt)}</span>
          </span>
        </button>`
      )
      .join('');
  }

  function bindNotifItems() {
    $$('[data-notif]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const n = DB.find('notifications', btn.dataset.notif);
        if (!n) return;
        if (!n.read) DB.update('notifications', n.id, { read: true });
        closeMenus();
        renderTopbar();
        if (n.link) {
          const r = n.link.replace(/^#\//, '');
          if (Auth.can(r.split('?')[0])) App.go(r);
        } else if (App.route === 'notifications') renderRoute();
      });
    });
  }

  function toggleMenu(sel) {
    const el = $(sel);
    if (!el) return;
    const isHidden = el.classList.contains('hidden');
    closeMenus();
    if (isHidden) {
      el.classList.remove('hidden');
      if (sel === '#notifDrop') {
        el.innerHTML = `<div class="flex items-center justify-between px-4 py-3" style="border-bottom:1px solid var(--border)">
            <div class="text-[13px] font-bold">${t('topbar.notifications')}</div>
            <button class="text-[11.5px] font-semibold" style="color:var(--brand-600)" id="readAll2">${t('topbar.readAll')}</button>
          </div>
          <div style="max-height:340px;overflow:auto">${notifItems(8)}</div>
          <a href="#/notifications" class="block px-4 py-2.5 text-center text-[12px] font-semibold" style="border-top:1px solid var(--border);color:var(--brand-600)">${t('topbar.viewAll')}</a>`;
        UI.initIcons(el);
        bindNotifItems();
        el.querySelector('#readAll2')?.addEventListener('click', (e) => {
          e.stopPropagation();
          DB.raw('notifications').filter((n) => n.userId === user.id && !n.read).forEach((n) => DB.update('notifications', n.id, { read: true }));
          UI.toast(t('topbar.markAllRead'), 'success');
          closeMenus();
          renderTopbar();
          if (App.route === 'notifications') renderRoute();
        });
        el.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => closeMenus()));
      }
    }
  }

  function closeMenus() {
    ['#notifDrop', '#userDrop', '#searchDrop'].forEach((s) => {
      const el = $(s);
      if (el) el.classList.add('hidden');
    });
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#notifDrop') && !e.target.closest('#notifBtn') && !e.target.closest('#userDrop') && !e.target.closest('#userBtn')) {
      ['#notifDrop', '#userDrop'].forEach((s) => $(s)?.classList.add('hidden'));
    }
    if (!e.target.closest('#searchWrap')) $('#searchDrop')?.classList.add('hidden');
  });

  /* ---------------- global search ---------------- */
  function bindSearch() {
    const input = $('#globalSearch');
    if (!input) return;
    const drop = $('#searchDrop');
    const run = UI.debounce(() => {
      const q = input.value.trim().toLowerCase();
      if (q.length < 2) {
        drop.classList.add('hidden');
        return;
      }
      const results = [];
      DB.raw('students').forEach((s) => {
        const hay = `${s.firstName} ${s.lastName} ${s.phone}`.toLowerCase();
        if (hay.includes(q)) {
          const g = DB.group(s.groupId);
          results.push({ type: 'student', id: s.id, title: `${s.firstName} ${s.lastName}`, sub: `${g ? g.name : ''} · ${t('search.students')}`, color: s.color });
        }
      });
      DB.raw('teachers').forEach((t) => {
        if (`${t.firstName} ${t.lastName} ${t.subject}`.toLowerCase().includes(q)) {
          results.push({ type: 'teacher', id: t.id, title: `${t.firstName} ${t.lastName}`, sub: `${t.subject} · ${I18N.t('search.teachers')}`, color: t.color });
        }
      });
      DB.raw('groups').forEach((g) => {
        if (g.name.toLowerCase().includes(q)) {
          results.push({ type: 'group', id: g.id, title: g.name, sub: `${DB.course(g.courseId)?.name || ''} · ${t('search.groups')}`, color: '#153D2B', icon: 'layers' });
        }
      });
      DB.raw('courses').forEach((c) => {
        if (c.name.toLowerCase().includes(q)) {
          results.push({ type: 'course', id: c.id, title: c.name, sub: t('search.courses'), color: c.color, icon: 'book-open' });
        }
      });
      const shown = results.slice(0, 8);
      if (!shown.length) {
        drop.innerHTML = `<div class="search-empty">${esc(t('search.noResults', { q: input.value.trim() }))}</div>`;
      } else {
        drop.innerHTML =
          shown
            .map(
              (r) => `<div class="search-item" data-result="${r.type}:${r.id}">
                ${r.icon ? `<span class="avatar" style="background:${r.color}">${UI.icon(r.icon, 16)}</span>` : UI.avatar(r.title, r.color)}
                <div class="min-w-0"><div class="si-title truncate">${esc(r.title)}</div><div class="si-sub truncate">${esc(r.sub)}</div></div>
                <span class="ml-auto" style="color:var(--muted)">${UI.icon('arrow-up-right', 14)}</span>
              </div>`
            )
            .join('') +
          `<div class="px-3 py-2 text-[10.5px]" style="color:var(--muted);border-top:1px solid var(--border);margin-top:4px">${esc(t('search.resultsCount', { n: results.length }))}</div>`;
      }
      drop.classList.remove('hidden');
      UI.initIcons(drop);
      drop.querySelectorAll('[data-result]').forEach((el) => {
        el.addEventListener('click', () => openResult(el.dataset.result));
      });
    }, 180);
    input.addEventListener('input', run);
    input.addEventListener('focus', () => {
      if (input.value.trim().length >= 2) drop.classList.remove('hidden');
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const first = drop.querySelector('[data-result]');
        if (first) openResult(first.dataset.result);
      }
      if (e.key === 'Escape') drop.classList.add('hidden');
    });
    document.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        input.focus();
      }
    });
  }

  function openResult(str) {
    const [type, id] = str.split(':');
    $('#searchDrop')?.classList.add('hidden');
    const input = $('#globalSearch');
    if (input) input.value = '';
    if (type === 'student' && Views.openStudentProfile) Views.openStudentProfile(id);
    else if (type === 'teacher' && Views.openTeacherProfile) Views.openTeacherProfile(id);
    else if (type === 'group' && Views.openGroupProfile) Views.openGroupProfile(id);
    else if (type === 'course') App.go('courses');
  }

  /* ---------------- theme ---------------- */
  function toggleTheme() {
    const dark = document.documentElement.classList.toggle('dark');
    try {
      localStorage.setItem('ecp_theme', dark ? 'dark' : 'light');
    } catch (e) {}
    DB.saveSettings({ theme: dark ? 'dark' : 'light' });
    renderTopbar();
    renderRoute();
  }
  try {
    document.documentElement.classList.toggle('dark', localStorage.getItem('ecp_theme') !== 'light');
  } catch (e) {}

  /* ---------------- sidebar mobile ---------------- */
  let backdropEl = null;
  function openSidebar() {
    const sb = $('#sidebar');
    sb.classList.add('open');
    backdropEl = document.createElement('div');
    backdropEl.className = 'sidebar-backdrop';
    backdropEl.addEventListener('click', closeSidebar);
    document.body.appendChild(backdropEl);
  }
  function closeSidebar() {
    $('#sidebar')?.classList.remove('open');
    backdropEl?.remove();
    backdropEl = null;
  }

  /* ---------------- logout / help ---------------- */
  async function logout() {
    closeMenus();
    const ok = await UI.confirm({ title: t('logout.title'), message: t('logout.message'), confirmText: t('logout.confirm'), danger: true });
    if (!ok) return;
    Auth.logout();
    window.location.replace('index.html');
  }

  function showHelp() {
    closeSidebar();
    UI.modal({
      title: t('help.title'),
      sub: t('help.sub'),
      size: 'lg',
      body: `<div class="space-y-3 text-[13px] leading-relaxed">
        ${I18N.list('help.items')
          .map(
            (item) => `<div class="flex gap-3 rounded-xl p-3" style="background:var(--surface-2);border:1px solid var(--border)">
            <div class="mt-0.5" style="color:var(--brand-600)">${UI.icon('check-circle', 18)}</div>
            <div><b>${esc(item.title)}</b><div style="color:var(--muted)">${esc(item.text)}</div></div></div>`
          )
          .join('')}
      </div>`,
      footer: `<button class="btn btn-primary" data-close>${esc(t('help.ok'))}</button>`,
    });
  }

  /* ---------------- router ---------------- */
  function parseHash() {
    const raw = window.location.hash.replace(/^#\/?/, '');
    const [route, query] = raw.split('?');
    return { route: route || 'dashboard', query: query || '' };
  }

  function renderRoute() {
    const { route } = parseHash();
    App.route = route;
    syncTopbarTitle();
    if (!Auth.can(route)) {
      window.location.hash = '#/dashboard';
      return;
    }
    UI.destroyCharts();
    closeMenus();
    const view = Views[route];
    const content = $('#content');
    if (!view) {
      content.innerHTML = UI.empty({ icon: 'construction', title: t('errors.notFoundTitle'), text: t('errors.notFoundText') });
      renderSidebar('');
      UI.initIcons(content);
      return;
    }
    content.innerHTML = `<div class="animate-fade-up">${view.render()}</div>`;
    renderSidebar(route);
    UI.initIcons(content);
    if (view.mount) {
      try {
        view.mount(content);
      } catch (e) {
        console.error('View mount failed', e);
        content.innerHTML = UI.empty({ icon: 'alert-triangle', title: t('errors.crashTitle'), text: t('errors.crashText') });
        UI.initIcons(content);
      }
    }
    document.title = `${view.title || t('errors.dashboardTitle')} — ${DB.settings().centerName}`;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  window.addEventListener('hashchange', renderRoute);

  /* ---------------- boot ---------------- */
  if (!window.Views || !Views.dashboard) {
    $('#content').innerHTML = UI.empty({ icon: 'alert-triangle', title: t('errors.modulesTitle'), text: t('errors.modulesText') });
    return;
  }
  renderTopbar();
  renderRoute();
  I18N.onChange(() => {
    renderTopbar();
    renderRoute();
  });
})();
