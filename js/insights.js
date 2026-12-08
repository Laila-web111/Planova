/* =========================================================
   Planova — insights
   Turns local workspace activity into calm, useful patterns.
   ========================================================= */
(function () {
  'use strict';

  var user = Planova.currentUser();
  if (!user) return;

  var today = Planova.todayISO();
  var state = { range: 7 };

  var STAT_CARD_ICONS = ['check-circle', 'trend-up', 'repeat', 'target'];

  function byId(id) { return document.getElementById(id); }

  function completionDate(task) {
    if (task.completedAt) return String(task.completedAt).slice(0, 10);
    return task.dueDate;
  }

  function daysBack(amount, endISO) {
    var end = endISO || today;
    var days = [];
    for (var i = amount - 1; i >= 0; i -= 1) days.push(Planova.addDays(end, -i));
    return days;
  }

  function previousWindow(range) {
    var days = [];
    for (var i = range; i < range * 2; i += 1) days.push(Planova.addDays(today, -i));
    return days;
  }

  function inDays(date, days) {
    return !!date && days.indexOf(date) !== -1;
  }

  function percent(value, total) {
    return total ? Math.round((value / total) * 100) : 0;
  }

  function safe(value) {
    return Planova.escapeHTML(value == null ? '' : value);
  }

  function statCard(options) {
    return '<article class="stat-card">' +
      '<div class="stat-card__top">' +
        '<span class="stat-card__icon ' + (options.tone ? 'stat-card__icon--' + options.tone : '') + '">' + PlanovaUI.icon(options.icon) + '</span>' +
        (options.delta ? '<span class="stat-card__delta ' + (options.deltaDown ? 'stat-card__delta--down' : '') + '">' + PlanovaUI.icon(options.deltaIcon || 'trend-up') + safe(options.delta) + '</span>' : '') +
      '</div>' +
      '<span class="stat-card__label">' + safe(options.label) + '</span>' +
      '<div class="stat-card__value">' + options.value + (options.unit ? '<small>' + safe(options.unit) + '</small>' : '') + '</div>' +
      '<div class="stat-card__foot"><span>' + safe(options.foot) + '</span></div>' +
    '</article>';
  }

  function statRow(items) {
    return '<div class="insight-stat-row">' + items.map(function (item) {
      return '<div class="insight-stat"><small>' + safe(item.label) + '</small><b>' + item.value + '</b></div>';
    }).join('') + '</div>';
  }

  function rankItem(options) {
    return '<div class="rank-item">' +
      '<div class="rank-item__head">' +
        '<span>' + (options.icon ? PlanovaUI.icon(options.icon, 'icon--xs') : '') + safe(options.label) + '</span>' +
        '<b>' + safe(options.value) + '</b>' +
      '</div>' +
      PlanovaUI.progressBar(options.pct, 'progress--thin' + (options.tone ? ' progress--' + options.tone : '')) +
    '</div>';
  }

  /* ---------- data ---------- */
  function compute() {
    var tasks = Planova.getTasks();
    var goals = Planova.getGoals();
    var habits = Planova.getHabits();
    var range = state.range;
    var days = daysBack(range);
    var previousDays = previousWindow(range);

    var daily = {};
    days.forEach(function (iso) { daily[iso] = 0; });

    var completed = 0;
    var activityDays = {};
    var categoryCounts = {};
    var completedByCategory = 0;

    tasks.forEach(function (task) {
      if (!task.completed) return;
      var when = completionDate(task);
      if (!inDays(when, days)) return;
      completed += 1;
      daily[when] = (daily[when] || 0) + 1;
      activityDays[when] = true;
      categoryCounts[task.category] = (categoryCounts[task.category] || 0) + 1;
      completedByCategory += 1;
    });

    var previous = tasks.filter(function (task) {
      return task.completed && inDays(completionDate(task), previousDays);
    }).length;

    var activeDays = Object.keys(activityDays).length;
    var bestIso = days.reduce(function (best, iso) {
      return daily[iso] > (daily[best] || 0) ? iso : best;
    }, days[0]);
    var bestValue = daily[bestIso] || 0;

    var dueTasks = tasks.filter(function (task) { return inDays(task.dueDate, days); });
    var dueDone = dueTasks.filter(function (task) { return task.completed; }).length;

    var habitSlots = 0;
    var habitCheckIns = 0;
    habits.forEach(function (habit) {
      var created = String(habit.createdAt || '').slice(0, 10);
      days.forEach(function (iso) {
        if (created && iso < created) return;
        habitSlots += 1;
        if (habit.log && habit.log[iso]) habitCheckIns += 1;
      });
    });

    var goalData = Planova.goalStats(goals);
    var series = buildSeries(range, tasks);

    return {
      tasks: tasks,
      goals: goals,
      habits: habits,
      days: days,
      series: series,
      daily: daily,
      completed: completed,
      previous: previous,
      activeDays: activeDays,
      bestIso: bestIso,
      bestValue: bestValue,
      dueCount: dueTasks.length,
      dueDone: dueDone,
      habitSlots: habitSlots,
      habitCheckIns: habitCheckIns,
      habitPct: percent(habitCheckIns, habitSlots),
      goalData: goalData,
      categoryCounts: categoryCounts,
      completedByCategory: completedByCategory
    };
  }

  function buildSeries(range, tasks) {
    if (range <= 30) {
      return daysBack(range).map(function (iso) {
        var value = tasks.filter(function (task) {
          return task.completed && completionDate(task) === iso;
        }).length;
        return {
          key: iso,
          label: range === 7 ? Planova.dayName(iso, true) : Planova.formatDate(iso, { month: 'short', day: 'numeric' }),
          title: Planova.formatDateLong(iso),
          value: value
        };
      });
    }

    var buckets = [];
    for (var week = 12; week >= 0; week -= 1) {
      var end = Planova.addDays(today, -(week * 7));
      var start = Planova.addDays(end, -6);
      var value = tasks.filter(function (task) {
        if (!task.completed) return false;
        var when = completionDate(task);
        return when >= start && when <= end;
      }).length;
      buckets.push({
        key: start + '_' + end,
        label: Planova.formatDate(start, { month: 'short', day: 'numeric' }),
        title: Planova.formatDate(start, { month: 'short', day: 'numeric' }) + ' – ' + Planova.formatDate(end, { month: 'short', day: 'numeric' }),
        value: value
      });
    }
    return buckets;
  }

  /* ---------- summary cards ---------- */
  function renderSummary(data) {
    var deltaText;
    var deltaDown = data.completed < data.previous;
    if (data.previous) {
      var change = Math.round(((data.completed - data.previous) / data.previous) * 100);
      deltaText = (change >= 0 ? '+' : '') + change + '%';
    } else {
      deltaText = data.completed ? 'first signs' : 'no data yet';
    }

    var rate = percent(data.dueDone, data.dueCount);

    byId('insightStats').innerHTML = [
      statCard({
        icon: 'check-circle',
        tone: 'accent',
        label: 'Completed',
        value: data.completed,
        unit: 'tasks',
        delta: deltaText,
        deltaIcon: deltaDown ? 'trend-down' : 'trend-up',
        deltaDown: deltaDown,
        foot: 'Previous ' + state.range + ' days · ' + data.previous
      }),
      statCard({
        icon: 'trend-up',
        label: 'Completion rate',
        value: rate + '<small>%</small>',
        delta: data.dueDone + ' of ' + data.dueCount,
        deltaIcon: 'check-square',
        deltaDown: rate < 50,
        foot: 'Tasks due inside this period'
      }),
      statCard({
        icon: 'repeat',
        tone: 'success',
        label: 'Habit consistency',
        value: data.habitPct + '<small>%</small>',
        delta: data.habitCheckIns + ' check-ins',
        deltaIcon: 'repeat',
        deltaDown: data.habitPct < 50,
        foot: data.habits.length ? 'Across ' + state.range + ' days and ' + Planova.plural(data.habits.length, 'habit') : 'Add a habit to begin'
      }),
      statCard({
        icon: 'target',
        label: 'Goal momentum',
        value: data.goalData.average + '<small>%</small>',
        delta: data.goalData.active + ' active',
        deltaIcon: 'target',
        foot: data.goalData.completed ? data.goalData.completed + ' goal' + (data.goalData.completed === 1 ? '' : 's') + ' complete' : 'Every goal still has room'
      })
    ].join('');
  }

  /* ---------- momentum chart ---------- */
  function niceTop(value) {
    if (value <= 4) return 4;
    var rough = Math.ceil(value / 4);
    var power = Math.pow(10, Math.floor(Math.log(rough) / Math.LN10));
    var factor = rough / power;
    var nice = factor <= 1 ? 1 : factor <= 2 ? 2 : factor <= 5 ? 5 : 10;
    return Math.ceil(value / (nice * power)) * (nice * power);
  }

  function renderMomentum(data) {
    var series = data.series;
    var W = 640;
    var H = 212;
    var pad = { left: 34, right: 14, top: 16, bottom: 34 };
    var plotW = W - pad.left - pad.right;
    var plotH = H - pad.top - pad.bottom;
    var maxValue = Math.max.apply(Math, series.map(function (point) { return point.value; }).concat([1]));
    var top = niceTop(maxValue);
    var baseY = pad.top + plotH;

    var points = series.map(function (point, index) {
      var x = series.length === 1 ? pad.left + plotW / 2 : pad.left + (index / (series.length - 1)) * plotW;
      var y = pad.top + plotH - (point.value / top) * plotH;
      return { x: x, y: y, value: point.value, label: point.label, title: point.title };
    });

    var grid = '';
    for (var step = 0; step <= 4; step += 1) {
      var ratio = step / 4;
      var y = pad.top + plotH - ratio * plotH;
      grid += '<line class="chart-grid-line" x1="' + pad.left + '" y1="' + y.toFixed(1) + '" x2="' + (W - pad.right) + '" y2="' + y.toFixed(1) + '"></line>' +
        '<text class="chart-axis-label" x="' + (pad.left - 8) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end">' + Math.round(top * ratio) + '</text>';
    }

    var line = points.map(function (point, index) {
      return (index ? 'L' : 'M') + point.x.toFixed(1) + ' ' + point.y.toFixed(1);
    }).join(' ');

    var area = '';
    if (points.length) {
      area = line +
        ' L ' + points[points.length - 1].x.toFixed(1) + ' ' + baseY +
        ' L ' + points[0].x.toFixed(1) + ' ' + baseY + ' Z';
    }

    var every = series.length <= 7 ? 1 : series.length <= 13 ? 1 : 5;
    var xLabels = points.map(function (point, index) {
      if (index % every !== 0 && index !== points.length - 1) return '';
      return '<text class="chart-axis-label" x="' + point.x.toFixed(1) + '" y="' + (H - 11) + '" text-anchor="middle">' + safe(point.label) + '</text>';
    }).join('');

    var dots = points.map(function (point) {
      return '<circle class="chart-dot" cx="' + point.x.toFixed(1) + '" cy="' + point.y.toFixed(1) + '" r="2.7">' +
        '<title>' + safe(point.title) + ' — ' + point.value + ' task' + (point.value === 1 ? '' : 's') + '</title>' +
      '</circle>';
    }).join('');

    var chart = byId('momentumChart');
    chart.innerHTML =
      '<svg class="chart-line" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Completed tasks over the selected period">' +
        '<defs>' +
          '<linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0%" stop-color="#E5092D" stop-opacity="0.3"></stop>' +
            '<stop offset="100%" stop-color="#E5092D" stop-opacity="0"></stop>' +
          '</linearGradient>' +
        '</defs>' +
        grid +
        (area ? '<path class="chart-area" d="' + area + '"></path>' : '') +
        (line ? '<path class="chart-line-path" d="' + line + '"></path>' : '') +
        dots +
        xLabels +
      '</svg>';
    chart.setAttribute('aria-label', data.completed + ' tasks completed over the last ' + state.range + ' days');

    var average = data.completed / state.range;
    byId('momentumStats').innerHTML = statRow([
      { label: 'Active days', value: data.activeDays + ' / ' + state.range },
      { label: 'Daily average', value: average.toFixed(1) },
      { label: 'Best day', value: data.bestValue + ' · ' + Planova.formatDate(data.bestIso, { month: 'short', day: 'numeric' }) }
    ]);
  }

  /* ---------- mix donut ---------- */
  function renderMix(data) {
    var tasks = data.tasks;
    var completed = tasks.filter(function (task) { return task.completed; }).length;
    var overdue = tasks.filter(function (task) {
      return !task.completed && task.dueDate && task.dueDate < today;
    }).length;
    var open = tasks.length - completed - overdue;
    if (open < 0) open = 0;

    var c = tasks.length ? (completed / tasks.length) * 100 : 0;
    var o = tasks.length ? (open / tasks.length) * 100 : 0;
    var donePct = Math.round(c);

    var donut = byId('mixDonut');
    donut.style.background = 'conic-gradient(var(--accent) 0 ' + c + '%, var(--info) ' + c + '% ' + (c + o) + '%, var(--warning) ' + (c + o) + '% 100%)';
    byId('mixValue').textContent = donePct + '%';

    byId('mixLegend').innerHTML =
      '<div class="donut-legend__item"><span class="donut-legend__dot"></span>Completed<b>' + completed + '</b></div>' +
      '<div class="donut-legend__item"><span class="donut-legend__dot" style="background:var(--info);"></span>In progress<b>' + open + '</b></div>' +
      '<div class="donut-legend__item"><span class="donut-legend__dot" style="background:var(--warning);"></span>Overdue<b>' + overdue + '</b></div>';

    var todayTasks = tasks.filter(function (task) { return task.dueDate === today; });
    var todayDone = todayTasks.filter(function (task) { return task.completed; }).length;
    var weekTasks = tasks.filter(function (task) { return inDays(task.dueDate, Planova.weekDates(today)); });
    var weekDone = weekTasks.filter(function (task) { return task.completed; }).length;

    byId('mixStats').innerHTML = statRow([
      { label: 'Due today', value: todayDone + ' / ' + todayTasks.length },
      { label: 'This week', value: percent(weekDone, weekTasks.length) + '%' },
      { label: 'All time', value: percent(completed, tasks.length) + '%' }
    ]);
  }

  /* ---------- habit heatmap ---------- */
  function renderHeatmap(data) {
    var days = daysBack(28);
    var habits = data.habits;
    var checkIns = 0;
    var perfectDays = 0;

    var cells = days.map(function (iso) {
      var done = habits.filter(function (habit) { return habit.log && habit.log[iso]; }).length;
      checkIns += done;
      if (habits.length && done === habits.length) perfectDays += 1;
      var ratio = habits.length ? done / habits.length : 0;
      var level = done === 0 ? 0 : ratio <= 0.25 ? 1 : ratio <= 0.5 ? 2 : ratio <= 0.75 ? 3 : 4;
      return '<div class="heatmap__cell" data-level="' + level + '" title="' + safe(Planova.formatDateLong(iso)) + ' · ' + done + ' of ' + habits.length + ' habits"></div>';
    }).join('');

    byId('habitHeatmap').innerHTML = cells;
    byId('heatmapStats').innerHTML = statRow([
      { label: 'Check-ins', value: checkIns },
      { label: 'Perfect days', value: perfectDays },
      { label: 'Per day', value: (checkIns / 28).toFixed(1) }
    ]);
  }

  /* ---------- category focus ---------- */
  function renderCategories(data) {
    var container = byId('categoryRank');
    var counts = data.categoryCounts;
    var total = data.completedByCategory;
    var source = 'completed';

    if (!total) {
      total = 0;
      counts = {};
      data.tasks.forEach(function (task) {
        counts[task.category] = (counts[task.category] || 0) + 1;
        total += 1;
      });
      source = 'workspace';
    }

    if (!total) {
      container.innerHTML = PlanovaUI.emptyState({
        icon: 'chart',
        title: 'No task patterns yet',
        text: 'Add a few tasks and this will start to show where your attention goes.',
        action: '<a class="btn btn--primary btn--sm" href="tasks.html?new=1">Add a task</a>'
      });
      return;
    }

    var rows = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).slice(0, 5);
    container.innerHTML = rows.map(function (category) {
      return rankItem({
        icon: Planova.categoryIcon(category),
        label: Planova.categoryLabel(category),
        value: counts[category] + ' task' + (counts[category] === 1 ? '' : 's'),
        pct: percent(counts[category], total)
      });
    }).join('') +
    '<p class="text-muted" style="font-size:.6rem;margin-top:2px;">' +
      (source === 'completed' ? 'Based on tasks completed in this period.' : 'No completions yet — showing your current workspace mix.') +
    '</p>';
  }

  /* ---------- goals ---------- */
  function renderGoals(data) {
    var container = byId('goalRank');
    if (!data.goals.length) {
      container.innerHTML = PlanovaUI.emptyState({
        icon: 'target',
        title: 'No goals to measure',
        text: 'A goal gives your insights a longer arc to follow.',
        action: '<a class="btn btn--primary btn--sm" href="goals.html?new=1">Set a goal</a>'
      });
      return;
    }

    var goals = data.goals.slice().sort(function (a, b) {
      return Planova.goalProgress(b) - Planova.goalProgress(a);
    });

    container.innerHTML = goals.slice(0, 5).map(function (goal) {
      var pct = Planova.goalProgress(goal);
      var daysLeft = Planova.daysBetween(today, goal.deadline);
      return '<div class="rank-item">' +
        '<div class="rank-item__head">' +
          '<span>' + PlanovaUI.icon(Planova.categoryIcon(goal.category), 'icon--xs') + safe(goal.title) + '</span>' +
          '<b>' + pct + '%' + (goal.deadline ? ' · ' + (daysLeft >= 0 ? daysLeft + 'd' : Math.abs(daysLeft) + 'd late') : '') + '</b>' +
        '</div>' +
        PlanovaUI.progressBar(pct, 'progress--thin') +
      '</div>';
    }).join('');
  }

  /* ---------- habits ---------- */
  function renderHabits(data) {
    var container = byId('habitRank');
    if (!data.habits.length) {
      container.innerHTML = PlanovaUI.emptyState({
        icon: 'repeat',
        title: 'No habits yet',
        text: 'Small repetitions are where consistency begins.',
        action: '<a class="btn btn--primary btn--sm" href="habits.html?new=1">Build a habit</a>'
      });
      return;
    }

    container.innerHTML = data.habits.slice().sort(function (a, b) {
      return Planova.habitStreak(b) - Planova.habitStreak(a);
    }).slice(0, 5).map(function (habit) {
      var streak = Planova.habitStreak(habit);
      var best = Planova.habitLongestStreak(habit);
      var done = data.days.filter(function (iso) { return habit.log && habit.log[iso]; }).length;
      var rate = percent(done, data.days.length);
      return '<div class="rank-item">' +
        '<div class="rank-item__head">' +
          '<span>' + PlanovaUI.icon(habit.icon || 'repeat', 'icon--xs') + safe(habit.name) + '</span>' +
          '<b>' + (streak ? streak + 'd streak' : 'best ' + best + 'd') + '</b>' +
        '</div>' +
        PlanovaUI.progressBar(rate, 'progress--thin' + (rate >= 60 ? ' progress--success' : '')) +
      '</div>';
    }).join('');
  }

  /* ---------- suggestions ---------- */
  function renderSuggestions(data) {
    var overdue = data.tasks.filter(function (task) {
      return !task.completed && task.dueDate && task.dueDate < today;
    }).length;
    var highPending = data.tasks.filter(function (task) {
      return !task.completed && task.priority === 'high';
    }).length;
    var todayTasks = data.tasks.filter(function (task) { return task.dueDate === today; });
    var todayOpen = todayTasks.filter(function (task) { return !task.completed; }).length;
    var lowGoals = data.goals.filter(function (goal) { return Planova.goalProgress(goal) < 25; }).length;
    var soonGoals = data.goals.filter(function (goal) {
      var diff = Planova.daysBetween(today, goal.deadline);
      return diff >= 0 && diff <= 7 && Planova.goalProgress(goal) < 100;
    }).length;
    var plan = Planova.findLatestPlan(today);
    var suggestions = [];

    if (overdue) {
      suggestions.push({
        icon: 'alert',
        title: 'Clear the overdue edge',
        text: 'You have ' + Planova.plural(overdue, 'overdue task') + '. Reschedule or release them — an honest list is easier to trust.'
      });
    }
    if (highPending) {
      suggestions.push({
        icon: 'flag',
        title: 'Protect high-priority work',
        text: Planova.plural(highPending, 'high-priority task') + ' still open. Give the most important one a quiet, protected block.'
      });
    }
    if (todayOpen) {
      suggestions.push({
        icon: 'sun',
        title: 'One small finish today',
        text: todayOpen + ' task' + (todayOpen === 1 ? '' : 's') + ' left today. A single completion can shift the whole tone of the day.'
      });
    }
    if (data.habits.length && data.habitPct < 60) {
      suggestions.push({
        icon: 'repeat',
        title: 'Anchor a habit',
        text: 'Habit consistency is ' + data.habitPct + '% in this period. Try attaching one habit to something you already do every day.'
      });
    }
    if (lowGoals) {
      suggestions.push({
        icon: 'target',
        title: 'Make a goal smaller',
        text: Planova.plural(lowGoals, 'goal') + ' under 25%. Add one concrete milestone that could be finished this week.'
      });
    }
    if (soonGoals) {
      suggestions.push({
        icon: 'calendar',
        title: 'A deadline is close',
        text: Planova.plural(soonGoals, 'goal') + ' due within a week. Block time for the next step before the calendar fills itself.'
      });
    }
    if (!plan) {
      suggestions.push({
        icon: 'sparkles',
        title: 'Shape today on purpose',
        text: 'There is no plan saved for today yet. A ten-minute schedule can turn a loose list into a calmer day.'
      });
    }
    if (!data.tasks.length) {
      suggestions.push({
        icon: 'check-square',
        title: 'Start with one capture',
        text: 'Your task list is empty. Add the smallest next action and let the rest reveal itself from there.'
      });
    }

    if (!suggestions.length) {
      suggestions.push({
        icon: 'trophy',
        title: 'This is working',
        text: 'Your task, habit, and goal signals all look healthy. Keep the weekly review light and protect what already works.'
      });
      suggestions.push({
        icon: 'lightbulb',
        title: 'Leave some white space',
        text: 'Momentum is good, but a little unscheduled time is what makes the week feel sustainable.'
      });
    }

    byId('suggestionList').innerHTML = suggestions.slice(0, 4).map(function (item) {
      return '<div class="suggestion">' +
        '<span class="suggestion__icon">' + PlanovaUI.icon(item.icon) + '</span>' +
        '<div><b>' + safe(item.title) + '</b><p>' + safe(item.text) + '</p></div>' +
      '</div>';
    }).join('');
  }

  /* ---------- export ---------- */
  function exportSummary() {
    var data = compute();
    var payload = {
      exportedAt: new Date().toISOString(),
      account: { name: user.name, email: user.email },
      period: {
        range: state.range,
        from: data.days[0],
        to: data.days[data.days.length - 1]
      },
      summary: {
        tasksCompleted: data.completed,
        previousPeriodCompleted: data.previous,
        activeDays: data.activeDays,
        bestDay: { date: data.bestIso, completed: data.bestValue },
        completionRate: percent(data.dueDone, data.dueCount),
        tasksDue: data.dueCount,
        tasksDueCompleted: data.dueDone,
        habitConsistency: data.habitPct,
        habitCheckIns: data.habitCheckIns,
        goalAverage: data.goalData.average,
        goalsActive: data.goalData.active,
        goalsCompleted: data.goalData.completed
      },
      series: data.series.map(function (point) { return { label: point.title, completed: point.value }; }),
      categories: data.categoryCounts
    };
    Planova.download('planova-insights-' + today + '.json', JSON.stringify(payload, null, 2));
    PlanovaUI.toast('Insights summary exported as JSON.', 'success');
  }

  /* ---------- render all ---------- */
  function render() {
    var data = compute();
    renderSummary(data);
    renderMomentum(data);
    renderMix(data);
    renderHeatmap(data);
    renderCategories(data);
    renderGoals(data);
    renderHabits(data);
    renderSuggestions(data);

    var label = byId('insightRangeLabel');
    if (label) {
      label.innerHTML = PlanovaUI.icon('calendar', 'icon--xs') + 'Last ' + state.range + ' days';
    }
    var updated = byId('insightUpdated');
    if (updated) updated.textContent = 'Updated at ' + Planova.nowTime();
  }

  /* ---------- interactions ---------- */
  var rangeControl = byId('insightRange');
  if (rangeControl) {
    rangeControl.addEventListener('click', function (event) {
      var button = event.target.closest('[data-range]');
      if (!button) return;
      var range = Number(button.getAttribute('data-range'));
      if (!range || range === state.range) return;
      state.range = range;
      rangeControl.querySelectorAll('[data-range]').forEach(function (item) {
        var active = item === button;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-pressed', String(active));
      });
      render();
    });
  }

  var refresh = byId('insightRefresh');
  if (refresh) {
    refresh.addEventListener('click', function () {
      render();
      PlanovaUI.toast('Insights refreshed from your latest activity.', 'info');
    });
  }

  var exportButton = byId('exportInsights');
  if (exportButton) exportButton.addEventListener('click', exportSummary);

  render();
})();
