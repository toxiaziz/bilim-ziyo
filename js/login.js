/* ============================================================
   Login page controller
   ============================================================ */
(function () {
  'use strict';

  const DB_READY = DB.ready();
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  const t = (key, vars) => I18N.t(key, vars);
  const roleLabel = (role) => t('roles.' + role);

  let role = 'admin';

  try {
    if (Auth.current()) {
      window.location.replace(Auth.home());
      return;
    }
  } catch (e) {}

  const yearEl = $('#authYear');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  if (DB.ready().users.length === 0) {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal" style="max-width:460px" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div>
            <div class="modal-title">Birinchi administrator hisobini yarating</div>
            <div class="modal-sub">Bu hisob saytning asosiy boshqaruv hisobidir.</div>
          </div>
        </div>
        <div class="modal-body form-grid">
          <div class="field col-span-2"><label class="label">To‘liq ism *</label><input class="input" id="setupName" value="" placeholder="Nodira Alimova" /></div>
          <div class="field col-span-2"><label class="label">Mars ID / Login *</label><input class="input" id="setupLogin" value="" placeholder="990000118" /></div>
          <div class="field col-span-2"><label class="label">Parol *</label><input class="input" id="setupPassword" type="password" placeholder="Kamida 4 belgi" /></div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-primary" id="setupSubmit">Hisob yaratish</button>
        </div>
      </div>`;
    document.body.appendChild(backdrop);
    backdrop.querySelector('#setupSubmit').addEventListener('click', () => {
      const name = backdrop.querySelector('#setupName').value.trim();
      const loginId = backdrop.querySelector('#setupLogin').value.trim();
      const password = backdrop.querySelector('#setupPassword').value;
      if (name.length < 3 || loginId.length < 3 || password.length < 4) {
        showError('Ism, Mars ID va kamida 4 belgili parolni to‘ldiring.');
        return;
      }
      const admin = DB.insert('users', {
        id: 'u_admin',
        name,
        email: '',
        loginId,
        password: DB.hashPassword(password),
        role: 'admin',
        phone: '',
        status: 'active',
        linkedId: null,
        color: '#153D2B',
        createdAt: DB.iso(new Date()),
      });
      const session = { userId: admin.id, role: 'admin', at: Date.now() };
      localStorage.setItem('ecp_session', JSON.stringify(session));
      sessionStorage.setItem('ecp_session_tab', JSON.stringify(session));
      backdrop.remove();
      window.location.replace('app.html#/dashboard');
    });
  }

  function setRole(r) {
    role = r;
    $$('.role-tab').forEach((tab) => tab.classList.toggle('active', tab.dataset.role === r));
    $('#submitLabel').textContent = t('login.submit');
  }

  $$('.role-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      setRole(tab.dataset.role);
      clearErrors();
      hideError();
    });
  });

  /* ---------------- password visibility ---------------- */
  const eyeOpen = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
  const eyeOff = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m3 3 18 18"/><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.9 10.9 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6A17.6 17.6 0 0 0 2 12s3.5 7 10 7a10.6 10.6 0 0 0 4.4-.9"/></svg>';
  const passInput = $('#password');
  const toggle = $('#togglePass');
  toggle.addEventListener('click', () => {
    const isPass = passInput.type === 'password';
    passInput.type = isPass ? 'text' : 'password';
    toggle.innerHTML = isPass ? eyeOff : eyeOpen;
  });

  /* ---------------- validation ---------------- */
  function showErr(input, errEl) {
    input.classList.add('invalid');
    if (errEl) errEl.classList.add('show');
  }
  function clearErrors() {
    $$('.input').forEach((i) => i.classList.remove('invalid'));
    $$('.err-text').forEach((e) => e.classList.remove('show'));
  }
  function hideError() {
    $('#loginError').classList.add('hidden');
    $('#loginError').classList.remove('flex');
  }
  function showError(msg) {
    $('#loginErrorText').textContent = msg;
    $('#loginError').classList.remove('hidden');
    $('#loginError').classList.add('flex');
  }

  passInput.addEventListener('input', () => {
    passInput.classList.remove('invalid');
    $('#passwordErr').classList.remove('show');
  });
  $('#email').addEventListener('input', () => {
    $('#email').classList.remove('invalid');
    $('#emailErr').classList.remove('show');
  });

  /* ---------------- submit ---------------- */
  const form = $('#loginForm');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    hideError();
    clearErrors();
    const email = $('#email').value.trim();
    const password = $('#password').value;
    let valid = true;
    if (email.length < 3) {
      showErr($('#email'), $('#emailErr'));
      valid = false;
    }
    if (password.length < 4) {
      showErr($('#password'), $('#passwordErr'));
      valid = false;
    }
    if (!valid) return;

    const btn = $('#submitBtn');
    const label = $('#submitLabel');
    const original = label.textContent;
    btn.disabled = true;
    label.innerHTML = '<span class="spinner"></span>';
    setTimeout(() => {
      const res = Auth.login(email, password, role, $('#remember').checked);
      if (!res.ok) {
        btn.disabled = false;
        label.textContent = original;
        showError(res.error);
        form.classList.remove('animate-fade-up');
        void form.offsetWidth;
        form.classList.add('animate-fade-up');
        return;
      }
      label.textContent = t('login.welcome');
      setTimeout(() => window.location.replace('app.html#/dashboard'), 320);
    }, 420);
  });

  /* ---------------- forgot password ---------------- */
  $('#forgotBtn').addEventListener('click', () => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal" style="max-width:440px" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div>
            <div class="modal-title">${t('login.reset.title')}</div>
            <div class="modal-sub">${t('login.reset.sub')}</div>
          </div>
          <button class="icon-btn" data-close style="width:32px;height:32px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
        </div>
        <div class="modal-body">
          <div class="field">
            <label class="label">${t('login.email')}</label>
            <input class="input" id="resetEmail" type="email" placeholder="${t('login.emailPlaceholder')}" value="${($('#email').value || '').replace(/"/g, '&quot;')}" />
            <span class="err-text" id="resetErr">${t('login.reset.emailError')}</span>
          </div>
          <div class="mt-3 rounded-xl border px-3 py-2.5 text-[12px]" style="border-color:var(--border);background:var(--surface-2);color:var(--muted)">
            ${t('login.reset.contact')} <b style="color:var(--text)">+998 71 200 12 34</b>
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn" data-close>${t('common.cancel')}</button>
          <button class="btn btn-primary" id="resetSend">${t('login.reset.send')}</button>
        </div>
      </div>`;
    document.body.appendChild(backdrop);
    if (window.lucide) lucide.createIcons();
    const close = () => backdrop.remove();
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop || e.target.closest('[data-close]')) close();
    });
    backdrop.querySelector('#resetSend').addEventListener('click', () => {
      const em = backdrop.querySelector('#resetEmail');
      const err = backdrop.querySelector('#resetErr');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em.value.trim())) {
        em.classList.add('invalid');
        err.classList.add('show');
        return;
      }
      const u = DB.one('users', (x) => x.email.toLowerCase() === em.value.trim().toLowerCase());
      DB.insert('notifications', {
        userId: 'u_admin',
        type: 'system',
        title: 'Parolni tiklash so‘rovi',
        message: `${u ? u.name + ' (' + u.email + ')' : em.value.trim()} parolini tiklashni so‘rayapti.`,
        createdAt: new Date().toISOString(),
        read: false,
        link: '#/settings',
      });
      backdrop.querySelector('.modal').innerHTML = `
        <div class="modal-body text-center py-8">
          <div class="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-emerald-500/10 text-emerald-600">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m5 13 4 4L19 7"/></svg>
          </div>
          <div class="modal-title">${t('login.reset.sent')}</div>
          <p class="page-sub mt-2">${t('login.reset.sentText')}</p>
          <button class="btn btn-primary mt-5" data-close>${t('common.close')}</button>
        </div>`;
      backdrop.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    });
  });

  if (window.lucide) lucide.createIcons();

  I18N.mountSwitcher();
  I18N.onChange(() => {
    I18N.apply();
  });
})();
