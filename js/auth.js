/* ============================================================
   Authentication, sessions and role-based access control
   ============================================================ */
(function () {
  'use strict';

  const REMEMBER_KEY = 'ecp_session';
  const TAB_KEY = 'ecp_session_tab';

  const ACCESS = {
    admin: ['dashboard', 'students', 'teachers', 'groups', 'courses', 'attendance', 'payments', 'finance', 'schedule', 'homework', 'shop', 'announcements', 'notifications', 'logs', 'settings', 'profile'],
    teacher: ['dashboard', 'groups', 'students', 'attendance', 'homework', 'schedule', 'announcements', 'notifications', 'profile'],
    student: ['dashboard', 'schedule', 'homework', 'grades', 'attendance', 'shop', 'payments', 'announcements', 'notifications', 'profile'],
  };

  const t = (key, vars) => (window.I18N ? I18N.t(key, vars) : key);

  /* Resolved through i18n, so role names follow the selected language */
  const ROLE_LABEL = {
    get admin() {
      return t('roles.admin');
    },
    get teacher() {
      return t('roles.teacher');
    },
    get student() {
      return t('roles.student');
    },
  };

  let cached = null;
  let cacheId = null;

  function readSession() {
    try {
      const raw = sessionStorage.getItem(TAB_KEY) || localStorage.getItem(REMEMBER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  const Auth = {
    ACCESS,
    ROLE_LABEL,

    current() {
      const session = readSession();
      if (!session || !session.userId) {
        cached = null;
        cacheId = null;
        return null;
      }
      if (cached && cacheId === session.userId) return cached;
      const user = DB.find('users', session.userId);
      if (!user || user.status !== 'active') return null;
      cached = user;
      cacheId = user.id;
      return user;
    },

    role() {
      const u = Auth.current();
      return u ? u.role : null;
    },

    login(email, password, role, remember) {
      DB.ready();
      const identifier = String(email || '').trim().toLowerCase();
      const user = DB.one('users', (u) => {
        const emailMatch = String(u.email || '').toLowerCase() === identifier;
        const loginMatch = String(u.loginId || '').toLowerCase() === identifier;
        const phoneMatch = String(u.phone || '').replace(/[^0-9]/g, '') === identifier.replace(/[^0-9]/g, '');
        return emailMatch || loginMatch || (!!identifier && phoneMatch);
      });
      if (!user) {
        return { ok: false, error: t('auth.notFound') };
      }
      if (user.password !== DB.hashPassword(password)) {
        return { ok: false, error: t('auth.wrongPassword') };
      }
      if (role && role !== user.role) {
        return { ok: false, error: t('auth.roleMismatch', { role: ROLE_LABEL[user.role] }) };
      }
      if (user.status !== 'active') {
        return { ok: false, error: t('auth.inactive') };
      }
      const session = { userId: user.id, role: user.role, at: Date.now() };
      try {
        if (remember) localStorage.setItem(REMEMBER_KEY, JSON.stringify(session));
        else localStorage.removeItem(REMEMBER_KEY);
        sessionStorage.setItem(TAB_KEY, JSON.stringify(session));
      } catch (e) {
        console.warn('Session storage unavailable', e);
      }
      cached = user;
      cacheId = user.id;
      DB.log('Tizimga kirdi', `${user.name} (${ROLE_LABEL[user.role]})`);
      return { ok: true, user };
    },

    logout() {
      const u = Auth.current();
      if (u) DB.log('Tizimdan chiqdi', u.name);
      try {
        localStorage.removeItem(REMEMBER_KEY);
        sessionStorage.removeItem(TAB_KEY);
      } catch (e) {}
      cached = null;
      cacheId = null;
    },

    can(route) {
      const role = Auth.role();
      if (!role) return false;
      return (ACCESS[role] || []).includes(route);
    },

    startRoute(role) {
      return 'dashboard';
    },

    home() {
      return 'app.html#/dashboard';
    },

    requireRole(roles) {
      const u = Auth.current();
      return !!u && roles.includes(u.role);
    },

    /* Teacher can only touch own groups */
    ownsGroup(groupId) {
      const u = Auth.current();
      if (!u) return false;
      if (u.role === 'admin') return true;
      if (u.role !== 'teacher') return false;
      const g = DB.group(groupId);
      return !!g && g.teacherId === u.linkedId;
    },

    canManageGroup(groupId) {
      return Auth.ownsGroup(groupId);
    },

    studentSelf() {
      const u = Auth.current();
      if (!u || u.role !== 'student') return null;
      return DB.student(u.linkedId);
    },

    teacherSelf() {
      const u = Auth.current();
      if (!u || u.role !== 'teacher') return null;
      return DB.teacher(u.linkedId);
    },
  };

  window.Auth = Auth;
})();
