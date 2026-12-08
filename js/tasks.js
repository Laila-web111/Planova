/* ==========================================================
   PLANOVA - Tasks page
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
    bind();
    render();
    handleQueryAction();
  }

  function bind() {
    $('addTaskBtn').addEventListener('click', function () { openTaskModal(); });
    $('saveTaskBtn').addEventListener('click', saveTask);
    $('taskForm').addEventListener('submit', function (e) { e.preventDefault(); saveTask(); });

    ['taskSearch', 'taskStatusFilter', 'taskPriorityFilter', 'taskSort'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });
  }

  function handleQueryAction() {
    var action = UI.getQueryParam('action');
    if (action === 'new') openTaskModal();
  }

  function openTaskModal(task) {
    $('taskModalTitle').textContent = task ? 'Edit task' : 'Add new task';
    $('taskId').value = task ? task.id : '';
    $('taskTitle').value = task ? task.title : '';
    $('taskCategory').value = task ? (task.category || 'work') : 'work';
    $('taskPriority').value = task ? (task.priority || 'medium') : 'medium';
    $('taskDueDate').value = task ? (task.dueDate || '') : D.todayISO();
    $('taskDescription').value = task ? (task.description || '') : '';
    clearError();
    UI.openModal('taskModal');
  }

  function clearError() {
    var el = $('taskTitleError');
    el.textContent = '';
    el.classList.remove('show');
  }
  function showError(msg) {
    var el = $('taskTitleError');
    el.textContent = msg;
    el.classList.add('show');
  }

  function saveTask() {
    var title = $('taskTitle').value.trim();
    if (!title) { showError('Please enter a task title.'); return; }

    var tasks = D.getTasks();
    var id = $('taskId').value;
    if (id) {
      var t = tasks.find(function (x) { return x.id === id; });
      if (t) {
        t.title = title;
        t.category = $('taskCategory').value;
        t.priority = $('taskPriority').value;
        t.dueDate = $('taskDueDate').value || '';
        t.description = $('taskDescription').value.trim();
        t.updatedAt = new Date().toISOString();
      }
      UI.showToast('Task updated', 'Your changes were saved.', 'success');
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
      UI.showToast('Task added', 'New task created successfully.', 'success');
    }
    D.saveTasks(tasks);
    UI.closeModal('taskModal');
    render();
  }

  function toggleTask(id) {
    var tasks = D.getTasks();
    var t = tasks.find(function (x) { return x.id === id; });
    if (!t) return;
    t.completed = !t.completed;
    t.completedAt = t.completed ? new Date().toISOString() : null;
    D.saveTasks(tasks);
    render();
  }

  function deleteTask(id) {
    var tasks = D.getTasks();
    var t = tasks.find(function (x) { return x.id === id; });
    if (!t) return;
    UI.confirmAction({
      title: 'Delete task',
      message: 'Delete "' + t.title + '"? This cannot be undone.',
      okText: 'Delete',
      okClass: 'btn--primary',
      onConfirm: function () {
        var next = D.getTasks().filter(function (x) { return x.id !== id; });
        D.saveTasks(next);
        UI.showToast('Task deleted', 'The task was removed.', 'success');
        render();
      }
    });
  }

  function getFiltered() {
    var tasks = D.getTasks();
    var q = ($('taskSearch').value || '').trim().toLowerCase();
    var status = $('taskStatusFilter').value;
    var priority = $('taskPriorityFilter').value;
    var sort = $('taskSort').value;
    var today = D.todayISO();

    return tasks.filter(function (t) {
      var matchQ = !q || t.title.toLowerCase().indexOf(q) !== -1 || (t.description || '').toLowerCase().indexOf(q) !== -1 || D.categoryLabel(t.category).toLowerCase().indexOf(q) !== -1;
      var matchStatus = status === 'all'
        || (status === 'completed' && t.completed)
        || (status === 'pending' && !t.completed)
        || (status === 'overdue' && D.isOverdue(t));
      var matchPriority = priority === 'all' || t.priority === priority;
      return matchQ && matchStatus && matchPriority;
    }).sort(function (a, b) {
      if (sort === 'priority') return D.priorityWeight(b.priority) - D.priorityWeight(a.priority) || (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
      if (sort === 'due') return (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
      // newest
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }

  function render() {
    var tasks = D.getTasks();
    var today = D.todayISO();
    var total = tasks.length;
    var completed = tasks.filter(function (t) { return t.completed; }).length;
    var pending = tasks.filter(function (t) { return !t.completed; }).length;
    var overdue = tasks.filter(function (t) { return D.isOverdue(t); }).length;

    $('tasksTotal').textContent = total;
    $('tasksCompleted').textContent = completed;
    $('tasksPending').textContent = pending;
    $('tasksOverdue').textContent = overdue;
    $('tasksCompletedMeta').textContent = (total ? Math.round((completed / total) * 100) : 0) + '%';

    var list = getFiltered();
    var container = $('taskList');

    if (!list.length) {
      var hasAny = tasks.length > 0;
      container.innerHTML = '<div class="empty-state">' +
        '<div class="empty-state__icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l2 2 4-5"/><rect x="3" y="4" width="18" height="17" rx="3"/></svg></div>' +
        '<p class="empty-state__title">' + (hasAny ? 'No matching tasks' : 'No tasks yet') + '</p>' +
        '<p class="empty-state__desc">' + (hasAny ? 'Try adjusting your search or filters.' : 'Create your first task and start making progress.') + '</p>' +
        (!hasAny ? '<button class="btn btn--primary btn--sm" id="emptyAddTask">Add a task</button>' : '') +
      '</div>';
      var emptyBtn = $('emptyAddTask');
      if (emptyBtn) emptyBtn.addEventListener('click', function () { openTaskModal(); });
      return;
    }

    container.innerHTML = list.map(function (t) {
      var overdue = D.isOverdue(t);
      return '<div class="task-row' + (t.completed ? ' is-completed' : '') + '">' +
        '<button class="task-check' + (t.completed ? ' checked' : '') + '" data-toggle="' + t.id + '" aria-label="Toggle completion" aria-pressed="' + (t.completed ? 'true' : 'false') + '">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 13 4 4L19 7"/></svg>' +
        '</button>' +
        '<div class="task-row__body">' +
          '<p class="task-row__title">' + D.escapeHTML(t.title) + '</p>' +
          '<div class="task-row__meta">' +
            '<span class="tag">' + D.escapeHTML(D.categoryLabel(t.category)) + '</span>' +
            '<span class="task-row__date' + (overdue ? ' overdue' : '') + '">' + (t.dueDate ? D.escapeHTML(D.relativeDay(t.dueDate)) : 'No due date') + (overdue ? ' · Overdue' : '') + '</span>' +
          '</div>' +
          (t.description ? '<p class="task-row__desc">' + D.escapeHTML(t.description) + '</p>' : '') +
        '</div>' +
        '<div class="task-row__right">' +
          '<span class="pill pill--' + D.escapeHTML(t.priority || 'medium') + '">' + D.escapeHTML(D.capitalize(t.priority || 'medium')) + '</span>' +
          '<div class="task-row__actions">' +
            '<button class="icon-btn" data-edit="' + t.id + '" aria-label="Edit task"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>' +
            '<button class="icon-btn icon-btn--danger" data-delete="' + t.id + '" aria-label="Delete task"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    container.querySelectorAll('[data-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function () { toggleTask(btn.getAttribute('data-toggle')); });
    });
    container.querySelectorAll('[data-edit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var t = D.getTasks().find(function (x) { return x.id === btn.getAttribute('data-edit'); });
        if (t) openTaskModal(t);
      });
    });
    container.querySelectorAll('[data-delete]').forEach(function (btn) {
      btn.addEventListener('click', function () { deleteTask(btn.getAttribute('data-delete')); });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
