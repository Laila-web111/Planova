/* ==========================================================
   PLANOVA - Shared UI helpers (app shell)
   Exposes: window.PlanovaUI
   ========================================================== */
(function () {
  'use strict';

  var D = window.PlanovaData;

  function $(id) { return document.getElementById(id); }
  function q(sel, root) { return (root || document).querySelector(sel); }
  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ---------- Sidebar / topbar ---------- */
  function bindSidebar() {
    var sidebar = $('sidebar');
    var overlay = $('sidebarOverlay');
    var menuBtn = $('menuToggle');
    var closeBtn = $('sidebarClose');

    function open() {
      if (sidebar) sidebar.classList.add('open');
      if (overlay) overlay.classList.add('show');
    }
    function close() {
      if (sidebar) sidebar.classList.remove('open');
      if (overlay) overlay.classList.remove('show');
    }

    if (menuBtn) menuBtn.addEventListener('click', open);
    if (closeBtn) closeBtn.addEventListener('click', close);
    if (overlay) overlay.addEventListener('click', close);

    // Close on nav click (mobile)
    qa('.sidebar__link').forEach(function (link) {
      link.addEventListener('click', function () {
        if (window.innerWidth <= 1100) close();
      });
    });

    window.addEventListener('resize', function () {
      if (window.innerWidth > 1100) close();
    });
  }

  function setActiveNav() {
    var path = (window.location.pathname.split('/').pop() || '').toLowerCase();
    qa('.sidebar__link[data-nav]').forEach(function (link) {
      var nav = (link.getAttribute('data-nav') || '').toLowerCase();
      link.classList.toggle('active', nav === path);
    });
  }

  function populateUserUI(user) {
    var u = user || (D && D.getCurrentUser ? D.getCurrentUser() : null);
    if (!u) return;
    var initials = D.getInitials(u.name);
    qa('[data-user-name]').forEach(function (el) { el.textContent = u.name; });
    qa('[data-user-email]').forEach(function (el) { el.textContent = u.email; });
    qa('[data-user-initials]').forEach(function (el) { el.textContent = initials; });

    // Greeting if present
    var greeting = $('greetingText');
    if (greeting) {
      var h = new Date().getHours();
      var word = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
      var first = (u.name || 'there').trim().split(/\s+/)[0];
      greeting.textContent = word + ', ' + first;
    }
  }

  function setTopbarDate() {
    var el = $('topbarDate');
    if (!el) return;
    var d = new Date();
    var dateStr = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    el.textContent = dateStr;
  }

  function bindLogout() {
    qa('[data-logout]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        // If on settings page, settings.js binds its own confirm logout; avoid double.
        if (btn.id === 'logoutBtn') return;
        D.logout();
      });
    });
  }

  /* ---------- Modals ---------- */
  function openModal(id) {
    var el = typeof id === 'string' ? $(id) : id;
    if (!el) return;
    el.classList.add('show');
    document.body.style.overflow = 'hidden';
    // focus first input
    setTimeout(function () {
      var focusable = el.querySelector('input:not([type="hidden"]):not([disabled]), select, textarea, button');
      if (focusable) focusable.focus();
    }, 50);
  }
  function closeModal(id) {
    var el = typeof id === 'string' ? $(id) : id;
    if (!el) return;
    el.classList.remove('show');
    // only unlock scroll if no other modals open
    if (!q('.modal-overlay.show')) document.body.style.overflow = '';
  }
  function bindModalClosers() {
    qa('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-close-modal');
        if (id) closeModal(id);
      });
    });
    qa('.modal-overlay').forEach(function (overlay) {
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) closeModal(overlay);
      });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        var open = qa('.modal-overlay.show');
        var top = open[open.length - 1];
        if (top) closeModal(top);
      }
    });
  }

  /* ---------- Confirm ---------- */
  var confirmCallback = null;
  function confirmAction(opts) {
    opts = opts || {};
    var modal = $('confirmModal');
    var title = $('confirmTitle');
    var msg = $('confirmMessage');
    var okBtn = $('confirmOkBtn');
    if (!modal || !okBtn) {
      // fallback
      if (window.confirm(opts.message || 'Are you sure?')) { if (opts.onConfirm) opts.onConfirm(); }
      return;
    }
    if (title) title.textContent = opts.title || 'Confirm action';
    if (msg) msg.textContent = opts.message || 'Are you sure?';
    okBtn.textContent = opts.okText || 'Confirm';
    okBtn.className = 'btn ' + (opts.okClass || 'btn--primary');
    confirmCallback = typeof opts.onConfirm === 'function' ? opts.onConfirm : null;
    openModal('confirmModal');
  }
  function bindConfirm() {
    var okBtn = $('confirmOkBtn');
    if (!okBtn) return;
    okBtn.addEventListener('click', function () {
      var cb = confirmCallback;
      confirmCallback = null;
      closeModal('confirmModal');
      if (cb) cb();
    });
  }

  /* ---------- Toasts ---------- */
  function showToast(title, message, type) {
    var container = $('toastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toastContainer';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    var toast = document.createElement('div');
    toast.className = 'toast toast--' + (type || 'info');
    var iconMap = {
      success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>',
      error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/></svg>',
      info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7h.01M11 11h1v5h1"/></svg>'
    };
    toast.innerHTML =
      '<span class="toast__icon">' + (iconMap[type] || iconMap.info) + '</span>' +
      '<div class="toast__content">' +
        '<p class="toast__title">' + D.escapeHTML(title || '') + '</p>' +
        (message ? '<p class="toast__msg">' + D.escapeHTML(message) + '</p>' : '') +
      '</div>' +
      '<button class="toast__close" aria-label="Dismiss"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>';

    container.appendChild(toast);
    toast.querySelector('.toast__close').addEventListener('click', function () { removeToast(toast); });
    requestAnimationFrame(function () { toast.classList.add('show'); });
    setTimeout(function () { removeToast(toast); }, 3200);
  }
  function removeToast(toast) {
    if (!toast || toast._removing) return;
    toast._removing = true;
    toast.classList.remove('show');
    setTimeout(function () { if (toast.parentNode) toast.parentNode.removeChild(toast); }, 220);
  }

  /* ---------- Misc helpers ---------- */
  function setGreeting() { populateUserUI(); }

  function applyStoredPreferences() {
    try {
      var settings = D.getSettings ? D.getSettings() : null;
      if (!settings) return;
      document.body.classList.toggle('compact-mode', !!settings.compactMode);
      document.body.classList.toggle('theme-midnight', settings.theme === 'midnight');
    } catch (e) { /* ignore */ }
  }

  function initAppPage() {
    var user = D.requireAuth();
    if (!user) return null;
    D.seedUserData(user.id);
    applyStoredPreferences();
    bindSidebar();
    bindModalClosers();
    bindConfirm();
    bindLogout();
    setActiveNav();
    populateUserUI(user);
    setTopbarDate();
    // update time every minute
    setInterval(setTopbarDate, 60000);
    return user;
  }

  function initAuthPage() {
    // If already logged in, go to dashboard
    var user = D.getCurrentUser();
    if (user) {
      window.location.href = 'dashboard.html';
      return user;
    }
    return null;
  }

  function getQueryParam(name) {
    var params = new URLSearchParams(window.location.search);
    return params.get(name);
  }

  window.PlanovaUI = {
    initAppPage: initAppPage,
    initAuthPage: initAuthPage,
    bindSidebar: bindSidebar,
    bindModalClosers: bindModalClosers,
    openModal: openModal,
    closeModal: closeModal,
    confirmAction: confirmAction,
    showToast: showToast,
    setActiveNav: setActiveNav,
    populateUserUI: populateUserUI,
    setTopbarDate: setTopbarDate,
    applyStoredPreferences: applyStoredPreferences,
    getQueryParam: getQueryParam
  };
})();
