/* ============================================================
   i18n: uz/ru dictionary lookup, persistence and DOM binding.
   Dictionaries: lang/uz.json, lang/ru.json (built into i18n.data.js)
   ============================================================ */
(function () {
  'use strict';

  const LANGS = ['uz', 'ru'];
  const STORE_KEY = 'ecp_lang';
  const DATA = window.I18N_DATA || {};
  const listeners = [];

  let lang = detect();

  function detect() {
    try {
      const saved = localStorage.getItem(STORE_KEY);
      if (LANGS.indexOf(saved) !== -1) return saved;
    } catch (e) {}
    const nav = (navigator.language || 'uz').slice(0, 2).toLowerCase();
    return nav === 'ru' ? 'ru' : 'uz';
  }

  /* Dot-path lookup with fallback to the base dictionary, then to the key itself */
  function lookup(dict, path) {
    return String(path)
      .split('.')
      .reduce((acc, part) => (acc == null ? undefined : acc[part]), dict);
  }

  function interpolate(str, vars) {
    if (!vars) return str;
    return str.replace(/\{(\w+)\}/g, (m, key) => (vars[key] != null ? vars[key] : m));
  }

  const I18N = {
    LANGS,

    get lang() {
      return lang;
    },

    t(path, vars) {
      let value = lookup(DATA[lang], path);
      if (value == null) value = lookup(DATA.uz, path);
      if (value == null) return path;
      return typeof value === 'string' ? interpolate(value, vars) : value;
    },

    /* Array lookup helper (months, days, help items) */
    list(path) {
      const value = I18N.t(path);
      return Array.isArray(value) ? value : [];
    },

    set(next, opts) {
      if (LANGS.indexOf(next) === -1 || next === lang) {
        if (next === lang && (!opts || opts.force)) I18N.apply();
        return;
      }
      lang = next;
      try {
        localStorage.setItem(STORE_KEY, lang);
      } catch (e) {}
      document.documentElement.setAttribute('lang', lang);
      I18N.apply();
      I18N.syncSwitchers();
      listeners.forEach((fn) => {
        try {
          fn(lang);
        } catch (e) {
          console.error('i18n listener failed', e);
        }
      });
    },

    toggle() {
      I18N.set(lang === 'uz' ? 'ru' : 'uz');
    },

    onChange(fn) {
      listeners.push(fn);
    },

    /* Markup for the language switcher */
    switcher(cls) {
      const btn = (code) =>
        `<button type="button" class="lang-opt${code === lang ? ' active' : ''}" data-lang="${code}" aria-pressed="${code === lang}" title="${code === 'uz' ? 'O‘zbekcha' : 'Русский'}">${code.toUpperCase()}</button>`;
      return `<div class="lang-switch${cls ? ' ' + cls : ''}" role="group" aria-label="${I18N.t('topbar.language')}">${LANGS.map(btn).join('')}</div>`;
    },

    /* Bind a rendered switcher block: sets active state and click handlers */
    mountSwitcher(root) {
      const scope = root || document;
      Array.from(scope.querySelectorAll('[data-lang]')).forEach((btn) => {
        if (btn.dataset.langBound) return;
        btn.dataset.langBound = '1';
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          I18N.set(btn.dataset.lang);
        });
      });
      I18N.syncSwitchers(scope);
    },

    syncSwitchers(root) {
      Array.from((root || document).querySelectorAll('[data-lang]')).forEach((btn) => {
        const active = btn.dataset.lang === lang;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    },

    /* Translate [data-i18n] nodes inside root */
    apply(root) {
      const scope = root || document;
      Array.from(scope.querySelectorAll('[data-i18n]')).forEach((el) => {
        el.textContent = I18N.t(el.dataset.i18n);
      });
      Array.from(scope.querySelectorAll('[data-i18n-html]')).forEach((el) => {
        el.innerHTML = I18N.t(el.dataset.i18nHtml);
      });
      Array.from(scope.querySelectorAll('[data-i18n-placeholder]')).forEach((el) => {
        el.setAttribute('placeholder', I18N.t(el.dataset.i18nPlaceholder));
      });
      Array.from(scope.querySelectorAll('[data-i18n-title]')).forEach((el) => {
        el.setAttribute('title', I18N.t(el.dataset.i18nTitle));
      });
      Array.from(scope.querySelectorAll('[data-i18n-aria]')).forEach((el) => {
        el.setAttribute('aria-label', I18N.t(el.dataset.i18nAria));
      });
    },
  };

  document.documentElement.setAttribute('lang', lang);
  window.I18N = I18N;

  /* Delegated listener so switchers rendered later keep working */
  document.addEventListener('click', (e) => {
    const btn = e.target.closest && e.target.closest('[data-lang]');
    if (!btn) return;
    e.preventDefault();
    I18N.set(btn.dataset.lang);
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => I18N.apply());
  else I18N.apply();
})();
