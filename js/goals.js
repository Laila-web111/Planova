/* =========================================================
   Planova — goals
   Meaningful outcomes, broken into honest milestones.
   ========================================================= */
(function () {
  'use strict';

  var user = Planova.currentUser();
  if (!user) return;

  var params = new URLSearchParams(window.location.search);
  var today = Planova.todayISO();

  var grid = document.getElementById('goalGrid');
  var overview = document.getElementById('goalOverview');
  var filters = document.getElementById('goalFilters');
  var sortSelect = document.getElementById('goalSort');
  var newButton = document.getElementById('newGoalBtn');

  var activeCategory = 'all';
  var sortMode = 'deadline';

  /* ---------- small helpers ---------- */
  function deadlineLabel(goal) {
    var diff = Planova.daysBetween(today, goal.deadline);
    if (diff < 0) return { text: Math.abs(diff) + ' days overdue', soon: true };
    if (diff === 0) return { text: 'Due today', soon: true };
    if (diff === 1) return { text: 'Due tomorrow', soon: true };
    return { text: diff + ' days left', soon: diff <= 7 };
  }

  function goalMarkup(goal) {
    var pct = Planova.goalProgress(goal);
    var deadline = deadlineLabel(goal);
    var milestones = goal.milestones || [];
    var doneCount = milestones.filter(function (item) { return item.done; }).length;
    var shown = milestones.slice(0, 4);
    var extra = milestones.length - shown.length;

    var milestoneMarkup = shown.map(function (milestone, index) {
      return '<label class="milestone ' + (milestone.done ? 'is-done' : '') + '">' +
        '<input type="checkbox" data-milestone-toggle data-goal-id="' + goal.id + '" data-index="' + index + '" ' + (milestone.done ? 'checked' : '') + ' />' +
        '<span class="milestone__check">' + PlanovaUI.icon('check') + '</span>' +
        '<span>' + Planova.escapeHTML(milestone.text) + '</span>' +
      '</label>';
    }).join('');

    if (extra > 0) {
      milestoneMarkup += '<span class="text-muted" style="font-size:.62rem;padding-left:22px;">+ ' + extra + ' more milestone' + (extra === 1 ? '' : 's') + '</span>';
    }

    return '<article class="goal-card" data-id="' + goal.id + '">' +
      '<div class="goal-card__head">' +
        '<span class="goal-card__icon">' + PlanovaUI.icon(Planova.categoryIcon(goal.category)) + '</span>' +
        '<div class="goal-card__menu">' +
          '<button class="icon-btn" type="button" data-edit-goal="' + goal.id + '" aria-label="Edit goal" title="Edit goal">' + PlanovaUI.icon('edit') + '</button>' +
          '<button class="icon-btn" type="button" data-delete-goal="' + goal.id + '" aria-label="Delete goal" title="Delete goal">' + PlanovaUI.icon('trash') + '</button>' +
        '</div>' +
      '</div>' +
      '<h3>' + Planova.escapeHTML(goal.title) + '</h3>' +
      '<p class="goal-card__desc">' + Planova.escapeHTML(goal.description || 'No description yet — the title says enough.') + '</p>' +
      '<div class="goal-card__meta">' +
        PlanovaUI.categoryChip(goal.category, true) +
        PlanovaUI.priorityBadge(goal.priority) +
        (pct >= 100 ? '<span class="badge badge--success"><span class="badge__dot"></span>Complete</span>' : '') +
      '</div>' +
      '<div class="goal-card__progress">' +
        '<div class="goal-card__progress-head">' +
          '<span>Milestones · ' + doneCount + '/' + milestones.length + '</span>' +
          '<b>' + pct + '%</b>' +
        '</div>' +
        PlanovaUI.progressBar(pct) +
        '<div class="goal-card__ms">' + (milestoneMarkup || '<span class="text-muted" style="font-size:.64rem;">No milestones yet. Add a few small steps.</span>') + '</div>' +
      '</div>' +
      '<div class="goal-card__foot">' +
        '<span class="goal-card__deadline ' + (deadline.soon ? 'is-soon' : '') + '">' +
          PlanovaUI.icon(deadline.soon ? 'alert' : 'calendar') +
          Planova.escapeHTML(deadline.text) +
        '</span>' +
        '<button class="panel__link" type="button" data-edit-goal="' + goal.id + '">Open ' + PlanovaUI.icon('arrow-right', 'icon--xs') + '</button>' +
      '</div>' +
    '</article>';
  }

  /* ---------- filters + overview ---------- */
  function renderOverview(goals) {
    var stats = Planova.goalStats(goals);
    var soon = goals.filter(function (goal) {
      var diff = Planova.daysBetween(today, goal.deadline);
      return Planova.goalProgress(goal) < 100 && diff >= 0 && diff <= 14;
    }).length;

    overview.innerHTML =
      '<div class="goal-overview__card">' +
        '<span class="goal-overview__icon goal-overview__icon--accent">' + PlanovaUI.icon('target') + '</span>' +
        '<span><b>' + stats.active + '</b><small>goals in motion</small></span>' +
      '</div>' +
      '<div class="goal-overview__card">' +
        '<span class="goal-overview__icon">' + PlanovaUI.icon('trend-up') + '</span>' +
        '<span><b>' + stats.average + '%</b><small>average progress</small></span>' +
      '</div>' +
      '<div class="goal-overview__card">' +
        '<span class="goal-overview__icon">' + PlanovaUI.icon('trophy') + '</span>' +
        '<span><b>' + stats.completed + '</b><small>completed' + (soon ? ' · ' + soon + ' due soon' : '') + '</small></span>' +
      '</div>';
  }

  function renderFilters(goals) {
    var items = [{ key: 'all', label: 'All goals', icon: 'layers' }];
    Object.keys(Planova.categories).forEach(function (key) {
      items.push({ key: key, label: Planova.categories[key].label, icon: Planova.categories[key].icon });
    });

    filters.innerHTML = items.map(function (item) {
      var count = item.key === 'all'
        ? goals.length
        : goals.filter(function (goal) { return goal.category === item.key; }).length;
      return '<button class="chip chip--button ' + (activeCategory === item.key ? 'is-active' : '') + '" type="button" data-filter-category="' + item.key + '">' +
        PlanovaUI.icon(item.icon, 'icon--xs') +
        Planova.escapeHTML(item.label) +
        '<span class="text-muted" style="font-size:.6rem;">' + count + '</span>' +
      '</button>';
    }).join('');
  }

  /* ---------- sort + render ---------- */
  function sortedGoals(goals) {
    var list = goals.slice();
    if (sortMode === 'deadline') {
      list.sort(function (a, b) { return Planova.parseDate(a.deadline) - Planova.parseDate(b.deadline); });
    } else if (sortMode === 'progress') {
      list.sort(function (a, b) { return Planova.goalProgress(b) - Planova.goalProgress(a); });
    } else if (sortMode === 'priority') {
      list.sort(function (a, b) { return Planova.priorityWeight(b.priority) - Planova.priorityWeight(a.priority); });
    } else {
      list.sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
    }
    return list;
  }

  function render() {
    var goals = Planova.getGoals();
    renderOverview(goals);
    renderFilters(goals);

    var visible = goals.filter(function (goal) {
      return activeCategory === 'all' || goal.category === activeCategory;
    });
    visible = sortedGoals(visible);

    if (!visible.length) {
      grid.innerHTML = PlanovaUI.emptyState({
        icon: 'target',
        title: goals.length ? 'No goals in this area yet' : 'A direction is enough to begin',
        text: goals.length
          ? 'Try another category, or add a goal that belongs here.'
          : 'Set one meaningful outcome and break it into a few honest milestones.',
        action: '<button class="btn btn--primary btn--sm" type="button" data-empty-new>Create your first goal</button>'
      });
      return;
    }

    grid.innerHTML = visible.map(goalMarkup).join('');
  }

  /* ---------- goal modal ---------- */
  function milestoneRow(text, done) {
    return '<div class="milestone-editor__row">' +
      '<input class="input" type="text" data-milestone-input value="' + Planova.escapeAttr(text || '') + '" placeholder="A clear, finishable step" />' +
      '<input type="hidden" data-milestone-done value="' + (done ? '1' : '') + '" />' +
      '<button class="icon-btn" type="button" data-remove-milestone aria-label="Remove milestone">' + PlanovaUI.icon('trash') + '</button>' +
    '</div>';
  }

  function categoryOptions(selected) {
    return Object.keys(Planova.categories).map(function (key) {
      return '<option value="' + key + '"' + (selected === key ? ' selected' : '') + '>' + Planova.escapeHTML(Planova.categories[key].label) + '</option>';
    }).join('');
  }

  function openGoalModal(goal) {
    var editing = !!goal;
    var milestones = editing && goal.milestones && goal.milestones.length
      ? goal.milestones
      : [{ text: '', done: false }, { text: '', done: false }];

    var modal = PlanovaUI.modal({
      title: editing ? 'Edit goal' : 'Create a goal',
      subtitle: editing ? 'Adjust the direction, deadline, or the next small steps.' : 'Name the outcome. The milestones can be imperfect at first.',
      size: 'lg',
      body:
        '<form id="goalForm" novalidate>' +
          '<div class="field" style="margin-bottom:15px;">' +
            '<label for="goalTitle">Goal title</label>' +
            '<input class="input" id="goalTitle" type="text" value="' + Planova.escapeAttr(editing ? goal.title : '') + '" placeholder="e.g. Launch my new portfolio" />' +
            '<span class="field__error"></span>' +
          '</div>' +
          '<div class="field" style="margin-bottom:15px;">' +
            '<label for="goalDescription">Why it matters <span class="field__hint">optional</span></label>' +
            '<textarea class="textarea" id="goalDescription" rows="2" placeholder="A sentence that will still make sense on a tired day.">' + Planova.escapeHTML(editing ? goal.description : '') + '</textarea>' +
          '</div>' +
          '<div class="field-row" style="margin-bottom:15px;">' +
            '<div class="field">' +
              '<label for="goalCategory">Category</label>' +
              '<select class="select" id="goalCategory">' + categoryOptions(editing ? goal.category : 'career') + '</select>' +
            '</div>' +
            '<div class="field">' +
              '<label for="goalPriority">Priority</label>' +
              '<select class="select" id="goalPriority">' +
                '<option value="high"' + (editing && goal.priority === 'high' ? ' selected' : '') + '>High</option>' +
                '<option value="medium"' + (!editing || goal.priority === 'medium' ? ' selected' : '') + '>Medium</option>' +
                '<option value="low"' + (editing && goal.priority === 'low' ? ' selected' : '') + '>Low</option>' +
              '</select>' +
            '</div>' +
          '</div>' +
          '<div class="field" style="margin-bottom:17px;">' +
            '<label for="goalDeadline">Deadline</label>' +
            '<input class="input" id="goalDeadline" type="date" value="' + Planova.escapeAttr(editing ? goal.deadline : Planova.addDays(today, 30)) + '" />' +
            '<span class="field__error"></span>' +
          '</div>' +
          '<div class="field">' +
            '<span class="field__label">Milestones</span>' +
            '<div class="milestone-editor" id="milestoneEditor">' +
              milestones.map(function (item) { return milestoneRow(item.text, item.done); }).join('') +
            '</div>' +
            '<button class="btn btn--ghost btn--sm milestone-editor__add" type="button" data-add-milestone>' +
              PlanovaUI.icon('plus', 'icon--xs') + 'Add a milestone' +
            '</button>' +
          '</div>' +
        '</form>',
      footer:
        '<button class="btn btn--ghost" type="button" data-modal-close>Cancel</button>' +
        '<button class="btn btn--primary" type="button" data-save-goal>' + (editing ? 'Save changes' : 'Create goal') + '</button>',
      onMount: function (context) {
        var root = context.root;
        var editor = root.querySelector('#milestoneEditor');

        function addRow() {
          var wrap = document.createElement('div');
          wrap.innerHTML = milestoneRow('', false);
          editor.appendChild(wrap.firstElementChild);
          var input = editor.lastElementChild.querySelector('input[type="text"]');
          if (input) input.focus();
        }

        root.querySelector('[data-add-milestone]').addEventListener('click', addRow);
        editor.addEventListener('click', function (event) {
          var remove = event.target.closest('[data-remove-milestone]');
          if (remove) remove.closest('.milestone-editor__row').remove();
        });

        root.querySelector('[data-save-goal]').addEventListener('click', function () {
          saveGoal(root, context.close, goal);
        });
      }
    });

    return modal;
  }

  function saveGoal(root, close, existing) {
    var titleInput = root.querySelector('#goalTitle');
    var deadlineInput = root.querySelector('#goalDeadline');
    var title = titleInput.value.trim();
    var deadline = deadlineInput.value;

    PlanovaUI.setFieldError(titleInput, '');
    PlanovaUI.setFieldError(deadlineInput, '');

    if (title.length < 2) {
      PlanovaUI.setFieldError(titleInput, 'Give this goal a clear, short name.');
      titleInput.focus();
      return;
    }

    if (!deadline) {
      PlanovaUI.setFieldError(deadlineInput, 'Choose a deadline. It can always move later.');
      deadlineInput.focus();
      return;
    }

    var milestones = [];
    root.querySelectorAll('.milestone-editor__row').forEach(function (row) {
      var text = row.querySelector('input[type="text"]').value.trim();
      if (!text) return;
      milestones.push({
        id: Planova.uid('ms'),
        text: text,
        done: row.querySelector('[data-milestone-done]').value === '1'
      });
    });

    var goals = Planova.getGoals();
    var payload = {
      title: title,
      description: root.querySelector('#goalDescription').value.trim(),
      category: root.querySelector('#goalCategory').value,
      priority: root.querySelector('#goalPriority').value,
      deadline: deadline,
      milestones: milestones
    };

    if (existing) {
      var index = goals.findIndex(function (goal) { return goal.id === existing.id; });
      if (index >= 0) {
        // Preserve milestone completion where the wording has not changed.
        payload.milestones = milestones.map(function (milestone) {
          var previous = (existing.milestones || []).find(function (item) { return item.text === milestone.text; });
          return previous ? { id: previous.id, text: previous.text, done: previous.done } : milestone;
        });
        goals[index] = Object.assign({}, goals[index], payload);
      }
      Planova.logActivity('goal', 'Updated goal “' + title + '”');
      PlanovaUI.toast('Goal updated.', 'success');
    } else {
      goals.push(Object.assign({
        id: Planova.uid('goal'),
        createdAt: new Date().toISOString()
      }, payload));
      Planova.logActivity('goal', 'Created goal “' + title + '”');
      PlanovaUI.toast('A new direction is set.', 'success');
    }

    Planova.saveGoals(goals);
    close();
    render();
  }

  /* ---------- interactions ---------- */
  if (grid) {
    grid.addEventListener('click', function (event) {
      var editButton = event.target.closest('[data-edit-goal]');
      if (editButton) {
        var goal = Planova.getGoals().find(function (item) { return item.id === editButton.getAttribute('data-edit-goal'); });
        if (goal) openGoalModal(goal);
        return;
      }

      var deleteButton = event.target.closest('[data-delete-goal]');
      if (deleteButton) {
        var target = Planova.getGoals().find(function (item) { return item.id === deleteButton.getAttribute('data-delete-goal'); });
        if (!target) return;
        PlanovaUI.confirm({
          title: 'Delete this goal?',
          message: '“' + target.title + '” and its milestones will be removed. This cannot be undone.',
          confirmText: 'Delete goal',
          onConfirm: function () {
            var goals = Planova.getGoals().filter(function (item) { return item.id !== target.id; });
            Planova.saveGoals(goals);
            Planova.logActivity('goal', 'Deleted goal “' + target.title + '”');
            PlanovaUI.toast('Goal removed.', 'info');
            render();
          }
        });
        return;
      }

      if (event.target.closest('[data-empty-new]')) openGoalModal(null);
    });

    grid.addEventListener('change', function (event) {
      var checkbox = event.target.closest('[data-milestone-toggle]');
      if (!checkbox) return;
      var goalId = checkbox.getAttribute('data-goal-id');
      var index = Number(checkbox.getAttribute('data-index'));
      var goals = Planova.getGoals();
      var goal = goals.find(function (item) { return item.id === goalId; });
      if (!goal || !goal.milestones[index]) return;

      goal.milestones[index].done = checkbox.checked;
      Planova.saveGoals(goals);
      Planova.logActivity('goal', (checkbox.checked ? 'Completed' : 'Reopened') + ' a milestone in “' + goal.title + '”');
      render();

      var pct = Planova.goalProgress(goal);
      if (pct === 100) {
        PlanovaUI.toast('Goal complete. Take a moment to notice that.', 'success');
      } else {
        PlanovaUI.toast(checkbox.checked ? 'Milestone complete.' : 'Milestone reopened.', checkbox.checked ? 'success' : 'info');
      }
    });
  }

  if (filters) {
    filters.addEventListener('click', function (event) {
      var chip = event.target.closest('[data-filter-category]');
      if (!chip) return;
      activeCategory = chip.getAttribute('data-filter-category');
      render();
    });
  }

  if (sortSelect) {
    sortSelect.addEventListener('change', function () {
      sortMode = sortSelect.value;
      render();
    });
  }

  if (newButton) {
    newButton.addEventListener('click', function () { openGoalModal(null); });
  }

  render();

  setTimeout(function () {
    if (params.get('new') === '1') {
      openGoalModal(null);
    } else if (params.get('goal')) {
      var goal = Planova.getGoals().find(function (item) { return item.id === params.get('goal'); });
      if (goal) openGoalModal(goal);
    }
  }, 120);
})();
