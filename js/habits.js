/* =========================================================
   Planova — habits
   A gentle weekly rhythm, one check-in at a time.
   ========================================================= */
(function () {
  'use strict';

  var user = Planova.currentUser();
  if (!user) return;

  var params = new URLSearchParams(window.location.search);
  var today = Planova.todayISO();
  var settings = Planova.getSettings();
  var weekStartMonday = (settings.planning.weekStart || 'monday') === 'monday';
  var week = Planova.weekDates(today, weekStartMonday);

  var grid = document.getElementById('habitGrid');
  var overview = document.getElementById('habitOverview');
  var newButton = document.getElementById('newHabitBtn');

  var ICON_CHOICES = ['sun', 'zap', 'book', 'brain', 'heart', 'coffee', 'leaf', 'moon', 'target', 'compass', 'droplet', 'wind'];
  var ICON_FALLBACK = ['sun', 'zap', 'book', 'brain', 'heart', 'coffee', 'leaf', 'moon', 'target', 'compass'];

  function safeIcon(name) {
    return ICON_CHOICES.indexOf(name) !== -1 || ICON_FALLBACK.indexOf(name) !== -1 ? name : 'leaf';
  }

  /* ---------- metrics ---------- */
  function weekRate(habit) {
    var elapsed = week.filter(function (date) { return date <= today; });
    var done = elapsed.filter(function (date) { return Planova.habitDone(habit, date); }).length;
    return elapsed.length ? Math.round((done / elapsed.length) * 100) : 0;
  }

  function weekCount(habit) {
    return week.filter(function (date) { return Planova.habitDone(habit, date); }).length;
  }

  function totalCheckIns(habits) {
    return habits.reduce(function (sum, habit) {
      return sum + Object.keys(habit.log || {}).filter(function (date) { return habit.log[date]; }).length;
    }, 0);
  }

  function habitCard(habit) {
    var doneToday = Planova.habitDone(habit, today);
    var streak = Planova.habitStreak(habit);
    var count = weekCount(habit);
    var pct = weekRate(habit);

    var days = week.map(function (date) {
      var done = Planova.habitDone(habit, date);
      var isToday = date === today;
      var future = date > today;
      var dayNumber = Planova.parseDate(date).getDate();
      return '<div class="habit-day">' +
        '<span class="habit-day__label">' + Planova.dayName(date, true).slice(0, 2) + '</span>' +
        '<button class="habit-day__btn ' + (done ? 'is-done' : '') + ' ' + (isToday ? 'is-today' : '') + '" type="button" ' +
          'data-toggle-day data-habit-id="' + habit.id + '" data-date="' + date + '" ' +
          (future ? 'disabled' : '') +
          'aria-pressed="' + done + '" aria-label="' + Planova.escapeAttr((done ? 'Mark not done: ' : 'Mark done: ') + habit.name + ' on ' + Planova.formatDate(date, { weekday: 'long', month: 'long', day: 'numeric' })) + '">' +
          (done ? PlanovaUI.icon('check') : dayNumber) +
        '</button>' +
      '</div>';
    }).join('');

    return '<article class="habit-card ' + (doneToday ? 'is-done' : '') + '" data-id="' + habit.id + '">' +
      '<div class="habit-card__head">' +
        '<span class="habit-card__icon">' + PlanovaUI.icon(safeIcon(habit.icon)) + '</span>' +
        '<div class="habit-card__title">' +
          '<h3>' + Planova.escapeHTML(habit.name) + '</h3>' +
          '<p>' + Planova.escapeHTML(habit.description || 'A small daily practice.') + '</p>' +
        '</div>' +
        '<div class="habit-card__actions">' +
          '<button class="icon-btn" type="button" data-edit-habit="' + habit.id + '" aria-label="Edit habit" title="Edit habit">' + PlanovaUI.icon('edit') + '</button>' +
          '<button class="icon-btn" type="button" data-delete-habit="' + habit.id + '" aria-label="Delete habit" title="Delete habit">' + PlanovaUI.icon('trash') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="habit-card__topline">' +
        '<span class="flame">' + PlanovaUI.icon('flame', 'icon--xs') + streak + ' day' + (streak === 1 ? '' : 's') + '</span>' +
        '<span class="dot-separator"></span>' +
        '<span>' + count + ' of ' + habit.target + ' this week</span>' +
      '</div>' +
      '<div class="habit-week">' + days + '</div>' +
      '<div class="habit-card__foot">' +
        '<span><b>' + pct + '%</b> weekly rhythm</span>' +
        '<div class="habit-card__progress">' + PlanovaUI.progressBar(pct, 'progress--thin') + '</div>' +
      '</div>' +
    '</article>';
  }

  function renderOverview(habits) {
    var doneToday = habits.filter(function (habit) { return Planova.habitDone(habit, today); }).length;
    var best = habits.reduce(function (max, habit) { return Math.max(max, Planova.habitStreak(habit)); }, 0);
    var rhythm = habits.length
      ? Math.round(habits.reduce(function (sum, habit) { return sum + weekRate(habit); }, 0) / habits.length)
      : 0;
    var checkIns = totalCheckIns(habits);

    overview.innerHTML =
      '<div class="habit-overview__item">' +
        '<span class="habit-overview__label">' + PlanovaUI.icon('check-circle', 'icon--xs') + 'Done today</span>' +
        '<div class="habit-overview__value">' + doneToday + '<small>of ' + habits.length + '</small></div>' +
      '</div>' +
      '<div class="habit-overview__item">' +
        '<span class="habit-overview__label">' + PlanovaUI.icon('flame', 'icon--xs') + 'Best streak</span>' +
        '<div class="habit-overview__value">' + best + '<small>days</small></div>' +
      '</div>' +
      '<div class="habit-overview__item">' +
        '<span class="habit-overview__label">' + PlanovaUI.icon('repeat', 'icon--xs') + 'Weekly rhythm</span>' +
        '<div class="habit-overview__value">' + rhythm + '<small>%</small></div>' +
      '</div>' +
      '<div class="habit-overview__item">' +
        '<span class="habit-overview__label">' + PlanovaUI.icon('trophy', 'icon--xs') + 'Total check-ins</span>' +
        '<div class="habit-overview__value">' + checkIns + '<small>all time</small></div>' +
      '</div>';
  }

  function render() {
    var habits = Planova.getHabits();
    renderOverview(habits);

    if (!habits.length) {
      grid.innerHTML = PlanovaUI.emptyState({
        icon: 'repeat',
        title: 'Begin with one small ritual',
        text: 'Choose something so small it feels almost too easy. Consistency will do the rest.',
        action: '<button class="btn btn--primary btn--sm" type="button" data-empty-new>Create a habit</button>'
      });
      return;
    }

    grid.innerHTML = habits.map(habitCard).join('');
  }

  /* ---------- modal ---------- */
  function iconOptions(selected) {
    var names = ICON_CHOICES.filter(function (icon) { return icon !== 'droplet' && icon !== 'wind'; });
    return names.map(function (name) {
      return '<option value="' + name + '"' + (selected === name ? ' selected' : '') + '>' + Planova.titleCase(name.replace('-', ' ')) + '</option>';
    }).join('');
  }

  function openHabitModal(habit) {
    var editing = !!habit;
    var target = editing ? habit.target : 5;

    PlanovaUI.modal({
      title: editing ? 'Edit habit' : 'Create a habit',
      subtitle: editing ? 'Small adjustments are allowed. The rhythm matters more than the rules.' : 'Keep it small enough to do on a difficult day.',
      body:
        '<form id="habitForm" novalidate>' +
          '<div class="field" style="margin-bottom:15px;">' +
            '<label for="habitName">Habit</label>' +
            '<input class="input" id="habitName" type="text" value="' + Planova.escapeAttr(editing ? habit.name : '') + '" placeholder="e.g. Morning planning" />' +
            '<span class="field__error"></span>' +
          '</div>' +
          '<div class="field" style="margin-bottom:15px;">' +
            '<label for="habitDescription">Why it helps <span class="field__hint">optional</span></label>' +
            '<textarea class="textarea" id="habitDescription" rows="2" placeholder="A short reminder of the point.">' + Planova.escapeHTML(editing ? habit.description : '') + '</textarea>' +
          '</div>' +
          '<div class="field-row">' +
            '<div class="field">' +
              '<label for="habitIcon">Icon</label>' +
              '<select class="select" id="habitIcon">' + iconOptions(editing ? safeIcon(habit.icon) : 'sun') + '</select>' +
            '</div>' +
            '<div class="field">' +
              '<label for="habitTarget">Target per week</label>' +
              '<select class="select" id="habitTarget">' +
                [1, 2, 3, 4, 5, 6, 7].map(function (count) {
                  return '<option value="' + count + '"' + (target === count ? ' selected' : '') + '>' + count + ' day' + (count === 1 ? '' : 's') + '</option>';
                }).join('') +
              '</select>' +
            '</div>' +
          '</div>' +
        '</form>',
      footer:
        '<button class="btn btn--ghost" type="button" data-modal-close>Cancel</button>' +
        '<button class="btn btn--primary" type="button" data-save-habit>' + (editing ? 'Save changes' : 'Create habit') + '</button>',
      onMount: function (context) {
        var root = context.root;
        root.querySelector('[data-save-habit]').addEventListener('click', function () {
          var nameInput = root.querySelector('#habitName');
          var name = nameInput.value.trim();
          PlanovaUI.setFieldError(nameInput, '');
          if (name.length < 2) {
            PlanovaUI.setFieldError(nameInput, 'Give this habit a short, clear name.');
            nameInput.focus();
            return;
          }

          var habits = Planova.getHabits();
          var payload = {
            name: name,
            description: root.querySelector('#habitDescription').value.trim(),
            icon: root.querySelector('#habitIcon').value,
            target: Number(root.querySelector('#habitTarget').value)
          };

          if (editing) {
            var index = habits.findIndex(function (item) { return item.id === habit.id; });
            if (index >= 0) habits[index] = Object.assign({}, habits[index], payload);
            Planova.logActivity('habit', 'Updated habit “' + name + '”');
            PlanovaUI.toast('Habit updated.', 'success');
          } else {
            habits.push(Object.assign({
              id: Planova.uid('habit'),
              log: {},
              createdAt: Planova.todayISO()
            }, payload));
            Planova.logActivity('habit', 'Created habit “' + name + '”');
            PlanovaUI.toast('A new ritual begins.', 'success');
          }

          Planova.saveHabits(habits);
          context.close();
          render();
        });
      }
    });
  }

  /* ---------- interactions ---------- */
  function toggleDay(habitId, date) {
    if (date > today) return;
    var habits = Planova.getHabits();
    var habit = habits.find(function (item) { return item.id === habitId; });
    if (!habit) return;
    habit.log = habit.log || {};

    if (habit.log[date]) delete habit.log[date];
    else habit.log[date] = true;

    Planova.saveHabits(habits);
    render();

    if (habit.log[date] && date === today) {
      var done = habits.filter(function (item) { return Planova.habitDone(item, today); }).length;
      Planova.logActivity('habit', 'Checked in on “' + habit.name + '”');
      PlanovaUI.toast(
        done === habits.length ? 'Every habit checked in today. A quietly excellent day.' : 'Checked in. The streak is still alive.',
        'success'
      );
    }
  }

  if (grid) {
    grid.addEventListener('click', function (event) {
      var dayButton = event.target.closest('[data-toggle-day]');
      if (dayButton) {
        toggleDay(dayButton.getAttribute('data-habit-id'), dayButton.getAttribute('data-date'));
        return;
      }

      var edit = event.target.closest('[data-edit-habit]');
      if (edit) {
        var habit = Planova.getHabits().find(function (item) { return item.id === edit.getAttribute('data-edit-habit'); });
        if (habit) openHabitModal(habit);
        return;
      }

      var remove = event.target.closest('[data-delete-habit]');
      if (remove) {
        var target = Planova.getHabits().find(function (item) { return item.id === remove.getAttribute('data-delete-habit'); });
        if (!target) return;
        PlanovaUI.confirm({
          title: 'Delete this habit?',
          message: '“' + target.name + '” and its check-in history will be removed. This cannot be undone.',
          confirmText: 'Delete habit',
          onConfirm: function () {
            Planova.saveHabits(Planova.getHabits().filter(function (item) { return item.id !== target.id; }));
            Planova.logActivity('habit', 'Deleted habit “' + target.name + '”');
            PlanovaUI.toast('Habit removed.', 'info');
            render();
          }
        });
        return;
      }

      if (event.target.closest('[data-empty-new]')) openHabitModal(null);
    });
  }

  if (newButton) newButton.addEventListener('click', function () { openHabitModal(null); });

  render();

  if (params.get('new') === '1') {
    setTimeout(function () { openHabitModal(null); }, 120);
  }
})();
