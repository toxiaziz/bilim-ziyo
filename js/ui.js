/* ============================================================
   Shared UI helpers: formatting, toasts, modals, tables, exports
   ============================================================ */
(function () {
  'use strict';

  /* Uzbek fallbacks, used if the i18n bundle is not loaded */
  const FALLBACK_DATES = {
    months: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
    monthsShort: ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'],
    days: ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'],
    daysShort: ['Yak', 'Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan'],
  };
  const t = (key, vars) => (window.I18N ? I18N.t(key, vars) : key);
  const dateList = (key) => {
    const value = window.I18N ? I18N.list('dates.' + key) : [];
    return value && value.length ? value : FALLBACK_DATES[key];
  };

  const UI = {
    get UZ_MONTHS() {
      return dateList('months');
    },
    get UZ_MONTHS_SHORT() {
      return dateList('monthsShort');
    },
    get UZ_DAYS() {
      return dateList('days');
    },
    get UZ_DAYS_SHORT() {
      return dateList('daysShort');
    },

    escape(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },

    money(n, opts) {
      const o = opts || {};
      const value = Number(n) || 0;
      const formatted = new Intl.NumberFormat('ru-RU').format(Math.round(value)).replace(/\u00a0/g, ' ');
      if (o.bare) return formatted;
      return formatted + ' UZS';
    },

    compact(n) {
      const v = Number(n) || 0;
      if (Math.abs(v) >= 1e9) return (v / 1e9).toFixed(1).replace('.0', '') + ' mlrd';
      if (Math.abs(v) >= 1e6) return (v / 1e6).toFixed(1).replace('.0', '') + ' mln';
      if (Math.abs(v) >= 1e3) return (v / 1e3).toFixed(0) + ' ming';
      return String(v);
    },

    num(n) {
      return new Intl.NumberFormat('ru-RU').format(Number(n) || 0).replace(/\u00a0/g, ' ');
    },

    parseDate(input) {
      if (!input) return null;
      if (input instanceof Date) return input;
      const s = String(input);
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        const [y, m, d] = s.split('-').map(Number);
        return new Date(y, m - 1, d);
      }
      return new Date(s);
    },

    date(input, style) {
      const d = UI.parseDate(input);
      if (!d || isNaN(d)) return '—';
      if (style === 'short') return `${d.getDate()} ${dateList('monthsShort')[d.getMonth()]}, ${d.getFullYear()}`;
      if (style === 'numeric') return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
      if (style === 'time') return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      const genitive = window.I18N ? I18N.list('dates.monthsGenitive') : [];
      const months = genitive && genitive.length ? genitive : dateList('months');
      const sep = window.I18N ? I18N.t('dates.dayMonthSep') : '-';
      return `${d.getDate()}${sep}${months[d.getMonth()]} ${d.getFullYear()}`;
    },

    monthLabel(key, short) {
      if (!key) return '—';
      const [y, m] = key.split('-').map(Number);
      return (short ? dateList('monthsShort')[m - 1] : dateList('months')[m - 1]) + ' ' + y;
    },

    dayName(dow, short) {
      return (short ? dateList('daysShort') : dateList('days'))[dow] || '';
    },

    timeAgo(isoStr) {
      const d = new Date(isoStr);
      const diff = Math.max(0, Date.now() - d.getTime());
      const m = Math.floor(diff / 60000);
      if (m < 1) return t('time.now');
      if (m < 60) return t('time.minutes', { n: m });
      const h = Math.floor(m / 60);
      if (h < 24) return t('time.hours', { n: h });
      const dd = Math.floor(h / 24);
      if (dd < 30) return t('time.days', { n: dd });
      return UI.date(d);
    },

    initials(name) {
      return String(name || '?')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join('');
    },

    avatar(name, color, size) {
      const cls = size === 'lg' ? 'avatar avatar-lg' : size === 'sm' ? 'avatar avatar-sm' : 'avatar';
      return `<span class="${cls}" style="background:${color || '#153D2B'}">${UI.initials(name)}</span>`;
    },

    badge(text, tone, plain) {
      return `<span class="badge badge-${tone || 'gray'}${plain ? ' badge-plain' : ''}">${text}</span>`;
    },

    statusBadge(status) {
      const toneMap = {
        active: 'green',
        inactive: 'gray',
        paid: 'green',
        partial: 'amber',
        unpaid: 'red',
        present: 'green',
        absent: 'red',
        late: 'amber',
        excused: 'blue',
        pending: 'amber',
        graded: 'green',
      };
      const tone = toneMap[status] || 'gray';
      const label = toneMap[status] ? t('status.' + status) : status;
      return `<span class="badge badge-${tone}">${label}</span>`;
    },

    attendanceLabel(s) {
      return ['present', 'absent', 'late', 'excused'].indexOf(s) !== -1 ? t('status.' + s) : s;
    },
    attendanceTone(s) {
      return { present: 'green', absent: 'red', late: 'amber', excused: 'blue' }[s] || 'gray';
    },
    attendanceIcon(s) {
      return { present: 'check', absent: 'x', late: 'clock', excused: 'file-text' }[s] || 'circle';
    },

    empty(opts) {
      const o = opts || {};
      return `<div class="empty">
        <div class="empty-ico">${UI.svgIcon(o.icon || 'inbox')}</div>
        <div class="empty-title">${UI.escape(o.title || t('common.noData'))}</div>
        <div class="empty-text">${UI.escape(o.text || t('common.noDataText'))}</div>
        ${o.action || ''}
      </div>`;
    },

    svgIcon(name) {
      return `<i data-lucide="${name}"></i>`;
    },

    icon(name, size) {
      return `<i data-lucide="${name}"${size ? ` style="width:${size}px;height:${size}px"` : ''}></i>`;
    },

    skeleton(h) {
      return `<div class="skeleton" style="height:${h || 16}px"></div>`;
    },

    table(opts) {
      const o = opts || {};
      const columns = o.columns || [];
      const rows = o.rows || [];
      if (!rows.length) return UI.empty(o.empty || { icon: 'search', title: t('common.noData'), text: t('common.filterHint') });
      const head = columns.map((c) => `<th${c.cls ? ` class="${c.cls}"` : ''}${c.align === 'right' ? ' style="text-align:right"' : ''}>${c.head}</th>`).join('');
      const body = rows
        .map((row, i) => {
          const cells = columns
            .map((c) => {
              const content = typeof c.cell === 'function' ? c.cell(row, i) : row[c.key];
              const alignStyle = c.align === 'right' ? ' style="text-align:right"' : '';
              return `<td class="${c.cls || ''}${c.align === 'right' ? ' num' : ''}"${alignStyle}>${content == null ? '—' : content}</td>`;
            })
            .join('');
          return `<tr data-row-id="${row.id || ''}">${cells}</tr>`;
        })
        .join('');
      return `<div class="table-wrap"><table class="data">${o.hideHead ? '' : `<thead><tr>${head}</tr></thead>`}<tbody>${body}</tbody></table></div>`;
    },

    pager(total, page, per, opts) {
      const o = opts || {};
      const pages = Math.max(1, Math.ceil(total / per));
      const cur = Math.min(Math.max(1, page), pages);
      if (total === 0) return '';
      const from = (cur - 1) * per + 1;
      const to = Math.min(cur * per, total);
      const btn = (p, label, disabled, active) =>
        `<button class="pager-btn${active ? ' active' : ''}" data-page="${p}" ${disabled ? 'disabled' : ''}>${label}</button>`;
      let numbers = '';
      const range = [];
      for (let p = 1; p <= pages; p++) {
        if (p === 1 || p === pages || Math.abs(p - cur) <= 1) range.push(p);
        else if (range[range.length - 1] !== '…') range.push('…');
      }
      range.forEach((p) => {
        numbers += p === '…' ? '<span class="pager-dots">…</span>' : btn(p, p, false, p === cur);
      });
      return `<div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t" style="border-color:var(--border)">
        <div class="text-[12px] muted">${from}–${to} / ${total} ${t('common.records')}</div>
        <div class="flex items-center gap-1">
          ${btn(cur - 1, UI.icon('chevron-left'), cur === 1)}
          ${numbers}
          ${btn(cur + 1, UI.icon('chevron-right'), cur === pages)}
        </div>
      </div>`;
    },

    /* ---------------- toasts ---------------- */
    toast(message, type, title) {
      let wrap = document.querySelector('.toast-wrap');
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.className = 'toast-wrap';
        document.body.appendChild(wrap);
      }
      const icons = {
        success: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="2.2" stroke-linecap="round"><path d="m5 13 4 4L19 7"/></svg>',
        error: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg>',
        warn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2.2" stroke-linecap="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/></svg>',
        info: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0ea5e9" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>',
      };
      const tone = type || 'success';
      const el = document.createElement('div');
      el.className = 'toast ' + (tone === 'success' ? '' : tone);
      el.innerHTML = `<div class="mt-0.5">${icons[tone] || icons.success}</div>
        <div class="flex-1 min-w-0"><div class="t-title">${UI.escape(title || t('toast.' + (['success', 'error', 'warn', 'info'].indexOf(tone) !== -1 ? tone : 'success')))}</div><div class="t-text">${UI.escape(message)}</div></div>
        <button class="muted ml-1" data-close aria-label="Yopish"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>`;
      wrap.appendChild(el);
      const remove = () => {
        el.classList.add('hide');
        setTimeout(() => el.remove(), 220);
      };
      el.querySelector('[data-close]').addEventListener('click', remove);
      setTimeout(remove, 4200);
      return el;
    },

    /* ---------------- modals ---------------- */
    modal(opts) {
      const o = opts || {};
      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop';
      backdrop.innerHTML = `<div class="modal ${o.size === 'lg' ? 'modal-lg' : ''}" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div><div class="modal-title">${o.title || ''}</div>${o.sub ? `<div class="modal-sub">${o.sub}</div>` : ''}</div>
          <button class="icon-btn" data-close style="width:32px;height:32px;flex:none" aria-label="Yopish">${UI.icon('x')}</button>
        </div>
        <div class="modal-body">${o.body || ''}</div>
        ${o.footer === null ? '' : `<div class="modal-foot">${o.footer || `<button class="btn" data-close>${UI.escape(t('common.close'))}</button>`}</div>`}
      </div>`;
      document.body.appendChild(backdrop);
      const close = () => {
        backdrop.remove();
        document.removeEventListener('keydown', onKey);
        if (o.onClose) o.onClose();
      };
      const onKey = (e) => {
        if (e.key === 'Escape') close();
      };
      document.addEventListener('keydown', onKey);
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop || e.target.closest('[data-close]')) close();
      });
      UI.initIcons(backdrop);
      if (o.onMount) o.onMount(backdrop.querySelector('.modal'), close);
      return { el: backdrop, close };
    },

    confirm(opts) {
      const o = opts || {};
      return new Promise((resolve) => {
        let decided = false;
        const m = UI.modal({
          title: o.title || t('common.confirmTitle'),
          sub: '',
          body: `<div class="flex gap-3 items-start">
            <div class="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style="background:${o.danger === false ? 'rgba(34,197,94,.12)' : 'rgba(239,68,68,.1)'};color:${o.danger === false ? '#16a34a' : '#dc2626'}">${UI.icon(o.danger === false ? 'check-circle' : 'alert-triangle')}</div>
            <p class="text-[13px] leading-relaxed" style="color:var(--muted)">${o.message || UI.escape(t('common.irreversible'))}</p>
          </div>`,
          footer: `<button class="btn" data-cancel>${UI.escape(t('common.cancel'))}</button>
            <button class="btn ${o.danger === false ? 'btn-primary' : 'btn-danger'}" data-ok>${UI.escape(o.confirmText || t('common.confirm'))}</button>`,
          onMount(modal, close) {
            modal.querySelector('[data-cancel]').addEventListener('click', close);
            modal.querySelector('[data-ok]').addEventListener('click', () => {
              decided = true;
              close();
              resolve(true);
            });
          },
          onClose() {
            if (!decided) resolve(false);
          },
        });
        m.el.querySelectorAll('[data-close]').forEach((b) =>
          b.addEventListener('click', () => {
            if (!decided) resolve(false);
          })
        );
      });
    },

    /* Generic validated form modal.
       fields: [{name,label,type,options,value,required,placeholder,colSpan,hint,min,max,step}] */
    formModal(opts) {
      const o = opts || {};
      const fields = o.fields || [];
      const body = `<form id="ecpForm" novalidate class="form-grid">
        ${fields
          .map((f) => {
            const req = f.required ? '<span style="color:#ef4444">*</span>' : '';
            const span = f.colSpan === 2 ? ' col-span-2' : '';
            let input = '';
            if (f.type === 'select') {
              input = `<select class="select" name="${f.name}" ${f.required ? 'required' : ''}>
                ${(f.options || []).map((opt) => {
                  const val = typeof opt === 'string' ? opt : opt.value;
                  const label = typeof opt === 'string' ? opt : opt.label;
                  return `<option value="${UI.escape(val)}" ${String(f.value) === String(val) ? 'selected' : ''}>${UI.escape(label)}</option>`;
                }).join('')}
              </select>`;
            } else if (f.type === 'textarea') {
              input = `<textarea class="textarea" name="${f.name}" placeholder="${UI.escape(f.placeholder || '')}" ${f.required ? 'required' : ''}>${UI.escape(f.value || '')}</textarea>`;
            } else if (f.type === 'checkbox') {
              input = `<label class="flex items-center gap-2 text-[13px] cursor-pointer py-2"><input type="checkbox" class="checkbox" name="${f.name}" ${f.value ? 'checked' : ''} /> ${UI.escape(f.checkLabel || t('common.yes'))}</label>`;
            } else {
              input = `<input class="input" type="${f.type || 'text'}" name="${f.name}" value="${UI.escape(f.value == null ? '' : f.value)}" placeholder="${UI.escape(f.placeholder || '')}"
                ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} ${f.step ? `step="${f.step}"` : ''}
                ${f.required ? 'required' : ''} ${f.inputmode ? `inputmode="${f.inputmode}"` : ''} />`;
            }
            return `<div class="field${span}">
              <label class="label">${UI.escape(f.label || f.name)} ${req}</label>
              ${input}
              ${f.hint ? `<span class="hint">${UI.escape(f.hint)}</span>` : ''}
              <span class="err-text" data-err="${f.name}">${UI.escape(f.errorText || t('common.invalid'))}</span>
            </div>`;
          })
          .join('')}
      </form>`;

      return new Promise((resolve) => {
        let done = false;
        const m = UI.modal({
          title: o.title,
          sub: o.sub,
          size: o.size,
          body,
          footer: `<button class="btn" data-close>${UI.escape(t('common.cancel'))}</button><button class="btn btn-primary" data-submit>${UI.escape(o.submitText || t('common.save'))}</button>`,
          onMount(modal) {
            const form = modal.querySelector('#ecpForm');
            modal.querySelector('[data-submit]').addEventListener('click', submit);
            form.addEventListener('submit', (e) => {
              e.preventDefault();
              submit();
            });
            const first = form.querySelector('input:not([type=checkbox]),select,textarea');
            if (first) setTimeout(() => first.focus(), 120);

            function submit() {
              const data = {};
              let ok = true;
              fields.forEach((f) => {
                const el = form.elements[f.name];
                const errEl = form.querySelector(`[data-err="${f.name}"]`);
                if (!el) return;
                let val = f.type === 'checkbox' ? el.checked : el.value;
                if (typeof val === 'string') val = val.trim();
                el.classList.remove('invalid');
                if (errEl) errEl.classList.remove('show');
                if (f.required && (val === '' || val == null)) {
                  el.classList.add('invalid');
                  if (errEl) {
                    errEl.textContent = t('common.required');
                    errEl.classList.add('show');
                  }
                  ok = false;
                  return;
                }
                if (f.validate && val !== '') {
                  const err = f.validate(val, data, form);
                  if (err) {
                    el.classList.add('invalid');
                    if (errEl) {
                      errEl.textContent = err;
                      errEl.classList.add('show');
                    }
                    ok = false;
                    return;
                  }
                }
                data[f.name] = f.type === 'number' ? Number(val) : val;
              });
              if (!ok) {
                const bad = form.querySelector('.invalid');
                if (bad) bad.focus();
                return;
              }
              const result = o.onSubmit ? o.onSubmit(data, m.close) : true;
              if (result === false) return;
              if (result && typeof result.then === 'function') {
                result.then((r) => {
                  if (r !== false) closeWith(true);
                });
                return;
              }
              closeWith(true);
            }

            function closeWith(val) {
              done = true;
              m.close();
              resolve(val);
            }
            modal._resolve = resolve;
          },
          onClose() {
            if (!done) resolve(false);
          },
        });
        UI.initIcons(m.el);
      });
    },

    /* ---------------- exports ---------------- */
    exportExcel(filename, columns, rows) {
      if (!window.XLSX) {
        UI.toast(t('toast.excelMissing'), 'error');
        return;
      }
      const data = rows.map((r) =>
        columns.reduce((acc, c) => {
          acc[c.head.replace(/\s+/g, ' ')] = c.exportValue ? c.exportValue(r) : c.value ? c.value(r) : '';
          return acc;
        }, {})
      );
      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Malumotlar');
      XLSX.writeFile(wb, filename + '.xlsx');
      UI.toast(t('toast.excelDone'), 'success', t('toast.export'));
    },

    exportPDF(filename, title, columns, rows) {
      if (!window.jspdf || !window.jspdf.jsPDF) {
        UI.toast(t('toast.pdfMissing'), 'error');
        return;
      }
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation: columns.length > 5 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
      const settings = DB.settings();
      doc.setFillColor(21, 61, 43);
      doc.rect(0, 0, doc.internal.pageSize.getWidth(), 70, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(15);
      doc.text(settings.centerName + ' — ' + title, 40, 32);
      doc.setFontSize(9);
      doc.setTextColor(200, 230, 210);
      doc.text('Chiqarilgan sana: ' + UI.date(new Date(), 'short') + ' · Jami: ' + rows.length + ' ta yozuv', 40, 50);
      const body = rows.map((r) => columns.map((c) => (c.exportValue ? c.exportValue(r) : c.value ? c.value(r) : r[c.key] ?? '')));
      doc.autoTable({
        head: [columns.map((c) => c.head)],
        body,
        startY: 88,
        styles: { fontSize: 8.5, cellPadding: 6, textColor: [30, 40, 34] },
        headStyles: { fillColor: [34, 197, 94], textColor: [6, 35, 18], fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [246, 249, 247] },
        margin: { left: 40, right: 40 },
      });
      doc.save(filename + '.pdf');
      UI.toast(t('toast.pdfDone'), 'success', t('toast.export'));
    },

    printArea(html, title) {
      const w = window.open('', '_blank', 'width=1000,height=700');
      if (!w) {
        UI.toast(t('toast.printBlocked'), 'warn');
        return;
      }
      const settings = DB.settings();
      w.document.write(`<!DOCTYPE html><html lang="uz"><head><meta charset="utf-8"><title>${UI.escape(title)}</title>
        <style>
          body{font-family:system-ui,Segoe UI,Arial,sans-serif;padding:32px;color:#101510}
          h1{font-size:18px;margin:0 0 2px} .sub{color:#6b7280;font-size:11px;margin-bottom:18px}
          table{width:100%;border-collapse:collapse;font-size:11px}
          th{background:#f3f4f6;text-align:left;padding:8px;border-bottom:1px solid #e5e7eb;font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:#6b7280}
          td{padding:8px;border-bottom:1px solid #eef0f2}
          .head{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #22c55e;padding-bottom:10px;margin-bottom:14px}
          .brand{font-weight:800}
          @media print{body{padding:0}}
        </style></head><body>
        <div class="head"><div><div class="brand">${UI.escape(settings.centerName)}</div><h1>${UI.escape(title)}</h1></div><div class="sub">${UI.date(new Date())}</div></div>
        ${html}
        <p style="margin-top:22px;font-size:10px;color:#9ca3af">${UI.escape(settings.legalName)} · ${UI.escape(settings.phone)}</p>
        </body></html>`);
      w.document.close();
      setTimeout(() => {
        w.focus();
        w.print();
      }, 350);
    },

    initIcons(root) {
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        try {
          window.lucide.createIcons({ root: root || document });
        } catch (e) {}
      }
    },

    debounce(fn, wait) {
      let t;
      return function (...args) {
        clearTimeout(t);
        t = setTimeout(() => fn.apply(this, args), wait || 220);
      };
    },

    charts: [],
    trackChart(chart) {
      UI.charts.push(chart);
      return chart;
    },
    destroyCharts() {
      UI.charts.forEach((c) => {
        try {
          c.destroy();
        } catch (e) {}
      });
      UI.charts = [];
    },

    chartTheme() {
      const dark = document.documentElement.classList.contains('dark');
      return {
        dark,
        grid: dark ? 'rgba(255,255,255,0.07)' : 'rgba(16,21,16,0.07)',
        text: dark ? '#93a09a' : '#6b7280',
        tooltipBg: dark ? '#1c2721' : '#101510',
        tooltipText: '#f3f4f6',
      };
    },

    legendDot(color) {
      return `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color}"></span>`;
    },

    progress(pct, color) {
      const p = Math.max(0, Math.min(100, Math.round(pct)));
      const c = color || 'linear-gradient(90deg,#22c55e,#15803d)';
      const danger = p < 60 ? 'linear-gradient(90deg,#f59e0b,#dc2626)' : c;
      return `<div class="progress"><span style="width:${p}%;background:${danger}"></span></div>`;
    },
  };

  window.UI = UI;
})();
