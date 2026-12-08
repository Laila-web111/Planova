/* ==========================================================
   PLANOVA - Dashboard
   ========================================================== */
(function () {
  'use strict';

  var D = window.PlanovaData;
  var UI = window.PlanovaUI;
  function $(id) { return document.getElementById(id); }

  var currentUser = null;

  function init() {
    currentUser = UI.initAppPage();
    if (!currentUser) return;
    bindQuickActions();
    render();
  }

  function bindQuickActions() {
    var qaAddTask = $('qaAddTask');
    if (qaAddTask) qaAddTask.addEventListener('click', function () { openTaskModal(); });

    var saveBtn = $('saveTaskBtn');
    if (saveBtn) saveBtn.addEventListener('click', saveTaskFromModal);

    var form = $('taskForm');
    if (form) form.addEventListener('submit', function (e) { e.preventDefault(); saveTaskFromModal(); });
  }

  function openTaskModal(task) {
    $('taskModalTitle').textContent = task ? 'Edit task' : 'Add new task';
    $('taskId').value = task ? task.id : '';
    $('taskTitle').value = task ? task.title : '';
    $('taskCategory').value = task ? task.category : 'work';
    $('taskPriority').value = task ? task.priority : 'medium';
    $('taskDueDate').value = task ? (task.dueDate || '') : D.todayISO();
    $('taskDescription').value = task ? (task.description || '') : '';
    clearError('taskTitleError');
    UI.openModal('taskModal');
  }

  function clearError(id) { var el = $(id); if (el) { el.textContent = ''; el.classList.remove('show'); } }
  function showError(id, msg) { var el = $(id); if (el) { el.textContent = msg; el.classList.add('show'); } }

  function saveTaskFromModal() {
    var title = $('taskTitle').value.trim();
    clearError('taskTitleError');
    if (!title) { showError('taskTitleError', 'Please enter a task title.'); return; }

    var tasks = D.getTasks();
    var id = $('taskId').value;
    if (id) {
      var idx = tasks.findIndex(function (t) { return t.id === id; });
      if (idx !== -1) {
        tasks[idx].title = title;
        tasks[idx].category = $('taskCategory').value;
        tasks[idx].priority = $('taskPriority').value;
        tasks[idx].dueDate = $('taskDueDate').value || '';
        tasks[idx].description = $('taskDescription').value.trim();
        tasks[idx].updatedAt = new Date().toISOString();
      }
      UI.showToast('Task updated', 'Your task was updated successfully.', 'success');
    } else {
      tasks.unshift({
        id: D.uid('task'),
        title: title,
        category: $('taskCategory').value,
        priority: $('taskPriority').value,
        dueDate: $('taskDueDate').value || '',
        description: $('taskDescription').value.trim(),
        completed: false,
        createdAt: new Date().toISOString()
      });
      UI.showToast('Task added', 'Your task was added to the list.', 'success');
    }
    D.saveTasks(tasks);
    UI.closeModal('taskModal');
    render();
  }

  function toggleTask(id) {
    var tasks = D.getTasks();
    var task = tasks.find(function (t) { return t.id === id; });
    if (!task) return;
    task.completed = !task.completed;
    task.completedAt = task.completed ? new Date().toISOString() : null;
    D.saveTasks(tasks);
    render();
  }

  function render() {
    var tasks = D.getTasks();
    var goals = D.getGoals();
    var habits = D.getHabits();
    var today = D.todayISO();

    // Stats
    var todayTasks = tasks.filter(function (t) { return t.dueDate === today; });
    var completedToday = todayTasks.filter(function (t) { return t.completed; }).length;
    var totalToday = todayTasks.length;
    $('statTasksCompleted').textContent = completedToday;
    $('statTasksMeta').textContent = completedToday + ' of ' + totalToday;

    var activeGoals = goals.length;
    var avgGoal = goals.length ? Math.round(goals.reduce(function (s, g) { return s + (Number(g.progress) || 0); }, 0) / goals.length) : 0;
    $('statGoals').textContent = activeGoals;
    $('statGoalsMeta').textContent = avgGoal + '%';

    var habitsDoneToday = habits.filter(function (h) { return (h.completions || []).indexOf(today) !== -1; }).length;
    var habitPct = habits.length ? Math.round((habitsDoneToday / habits.length) * 100) : 0;
    $('statHabits').textContent = habitPct + '%';
    $('statHabitsMeta').textContent = habitsDoneToday + '/' + habits.length;

    // Productivity score (simple blend)
    var taskScore = totalToday ? (completedToday / totalToday) : (tasks.length ? (tasks.filter(function(t){return t.completed;}).length / tasks.length) : 0.5);
    var goalScore = avgGoal / 100;
    var habitScore = habits.length ? (habitsDoneToday / habits.length) : 0.5;
    var score = Math.round((taskScore * 0.5 + habitScore * 0.3 + goalScore * 0.2) * 100);
    $('statScore').textContent = score + '%';
    $('statScoreMeta').textContent = score >= 70 ? 'Great momentum' : score >= 40 ? 'Keep going' : 'Small steps count';

    renderTodayTasks(tasks, today);
    renderRing(tasks, today, habitPct, avgGoal);
    renderWeeklyChart(tasks);
    renderUpcoming(tasks, goals, today);
  }

  function renderTodayTasks(tasks, today) {
    var container = $('dashboardTaskList');
    var list = tasks.filter(function (t) { return t.dueDate === today || (!t.completed && t.dueDate && t.dueDate < today); })
      .sort(function (a, b) { return D.priorityWeight(b.priority) - D.priorityWeight(a.priority); })
      .slice(0, 6);

    // If nothing today, show next pending
    if (!list.length) {
      list = tasks.filter(function (t) { return !t.completed; })
        .sort(function (a, b) { return (a.dueDate || '9999') < (b.dueDate || '9999') ? -1 : 1; })
        .slice(0, 5);
    }

    if (!list.length) {
      container.innerHTML = '<div class="empty-state">' +
        '<div class="empty-state__icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l2 2 4-5"/><rect x="3" y="4" width="18" height="17" rx="3"/></svg></div>' +
        '<p class="empty-state__title">No tasks yet</p>' +
        '<p class="empty-state__desc">Add a task to start building your day.</p>' +
        '<button class="btn btn--primary btn--sm" id="emptyAddTask">Add a task</button>' +
      '</div>';
      var btn = $('emptyAddTask');
      if (btn) btn.addEventListener('click', function () { openTaskModal(); });
      return;
    }

    container.innerHTML = list.map(function (t) {
      var overdue = D.isOverdue(t);
      var meta = D.relativeDay(t.dueDate);
      return '<div class="task-item' + (t.completed ? ' is-completed' : '') + '">' +
        '<button class="task-check' + (t.completed ? ' checked' : '') + '" data-toggle-task="' + t.id + '" aria-label="Toggle task completion" aria-pressed="' + (t.completed ? 'true' : 'false') + '">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 13 4 4L19 7"/></svg>' +
        '</button>' +
        '<div class="task-item__body">' +
          '<p class="task-item__title">' + D.escapeHTML(t.title) + '</p>' +
          '<div class="task-item__meta">' +
            '<span class="tag">' + D.escapeHTML(D.categoryLabel(t.category)) + '</span>' +
            '<span class="task-item__date' + (overdue ? ' overdue' : '') + '">' + D.escapeHTML(meta) + '</span>' +
          '</div>' +
        '</div>' +
        '<span class="pill pill--' + D.escapeHTML(t.priority || 'medium') + '">' + D.escapeHTML(D.capitalize(t.priority || 'medium')) + '</span>' +
      '</div>';
    }).join('');

    container.querySelectorAll('[data-toggle-task]').forEach(function (btn) {
      btn.addEventListener('click', function () { toggleTask(btn.getAttribute('data-toggle-task')); });
    });
  }

  function renderRing(tasks, today, habitPct, avgGoal) {
    var todayTasks = tasks.filter(function (t) { return t.dueDate === today; });
    var total = todayTasks.length;
    var done = todayTasks.filter(function (t) { return t.completed; }).length;
    var pct = total ? Math.round((done / total) * 100) : 0;
    var remaining = Math.max(0, total - done);

    var ring = $('dashboardRing');
    var circumference = 2 * Math.PI * 54;
    var offset = circumference - (pct / 100) * circumference;
    // Use conic background via inline style for simplicity + a nice visual
    ring.style.background = 'conic-gradient(var(--accent) 0% ' + pct + '%, #232323 ' + pct + '% 100%)';

    $('ringValue').textContent = pct + '%';
    $('ringCompleted').textContent = done;
    $('ringRemaining').textContent = remaining;
    $('ringHabits').textContent = habitPct + '%';
    $('goalProgressLabel').textContent = avgGoal + '%';
    $('goalProgressBar').style.width = avgGoal + '%';
  }

  function renderWeeklyChart(tasks) {
    var container = $('weeklyChart');
    var today = D.todayISO();
    var days = [];
    for (var i = 6; i >= 0; i--) {
      var iso = D.addDays(today, -i);
      var d = D.parseDate(iso);
      var label = d.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2);
      var planned = tasks.filter(function (t) { return t.dueDate === iso; }).length;
      var completed = tasks.filter(function (t) { return t.completed && (t.dueDate === iso || (t.completedAt && t.completedAt.slice(0,10) === iso)); }).length;
      // fallback: count completed tasks whose dueDate is that day
      if (completed === 0) completed = tasks.filter(function (t) { return t.completed && t.dueDate === iso; }).length;
      days.push({ label: label, planned: planned, completed: completed, isToday: iso === today });
    }
    var max = 1;
    days.forEach(function (d) { max = Math.max(max, d.planned, d.completed, 1); });

    container.innerHTML = days.map(function (d) {
      var pH = Math.max(4, Math.round((d.planned / max) * 100));
      var cH = Math.max(4, Math.round((d.completed / max) * 100));
      return '<div class="chart-col">' +
        '<div class="chart-col__bars">' +
          '<div class="chart-bar chart-bar--planned" style="height:' + pH + '%" title="Planned: ' + d.planned + '"></div>' +
          '<div class="chart-bar chart-bar--done" style="height:' + cH + '%" title="Completed: ' + d.completed + '"></div>' +
        '</div>' +
        '<span class="chart-col__label' + (d.isToday ? ' is-today' : '') + '">' + d.label + '</span>' +
      '</div>';
    }).join('');
  }

  function renderUpcoming(tasks, goals, today) {
    var container = $('upcomingList');
    var items = [];

    tasks.filter(function (t) { return !t.completed && t.dueDate && t.dueDate >= today; }).forEach(function (t) {
      items.push({ type: 'task', title: t.title, date: t.dueDate, meta: D.categoryLabel(t.category), priority: t.priority });
    });
    goals.forEach(function (g) {
      if (g.deadline && g.deadline >= today) {
        items.push({ type: 'goal', title: g.title, date: g.deadline, meta: 'Goal deadline', priority: g.priority || 'medium' });
      }
    });

    items.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    items = items.slice(0, 6);

    if (!items.length) {
      container.innerHTML = '<div class="empty-state empty-state--sm"><p class="empty-state__title">Nothing upcoming</p><p class="empty-state__desc">You\'re all caught up. Add a task or goal deadline to see it here.</p></div>';
      return;
    }

    container.innerHTML = items.map(function (item) {
      var icon = item.type === 'goal'
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l2 2 4-5"/><rect x="3" y="4" width="18" height="17" rx="3"/></svg>';
      return '<div class="upcoming-item">' +
        '<span class="upcoming-item__icon ' + (item.type === 'goal' ? 'is-goal' : '') + '">' + icon + '</span>' +
        '<div class="upcoming-item__body">' +
          '<p class="upcoming-item__title">' + D.escapeHTML(item.title) + '</p>' +
          '<p class="upcoming-item__meta">' + D.escapeHTML(item.meta) + '</p>' +
        '</div>' +
        '<span class="upcoming-item__date">' + D.escapeHTML(D.relativeDay(item.date)) + '</span>' +
      '</div>';
    }).join('');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
