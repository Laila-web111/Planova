/**
 * PLANOVA — App
 * Handles routing, rendering, CRUD, planner, calendar, insights, and settings.
 */
(function () {
  'use strict';

  var store = window.PlanovaStore;
  if (!store) return;

  // ---------- Session ----------
  var currentUser = store.getCurrentUser();
  if (!currentUser) {
    window.location.href = 'auth.html?mode=login';
    return;
  }

  var userId = currentUser.id;
  var data = store.getData(userId);

  function persist() { store.saveData(userId, data); }
  function refreshUser() { currentUser = store.getCurrentUser() || currentUser; }

  // ---------- Utilities ----------
  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  function today() { return store.todayISO(); }

  function toast(message, type) {
    var wrap = $('#toastWrap');
    if (!wrap) return;
    var el = document.createElement('div');
    el.className = 'toast ' + (type || 'info');
    el.innerHTML = '<span class="toast-msg">' + store.escapeHTML(message) + '</span>';
    wrap.appendChild(el);
    setTimeout(function () {
      el.classList.add('toast-hide');
      setTimeout(function () { el.remove(); }, 220);
    }, 2600);
  }

  function openModal(id) {
    var modal = document.getElementById(id);
    if (!modal) return;
    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
  }
  function closeModal(modal) {
    if (!modal) return;
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
    if (!$('.modal.show')) document.body.classList.remove('modal-open');
  }
  function closeModalById(id) { closeModal(document.getElementById(id)); }

  document.addEventListener('click', function (e) {
    var closer = e.target.closest('[data-modal-close]');
    if (closer) {
      var modal = closer.closest('.modal');
      if (modal) closeModal(modal);
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      $$('.modal.show').forEach(function (m) { closeModal(m); });
      closeSidebar();
    }
  });

  // Confirm modal
  var confirmCallback = null;
  function confirmAction(title, text, okLabel, cb) {
    $('#confirmModalTitle').textContent = title;
    $('#confirmModalText').textContent = text;
    $('#confirmModalOk').textContent = okLabel || 'Confirm';
    confirmCallback = cb;
    openModal('confirmModal');
  }
  $('#confirmModalOk').addEventListener('click', function () {
    if (typeof confirmCallback === 'function') confirmCallback();
    confirmCallback = null;
    closeModalById('confirmModal');
  });

  // ---------- Sidebar / Mobile ----------
  var sidebar = $('#sidebar');
  var scrim = $('#sidebarScrim');
  function openSidebar() { sidebar.classList.add('open'); scrim.classList.add('show'); }
  function closeSidebar() { sidebar.classList.remove('open'); scrim.classList.remove('show'); }
  $('#mobileSidebarToggle').addEventListener('click', openSidebar);
  $('#sidebarClose').addEventListener('click', closeSidebar);
  scrim.addEventListener('click', closeSidebar);

  // ---------- Routing ----------
  var pages = ['dashboard','planner','goals','tasks','habits','calendar','insights','settings'];
  var currentPage = 'dashboard';

  function showPage(name, opts) {
    if (pages.indexOf(name) === -1) name = 'dashboard';
    currentPage = name;
    pages.forEach(function (p) {
      var sec = document.getElementById('page-' + p);
      if (sec) sec.hidden = p !== name;
    });
    $$('.sidebar-link[data-page]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-page') === name);
    });
    $('#topbarPageName').textContent = name.charAt(0).toUpperCase() + name.slice(1);
    if (!opts || !opts.noHash) window.location.hash = '#' + name;
    closeSidebar();
    renderPage(name);
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  $$('.sidebar-link[data-page]').forEach(function (btn) {
    btn.addEventListener('click', function () { showPage(btn.getAttribute('data-page')); });
  });

  window.addEventListener('hashchange', function () {
    var name = (window.location.hash || '#dashboard').replace('#', '');
    if (pages.indexOf(name) !== -1) showPage(name, { noHash: true });
  });

  // ---------- Topbar / User ----------
  function getFirstName() {
    refreshUser();
    var n = (currentUser.name || 'Friend').trim().split(/\s+/)[0];
    return n || 'Friend';
  }
  function updateUserUI() {
    refreshUser();
    var initials = store.getInitials(currentUser.name);
    $('#sidebarAvatar').textContent = initials;
    $('#topbarAvatarInitials').textContent = initials;
    $('#sidebarUserName').textContent = currentUser.name || 'User';
    $('#sidebarUserEmail').textContent = currentUser.email || '';
    $('#settingsAvatar').textContent = initials;
    $('#settingsProfileName').textContent = currentUser.name || '';
    $('#settingsProfileEmail').textContent = currentUser.email || '';
    $('#settingsName').value = currentUser.name || '';
    $('#settingsEmail').value = currentUser.email || '';
  }

  function updateClock() {
    var now = new Date();
    var hrs = now.getHours();
    var mins = String(now.getMinutes()).padStart(2, '0');
    var ampm = hrs >= 12 ? 'PM' : 'AM';
    var h12 = hrs % 12 || 12;
    $('#liveClockText').textContent = h12 + ':' + mins + ' ' + ampm;
    $('#topbarDate').textContent = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

    var greeting = hrs < 12 ? 'Good morning' : (hrs < 17 ? 'Good afternoon' : 'Good evening');
    $('#dashGreetingEyebrow').textContent = greeting + ' • ' + now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    $('#dashName').textContent = getFirstName();
  }

  $('#topbarAvatar').addEventListener('click', function () { showPage('settings'); });
  $('#logoutBtn').addEventListener('click', function () {
    confirmAction('Log out', 'You can sign back in anytime. Your local demo data will remain in this browser.', 'Log out', function () {
      store.logout();
      window.location.href = 'auth.html?mode=login';
    });
  });

  // ---------- Date helpers ----------
  function isOverdue(task) {
    return task && !task.completed && task.date && task.date < today();
  }
  function isToday(iso) { return iso === today(); }
  function dayNameShort(d) { return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()]; }
  function getWeekDays(baseISO) {
    // Monday start
    var d = store.parseDate(baseISO || today());
    var day = d.getDay();
    var diff = (day === 0 ? -6 : 1 - day);
    d.setDate(d.getDate() + diff);
    var days = [];
    for (var i = 0; i < 7; i++) {
      var dd = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
      days.push(store.toISODate(dd));
    }
    return days;
  }
  function getDayKey(iso) {
    return ['sun','mon','tue','wed','thu','fri','sat'][store.parseDate(iso).getDay()];
  }

  // ---------- Render dispatcher ----------
  function renderPage(name) {
    switch (name) {
      case 'dashboard': renderDashboard(); break;
      case 'planner': renderPlanner(); break;
      case 'goals': renderGoals(); break;
      case 'tasks': renderTasks(); break;
      case 'habits': renderHabits(); break;
      case 'calendar': renderCalendar(); break;
      case 'insights': renderInsights(); break;
      case 'settings': renderSettings(); break;
    }
  }
  function renderAll() { renderPage(currentPage); }

  // ---------- DASHBOARD ----------
  function renderDashboard() {
    updateUserUI();
    updateClock();

    var tasks = data.tasks || [];
    var goals = data.goals || [];
    var habits = data.habits || [];
    var todayTasks = tasks.filter(function (t) { return t.date === today(); });
    var todayDone = todayTasks.filter(function (t) { return t.completed; }).length;
    var todayTotal = todayTasks.length;
    var taskPct = todayTotal ? Math.round((todayDone / todayTotal) * 100) : 0;

    $('#statTasksValue').textContent = todayDone + '/' + todayTotal;
    $('#statTasksNote').textContent = todayTotal ? (todayTotal - todayDone) + ' remaining today' : 'No tasks scheduled today';
    $('#statTasksBar').style.width = taskPct + '%';

    var goalAvg = goals.length ? Math.round(goals.reduce(function (s, g) { return s + (Number(g.progress) || 0); }, 0) / goals.length) : 0;
    $('#statGoalsValue').textContent = goalAvg + '%';
    $('#statGoalsNote').textContent = goals.length ? 'across ' + goals.length + ' goal' + (goals.length === 1 ? '' : 's') : 'Create a goal to begin';
    $('#statGoalsBar').style.width = goalAvg + '%';

    var dueHabits = habitsDueOn(today());
    var habitsDone = dueHabits.filter(function (h) { return isHabitDone(h.id, today()); }).length;
    var habitPct = dueHabits.length ? Math.round((habitsDone / dueHabits.length) * 100) : 0;
    $('#statHabitsValue').textContent = habitsDone + '/' + dueHabits.length;
    $('#statHabitsNote').textContent = dueHabits.length ? 'done today' : 'No habits for today';
    $('#statHabitsBar').style.width = habitPct + '%';

    var focusTask = tasks
      .filter(function (t) { return !t.completed && (t.date === today() || isOverdue(t)); })
      .sort(function (a,b) { return store.priorityWeight(b.priority) - store.priorityWeight(a.priority); })[0];
    $('#statFocusValue').textContent = focusTask ? focusTask.title : 'All clear';
    $('#statFocusNote').textContent = focusTask ? (isOverdue(focusTask) ? 'Overdue — a good place to start' : 'Your next meaningful step') : 'Enjoy a calm, spacious day';

    renderDashTasks();
    renderDashWeekChart();
    renderDashGoals();
    renderDashHabits();
    renderQuote();
  }

  function renderDashTasks() {
    var list = $('#dashTaskList');
    var items = (data.tasks || [])
      .filter(function (t) { return t.date === today() || (isOverdue(t)); })
      .sort(function (a,b) {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        if (isOverdue(a) !== isOverdue(b)) return isOverdue(a) ? -1 : 1;
        return store.priorityWeight(b.priority) - store.priorityWeight(a.priority);
      })
      .slice(0, 5);

    if (!items.length) {
      list.innerHTML = '<div class="empty-state" style="padding:28px 10px;"><div class="empty-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l2 2 4-5"/><path d="M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z"/></svg></div><h3 class="empty-title">A clear day ahead</h3><p class="empty-text">You have no tasks for today. Add one when you\'re ready.</p><button class="btn btn-outline btn-sm" id="dashEmptyAddTask">Add a task</button></div>';
      var btn = $('#dashEmptyAddTask');
      if (btn) btn.addEventListener('click', function () { openTaskModal(); });
      return;
    }

    list.innerHTML = items.map(function (t) { return taskRowHTML(t, { compact: true }); }).join('');
    bindTaskRowEvents(list);
  }

  function taskRowHTML(t, opts) {
    var overdue = isOverdue(t);
    var meta = [];
    if (t.date) meta.push('<span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 7V3m8 4V3M4 9h16M5 6h14a1 1 0 0 1 1 1v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a1 1 0 0 1 1-1Z"/></svg>' + store.escapeHTML(store.relativeDay(t.date)) + '</span>');
    if (t.time) meta.push('<span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/></svg>' + store.escapeHTML(store.formatTime(t.time)) + '</span>');
    meta.push('<span>' + store.escapeHTML(store.categoryLabel(t.category)) + '</span>');

    var prioClass = t.priority === 'high' ? 'pill-high' : (t.priority === 'low' ? 'pill-low' : 'pill-medium');
    var prioLabel = t.priority ? t.priority.charAt(0).toUpperCase() + t.priority.slice(1) : 'Medium';

    return '<div class="task-item" data-task-id="' + store.escapeHTML(t.id) + '">' +
      '<button class="task-check ' + (t.completed ? 'checked' : '') + '" data-task-toggle="' + store.escapeHTML(t.id) + '" aria-label="' + (t.completed ? 'Mark as incomplete' : 'Mark as complete') + '" aria-pressed="' + (t.completed ? 'true' : 'false') + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>' +
      '</button>' +
      '<div class="task-content">' +
        '<div class="task-title-row">' +
          '<div style="min-width:0;">' +
            '<p class="task-title ' + (t.completed ? 'completed' : '') + '">' + store.escapeHTML(t.title) + '</p>' +
            '<div class="task-meta">' + meta.join('') + (overdue ? '<span style="color:#A65D4E;">Overdue</span>' : '') + '</div>' +
          '</div>' +
          '<div class="task-right">' +
            '<span class="pill ' + prioClass + '">' + prioLabel + '</span>' +
            (!opts || !opts.compact ? '<div class="task-actions">' +
              '<button class="task-action-btn" data-task-edit="' + store.escapeHTML(t.id) + '" aria-label="Edit task"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>' +
              '<button class="task-action-btn delete" data-task-delete="' + store.escapeHTML(t.id) + '" aria-label="Delete task"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>' +
            '</div>' : '') +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function bindTaskRowEvents(container) {
    container.querySelectorAll('[data-task-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function () { toggleTask(btn.getAttribute('data-task-toggle')); });
    });
    container.querySelectorAll('[data-task-edit]').forEach(function (btn) {
      btn.addEventListener('click', function () { openTaskModal(btn.getAttribute('data-task-edit')); });
    });
    container.querySelectorAll('[data-task-delete]').forEach(function (btn) {
      btn.addEventListener('click', function () { deleteTask(btn.getAttribute('data-task-delete')); });
    });
  }

  function renderDashWeekChart() {
    var days = getWeekDays(today());
    var tasks = data.tasks || [];
    var max = 1;
    var counts = days.map(function (d) {
      var c = tasks.filter(function (t) { return t.completed && (t.completedAt ? t.completedAt.slice(0,10) === d : t.date === d); }).length;
      // fallback: count completed tasks scheduled that day
      if (c === 0) c = tasks.filter(function (t) { return t.completed && t.date === d; }).length;
      if (c > max) max = c;
      return c;
    });
    // ensure we show at least scale of 4
    max = Math.max(max, 4);

    var html = '';
    for (var i = 0; i < days.length; i++) {
      var d = store.parseDate(days[i]);
      var isT = days[i] === today();
      var h = Math.round((counts[i] / max) * 100);
      if (counts[i] > 0 && h < 8) h = 8;
      html += '<div class="chart-col">' +
        '<span class="chart-value">' + (counts[i] > 0 ? counts[i] : '') + '</span>' +
        '<div class="chart-bar-wrap"><div class="chart-bar ' + (isT ? 'today' : '') + '" style="height:' + h + '%" title="' + counts[i] + ' task(s)"></div></div>' +
        '<span class="chart-label ' + (isT ? 'today' : '') + '">' + dayNameShort(d) + '</span>' +
      '</div>';
    }
    $('#dashWeeklyChart').innerHTML = html;
  }

  function renderDashGoals() {
    var list = $('#dashGoalsList');
    var goals = (data.goals || []).slice().sort(function(a,b){ return (b.progress||0)-(a.progress||0); }).slice(0,3);
    if (!goals.length) {
      list.innerHTML = '<div class="empty-state" style="padding:24px 10px;"><p class="empty-text" style="margin-bottom:0;">No goals yet. Set one to give your days direction.</p></div>';
      return;
    }
    list.innerHTML = goals.map(function (g) {
      var pct = Math.min(100, Math.max(0, Number(g.progress) || 0));
      return '<div class="dash-goal-item">' +
        '<div class="dash-goal-top"><span class="dash-goal-title">' + store.escapeHTML(g.title) + '</span>' +
        '<span class="dash-goal-meta">' + store.escapeHTML(store.categoryLabel(g.category)) + '</span></div>' +
        '<div class="dash-goal-bottom"><div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div><span class="dash-goal-percent">' + pct + '%</span></div>' +
      '</div>';
    }).join('');
  }

  function renderDashHabits() {
    var list = $('#dashHabitsList');
    var habits = habitsDueOn(today()).slice(0, 4);
    if (!habits.length) {
      list.innerHTML = '<div class="empty-state" style="padding:24px 10px;"><p class="empty-text" style="margin-bottom:0;">No habits for today. Create a small ritual to begin.</p></div>';
      return;
    }
    list.innerHTML = habits.map(function (h) {
      var done = isHabitDone(h.id, today());
      var streak = getHabitStreak(h);
      return '<div class="dash-habit-item">' +
        '<button class="habit-check ' + (done ? 'checked' : '') + '" data-habit-toggle="' + store.escapeHTML(h.id) + '" data-habit-date="' + today() + '" aria-label="Toggle habit" aria-pressed="' + (done ? 'true' : 'false') + '">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>' +
        '</button>' +
        '<span class="dash-habit-name ' + (done ? 'done' : '') + '">' + store.escapeHTML(h.name) + '</span>' +
        '<span class="dash-habit-streak">' + (streak > 0 ? streak + ' day' + (streak===1?'':'s') : 'New') + '</span>' +
      '</div>';
    }).join('');
    bindHabitToggles(list);
  }

  var quotes = [
    { text: 'Focus on being productive instead of busy.', author: 'A gentle reminder' },
    { text: 'The secret of getting ahead is getting started.', author: 'Mark Twain' },
    { text: 'Small steps every day lead to big changes.', author: 'A gentle reminder' },
    { text: 'Your future is created by what you do today.', author: 'A gentle reminder' },
    { text: 'Clarity comes from action, not thought alone.', author: 'A gentle reminder' }
  ];
  function renderQuote() {
    var idx = new Date().getDate() % quotes.length;
    $('#dashQuote').textContent = '"' + quotes[idx].text + '"';
    $('#dashQuoteAuthor').textContent = '— ' + quotes[idx].author;
  }

  // ---------- TASKS ----------
  function openTaskModal(taskId, presetDate) {
    var editing = null;
    if (taskId) editing = (data.tasks || []).find(function (t) { return t.id === taskId; });
    $('#taskModalTitle').textContent = editing ? 'Edit task' : 'New task';
    $('#taskId').value = editing ? editing.id : '';
    $('#taskTitle').value = editing ? editing.title : '';
    $('#taskDescription').value = editing ? (editing.description || '') : '';
    $('#taskDate').value = editing ? (editing.date || '') : (presetDate || today());
    $('#taskTime').value = editing ? (editing.time || '') : '';
    $('#taskCategory').value = editing ? (editing.category || 'personal') : 'personal';
    $('#taskPriority').value = editing ? (editing.priority || 'medium') : 'medium';
    $('#taskTitleError').classList.remove('show');
    $('#taskTitleError').textContent = '';
    $('#taskTitle').classList.remove('error');
    openModal('taskModal');
  }

  function saveTaskFromForm(e) {
    e.preventDefault();
    var title = ($('#taskTitle').value || '').trim();
    var err = $('#taskTitleError');
    if (!title) {
      err.textContent = 'Please enter a task title.';
      err.classList.add('show');
      $('#taskTitle').classList.add('error');
      $('#taskTitle').focus();
      return;
    }
    err.textContent = ''; err.classList.remove('show'); $('#taskTitle').classList.remove('error');

    var id = $('#taskId').value;
    var payload = {
      title: title,
      description: ($('#taskDescription').value || '').trim(),
      date: $('#taskDate').value || '',
      time: $('#taskTime').value || '',
      category: $('#taskCategory').value || 'personal',
      priority: $('#taskPriority').value || 'medium'
    };

    if (id) {
      var idx = data.tasks.findIndex(function (t) { return t.id === id; });
      if (idx !== -1) {
        data.tasks[idx] = Object.assign({}, data.tasks[idx], payload, { updatedAt: new Date().toISOString() });
        toast('Task updated.', 'success');
      }
    } else {
      data.tasks.push(Object.assign({ id: store.uid('task'), completed: false, createdAt: new Date().toISOString() }, payload));
      toast('Task added to your day.', 'success');
    }
    persist();
    closeModalById('taskModal');
    renderAll();
  }

  function toggleTask(id) {
    var task = (data.tasks || []).find(function (t) { return t.id === id; });
    if (!task) return;
    task.completed = !task.completed;
    task.completedAt = task.completed ? new Date().toISOString() : null;
    persist();
    renderAll();
  }

  function deleteTask(id) {
    var task = (data.tasks || []).find(function (t) { return t.id === id; });
    if (!task) return;
    confirmAction('Delete task', '“' + task.title + '” will be removed from your list.', 'Delete task', function () {
      data.tasks = data.tasks.filter(function (t) { return t.id !== id; });
      persist();
      toast('Task deleted.', 'info');
      renderAll();
    });
  }

  function renderTasks() {
    var q = ($('#taskSearch').value || '').trim().toLowerCase();
    var status = $('#taskStatusFilter').value;
    var priority = $('#taskPriorityFilter').value;
    var sort = $('#taskSort').value;

    var items = (data.tasks || []).slice();
    if (q) {
      items = items.filter(function (t) {
        return (t.title || '').toLowerCase().indexOf(q) !== -1 || (t.description || '').toLowerCase().indexOf(q) !== -1 || store.categoryLabel(t.category).toLowerCase().indexOf(q) !== -1;
      });
    }
    if (status === 'completed') items = items.filter(function (t) { return t.completed; });
    else if (status === 'pending') items = items.filter(function (t) { return !t.completed; });
    else if (status === 'overdue') items = items.filter(function (t) { return isOverdue(t); });

    if (priority !== 'all') items = items.filter(function (t) { return t.priority === priority; });

    items.sort(function (a,b) {
      if (sort === 'priority') {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        var pd = store.priorityWeight(b.priority) - store.priorityWeight(a.priority);
        if (pd !== 0) return pd;
        return (a.date || '9999').localeCompare(b.date || '9999');
      }
      if (sort === 'created') {
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      }
      // date
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      var ad = a.date || '9999-99-99';
      var bd = b.date || '9999-99-99';
      if (ad !== bd) return ad.localeCompare(bd);
      return store.priorityWeight(b.priority) - store.priorityWeight(a.priority);
    });

    var total = (data.tasks || []).length;
    var done = (data.tasks || []).filter(function(t){ return t.completed; }).length;
    var pending = total - done;
    var overdue = (data.tasks || []).filter(isOverdue).length;
    $('#tasksTotal').textContent = total;
    $('#tasksDone').textContent = done;
    $('#tasksPending').textContent = pending;
    $('#tasksOverdue').textContent = overdue;
    $('#taskListCount').textContent = items.length + ' task' + (items.length === 1 ? '' : 's');

    var list = $('#taskList');
    if (!items.length) {
      var msg = q || status !== 'all' || priority !== 'all' ? 'No tasks match your filters.' : 'No tasks yet. Add one to start shaping your day.';
      list.innerHTML = '<div class="empty-state"><div class="empty-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l2 2 4-5"/><path d="M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z"/></svg></div><h3 class="empty-title">Nothing here</h3><p class="empty-text">' + store.escapeHTML(msg) + '</p>' + (!q && status === 'all' && priority === 'all' ? '<button class="btn btn-primary btn-sm" id="tasksEmptyAdd">Add your first task</button>' : '') + '</div>';
      var addBtn = $('#tasksEmptyAdd');
      if (addBtn) addBtn.addEventListener('click', function(){ openTaskModal(); });
      return;
    }

    // group by Today / Upcoming / Overdue / Completed / No date
    var groups = [];
    function addGroup(label, arr) { if (arr.length) groups.push({ label: label, items: arr }); }
    var overdueItems = items.filter(function(t){ return isOverdue(t); });
    var todayItems = items.filter(function(t){ return !t.completed && t.date === today(); });
    var upcoming = items.filter(function(t){ return !t.completed && t.date && t.date > today(); });
    var nodate = items.filter(function(t){ return !t.completed && !t.date; });
    var completed = items.filter(function(t){ return t.completed; });

    if (sort === 'date' && status === 'all' && !q) {
      addGroup('Overdue', overdueItems);
      addGroup('Today', todayItems);
      addGroup('Upcoming', upcoming);
      addGroup('No date', nodate);
      addGroup('Completed', completed);
    } else {
      groups = [{ label: null, items: items }];
    }

    list.innerHTML = groups.map(function(g) {
      return (g.label ? '<div class="task-group-label">' + store.escapeHTML(g.label) + '</div>' : '') +
        g.items.map(function(t){ return taskRowHTML(t); }).join('');
    }).join('');
    bindTaskRowEvents(list);
  }


  // ---------- HABITS ----------
  function habitsDueOn(iso) {
    var dayKey = getDayKey(iso);
    return (data.habits || []).filter(function(h){ return (h.frequency || []).indexOf(dayKey) !== -1; });
  }
  function isHabitDone(habitId, iso) {
    return !!(data.habitLogs && data.habitLogs[habitId] && data.habitLogs[habitId][iso]);
  }
  function setHabitDone(habitId, iso, val) {
    if (!data.habitLogs) data.habitLogs = {};
    if (!data.habitLogs[habitId]) data.habitLogs[habitId] = {};
    if (val) data.habitLogs[habitId][iso] = true;
    else delete data.habitLogs[habitId][iso];
  }
  function toggleHabit(habitId, iso) {
    setHabitDone(habitId, iso, !isHabitDone(habitId, iso));
    persist();
    renderAll();
  }
  function getHabitStreak(habit) {
    var streak = 0;
    var d = store.parseDate(today());
    // if not due today, start from yesterday
    var todayKey = getDayKey(today());
    if ((habit.frequency || []).indexOf(todayKey) === -1 || !isHabitDone(habit.id, today())) {
      // count backwards from yesterday
      d.setDate(d.getDate() - 1);
    }
    for (var i = 0; i < 366; i++) {
      var iso = store.toISODate(d);
      var key = getDayKey(iso);
      if ((habit.frequency || []).indexOf(key) === -1) {
        d.setDate(d.getDate() - 1);
        continue; // skip non-scheduled days
      }
      if (isHabitDone(habit.id, iso)) { streak++; d.setDate(d.getDate() - 1); }
      else break;
    }
    // if today was done but we started from today, streak is correct
    // adjust: if today due and done we already counted? our logic above: if today due and done we started at today.
    // but we also need to ensure we didn't double count. Let's recompute simply.
    return streak;
  }
  function getHabitStreakSafe(habit) {
    // simple reliable streak: count consecutive scheduled days completed ending today or yesterday
    var streak = 0;
    var cursor = store.parseDate(today());
    var isoToday = today();
    var dueToday = (habit.frequency || []).indexOf(getDayKey(isoToday)) !== -1;
    var doneToday = isHabitDone(habit.id, isoToday);
    if (!(dueToday && doneToday)) {
      cursor.setDate(cursor.getDate() - 1);
    }
    for (var i=0; i<366; i++) {
      var iso = store.toISODate(cursor);
      var key = getDayKey(iso);
      if ((habit.frequency||[]).indexOf(key) === -1) { cursor.setDate(cursor.getDate()-1); continue; }
      if (isHabitDone(habit.id, iso)) { streak++; cursor.setDate(cursor.getDate()-1); }
      else break;
    }
    return streak;
  }
  function getHabitLongestStreak(habit) {
    // look back 120 days
    var longest = 0, current = 0;
    for (var i = 119; i >= 0; i--) {
      var iso = store.addDays(today(), -i);
      var key = getDayKey(iso);
      if ((habit.frequency||[]).indexOf(key) === -1) continue;
      if (isHabitDone(habit.id, iso)) { current++; if (current > longest) longest = current; }
      else current = 0;
    }
    return longest;
  }
  function getHabitCompletionRate(habit, days) {
    var total = 0, done = 0;
    for (var i = 0; i < days; i++) {
      var iso = store.addDays(today(), -i);
      var key = getDayKey(iso);
      if ((habit.frequency||[]).indexOf(key) === -1) continue;
      total++;
      if (isHabitDone(habit.id, iso)) done++;
    }
    return total ? Math.round((done/total)*100) : 0;
  }

  function openHabitModal(habitId) {
    var h = habitId ? (data.habits||[]).find(function(x){ return x.id === habitId; }) : null;
    $('#habitModalTitle').textContent = h ? 'Edit habit' : 'New habit';
    $('#habitId').value = h ? h.id : '';
    $('#habitName').value = h ? h.name : '';
    $('#habitDescription').value = h ? (h.description || '') : '';
    var freq = h ? (h.frequency || []) : ['mon','tue','wed','thu','fri','sat','sun'];
    $$('#habitDays input[type="checkbox"]').forEach(function(cb){ cb.checked = freq.indexOf(cb.value) !== -1; });
    $('#habitNameError').classList.remove('show'); $('#habitNameError').textContent = '';
    $('#habitDaysError').classList.remove('show'); $('#habitDaysError').textContent = '';
    $('#habitName').classList.remove('error');
    openModal('habitModal');
  }

  function saveHabitFromForm(e) {
    e.preventDefault();
    var name = ($('#habitName').value || '').trim();
    if (!name) {
      $('#habitNameError').textContent = 'Please enter a habit name.';
      $('#habitNameError').classList.add('show');
      $('#habitName').classList.add('error');
      return;
    }
    var freq = $$('#habitDays input[type="checkbox"]').filter(function(cb){ return cb.checked; }).map(function(cb){ return cb.value; });
    if (!freq.length) {
      $('#habitDaysError').textContent = 'Choose at least one day.';
      $('#habitDaysError').classList.add('show');
      return;
    }
    var id = $('#habitId').value;
    var payload = { name: name, description: ($('#habitDescription').value||'').trim(), frequency: freq };
    if (id) {
      var idx = data.habits.findIndex(function(x){ return x.id === id; });
      if (idx !== -1) { data.habits[idx] = Object.assign({}, data.habits[idx], payload); toast('Habit updated.', 'success'); }
    } else {
      data.habits.push(Object.assign({ id: store.uid('habit'), createdAt: new Date().toISOString() }, payload));
      if (!data.habitLogs) data.habitLogs = {};
      toast('Habit added. Small rituals create big change.', 'success');
    }
    persist();
    closeModalById('habitModal');
    renderAll();
  }

  function deleteHabit(id) {
    var h = (data.habits||[]).find(function(x){ return x.id === id; });
    if (!h) return;
    confirmAction('Delete habit', '“' + h.name + '” and its history will be removed.', 'Delete habit', function(){
      data.habits = (data.habits||[]).filter(function(x){ return x.id !== id; });
      if (data.habitLogs) delete data.habitLogs[id];
      persist(); toast('Habit deleted.', 'info'); renderAll();
    });
  }

  function bindHabitToggles(container) {
    container.querySelectorAll('[data-habit-toggle]').forEach(function(btn){
      btn.addEventListener('click', function(){
        var id = btn.getAttribute('data-habit-toggle');
        var iso = btn.getAttribute('data-habit-date') || today();
        toggleHabit(id, iso);
        // pop animation on re-render target
        // (re-render will rebuild; keep simple)
      });
    });
  }

  function renderHabits() {
    var habits = data.habits || [];
    var dueToday = habitsDueOn(today());
    var doneToday = dueToday.filter(function(h){ return isHabitDone(h.id, today()); }).length;
    $('#habitsTodayPill').textContent = doneToday + '/' + dueToday.length + ' done';

    // Today's list
    var todayList = $('#habitTodayList');
    if (!dueToday.length) {
      todayList.innerHTML = '<div class="empty-state" style="padding:24px 10px;"><p class="empty-text" style="margin-bottom:0;">No habits scheduled for today. Enjoy the space, or add a new ritual.</p></div>';
    } else {
      todayList.innerHTML = dueToday.map(function(h){
        var done = isHabitDone(h.id, today());
        var streak = getHabitStreakSafe(h);
        return '<div class="habit-today-item">' +
          '<button class="habit-check ' + (done ? 'checked' : '') + '" data-habit-toggle="' + store.escapeHTML(h.id) + '" data-habit-date="' + today() + '" aria-label="Toggle habit" aria-pressed="' + (done?'true':'false') + '">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>' +
          '</button>' +
          '<div class="habit-today-info">' +
            '<p class="habit-today-name ' + (done ? 'done' : '') + '">' + store.escapeHTML(h.name) + '</p>' +
            (h.description ? '<p class="habit-today-desc">' + store.escapeHTML(h.description) + '</p>' : '') +
          '</div>' +
          '<span class="habit-streak-pill">' + (streak > 0 ? streak + ' day streak' : 'Start today') + '</span>' +
        '</div>';
      }).join('');
      bindHabitToggles(todayList);
    }

    // Week grid
    var weekDays = getWeekDays(today());
    $('#habitWeekRange').textContent = store.formatDate(weekDays[0], {month:'short', day:'numeric'}) + ' – ' + store.formatDate(weekDays[6], {month:'short', day:'numeric'});
    var weekEl = $('#habitWeekGrid');
    if (!habits.length) {
      weekEl.innerHTML = '<p class="muted small">Add a habit to see your weekly rhythm.</p>';
    } else {
      var header = '<tr><th class="habit-name-col">Habit</th>' + weekDays.map(function(d){
        var dt = store.parseDate(d);
        var isT = d === today();
        return '<th>' + dayNameShort(dt).slice(0,2) + '<br><span style="font-weight:' + (isT?'700':'500') + ';color:' + (isT?'#2C2925':'#9A9187') + '">' + dt.getDate() + '</span></th>';
      }).join('') + '</tr>';
      var rows = habits.map(function(h){
        return '<tr><td class="habit-name-col">' + store.escapeHTML(h.name) + '</td>' + weekDays.map(function(d){
          var key = getDayKey(d);
          var scheduled = (h.frequency||[]).indexOf(key) !== -1;
          var done = isHabitDone(h.id, d);
          var isT = d === today();
          if (!scheduled) return '<td><div class="habit-dot empty"></div></td>';
          return '<td><div class="habit-dot ' + (done ? 'done' : 'missed') + (isT ? ' today-col' : '') + '" title="' + store.escapeHTML(store.formatDate(d)) + '">' +
            (done ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>' : '') +
          '</div></td>';
        }).join('') + '</tr>';
      }).join('');
      weekEl.innerHTML = '<table class="habit-week-table"><thead>' + header + '</thead><tbody>' + rows + '</tbody></table>';
    }

    // Habit cards
    var cards = $('#habitCards');
    if (!habits.length) {
      cards.innerHTML = '<div class="empty-state" style="grid-column:1/-1;"><div class="empty-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20a8 8 0 1 0-8-8"/><path d="M12 6v6l4 2"/></svg></div><h3 class="empty-title">No habits yet</h3><p class="empty-text">Create a small ritual you want to nurture. Consistency grows from gentle beginnings.</p><button class="btn btn-primary btn-sm" id="habitsEmptyAdd">Create a habit</button></div>';
      var hb = $('#habitsEmptyAdd'); if (hb) hb.addEventListener('click', function(){ openHabitModal(); });
      return;
    }
    var dayLabels = {mon:'Mon',tue:'Tue',wed:'Wed',thu:'Thu',fri:'Fri',sat:'Sat',sun:'Sun'};
    cards.innerHTML = habits.map(function(h){
      var streak = getHabitStreakSafe(h);
      var longest = getHabitLongestStreak(h);
      var rate = getHabitCompletionRate(h, 30);
      return '<article class="habit-card">' +
        '<div class="habit-card-top">' +
          '<div><h3 class="habit-card-name">' + store.escapeHTML(h.name) + '</h3>' + (h.description ? '<p class="habit-card-desc">' + store.escapeHTML(h.description) + '</p>' : '') + '</div>' +
        '</div>' +
        '<div class="habit-card-stats">' +
          '<div class="habit-card-stat"><span>Current streak</span><strong>' + streak + ' day' + (streak===1?'':'s') + '</strong></div>' +
          '<div class="habit-card-stat"><span>Longest streak</span><strong>' + longest + ' day' + (longest===1?'':'s') + '</strong></div>' +
          '<div class="habit-card-stat"><span>30-day rate</span><strong>' + rate + '%</strong></div>' +
        '</div>' +
        '<div class="habit-card-footer">' +
          '<div class="habit-freq">' + (h.frequency||[]).map(function(d){ return '<span>' + (dayLabels[d]||d) + '</span>'; }).join('') + '</div>' +
          '<div class="habit-card-actions">' +
            '<button class="icon-btn sm" data-habit-edit="' + store.escapeHTML(h.id) + '" aria-label="Edit habit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>' +
            '<button class="icon-btn sm" data-habit-delete="' + store.escapeHTML(h.id) + '" aria-label="Delete habit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>' +
          '</div>' +
        '</div>' +
      '</article>';
    }).join('');

    cards.querySelectorAll('[data-habit-edit]').forEach(function(btn){ btn.addEventListener('click', function(){ openHabitModal(btn.getAttribute('data-habit-edit')); }); });
    cards.querySelectorAll('[data-habit-delete]').forEach(function(btn){ btn.addEventListener('click', function(){ deleteHabit(btn.getAttribute('data-habit-delete')); }); });
  }


  // ---------- PLANNER ----------
  var lastGeneratedPlan = null;

  function renderPlanner() {
    // nothing dynamic needed on load except keeping state
    if (lastGeneratedPlan) {
      showPlannerResult(lastGeneratedPlan);
    }
    updatePlannerAiBadge();
  }

  function getAiSettings() {
    var s = (currentUser && currentUser.settings && currentUser.settings.ai) || {};
    return {
      enabled: !!s.enabled,
      endpoint: (s.endpoint || 'https://api.openai.com/v1/chat/completions').trim(),
      model: (s.model || 'gpt-4o-mini').trim(),
      apiKey: (s.apiKey || '').trim()
    };
  }

  function updatePlannerAiBadge() {
    var ai = getAiSettings();
    var badge = document.getElementById('plannerModePill') || document.querySelector('#page-planner .pill.pill-accent');
    if (badge) {
      badge.innerHTML = '<span class="pill-dot"></span>' + (ai.enabled && ai.apiKey ? 'Real AI connected' : 'Local smart planner');
    }
  }

  async function callRealAI(planInput) {
    var ai = getAiSettings();
    if (!ai.enabled || !ai.apiKey) throw new Error('AI is not configured.');
    var endpoint = ai.endpoint || 'https://api.openai.com/v1/chat/completions';
    var model = ai.model || 'gpt-4o-mini';

    var system = [
      'You are Planova, an elegant AI life planning assistant.',
      'Create a realistic, calm, practical daily plan.',
      'Return ONLY valid JSON (no markdown, no code fences).',
      'JSON schema: {"summary":"string","items":[{"time":"HH:MM AM/PM","duration_minutes":30,"title":"string","description":"string","tag":"Focus|Wellness|Personal|Career|Learning|Finance|Reflection|Ritual"}]}',
      'Rules: respect available hours, include breaks when appropriate, keep titles short, make the plan actionable and balanced.'
    ].join(' ');

    var user = [
      'Date: ' + store.formatLongDate(today()),
      'Available hours: ' + planInput.hours,
      'Energy level: ' + planInput.energy,
      'Primary focus: ' + planInput.focus,
      'User goals/priorities: ' + planInput.goalsText
    ].join('\n');

    var res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + ai.apiKey
      },
      body: JSON.stringify({
        model: model,
        temperature: 0.7,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user }
        ]
      })
    });

    if (!res.ok) {
      var errText = '';
      try { errText = await res.text(); } catch (e) {}
      throw new Error('AI request failed (' + res.status + '). ' + (errText ? errText.slice(0, 180) : 'Check your endpoint, model, and API key.'));
    }

    var json = await res.json();
    var content = (((json.choices || [])[0] || {}).message || {}).content || '';
    if (!content) throw new Error('The AI response was empty.');

    // Extract JSON
    var trimmed = content.trim();
    var jsonStr = trimmed;
    var fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) jsonStr = fence[1].trim();
    if (jsonStr[0] !== '{') {
      var first = jsonStr.indexOf('{');
      var last = jsonStr.lastIndexOf('}');
      if (first !== -1 && last !== -1) jsonStr = jsonStr.slice(first, last + 1);
    }

    var parsed = JSON.parse(jsonStr);
    var items = Array.isArray(parsed.items) ? parsed.items : [];
    if (!items.length) throw new Error('The AI did not return a plan. Try again.');

    var planItems = items.map(function (it) {
      var tag = it.tag || 'Focus';
      var kind = /wellness|health/i.test(tag) ? 'health' : (/career|work|focus/i.test(tag) ? 'career' : (/learn|education/i.test(tag) ? 'education' : (/finance/i.test(tag) ? 'finance' : 'personal')));
      return {
        time: it.time || '09:00 AM',
        minutes: Number(it.duration_minutes) || 30,
        title: String(it.title || 'Focus block').slice(0, 90),
        desc: String(it.description || it.desc || '').slice(0, 220),
        tag: String(tag).slice(0, 24),
        kind: kind
      };
    }).slice(0, 12);

    return {
      summary: String(parsed.summary || 'A personalized plan crafted by your connected AI.').slice(0, 300),
      items: planItems,
      sourceText: planInput.goalsText,
      createdAt: new Date().toISOString(),
      source: 'ai'
    };
  }

  function generatePlan() {
    var goalsText = ($('#plannerGoals').value || '').trim();
    var hours = parseInt($('#plannerTime').value, 10) || 6;
    var energy = $('#plannerEnergy').value;
    var focus = $('#plannerFocus').value;
    var err = $('#plannerGoalsError');
    if (!goalsText) {
      err.textContent = 'Please share a few goals or priorities so we can craft your plan.';
      err.classList.add('show');
      $('#plannerGoals').classList.add('error');
      $('#plannerGoals').focus();
      return null;
    }
    err.textContent = ''; err.classList.remove('show'); $('#plannerGoals').classList.remove('error');

    // Parse intentions into items
    var raw = goalsText.split(/[\n,;]+/).map(function(s){ return s.trim().replace(/^[-*•\d.\)\s]+/, '').trim(); }).filter(Boolean);
    if (!raw.length) raw = [goalsText];

    var focusLabelMap = { balanced: 'Balanced', career: 'Career', personal: 'Personal Growth', health: 'Health & Wellness', education: 'Learning' };
    var energyNote = energy === 'energized' ? 'high-energy focus blocks' : (energy === 'calm' ? 'gentle pacing with breathing room' : 'a steady, balanced rhythm');

    // Build time slots
    var startHour = 8;
    var settings = (currentUser.settings && currentUser.settings.planning) || {};
    if (settings.dayStart) {
      var sh = parseInt(String(settings.dayStart).split(':')[0], 10);
      if (!isNaN(sh)) startHour = sh;
    }
    var totalMins = hours * 60;
    var slots = [];
    var cursor = startHour * 60;

    // Morning anchor
    slots.push({ offset: 0, duration: 20, title: 'Morning grounding ritual', desc: 'Set intentions, review priorities, and begin with calm clarity.', tag: 'Ritual', kind: 'personal' });
    var used = 20;

    // Allocate to user items
    var mainMins = Math.max(60, totalMins - 50); // leave room for breaks/close
    var perItem = Math.max(30, Math.floor(mainMins / Math.max(raw.length, 1)));
    // cap per item to 120
    if (perItem > 120) perItem = 90;
    var breakEvery = energy === 'calm' ? 1 : 2;
    var countSinceBreak = 0;

    for (var i = 0; i < raw.length; i++) {
      if (used >= totalMins - 20) break;
      var label = raw[i];
      var cat = guessCategory(label, focus);
      var dur = perItem;
      if (i === 0 && energy === 'energized') dur = Math.min(120, perItem + 15);
      if (energy === 'calm') dur = Math.max(25, perItem - 10);
      if (used + dur > totalMins - 20) dur = Math.max(20, totalMins - 20 - used);
      slots.push({ offset: used, duration: dur, title: prettifyTitle(label), desc: descForCategory(cat, label), tag: tagForCategory(cat), kind: cat });
      used += dur;
      countSinceBreak++;

      if (used < totalMins - 25 && countSinceBreak >= breakEvery && i < raw.length - 1) {
        var breakDur = energy === 'calm' ? 20 : 15;
        slots.push({ offset: used, duration: breakDur, title: 'Reset & recharge', desc: 'Step away, stretch, hydrate, or take a short mindful walk.', tag: 'Wellness', kind: 'health' });
        used += breakDur;
        countSinceBreak = 0;
      }
    }

    // If time remains, add a useful block
    if (used < totalMins - 30) {
      var extra = totalMins - 30 - used;
      var extraCat = focus === 'balanced' ? 'personal' : focus;
      slots.push({ offset: used, duration: Math.min(extra, 45), title: extraTitleForFocus(focus), desc: extraDescForFocus(focus), tag: tagForCategory(extraCat), kind: extraCat });
      used += Math.min(extra, 45);
    }

    // Closing
    if (used < totalMins) {
      slots.push({ offset: Math.max(used, totalMins - 15), duration: 15, title: 'Daily reflection & wrap-up', desc: 'Review what you accomplished and set one intention for tomorrow.', tag: 'Reflection', kind: 'personal' });
    }

    // Convert offsets to times
    var planItems = slots.map(function(s){
      var mins = cursor + s.offset;
      var h = Math.floor(mins / 60);
      var m = mins % 60;
      var hh = ((h % 24) + 24) % 24;
      var ampm = hh >= 12 ? 'PM' : 'AM';
      var h12 = hh % 12 || 12;
      var time = h12 + ':' + String(m).padStart(2,'0') + ' ' + ampm;
      return { time: time, minutes: s.duration, title: s.title, desc: s.desc, tag: s.tag, kind: s.kind };
    });

    return {
      summary: 'A ' + hours + '-hour ' + (focusLabelMap[focus] || 'balanced') + ' plan with ' + energyNote + '. Designed around your top priorities.',
      items: planItems,
      sourceText: goalsText,
      createdAt: new Date().toISOString()
    };
  }

  function guessCategory(text, focus) {
    var t = (text || '').toLowerCase();
    if (/run|walk|gym|exercise|yoga|health|sleep|meditat|water|stretch/.test(t)) return 'health';
    if (/read|study|learn|course|class|homework|book|research/.test(t)) return 'education';
    if (/budget|money|save|invest|invoice|expense|finance/.test(t)) return 'finance';
    if (/work|project|meeting|email|client|presentation|deadline|career|business/.test(t)) return 'career';
    if (/journal|family|friend|clean|home|plan|reflect|personal/.test(t)) return 'personal';
    if (focus && focus !== 'balanced') return focus;
    return 'personal';
  }
  function prettifyTitle(s) {
    s = String(s || '').trim();
    if (!s) return 'Focus block';
    s = s.charAt(0).toUpperCase() + s.slice(1);
    if (s.length > 70) s = s.slice(0, 67) + '...';
    return s;
  }
  function descForCategory(cat, original) {
    var map = {
      career: 'Dedicated focus time to move this work forward with clarity.',
      health: 'A nourishing moment to support your energy and wellbeing.',
      education: 'Invest in your growth with focused learning time.',
      finance: 'Bring calm order to your finances with a clear review.',
      personal: 'Meaningful time for what matters to you personally.'
    };
    return map[cat] || 'A focused block to make real progress.';
  }
  function tagForCategory(cat) {
    var map = { career: 'Career', health: 'Wellness', education: 'Learning', finance: 'Finance', personal: 'Personal' };
    return map[cat] || 'Focus';
  }
  function extraTitleForFocus(focus) {
    var map = { career:'Inbox & admin sweep', health:'Gentle movement break', education:'Review and note key takeaways', finance:'Quick financial check-in', personal:'Personal time for something you enjoy', balanced:'Catch-up & tidy loose ends' };
    return map[focus] || map.balanced;
  }
  function extraDescForFocus(focus) {
    var map = { career:'Clear small tasks so they don’t linger in your mind.', health:'A light walk or stretch to reset your body.', education:'Consolidate what you learned and capture notes.', finance:'Check balances, spending, and upcoming payments.', personal:'Do something that restores you.', balanced:'Handle small remaining tasks with ease.' };
    return map[focus] || map.balanced;
  }

  function showPlannerLoading(show) {
    $('#plannerLoading').classList.toggle('show', !!show);
    $('#plannerEmpty').style.display = show ? 'none' : ($('#plannerPlan').hidden ? 'block' : 'none');
    if (show) $('#plannerPlan').hidden = true;
  }

  function showPlannerResult(plan) {
    lastGeneratedPlan = plan;
    $('#plannerEmpty').style.display = 'none';
    $('#plannerPlan').hidden = false;
    $('#plannerSummary').innerHTML = '<p><strong>Your plan is ready.</strong> ' + store.escapeHTML(plan.summary) + '</p>';
    $('#plannerTimeline').innerHTML = plan.items.map(function(item){
      var pillClass = item.kind === 'health' ? 'pill-success' : (item.kind === 'career' ? 'pill-accent' : (item.kind === 'finance' ? 'pill-warn' : 'pill-neutral'));
      return '<div class="plan-item">' +
        '<div class="plan-time">' + store.escapeHTML(item.time) + '</div>' +
        '<div><p class="plan-title">' + store.escapeHTML(item.title) + '</p><p class="plan-desc">' + store.escapeHTML(item.desc) + '</p></div>' +
        '<span class="pill ' + pillClass + ' plan-tag">' + store.escapeHTML(item.tag) + '</span>' +
      '</div>';
    }).join('');
    $('#regeneratePlanBtn').disabled = false;
    $('#plannerSavedNote').textContent = '';
  }

  async function handleGeneratePlan(e) {
    if (e) e.preventDefault();
    var goalsText = ($('#plannerGoals').value || '').trim();
    var hours = parseInt($('#plannerTime').value, 10) || 6;
    var energy = $('#plannerEnergy').value;
    var focus = $('#plannerFocus').value;
    var err = $('#plannerGoalsError');
    if (!goalsText) {
      err.textContent = 'Please share a few goals or priorities so we can craft your plan.';
      err.classList.add('show');
      $('#plannerGoals').classList.add('error');
      $('#plannerGoals').focus();
      return;
    }
    err.textContent = ''; err.classList.remove('show'); $('#plannerGoals').classList.remove('error');

    showPlannerLoading(true);
    $('#generatePlanBtn').disabled = true;
    $('#regeneratePlanBtn').disabled = true;
    var savedNote = $('#plannerSavedNote');
    if (savedNote) savedNote.textContent = '';

    var ai = getAiSettings();
    var plan = null;
    var usedAI = false;
    try {
      if (ai.enabled && ai.apiKey) {
        plan = await callRealAI({ goalsText: goalsText, hours: hours, energy: energy, focus: focus });
        usedAI = true;
      } else {
        // local smart planner fallback
        var delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 100 : 900;
        await new Promise(function(r){ setTimeout(r, delay); });
        plan = generatePlan();
      }
    } catch (error) {
      console.error('AI planner error:', error);
      // graceful fallback
      plan = generatePlan();
      if (savedNote) savedNote.textContent = 'AI connection failed, so a local smart plan was created instead.';
      toast('AI unavailable. Used local planner instead.', 'error');
    }

    showPlannerLoading(false);
    if (plan) {
      if (usedAI) {
        plan.summary = (plan.summary || '') + ' (Generated with your connected AI.)';
      }
      showPlannerResult(plan);
      toast(usedAI ? 'Your AI plan is ready.' : 'Your plan is ready.', 'success');
    }
    $('#generatePlanBtn').disabled = false;
  }

  function savePlanAsTasks() {
    if (!lastGeneratedPlan || !lastGeneratedPlan.items) return;
    var added = 0;
    lastGeneratedPlan.items.forEach(function(item){
      var cat = item.kind || 'personal';
      var tag = (item.tag || '').toLowerCase();
      var priority = /focus|career|work/.test(tag) ? 'high' : (/wellness|reflection|ritual/.test(tag) ? 'low' : 'medium');
      data.tasks.push({
        id: store.uid('task'),
        title: item.title,
        description: item.desc || 'From AI Planner',
        category: cat === 'health' ? 'health' : (cat === 'education' ? 'education' : (cat === 'finance' ? 'finance' : (cat === 'career' ? 'career' : 'personal'))),
        priority: priority,
        date: today(),
        time: to24Hour(item.time),
        completed: false,
        createdAt: new Date().toISOString(),
        source: lastGeneratedPlan.source === 'ai' ? 'ai-planner' : 'planner'
      });
      added++;
    });
    persist();
    $('#plannerSavedNote').textContent = added + ' tasks added to today.';
    toast(added + ' tasks added to your day.', 'success');
    renderAll();
  }

  function to24Hour(label) {
    // "9:00 AM"
    var m = String(label||'').match(/(\d+):(\d+)\s*(AM|PM)/i);
    if (!m) return '';
    var h = parseInt(m[1],10);
    var min = parseInt(m[2],10);
    var ap = m[3].toUpperCase();
    if (ap === 'PM' && h < 12) h += 12;
    if (ap === 'AM' && h === 12) h = 0;
    return String(h).padStart(2,'0') + ':' + String(min).padStart(2,'0');
  }


  // ---------- CALENDAR ----------
  var calMonth = new Date().getMonth();
  var calYear = new Date().getFullYear();
  var selectedDate = today();
  var calView = 'month';

  function renderCalendar() {
    $('#calendarMonthLabel').textContent = new Date(calYear, calMonth, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    if (calView === 'month') {
      $('#calendarGrid').hidden = false;
      $('#calendarWeek').hidden = true;
      $('#calendarWeek').style.display = 'none';
      $('#calendarGrid').style.display = '';
      renderCalendarMonth();
    } else {
      $('#calendarGrid').hidden = true;
      $('#calendarGrid').style.display = 'none';
      $('#calendarWeek').hidden = false;
      $('#calendarWeek').style.display = '';
      renderCalendarWeek();
    }
    renderDayAgenda();
  }

  function eventsForDate(iso) {
    var items = [];
    (data.tasks||[]).forEach(function(t){ if (t.date === iso) items.push({ type:'task', title: t.title, time: t.time || '', meta: (t.completed ? 'Completed' : 'Task') }); });
    (data.goals||[]).forEach(function(g){ if (g.deadline === iso) items.push({ type:'goal', title: g.title, time:'', meta:'Goal deadline' }); });
    (data.events||[]).forEach(function(ev){ if (ev.date === iso) items.push({ type:'event', title: ev.title, time: ev.time || '', meta:'Event', id: ev.id }); });
    items.sort(function(a,b){ return (a.time||'99:99').localeCompare(b.time||'99:99'); });
    return items;
  }

  function renderCalendarMonth() {
    var grid = $('#calendarGrid');
    var first = new Date(calYear, calMonth, 1);
    var last = new Date(calYear, calMonth + 1, 0);
    var startDay = first.getDay(); // 0 sun
    // Monday start
    var offset = (startDay === 0 ? 6 : startDay - 1);
    var daysInMonth = last.getDate();
    var prevLast = new Date(calYear, calMonth, 0).getDate();

    var cells = [];
    var weekdays = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
    weekdays.forEach(function(w){ cells.push('<div class="cal-weekday">' + w + '</div>'); });

    var total = 42;
    for (var i = 0; i < total; i++) {
      var dayNum, cellDate, outside = false;
      if (i < offset) { dayNum = prevLast - offset + i + 1; cellDate = new Date(calYear, calMonth - 1, dayNum); outside = true; }
      else if (i >= offset + daysInMonth) { dayNum = i - offset - daysInMonth + 1; cellDate = new Date(calYear, calMonth + 1, dayNum); outside = true; }
      else { dayNum = i - offset + 1; cellDate = new Date(calYear, calMonth, dayNum); }

      var iso = store.toISODate(cellDate);
      var evs = eventsForDate(iso);
      var isT = iso === today();
      var isSel = iso === selectedDate;
      var pills = evs.slice(0,2).map(function(ev){
        return '<div class="cal-event-pill ' + ev.type + '">' + store.escapeHTML(ev.title) + '</div>';
      }).join('');
      if (evs.length > 2) pills += '<div class="cal-more">+' + (evs.length - 2) + ' more</div>';

      cells.push('<button type="button" class="cal-cell ' + (outside?'outside':'') + (isT?' today':'') + (isSel?' selected':'') + '" data-cal-date="' + iso + '">' +
        '<span class="cal-day-num">' + dayNum + '</span>' +
        '<div class="cal-events">' + pills + '</div>' +
      '</button>');
    }
    grid.innerHTML = cells.join('');
    grid.querySelectorAll('[data-cal-date]').forEach(function(btn){
      btn.addEventListener('click', function(){
        selectedDate = btn.getAttribute('data-cal-date');
        // if clicked outside month, adjust view
        var d = store.parseDate(selectedDate);
        calMonth = d.getMonth(); calYear = d.getFullYear();
        renderCalendar();
      });
    });
  }

  function renderCalendarWeek() {
    var wrap = $('#calendarWeek');
    var days = getWeekDays(selectedDate);
    $('#calendarSubLabel').textContent = 'Week of ' + store.formatDate(days[0], {month:'short', day:'numeric'}) + ' – ' + store.formatDate(days[6], {month:'short', day:'numeric', year:'numeric'});
    wrap.innerHTML = days.map(function(iso){
      var d = store.parseDate(iso);
      var isT = iso === today();
      var evs = eventsForDate(iso);
      return '<div class="week-day-col ' + (isT ? 'today' : '') + '" data-cal-date="' + iso + '" style="cursor:pointer;">' +
        '<div class="week-day-head"><span class="week-day-name">' + dayNameShort(d) + '</span><span class="week-day-num">' + d.getDate() + '</span></div>' +
        '<div class="week-day-items">' + (evs.length ? evs.map(function(ev){
          return '<div class="week-event" style="border-left-color:' + (ev.type==='goal'?'#8FA792':(ev.type==='event'?'#D2B48C':'#C9AE8E')) + '">' + (ev.time ? '<strong style="font-size:10px;color:#7A6A58;">' + store.escapeHTML(store.formatTime(ev.time)) + '</strong><br>' : '') + store.escapeHTML(ev.title) + '</div>';
        }).join('') : '<div style="font-size:12px;color:#A39A90;text-align:center;padding:18px 0;">No plans</div>') + '</div>' +
      '</div>';
    }).join('');
    wrap.querySelectorAll('[data-cal-date]').forEach(function(col){
      col.addEventListener('click', function(){ selectedDate = col.getAttribute('data-cal-date'); renderCalendar(); });
    });
  }

  function renderDayAgenda() {
    var iso = selectedDate;
    var d = store.parseDate(iso);
    $('#selectedDayLabel').textContent = iso === today() ? 'Today' : d.toLocaleDateString(undefined, { weekday: 'long' });
    $('#selectedDayFull').textContent = store.formatLongDate(iso);
    var evs = eventsForDate(iso);
    var agenda = $('#dayAgenda');
    if (!evs.length) {
      agenda.innerHTML = '<div class="empty-state" style="padding:24px 10px;"><p class="empty-text" style="margin-bottom:0;">Nothing planned for this day. A lovely space to rest or create.</p></div>';
      return;
    }
    agenda.innerHTML = evs.map(function(ev){
      return '<div class="agenda-item">' +
        '<span class="agenda-dot ' + ev.type + '"></span>' +
        '<div style="min-width:0;flex:1;">' +
          '<p class="agenda-title">' + store.escapeHTML(ev.title) + '</p>' +
          '<p class="agenda-meta">' + store.escapeHTML(ev.meta) + (ev.time ? ' · ' + store.escapeHTML(store.formatTime(ev.time)) : '') + '</p>' +
        '</div>' +
        (ev.type === 'event' && ev.id ? '<button class="icon-btn sm" data-event-delete="' + store.escapeHTML(ev.id) + '" aria-label="Delete event" title="Delete"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' : '') +
      '</div>';
    }).join('');
    agenda.querySelectorAll('[data-event-delete]').forEach(function(btn){
      btn.addEventListener('click', function(){
        var id = btn.getAttribute('data-event-delete');
        confirmAction('Delete event', 'This event will be removed from your calendar.', 'Delete', function(){
          data.events = (data.events||[]).filter(function(x){ return x.id !== id; });
          persist(); toast('Event removed.', 'info'); renderAll();
        });
      });
    });
  }

  function openEventModal() {
    $('#eventId').value = '';
    $('#eventTitle').value = '';
    $('#eventDate').value = selectedDate || today();
    $('#eventTime').value = '';
    $('#eventTitleError').classList.remove('show'); $('#eventTitleError').textContent = '';
    $('#eventTitle').classList.remove('error');
    openModal('eventModal');
  }

  function saveEventFromForm(e) {
    e.preventDefault();
    var title = ($('#eventTitle').value || '').trim();
    if (!title) {
      $('#eventTitleError').textContent = 'Please enter an event title.';
      $('#eventTitleError').classList.add('show');
      $('#eventTitle').classList.add('error');
      return;
    }
    data.events = data.events || [];
    data.events.push({ id: store.uid('evt'), title: title, date: $('#eventDate').value || today(), time: $('#eventTime').value || '' });
    persist();
    closeModalById('eventModal');
    toast('Event added to your calendar.', 'success');
    renderAll();
  }


  // ---------- INSIGHTS ----------
  function renderInsights() {
    var tasks = data.tasks || [];
    var goals = data.goals || [];
    var habits = data.habits || [];

    // Completion rate (all tasks)
    var total = tasks.length;
    var done = tasks.filter(function(t){ return t.completed; }).length;
    var rate = total ? Math.round((done/total)*100) : 0;
    $('#insCompletion').textContent = rate + '%';
    $('#insTasksDone').textContent = done;

    // Habit consistency (last 7 days)
    var habitTotal = 0, habitDone = 0;
    habits.forEach(function(h){
      for (var i=0;i<7;i++){
        var iso = store.addDays(today(), -i);
        var key = getDayKey(iso);
        if ((h.frequency||[]).indexOf(key) === -1) continue;
        habitTotal++; if (isHabitDone(h.id, iso)) habitDone++;
      }
    });
    var habitRate = habitTotal ? Math.round((habitDone/habitTotal)*100) : 0;
    $('#insHabitRate').textContent = habitRate + '%';

    var bestStreak = 0;
    habits.forEach(function(h){ var s = getHabitLongestStreak(h); if (s > bestStreak) bestStreak = s; });
    $('#insBestStreak').textContent = bestStreak + ' day' + (bestStreak===1?'':'s');

    // Weekly chart
    var days = getWeekDays(today());
    var counts = days.map(function(d){ return tasks.filter(function(t){ return t.completed && t.date === d; }).length; });
    var max = Math.max(1, Math.max.apply(null, counts), 3);
    $('#insightWeekChart').innerHTML = days.map(function(d, i){
      var dt = store.parseDate(d);
      var h = Math.round((counts[i]/max)*100);
      if (counts[i] > 0 && h < 8) h = 8;
      var isT = d === today();
      return '<div class="insight-bar-col">' +
        '<span class="insight-bar-val">' + (counts[i] > 0 ? counts[i] : '') + '</span>' +
        '<div class="insight-bar-wrap"><div class="insight-bar" style="height:' + h + '%;' + (isT ? 'background:linear-gradient(180deg,#C8A883,#9A7A5C);' : '') + '"></div></div>' +
        '<span class="insight-bar-label" style="' + (isT?'color:#2C2925;font-weight:700;':'') + '">' + dayNameShort(dt) + '</span>' +
      '</div>';
    }).join('');

    // Categories
    var cats = ['career','personal','health','education','finance','home','other'];
    var catCounts = {};
    cats.forEach(function(c){ catCounts[c] = 0; });
    tasks.forEach(function(t){ var c = t.category || 'other'; if (catCounts[c] === undefined) catCounts[c] = 0; catCounts[c]++; });
    var catMax = Math.max(1, Math.max.apply(null, Object.keys(catCounts).map(function(k){ return catCounts[k]; })));
    var sortedCats = Object.keys(catCounts).filter(function(k){ return catCounts[k] > 0; }).sort(function(a,b){ return catCounts[b]-catCounts[a]; });
    if (!sortedCats.length) sortedCats = ['personal','career','health'];
    $('#insightCategoryBars').innerHTML = sortedCats.slice(0,5).map(function(c){
      var val = catCounts[c] || 0;
      var pct = Math.round((val/catMax)*100);
      if (val > 0 && pct < 6) pct = 6;
      return '<div class="insight-bar-row">' +
        '<div class="insight-bar-row-top"><span>' + store.escapeHTML(store.categoryLabel(c)) + '</span><strong>' + val + ' task' + (val===1?'':'s') + '</strong></div>' +
        '<div class="insight-track"><div class="insight-fill" style="width:' + pct + '%"></div></div>' +
      '</div>';
    }).join('');

    // Goals
    var goalWrap = $('#insightGoals');
    if (!goals.length) {
      goalWrap.innerHTML = '<p class="muted small">No goals yet. Add a goal to track your long-term progress.</p>';
    } else {
      goalWrap.innerHTML = goals.slice(0,5).map(function(g){
        var pct = Math.min(100, Math.max(0, Number(g.progress)||0));
        return '<div class="insight-goal">' +
          '<div class="insight-goal-top"><span>' + store.escapeHTML(g.title) + '</span><strong>' + pct + '%</strong></div>' +
          '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
        '</div>';
      }).join('');
    }

    // Reflection
    var reflection = getReflection(rate, habitRate, done, bestStreak);
    $('#reflectionText').textContent = reflection.text;
    $('#reflectionSub').textContent = reflection.sub;

    // Habit summary
    var habitSummary = $('#insightHabitSummary');
    if (!habits.length) {
      habitSummary.innerHTML = '<p class="muted small">No habits tracked yet.</p>';
    } else {
      habitSummary.innerHTML = habits.slice(0,4).map(function(h){
        var s = getHabitStreakSafe(h);
        return '<div class="insight-habit-row"><span>' + store.escapeHTML(h.name) + '</span><strong>' + s + ' day streak</strong></div>';
      }).join('');
    }
  }

  function getReflection(rate, habitRate, done, bestStreak) {
    if (done === 0) return { text: 'A fresh start is a beautiful thing.', sub: 'Add a task or a habit and take the first small step today.' };
    if (rate >= 80) return { text: 'You\'re in a beautiful rhythm.', sub: 'Your follow-through is strong. Keep protecting your focus and celebrating the small wins.' };
    if (rate >= 50) return { text: 'Meaningful progress is unfolding.', sub: 'You\'re building momentum. A little consistency each day is more powerful than perfection.' };
    if (habitRate >= 60) return { text: 'Your habits are quietly supporting you.', sub: 'Even when tasks feel full, your rituals are creating a steady foundation.' };
    if (bestStreak >= 3) return { text: 'Your consistency is taking root.', sub: 'A ' + bestStreak + '-day streak shows what\'s possible. Keep going gently.' };
    return { text: 'Every small step counts.', sub: 'Progress doesn\'t have to be loud to be real. Choose one thing and begin.' };
  }

  // ---------- SETTINGS ----------
  function applyThemePrefs() {
    var settings = (currentUser.settings) || {};
    var theme = settings.theme || 'beige';
    var root = document.documentElement;
    var map = {
      beige: { '--bg':'#F5F0E8', '--bg-secondary':'#EAE2D6', '--bg-sand':'#EDE6D9' },
      'warm-sand': { '--bg':'#F2EBE0', '--bg-secondary':'#E8DDD0', '--bg-sand':'#EAE0D0' },
      'soft-ivory': { '--bg':'#F8F4EE', '--bg-secondary':'#EEE8DE', '--bg-sand':'#F1EBE1' }
    };
    var vars = map[theme] || map.beige;
    Object.keys(vars).forEach(function(k){ root.style.setProperty(k, vars[k]); });
    var reduce = !!settings.reduceMotion;
    document.body.classList.toggle('reduce-motion', reduce);
  }

  function renderSettings() {
    updateUserUI();
    var settings = (currentUser.settings) || {};
    var planning = settings.planning || {};
    var notif = settings.notifications || {};
    $('#prefDayStart').value = planning.dayStart || '08:00';
    $('#prefFocus').value = String(planning.focusBlock || 60);
    $('#prefWeekStart').value = planning.weekStartsOn || 'monday';
    $('#notifReminders').checked = notif.reminders !== false;
    $('#notifDigest').checked = notif.weeklyDigest !== false;
    $('#notifFocus').checked = !!notif.focusAlerts;
    var themeEl = document.getElementById('prefTheme');
    if (themeEl) themeEl.value = settings.theme || 'beige';
    var rm = document.getElementById('prefReduceMotion');
    if (rm) rm.checked = !!settings.reduceMotion;
    renderAiSettings();
  }

  function renderAiSettings() {
    var ai = (currentUser && currentUser.settings && currentUser.settings.ai) || {};
    var enabled = document.getElementById('aiEnabled');
    var endpoint = document.getElementById('aiEndpoint');
    var model = document.getElementById('aiModel');
    var key = document.getElementById('aiKey');
    if (enabled) enabled.checked = !!ai.enabled;
    if (endpoint) endpoint.value = ai.endpoint || 'https://api.openai.com/v1/chat/completions';
    if (model) model.value = ai.model || 'gpt-4o-mini';
    if (key) key.value = ai.apiKey || '';
    updateAiStatusPill();
  }

  function updateAiStatusPill() {
    var pill = document.getElementById('aiStatusPill');
    var ai = (currentUser && currentUser.settings && currentUser.settings.ai) || {};
    var connected = !!(ai.enabled && ai.apiKey);
    if (pill) {
      pill.textContent = connected ? 'Connected' : 'Local mode';
      pill.className = 'pill ' + (connected ? 'pill-success' : 'pill-neutral');
    }
    updatePlannerAiBadge();
  }

  function saveAiSettings(showToast) {
    var enabled = document.getElementById('aiEnabled');
    var endpoint = document.getElementById('aiEndpoint');
    var model = document.getElementById('aiModel');
    var key = document.getElementById('aiKey');
    var ai = {
      enabled: !!(enabled && enabled.checked),
      provider: 'openai-compatible',
      endpoint: ((endpoint && endpoint.value) || 'https://api.openai.com/v1/chat/completions').trim(),
      model: ((model && model.value) || 'gpt-4o-mini').trim(),
      apiKey: ((key && key.value) || '').trim()
    };
    if (ai.enabled && !ai.apiKey) {
      var fb = document.getElementById('aiFeedback');
      if (fb) { fb.textContent = 'Add an API key to enable real AI planning, or turn the toggle off.'; fb.className = 'form-feedback error'; }
      if (showToast !== false) toast('API key is required for real AI.', 'error');
      return false;
    }
    store.updateSettings(userId, { ai: ai });
    refreshUser();
    updateAiStatusPill();
    var fb2 = document.getElementById('aiFeedback');
    if (fb2) { fb2.textContent = ai.enabled ? 'AI settings saved. Your planner will use the real AI connection.' : 'AI settings saved. Local smart planner will be used.'; fb2.className = 'form-feedback'; }
    if (showToast !== false) toast('AI settings saved.', 'success');
    return true;
  }

  async function testAiConnection() {
    // save first so we test what's shown
    var ok = saveAiSettings(false);
    if (!ok) return;
    var ai = getAiSettings();
    var fb = document.getElementById('aiFeedback');
    var btn = document.getElementById('testAiBtn');
    if (!ai.enabled || !ai.apiKey) {
      if (fb) { fb.textContent = 'Enable real AI and add an API key to test the connection.'; fb.className = 'form-feedback error'; }
      return;
    }
    if (btn) { btn.disabled = true; btn.textContent = 'Testing...'; }
    if (fb) { fb.textContent = 'Testing connection...'; fb.className = 'form-feedback'; }
    try {
      var res = await fetch(ai.endpoint || 'https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + ai.apiKey },
        body: JSON.stringify({
          model: ai.model || 'gpt-4o-mini',
          max_tokens: 20,
          messages: [
            { role: 'system', content: 'Reply with the word OK.' },
            { role: 'user', content: 'Say OK.' }
          ]
        })
      });
      if (!res.ok) {
        var t = '';
        try { t = await res.text(); } catch (e) {}
        throw new Error('HTTP ' + res.status + (t ? ': ' + t.slice(0, 140) : ''));
      }
      var json = await res.json();
      var content = (((json.choices || [])[0] || {}).message || {}).content;
      if (!content && content !== '') throw new Error('No response content returned.');
      if (fb) { fb.textContent = 'Connection successful. Real AI is ready.'; fb.className = 'form-feedback'; }
      toast('AI connection successful.', 'success');
    } catch (err) {
      console.error('AI test failed', err);
      if (fb) { fb.textContent = 'Connection failed: ' + (err.message || 'Unknown error') + '. Your settings were saved; you can still use the local planner.'; fb.className = 'form-feedback error'; }
      toast('AI connection failed. Check settings.', 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Test connection'; }
    }
  }

  function saveThemePrefs() {
    var theme = ($('#prefTheme') ? $('#prefTheme').value : 'beige');
    var reduceMotion = $('#prefReduceMotion') ? $('#prefReduceMotion').checked : false;
    store.updateSettings(userId, { theme: theme, reduceMotion: reduceMotion });
    refreshUser();
    applyThemePrefs();
    var fb = document.getElementById('themeFeedback');
    if (fb) { fb.textContent = 'Appearance preferences saved.'; fb.className = 'form-feedback'; }
    toast('Appearance updated.', 'success');
  }

  function saveProfile(e) {
    e.preventDefault();
    var name = ($('#settingsName').value || '').trim();
    var email = ($('#settingsEmail').value || '').trim().toLowerCase();
    var nameErr = $('#settingsNameError');
    var emailErr = $('#settingsEmailError');
    nameErr.textContent = ''; nameErr.classList.remove('show');
    emailErr.textContent = ''; emailErr.classList.remove('show');
    $('#settingsName').classList.remove('error');
    $('#settingsEmail').classList.remove('error');

    var ok = true;
    if (name.length < 2) { nameErr.textContent = 'Please enter your name.'; nameErr.classList.add('show'); $('#settingsName').classList.add('error'); ok = false; }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { emailErr.textContent = 'Please enter a valid email address.'; emailErr.classList.add('show'); $('#settingsEmail').classList.add('error'); ok = false; }
    // check email uniqueness
    var other = store.findUserByEmail(email);
    if (other && other.id !== userId) { emailErr.textContent = 'This email is already used by another account.'; emailErr.classList.add('show'); $('#settingsEmail').classList.add('error'); ok = false; }
    if (!ok) return;

    store.updateUser(userId, { name: name, email: email });
    refreshUser();
    updateUserUI();
    $('#profileFeedback').textContent = 'Profile saved.';
    $('#profileFeedback').className = 'form-feedback';
    toast('Profile updated.', 'success');
  }

  function savePreferences(e) {
    e.preventDefault();
    store.updateSettings(userId, { planning: {
      dayStart: $('#prefDayStart').value,
      focusBlock: parseInt($('#prefFocus').value, 10) || 60,
      weekStartsOn: $('#prefWeekStart').value
    }});
    refreshUser();
    $('#prefFeedback').textContent = 'Preferences saved.';
    $('#prefFeedback').className = 'form-feedback';
    toast('Preferences saved.', 'success');
  }

  function saveNotifications() {
    store.updateSettings(userId, { notifications: {
      reminders: $('#notifReminders').checked,
      weeklyDigest: $('#notifDigest').checked,
      focusAlerts: $('#notifFocus').checked
    }});
    refreshUser();
    toast('Notification preferences saved.', 'success');
  }

  function exportData() {
    var payload = {
      exportedAt: new Date().toISOString(),
      user: { name: currentUser.name, email: currentUser.email },
      data: data
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'planova-export.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    $('#accountFeedback').textContent = 'Your data was exported as a JSON file.';
    $('#accountFeedback').className = 'form-feedback';
  }

  function resetDemoData() {
    confirmAction('Reset all data', 'This will clear your tasks, goals, habits, plans, and events for this account. This cannot be undone.', 'Reset data', function(){
      data = { tasks: [], goals: [], habits: [], habitLogs: {}, plans: [], events: [], notes: [] };
      persist();
      toast('Your data was cleared.', 'success');
      renderAll();
      var fb = document.getElementById('accountFeedback');
      if (fb) fb.textContent = 'Your data has been cleared. You can start fresh.';
    });
  }

  // ---------- BINDINGS ----------
  function bindEvents() {
    // Dashboard
    $('#dashPlanBtn').addEventListener('click', function(){ showPage('planner'); });
    $('#dashViewAllTasks').addEventListener('click', function(){ showPage('tasks'); });
    $('#dashViewGoals').addEventListener('click', function(){ showPage('goals'); });
    $('#dashViewHabits').addEventListener('click', function(){ showPage('habits'); });

    // Quick add
    $('#quickAddBtn').addEventListener('click', function(){ openTaskModal(); });

    // Tasks
    $('#addTaskBtn').addEventListener('click', function(){ openTaskModal(); });
    $('#taskForm').addEventListener('submit', saveTaskFromForm);
    $('#taskSearch').addEventListener('input', renderTasks);
    $('#taskStatusFilter').addEventListener('change', renderTasks);
    $('#taskPriorityFilter').addEventListener('change', renderTasks);
    $('#taskSort').addEventListener('change', renderTasks);

    // Goals
    $('#addGoalBtn').addEventListener('click', function(){ openGoalModal(); });
    $('#goalForm').addEventListener('submit', saveGoalFromForm);
    $('#goalCategoryFilter').addEventListener('change', renderGoals);
    $('#goalSort').addEventListener('change', renderGoals);

    // Habits
    $('#addHabitBtn').addEventListener('click', function(){ openHabitModal(); });
    $('#habitForm').addEventListener('submit', saveHabitFromForm);

    // Planner
    $('#plannerForm').addEventListener('submit', handleGeneratePlan);
    $('#regeneratePlanBtn').addEventListener('click', handleGeneratePlan);
    $('#savePlanAsTasksBtn').addEventListener('click', savePlanAsTasks);

    // Calendar
    $('#calPrev').addEventListener('click', function(){ if (calView==='month'){ calMonth--; if(calMonth<0){calMonth=11; calYear--; } } else { selectedDate = store.addDays(selectedDate, -7); var d=store.parseDate(selectedDate); calMonth=d.getMonth(); calYear=d.getFullYear(); } renderCalendar(); });
    $('#calNext').addEventListener('click', function(){ if (calView==='month'){ calMonth++; if(calMonth>11){calMonth=0; calYear++; } } else { selectedDate = store.addDays(selectedDate, 7); var d=store.parseDate(selectedDate); calMonth=d.getMonth(); calYear=d.getFullYear(); } renderCalendar(); });
    $('#calToday').addEventListener('click', function(){ var d=new Date(); calMonth=d.getMonth(); calYear=d.getFullYear(); selectedDate = today(); renderCalendar(); });
    $$('#calendarViewToggle .segmented-btn').forEach(function(btn){
      btn.addEventListener('click', function(){
        $$('#calendarViewToggle .segmented-btn').forEach(function(b){ b.classList.remove('active'); });
        btn.classList.add('active');
        calView = btn.getAttribute('data-cal-view');
        $('#calendarSubLabel').textContent = calView === 'week' ? '' : 'Plan your days with ease';
        renderCalendar();
      });
    });
    $('#addEventBtn').addEventListener('click', openEventModal);
    $('#addTaskForDayBtn').addEventListener('click', function(){ openTaskModal(null, selectedDate); });
    $('#eventForm').addEventListener('submit', saveEventFromForm);

    // Settings
    var themeSel = document.getElementById('prefTheme');
    if (themeSel) themeSel.addEventListener('change', saveThemePrefs);
    var rm = document.getElementById('prefReduceMotion');
    if (rm) rm.addEventListener('change', saveThemePrefs);
    $('#profileForm').addEventListener('submit', saveProfile);
    $('#preferencesForm').addEventListener('submit', savePreferences);
    $('#notifReminders').addEventListener('change', saveNotifications);
    $('#notifDigest').addEventListener('change', saveNotifications);
    $('#notifFocus').addEventListener('change', saveNotifications);
    var saveAiBtn = document.getElementById('saveAiBtn');
    if (saveAiBtn) saveAiBtn.addEventListener('click', function(){ saveAiSettings(true); });
    var testAiBtn = document.getElementById('testAiBtn');
    if (testAiBtn) testAiBtn.addEventListener('click', testAiConnection);
    $('#exportDataBtn').addEventListener('click', exportData);
    $('#resetDataBtn').addEventListener('click', resetDemoData);
  }

  // ---------- INIT ----------
  function init() {
    applyThemePrefs();
    updateUserUI();
    updateClock();
    setInterval(updateClock, 15000);
    bindEvents();

    var initial = (window.location.hash || '#dashboard').replace('#', '');
    if (pages.indexOf(initial) === -1) initial = 'dashboard';
    showPage(initial, { noHash: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

})();

