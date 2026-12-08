/* =========================================================
   Planova — shared application shell
   Auth guard, sidebar, top bar, notifications, shortcuts.
   ========================================================= */
(function () {
  'use strict';

  var page = document.body.getAttribute('data-page') || 'dashboard';
  var currentPath = window.location.pathname.split('/').pop() || 'dashboard.html';
  var currentSearch = window.location.search || '';
  var user = Planova.currentUser();

  if (!user) {
    var next = encodeURIComponent(currentPath + currentSearch);
    window.location.replace('auth.html?mode=signin&next=' + next);
    return;
  }

  Planova.seedWorkspace(user.id);
  var settings = Planova.getSettings();
  Planova.applyTheme(settings.theme, settings.reduceMotion);

  var SKIP_ICON = '';

  var nav = [
    { page: 'dashboard', label: 'Dashboard', icon: 'grid', href: 'dashboard.html' },
    { page: 'planner', label: 'AI Planner', icon: 'sparkles', href: 'planner.html', badge: 'ai' },
    { page: 'goals', label: 'Goals', icon: 'target', href: 'goals.html', count: 'goals' },
    { page: 'tasks', label: 'Tasks', icon: 'check-square', href: 'tasks.html', count: 'tasks' },
    { page: 'habits', label: 'Habits', icon: 'repeat', href: 'habits.html', count: 'habits' },
    { page: 'calendar', label: 'Calendar', icon: 'calendar', href: 'calendar.html' },
    { page: 'insights', label: 'Insights', icon: 'chart', href: 'insights.html' },
    { page: 'settings', label: 'Settings', icon: 'settings', href: 'settings.html' }
  ];

  var tasks = Planova.getTasks();
  var goals = Planova.getGoals();
  var habits = Planova.getHabits();
  var stats = Planova.taskStats(tasks);
  var unreadHabits = habits.filter(function (habit) { return !Planova.habitDone(habit); }).length;
  var today = Planova.todayISO();
  var deadlineSoon = goals.filter(function (goal) {
    var diff = Planova.daysBetween(today, goal.deadline);
    return diff >= 0 && diff <= 7 && Planova.goalProgress(goal) < 100;
  }).length;

  function navItem(item) {
    var count = '';
    if (item.badge === 'ai') count = '<span class="side-link__ai">AI</span>';
    if (item.count === 'tasks' && stats.open) count = '<span class="side-link__count">' + stats.open + '</span>';
    if (item.count === 'habits' && unreadHabits) count = '<span class="side-link__count">' + unreadHabits + '</span>';
    if (item.count === 'goals') count = '<span class="side-link__count side-link__count--quiet">' + goals.filter(function (goal) { return Planova.goalProgress(goal) < 100; }).length + '</span>';
    return '<a class="side-link' + (page === item.page ? ' is-active' : '') + '" href="' + item.href + '"' + (page === item.page ? ' aria-current="page"' : '') + '>' +
      PlanovaUI.icon(item.icon) +
      '<span>' + item.label + '</span>' +
      count +
    '</a>';
  }

  var sidebar = document.getElementById('sidebar');
  sidebar.innerHTML =
    '<div class="sidebar__top">' +
      '<a class="brand" href="index.html" aria-label="Planova home">' +
        '<span class="brand__mark">' + PlanovaUI.icon('compass') + '</span>' +
        '<span class="brand__text">PLAN<b>O</b>VA</span>' +
      '</a>' +
      '<button class="icon-btn sidebar__close" type="button" data-sidebar-close aria-label="Close navigation">' + PlanovaUI.icon('x') + '</button>' +
    '</div>' +
    '<div class="sidebar__scroll">' +
      '<p class="sidebar__label">Workspace</p>' +
      '<nav class="side-nav" aria-label="Main navigation">' + nav.map(navItem).join('') + '</nav>' +
    '</div>' +
    '<div class="sidebar__bottom">' +
      '<a class="sidebar-ai-card" href="planner.html">' +
        '<span class="sidebar-ai-card__orb">' + PlanovaUI.icon('wand') + '</span>' +
        '<span><b>Plan with clarity</b><small>Turn priorities into a day that works.</small></span>' +
        PlanovaUI.icon('arrow-up-right', 'icon--sm') +
      '</a>' +
      '<div class="sidebar-user">' +
        PlanovaUI.avatar(user.name, 'sm') +
        '<span class="sidebar-user__meta">' +
          '<b>' + Planova.escapeHTML(user.name) + '</b>' +
          '<small>' + Planova.escapeHTML(user.email) + '</small>' +
        '</span>' +
        '<button class="icon-btn icon-btn--sm" type="button" data-signout aria-label="Sign out" title="Sign out">' + PlanovaUI.icon('logout') + '</button>' +
      '</div>' +
    '</div>';

  var topbar = document.getElementById('topbar');
  topbar.innerHTML =
    '<div class="topbar__left">' +
      '<button class="icon-btn topbar__menu" type="button" data-sidebar-open aria-label="Open navigation" aria-expanded="false">' + PlanovaUI.icon('menu') + '</button>' +
      '<form class="topbar-search" id="globalSearchForm" role="search">' +
        PlanovaUI.icon('search') +
        '<input class="topbar-search__input" id="globalSearch" type="search" placeholder="Search your workspace" aria-label="Search your workspace" autocomplete="off" />' +
        '<span class="topbar-search__key">⌘ K</span>' +
      '</form>' +
    '</div>' +
    '<div class="topbar__right">' +
      '<div class="popover-wrap">' +
        '<button class="btn btn--primary btn--sm topbar__add" type="button" data-quick-toggle aria-haspopup="true" aria-expanded="false">' +
          PlanovaUI.icon('plus', 'icon--sm') + '<span>Quick add</span>' +
        '</button>' +
        '<div class="popover popover--menu" data-popover="quick">' +
          '<p class="popover__label">Create something</p>' +
          '<a class="popover__item" href="tasks.html?new=1">' + PlanovaUI.icon('check-square') + '<span><b>New task</b><small>Capture the next action</small></span></a>' +
          '<a class="popover__item" href="goals.html?new=1">' + PlanovaUI.icon('target') + '<span><b>New goal</b><small>Set a meaningful outcome</small></span></a>' +
          '<a class="popover__item" href="habits.html?new=1">' + PlanovaUI.icon('repeat') + '<span><b>New habit</b><small>Build a daily rhythm</small></span></a>' +
          '<a class="popover__item" href="calendar.html?new=1">' + PlanovaUI.icon('calendar-plus') + '<span><b>New event</b><small>Make time for it</small></span></a>' +
          '<div class="popover__divider"></div>' +
          '<a class="popover__item popover__item--accent" href="planner.html">' + PlanovaUI.icon('sparkles') + '<span><b>Plan my day</b><small>Let Planova shape your schedule</small></span></a>' +
        '</div>' +
      '</div>' +
      '<div class="popover-wrap">' +
        '<button class="icon-btn topbar__icon" type="button" data-notifications-toggle aria-label="Notifications" aria-haspopup="true" aria-expanded="false">' +
          PlanovaUI.icon('bell') +
          (stats.overdue + unreadHabits ? '<span class="notification-dot" aria-hidden="true"></span>' : '') +
        '</button>' +
        '<div class="popover popover--notifications" data-popover="notifications">' +
          '<div class="popover__head"><b>Notifications</b><span class="chip chip--soft">' + (stats.overdue + unreadHabits + deadlineSoon) + ' updates</span></div>' +
          '<div class="notification-list">' +
            (stats.overdue
              ? '<a class="notification" href="tasks.html">' +
                  '<span class="notification__icon notification__icon--danger">' + PlanovaUI.icon('alert') + '</span>' +
                  '<span><b>' + Planova.plural(stats.overdue, 'task') + ' need attention</b><small>Open your task list to catch up.</small></span>' +
                '</a>'
              : '') +
            (unreadHabits
              ? '<a class="notification" href="habits.html">' +
                  '<span class="notification__icon">' + PlanovaUI.icon('repeat') + '</span>' +
                  '<span><b>' + Planova.plural(unreadHabits, 'habit') + ' left today</b><small>A small check-in keeps the streak alive.</small></span>' +
                '</a>'
              : '') +
            (deadlineSoon
              ? '<a class="notification" href="goals.html">' +
                  '<span class="notification__icon">' + PlanovaUI.icon('target') + '</span>' +
                  '<span><b>' + Planova.plural(deadlineSoon, 'goal') + ' approaching</b><small>A deadline is within the next 7 days.</small></span>' +
                '</a>'
              : '') +
            (!stats.overdue && !unreadHabits && !deadlineSoon
              ? '<div class="notification-empty">' + PlanovaUI.icon('check-circle') + '<span>You are all caught up.</span></div>'
              : '') +
          '</div>' +
          '<a class="popover__footer-link" href="insights.html">View your weekly insights ' + PlanovaUI.icon('arrow-right', 'icon--xs') + '</a>' +
        '</div>' +
      '</div>' +
      '<div class="popover-wrap">' +
        '<button class="profile-chip" type="button" data-profile-toggle aria-haspopup="true" aria-expanded="false">' +
          PlanovaUI.avatar(user.name, 'sm') +
          '<span class="profile-chip__text"><b>' + Planova.escapeHTML(user.name.split(' ')[0]) + '</b><small>Personal</small></span>' +
          PlanovaUI.icon('chevron-down', 'icon--xs') +
        '</button>' +
        '<div class="popover popover--account" data-popover="account">' +
          '<div class="popover__account-head">' + PlanovaUI.avatar(user.name) +
            '<span><b>' + Planova.escapeHTML(user.name) + '</b><small>' + Planova.escapeHTML(user.email) + '</small></span>' +
          '</div>' +
          '<div class="popover__divider"></div>' +
          '<a class="popover__item" href="settings.html">' + PlanovaUI.icon('user') + '<span><b>Profile & settings</b><small>Appearance, planning, account</small></span></a>' +
          '<a class="popover__item" href="insights.html">' + PlanovaUI.icon('chart') + '<span><b>Your insights</b><small>See how this week is going</small></span></a>' +
          '<div class="popover__divider"></div>' +
          '<button class="popover__item popover__item--button" type="button" data-signout>' + PlanovaUI.icon('logout') + '<span><b>Sign out</b><small>Return to the sign-in screen</small></span></button>' +
        '</div>' +
      '</div>' +
    '</div>';

  PlanovaUI.ensureRoot = PlanovaUI.ensureRoot; // no-op comment for readability

  var body = document.body;
  var menuButton = topbar.querySelector('[data-sidebar-open]');

  function openSidebar() {
    body.classList.add('sidebar-open');
    if (menuButton) menuButton.setAttribute('aria-expanded', 'true');
  }

  function closeSidebar() {
    body.classList.remove('sidebar-open');
    if (menuButton) menuButton.setAttribute('aria-expanded', 'false');
  }

  document.querySelectorAll('[data-sidebar-open]').forEach(function (button) {
    button.addEventListener('click', openSidebar);
  });
  document.querySelectorAll('[data-sidebar-close], [data-sidebar-scrim]').forEach(function (button) {
    button.addEventListener('click', closeSidebar);
  });
  sidebar.querySelectorAll('a').forEach(function (link) {
    link.addEventListener('click', closeSidebar);
  });

  function closePopovers(except) {
    document.querySelectorAll('[data-popover].is-open').forEach(function (popover) {
      if (popover !== except) {
        popover.classList.remove('is-open');
        var trigger = popover.parentElement.querySelector('[aria-expanded]');
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
      }
    });
  }

  function wirePopover(trigger, popover) {
    if (!trigger || !popover) return;
    trigger.addEventListener('click', function (event) {
      event.stopPropagation();
      closePopovers(popover);
      var open = popover.classList.toggle('is-open');
      trigger.setAttribute('aria-expanded', String(open));
      if (open && popover.getAttribute('data-popover') === 'notifications') {
        var dot = trigger.querySelector('.notification-dot');
        if (dot) dot.remove();
      }
    });
    popover.addEventListener('click', function (event) {
      if (event.target.closest('a')) closePopovers();
      event.stopPropagation();
    });
  }

  wirePopover(topbar.querySelector('[data-quick-toggle]'), topbar.querySelector('[data-popover="quick"]'));
  wirePopover(topbar.querySelector('[data-notifications-toggle]'), topbar.querySelector('[data-popover="notifications"]'));
  wirePopover(topbar.querySelector('[data-profile-toggle]'), topbar.querySelector('[data-popover="account"]'));

  document.addEventListener('click', function () { closePopovers(); });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      closePopovers();
      closeSidebar();
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      var search = document.getElementById('globalSearch');
      if (search) search.focus();
    }
  });

  document.querySelectorAll('[data-signout]').forEach(function (button) {
    button.addEventListener('click', function () {
      PlanovaUI.confirm({
        title: 'Sign out of Planova?',
        message: 'Your workspace stays saved on this device. You can sign back in any time.',
        confirmText: 'Sign out',
        danger: false,
        onConfirm: function () { Planova.logout(); }
      });
    });
  });

  var searchForm = document.getElementById('globalSearchForm');
  if (searchForm) {
    searchForm.addEventListener('submit', function (event) {
      event.preventDefault();
      var query = document.getElementById('globalSearch').value.trim();
      window.location.href = 'tasks.html' + (query ? '?q=' + encodeURIComponent(query) : '');
    });
  }

  // Subtle page entrance
  requestAnimationFrame(function () {
    document.querySelectorAll('.reveal').forEach(function (element, index) {
      element.style.setProperty('--delay', Math.min(index * 45, 240) + 'ms');
      element.classList.add('is-visible');
    });
  });
})();
