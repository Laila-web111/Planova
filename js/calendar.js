/* =========================================================
   Planova — calendar
   Tasks, goal deadlines, and events in one calm view.
   ========================================================= */
(function () {
  'use strict';

  var user = Planova.currentUser();
  if (!user) return;

  var params = new URLSearchParams(window.location.search);
  var today = Planova.todayISO();
  var settings = Planova.getSettings();
  var weekStartMonday = (settings.planning.weekStart || 'monday') === 'monday';

  var body = document.getElementById('calendarBody');
  var titleNode = document.getElementById('calendarTitle');
  var dayPanel = document.getElementById('dayPanel');
  var headSub = document.getElementById('calendarHeadSub');
  var viewSwitch = document.getElementById('calendarView');
  var prevButton = document.getElementById('calPrev');
  var nextButton = document.getElementById('calNext');
  var todayButton = document.getElementById('calToday');
  var newButton = document.getElementById('newEventBtn');

  var selectedDate = params.get('date') || today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) selectedDate = today;

  var viewMode = 'month';
  var monthCursor = new Date(Planova.parseDate(selectedDate).getFullYear(), Planova.parseDate(selectedDate).getMonth(), 1);

  var EVENT_TYPES = {
    work: 'Work',
    personal: 'Personal',
    review: 'Review',
    health: 'Health'
  };

  function durationLabel(minutes) {
    var mins = Number(minutes) || 0;
    if (mins < 60) return mins + ' min';
    var hours = Math.floor(mins / 60);
    var rest = mins % 60;
    return hours + 'h' + (rest ? ' ' + rest + 'm' : '');
  }

  /* ---------- data ---------- */
  function loadData() {
    return {
      tasks: Planova.getTasks(),
      goals: Planova.getGoals(),
      events: Planova.getEvents()
    };
  }

  function entriesFor(date, data) {
    var items = [];

    data.events.forEach(function (event) {
      if (event.date === date) {
        items.push({
          kind: 'event',
          id: event.id,
          title: event.title,
          time: event.time || '',
          meta: (EVENT_TYPES[event.type] || 'Event') + (event.duration ? ' · ' + durationLabel(event.duration) : ''),
          event: event
        });
      }
    });

    data.tasks.forEach(function (task) {
      if (task.dueDate === date) {
        items.push({
          kind: 'task',
          id: task.id,
          title: task.title,
          time: task.time || '',
          done: task.completed,
          meta: task.completed ? 'Task · complete' : 'Task · ' + Planova.categoryLabel(task.category)
        });
      }
    });

    data.goals.forEach(function (goal) {
      if (goal.deadline === date) {
        items.push({
          kind: 'goal',
          id: goal.id,
          title: goal.title,
          time: '',
          meta: 'Goal deadline · ' + Planova.goalProgress(goal) + '%'
        });
      }
    });

    items.sort(function (a, b) {
      if (!a.time && b.time) return 1;
      if (a.time && !b.time) return -1;
      return String(a.time).localeCompare(String(b.time));
    });
    return items;
  }

  function entryClass(entry) {
    if (entry.kind === 'task') return 'cal-event--task' + (entry.done ? ' cal-event--done' : '');
    if (entry.kind === 'goal') return 'cal-event--goal';
    return 'cal-event--event';
  }

  /* ---------- month ---------- */
  function startOfMonth(date) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }

  function monthDays(cursor) {
    var first = startOfMonth(cursor);
    var start = Planova.parseDate(Planova.startOfWeek(Planova.toISODate(first), weekStartMonday));
    var days = [];
    for (var i = 0; i < 42; i += 1) {
      var date = new Date(start);
      date.setDate(start.getDate() + i);
      days.push(Planova.toISODate(date));
    }
    return days;
  }

  function renderMonth(data) {
    var days = monthDays(monthCursor);
    var month = monthCursor.getMonth();
    var weekdays = (weekStartMonday ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);

    var html = '<div class="calendar-weekdays">' + weekdays.map(function (day) {
      return '<span>' + day + '</span>';
    }).join('') + '</div><div class="calendar-grid">';

    days.forEach(function (date) {
      var dateObj = Planova.parseDate(date);
      var items = entriesFor(date, data);
      var visible = items.slice(0, 2);
      var extra = items.length - visible.length;
      var classes = ['cal-day'];
      if (dateObj.getMonth() !== month) classes.push('is-other');
      if (date === today) classes.push('is-today');
      if (date === selectedDate) classes.push('is-selected');

      html += '<div class="' + classes.join(' ') + '" data-date="' + date + '" role="button" tabindex="0" aria-label="' + Planova.escapeAttr(Planova.formatDate(date, { weekday: 'long', month: 'long', day: 'numeric' }) + ', ' + Planova.plural(items.length, 'item')) + '">' +
        '<div class="cal-day__top">' +
          '<span class="cal-day__num">' + dateObj.getDate() + '</span>' +
          '<button class="cal-day__add" type="button" data-add-date="' + date + '" aria-label="Add event on ' + Planova.escapeAttr(Planova.formatDate(date)) + '">' + PlanovaUI.icon('plus') + '</button>' +
        '</div>' +
        '<div class="cal-day__events">' +
          visible.map(function (entry) {
            return '<span class="cal-event ' + entryClass(entry) + '">' +
              (entry.time ? Planova.escapeHTML(entry.time) + ' ' : '') + Planova.escapeHTML(entry.title) +
            '</span>';
          }).join('') +
          (extra > 0 ? '<span class="cal-day__more">+' + extra + ' more</span>' : '') +
        '</div>' +
      '</div>';
    });

    html += '</div>';
    body.innerHTML = html;
  }

  /* ---------- week ---------- */
  function renderWeek(data) {
    var days = Planova.weekDates(selectedDate, weekStartMonday);
    var html = '<div class="calendar-week">';

    days.forEach(function (date) {
      var items = entriesFor(date, data);
      var isToday = date === today;
      var isSelected = date === selectedDate;

      html += '<div class="cal-week-col ' + (isSelected ? 'is-selected' : '') + '" data-date="' + date + '">' +
        '<button class="cal-week-col__head ' + (isToday ? 'is-today' : '') + '" type="button" data-select-date="' + date + '" aria-label="Select ' + Planova.escapeAttr(Planova.formatDate(date, { weekday: 'long', month: 'long', day: 'numeric' })) + '">' +
          '<span><b>' + Planova.dayName(date, true) + '</b><span>' + Planova.parseDate(date).getDate() + '</span></span>' +
        '</button>' +
        '<div class="cal-week-col__body">' +
          (items.length ? items.slice(0, 5).map(function (entry) {
            return '<button class="cal-week-event cal-week-event--' + entry.kind + (entry.done ? ' cal-event--done' : '') + '" type="button" data-event-date="' + date + '" data-entry-kind="' + entry.kind + '" data-entry-id="' + entry.id + '">' +
              '<time>' + Planova.escapeHTML(entry.time || 'All day') + '</time>' +
              '<b>' + Planova.escapeHTML(entry.title) + '</b>' +
            '</button>';
          }).join('') : '<p class="cal-week-empty">Open</p>') +
          (items.length > 5 ? '<p class="cal-week-empty">+' + (items.length - 5) + ' more</p>' : '') +
        '</div>' +
      '</div>';
    });

    html += '</div>';
    body.innerHTML = html;
  }

  /* ---------- day panel ---------- */
  function renderDayPanel(data) {
    var items = entriesFor(selectedDate, data);
    var dateObj = Planova.parseDate(selectedDate);
    var isToday = selectedDate === today;

    var list = items.map(function (entry) {
      if (entry.kind === 'event') {
        return '<button class="day-event day-event--event" type="button" data-edit-event="' + entry.id + '">' +
          '<span class="day-event__time">' + Planova.escapeHTML(entry.time || 'All day') + '</span>' +
          '<span class="day-event__main"><b>' + Planova.escapeHTML(entry.title) + '</b><small>' + Planova.escapeHTML(entry.meta) + '</small></span>' +
          '<span class="day-event__dot"></span>' +
        '</button>';
      }

      if (entry.kind === 'task') {
        return '<a class="day-event day-event--task ' + (entry.done ? 'day-event--done' : '') + '" href="tasks.html?task=' + encodeURIComponent(entry.id) + '">' +
          '<span class="day-event__time">' + Planova.escapeHTML(entry.time || 'Any time') + '</span>' +
          '<span class="day-event__main"><b>' + Planova.escapeHTML(entry.title) + '</b><small>' + Planova.escapeHTML(entry.meta) + '</small></span>' +
          '<span class="day-event__dot"></span>' +
        '</a>';
      }

      return '<a class="day-event day-event--goal" href="goals.html?goal=' + encodeURIComponent(entry.id) + '">' +
        '<span class="day-event__time">Deadline</span>' +
        '<span class="day-event__main"><b>' + Planova.escapeHTML(entry.title) + '</b><small>' + Planova.escapeHTML(entry.meta) + '</small></span>' +
        '<span class="day-event__dot"></span>' +
      '</a>';
    }).join('');

    dayPanel.innerHTML =
      '<div class="day-panel__head">' +
        '<div class="day-panel__weekday">' + Planova.dayName(selectedDate, false) + (isToday ? ' · Today' : '') + '</div>' +
        '<h2 class="day-panel__date">' + Planova.formatDate(selectedDate, { month: 'long', day: 'numeric' }) + '</h2>' +
        '<p class="day-panel__sub">' + (items.length ? Planova.plural(items.length, 'item') + ' in view' : 'A quiet, open day') + '</p>' +
      '</div>' +
      '<div class="day-panel__body">' +
        (items.length ? list : PlanovaUI.emptyState({
          icon: 'sun',
          title: 'Nothing planned',
          text: 'Leave it open, or make a little room for something that matters.',
          action: ''
        })) +
      '</div>' +
      '<div class="day-panel__foot">' +
        '<button class="btn btn--soft btn--sm" type="button" data-add-selected>' + PlanovaUI.icon('plus', 'icon--xs') + 'Add an event</button>' +
      '</div>';
  }

  /* ---------- render ---------- */
  function updateHeadSub(data) {
    if (viewMode === 'month') {
      var start = Planova.toISODate(startOfMonth(monthCursor));
      var endDate = new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 0);
      var end = Planova.toISODate(endDate);
      var count = data.events.filter(function (event) { return event.date >= start && event.date <= end; }).length;
      headSub.textContent = count
        ? Planova.plural(count, 'event') + ' this month, alongside your tasks and goals.'
        : 'A spacious month. Add an event or let the tasks speak for themselves.';
    } else {
      var days = Planova.weekDates(selectedDate, weekStartMonday);
      var weekItems = 0;
      days.forEach(function (date) { weekItems += entriesFor(date, data).length; });
      headSub.textContent = Planova.plural(weekItems, 'item') + ' across this week.';
    }
  }

  function render() {
    var data = loadData();

    if (viewMode === 'month') {
      titleNode.textContent = Planova.formatMonthYear(monthCursor);
      renderMonth(data);
    } else {
      var days = Planova.weekDates(selectedDate, weekStartMonday);
      titleNode.textContent = Planova.formatDate(days[0], { month: 'short', day: 'numeric' }) + ' – ' + Planova.formatDate(days[6], { month: 'short', day: 'numeric', year: 'numeric' });
      renderWeek(data);
    }

    renderDayPanel(data);
    updateHeadSub(data);
  }

  /* ---------- event modal ---------- */
  function openEventModal(event, date) {
    var editing = !!event;
    var eventDate = editing ? event.date : (date || selectedDate);

    PlanovaUI.modal({
      title: editing ? 'Edit event' : 'New event',
      subtitle: editing ? 'Move it, resize it, or let it go.' : 'Make a little room for something that matters.',
      body:
        '<form id="eventForm" novalidate>' +
          '<div class="field" style="margin-bottom:15px;">' +
            '<label for="eventTitle">Event</label>' +
            '<input class="input" id="eventTitle" type="text" value="' + Planova.escapeAttr(editing ? event.title : '') + '" placeholder="e.g. Coffee with Maya" />' +
            '<span class="field__error"></span>' +
          '</div>' +
          '<div class="field-row" style="margin-bottom:15px;">' +
            '<div class="field">' +
              '<label for="eventDate">Date</label>' +
              '<input class="input" id="eventDate" type="date" value="' + Planova.escapeAttr(eventDate) + '" />' +
            '</div>' +
            '<div class="field">' +
              '<label for="eventTime">Time</label>' +
              '<input class="input" id="eventTime" type="time" value="' + Planova.escapeAttr(editing ? (event.time || '') : '10:00') + '" />' +
            '</div>' +
          '</div>' +
          '<div class="field-row" style="margin-bottom:15px;">' +
            '<div class="field">' +
              '<label for="eventDuration">Duration</label>' +
              '<select class="select" id="eventDuration">' +
                [30, 45, 60, 90, 120].map(function (mins) {
                  var current = editing ? Number(event.duration) : 60;
                  return '<option value="' + mins + '"' + (current === mins ? ' selected' : '') + '>' + durationLabel(mins) + '</option>';
                }).join('') +
              '</select>' +
            '</div>' +
            '<div class="field">' +
              '<label for="eventType">Type</label>' +
              '<select class="select" id="eventType">' +
                Object.keys(EVENT_TYPES).map(function (key) {
                  return '<option value="' + key + '"' + ((editing ? event.type : 'personal') === key ? ' selected' : '') + '>' + EVENT_TYPES[key] + '</option>';
                }).join('') +
              '</select>' +
            '</div>' +
          '</div>' +
          '<div class="field">' +
            '<label for="eventNotes">Notes <span class="field__hint">optional</span></label>' +
            '<textarea class="textarea" id="eventNotes" rows="2" placeholder="Anything you want to remember.">' + Planova.escapeHTML(editing ? event.notes : '') + '</textarea>' +
          '</div>' +
        '</form>',
      footer:
        (editing ? '<button class="btn btn--danger" type="button" data-delete-event>' + PlanovaUI.icon('trash', 'icon--xs') + 'Delete</button>' : '') +
        '<button class="btn btn--ghost" type="button" data-modal-close>Cancel</button>' +
        '<button class="btn btn--primary" type="button" data-save-event>' + (editing ? 'Save changes' : 'Add event') + '</button>',
      onMount: function (context) {
        var root = context.root;

        root.querySelector('[data-save-event]').addEventListener('click', function () {
          var titleInput = root.querySelector('#eventTitle');
          var title = titleInput.value.trim();
          PlanovaUI.setFieldError(titleInput, '');
          if (title.length < 2) {
            PlanovaUI.setFieldError(titleInput, 'Give this event a short, clear name.');
            titleInput.focus();
            return;
          }

          var dateValue = root.querySelector('#eventDate').value;
          if (!dateValue) {
            PlanovaUI.setFieldError(root.querySelector('#eventDate'), 'Choose a date.');
            return;
          }

          var events = Planova.getEvents();
          var payload = {
            title: title,
            date: dateValue,
            time: root.querySelector('#eventTime').value,
            duration: Number(root.querySelector('#eventDuration').value),
            type: root.querySelector('#eventType').value,
            notes: root.querySelector('#eventNotes').value.trim()
          };

          if (editing) {
            var index = events.findIndex(function (item) { return item.id === event.id; });
            if (index >= 0) events[index] = Object.assign({}, events[index], payload);
            Planova.logActivity('event', 'Updated event “' + title + '”');
            PlanovaUI.toast('Event updated.', 'success');
          } else {
            events.push(Object.assign({ id: Planova.uid('event') }, payload));
            Planova.logActivity('event', 'Created event “' + title + '”');
            PlanovaUI.toast('Time made for it.', 'success');
          }

          Planova.saveEvents(events);
          selectedDate = dateValue;
          if (viewMode === 'month') monthCursor = startOfMonth(Planova.parseDate(dateValue));
          context.close();
          render();
        });

        var deleteButton = root.querySelector('[data-delete-event]');
        if (deleteButton) {
          deleteButton.addEventListener('click', function () {
            PlanovaUI.confirm({
              title: 'Delete this event?',
              message: '“' + event.title + '” will be removed from your calendar.',
              confirmText: 'Delete event',
              onConfirm: function () {
                Planova.saveEvents(Planova.getEvents().filter(function (item) { return item.id !== event.id; }));
                Planova.logActivity('event', 'Deleted event “' + event.title + '”');
                PlanovaUI.toast('Event removed.', 'info');
                context.close();
                render();
              }
            });
          });
        }
      }
    });
  }

  /* ---------- interactions ---------- */
  if (body) {
    body.addEventListener('click', function (event) {
      var addButton = event.target.closest('[data-add-date]');
      if (addButton) {
        event.stopPropagation();
        var addDate = addButton.getAttribute('data-add-date');
        selectedDate = addDate;
        if (viewMode === 'month') monthCursor = startOfMonth(Planova.parseDate(addDate));
        render();
        openEventModal(null, addDate);
        return;
      }

      var selectWeekDate = event.target.closest('[data-select-date]');
      if (selectWeekDate) {
        selectedDate = selectWeekDate.getAttribute('data-select-date');
        render();
        return;
      }

      var weekEntry = event.target.closest('[data-entry-id]');
      if (weekEntry) {
        selectedDate = weekEntry.getAttribute('data-event-date');
        var kind = weekEntry.getAttribute('data-entry-kind');
        var id = weekEntry.getAttribute('data-entry-id');
        render();
        if (kind === 'event') {
          var target = Planova.getEvents().find(function (item) { return item.id === id; });
          if (target) openEventModal(target);
        }
        return;
      }

      var dayCell = event.target.closest('[data-date]');
      if (dayCell) {
        selectedDate = dayCell.getAttribute('data-date');
        if (viewMode === 'month') monthCursor = startOfMonth(Planova.parseDate(selectedDate));
        render();
      }
    });

    body.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      var dayCell = event.target.closest('.cal-day[data-date]');
      if (!dayCell) return;
      event.preventDefault();
      selectedDate = dayCell.getAttribute('data-date');
      if (viewMode === 'month') monthCursor = startOfMonth(Planova.parseDate(selectedDate));
      render();
    });
  }

  if (dayPanel) {
    dayPanel.addEventListener('click', function (event) {
      var editButton = event.target.closest('[data-edit-event]');
      if (editButton) {
        var target = Planova.getEvents().find(function (item) { return item.id === editButton.getAttribute('data-edit-event'); });
        if (target) openEventModal(target);
        return;
      }

      if (event.target.closest('[data-add-selected]')) {
        openEventModal(null, selectedDate);
      }
    });
  }

  if (viewSwitch) {
    viewSwitch.addEventListener('click', function (event) {
      var button = event.target.closest('[data-cal-view]');
      if (!button) return;
      viewMode = button.getAttribute('data-cal-view');
      viewSwitch.querySelectorAll('[data-cal-view]').forEach(function (item) {
        item.classList.toggle('is-active', item === button);
      });
      render();
    });
  }

  if (prevButton) {
    prevButton.addEventListener('click', function () {
      if (viewMode === 'month') {
        monthCursor = new Date(monthCursor.getFullYear(), monthCursor.getMonth() - 1, 1);
        selectedDate = Planova.toISODate(monthCursor);
      } else {
        selectedDate = Planova.addDays(selectedDate, -7);
        monthCursor = startOfMonth(Planova.parseDate(selectedDate));
      }
      render();
    });
  }

  if (nextButton) {
    nextButton.addEventListener('click', function () {
      if (viewMode === 'month') {
        monthCursor = new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 1);
        selectedDate = Planova.toISODate(monthCursor);
      } else {
        selectedDate = Planova.addDays(selectedDate, 7);
        monthCursor = startOfMonth(Planova.parseDate(selectedDate));
      }
      render();
    });
  }

  if (todayButton) {
    todayButton.addEventListener('click', function () {
      selectedDate = today;
      monthCursor = startOfMonth(Planova.parseDate(today));
      render();
    });
  }

  if (newButton) {
    newButton.addEventListener('click', function () { openEventModal(null, selectedDate); });
  }

  render();

  if (params.get('new') === '1') {
    setTimeout(function () { openEventModal(null, selectedDate); }, 120);
  }
})();
