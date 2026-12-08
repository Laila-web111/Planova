/* =========================================================
   Planova — AI Planner (simulated)
   Turns priorities, time, and energy into a realistic day.
   ========================================================= */
(function () {
  'use strict';

  var user = Planova.currentUser();
  if (!user) return;

  var settings = Planova.getSettings();
  var planning = settings.planning;
  var params = new URLSearchParams(window.location.search);

  var form = document.getElementById('plannerForm');
  var stage = document.getElementById('plannerStage');
  var dateInput = document.getElementById('planDate');
  var startInput = document.getElementById('planStart');
  var endInput = document.getElementById('planEnd');
  var focusInput = document.getElementById('planFocus');
  var focusValue = document.getElementById('planFocusValue');
  var prioritiesInput = document.getElementById('planPriorities');
  var breaksInput = document.getElementById('planBreaks');
  var habitsInput = document.getElementById('planHabits');
  var generateBtn = document.getElementById('planGenerateBtn');
  var actions = document.getElementById('plannerActions');
  var outputSub = document.getElementById('planOutputSub');
  var discardBtn = document.getElementById('planDiscardBtn');
  var regenerateBtn = document.getElementById('planRegenerateBtn');

  var savedPlan = null;
  var generationTimer = null;

  var BREAK_COPY = {
    peak: 'A short reset so the next block stays sharp.',
    balanced: 'Step away, breathe, and come back clear.',
    light: 'A gentle pause — no productivity required.',
    recovery: 'Rest is part of the plan today.'
  };

  var ENERGY_SETTINGS = {
    peak: { focusFactor: 1.1, breakLength: 10, label: 'Peak focus' },
    balanced: { focusFactor: 1, breakLength: 12, label: 'Balanced' },
    light: { focusFactor: 0.8, breakLength: 15, label: 'Light' },
    recovery: { focusFactor: 0.65, breakLength: 20, label: 'Recovery' }
  };

  /* ---------- time helpers ---------- */
  function toMinutes(value) {
    var parts = String(value || '09:00').split(':');
    return Number(parts[0]) * 60 + Number(parts[1] || 0);
  }

  function toClock(minutes) {
    var total = ((Math.round(minutes) % 1440) + 1440) % 1440;
    return String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
  }

  function prettyTime(value) {
    var mins = typeof value === 'number' ? value : toMinutes(value);
    var total = ((Math.round(mins) % 1440) + 1440) % 1440;
    var hours = Math.floor(total / 60);
    var minutes = total % 60;
    var suffix = hours >= 12 ? 'PM' : 'AM';
    var hour12 = hours % 12 || 12;
    return hour12 + ':' + String(minutes).padStart(2, '0') + ' ' + suffix;
  }

  function durationLabel(minutes) {
    var mins = Math.max(0, Math.round(minutes));
    if (mins < 60) return mins + ' min';
    var hours = Math.floor(mins / 60);
    var rest = mins % 60;
    return hours + 'h' + (rest ? ' ' + rest + 'm' : '');
  }

  /* ---------- form setup ---------- */
  dateInput.value = params.get('date') || Planova.todayISO();
  startInput.value = planning.startTime || '08:00';
  endInput.value = planning.endTime || '18:00';
  focusInput.value = planning.focusLength || 45;
  focusValue.textContent = focusInput.value + ' min';
  breaksInput.checked = true;
  habitsInput.checked = true;

  var energyRadio = form.querySelector('input[name="energy"][value="' + (planning.energy || 'balanced') + '"]');
  if (energyRadio) energyRadio.checked = true;

  focusInput.addEventListener('input', function () {
    focusValue.textContent = focusInput.value + ' min';
  });

  document.querySelectorAll('[data-example]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var text = chip.getAttribute('data-example');
      var current = prioritiesInput.value.trim();
      prioritiesInput.value = current ? current + '\n' + text : text;
      prioritiesInput.focus();
    });
  });

  function selectedEnergy() {
    var checked = form.querySelector('input[name="energy"]:checked');
    return checked ? checked.value : 'balanced';
  }

  function readInputs() {
    return {
      date: dateInput.value || Planova.todayISO(),
      priorities: prioritiesInput.value.trim(),
      energy: selectedEnergy(),
      start: startInput.value,
      end: endInput.value,
      focus: Number(focusInput.value) || 45,
      includeBreaks: breaksInput.checked,
      includeHabits: habitsInput.checked
    };
  }

  function validate(inputs) {
    var error = document.getElementById('planTimeError');
    PlanovaUI.setFieldError(startInput, '');
    PlanovaUI.setFieldError(endInput, '');
    if (error) error.textContent = '';

    if (!inputs.date) {
      PlanovaUI.setFieldError(dateInput, 'Choose a day to plan.');
      dateInput.focus();
      return false;
    }

    var start = toMinutes(inputs.start);
    var end = toMinutes(inputs.end);

    if (end <= start) {
      if (error) error.textContent = 'Your end time needs to be later than your start time.';
      PlanovaUI.setFieldError(endInput, 'Choose a later finish time.');
      endInput.focus();
      return false;
    }

    if (end - start < 60) {
      if (error) error.textContent = 'Give yourself at least an hour to work with.';
      PlanovaUI.setFieldError(startInput, 'A little more room, please.');
      return false;
    }

    return true;
  }

  /* ---------- plan generation ---------- */
  function priorityLines(text) {
    return String(text || '')
      .split(/[\n,]+/)
      .map(function (line) { return line.trim(); })
      .filter(Boolean)
      .slice(0, 6);
  }

  function pickType(task) {
    if (task.priority === 'high') return 'deep';
    if (task.priority === 'low') return 'task';
    return 'task';
  }

  function buildPlan(inputs) {
    var energy = ENERGY_SETTINGS[inputs.energy] || ENERGY_SETTINGS.balanced;
    var start = toMinutes(inputs.start);
    var end = toMinutes(inputs.end);
    var cursor = start;
    var items = [];
    var focusMinutes = 0;
    var breakMinutes = 0;
    var blockIndex = 0;

    function addItem(item) {
      items.push(item);
      return item;
    }

    function remaining() { return end - cursor; }

    // Opening ritual
    if (remaining() >= 40) {
      addItem({
        id: Planova.uid('plan'),
        start: toClock(cursor),
        end: toClock(cursor + 10),
        title: 'Set the intention',
        desc: 'Choose the one outcome that would make today feel worthwhile.',
        type: 'ritual',
        category: 'personal',
        priority: 'low',
        duration: 10,
        done: false
      });
      cursor += 10;
    }

    var openTasks = Planova.getTasks().filter(function (task) { return !task.completed; });
    openTasks.sort(function (a, b) {
      var priorityDiff = Planova.priorityWeight(b.priority) - Planova.priorityWeight(a.priority);
      if (priorityDiff) return priorityDiff;
      return String(a.dueDate || '').localeCompare(String(b.dueDate || ''));
    });

    var candidates = openTasks.slice(0, 6).map(function (task) {
      return {
        title: task.title,
        desc: task.notes || 'A meaningful next step from your task list.',
        category: task.category || 'personal',
        priority: task.priority || 'medium',
        type: pickType(task),
        taskId: task.id
      };
    });

    var lines = priorityLines(inputs.priorities);
    lines.forEach(function (line) {
      var exists = candidates.some(function (candidate) {
        return candidate.title.toLowerCase() === line.toLowerCase();
      });
      if (!exists && candidates.length < 8) {
        candidates.push({
          title: line,
          desc: 'A priority you named for today.',
          category: 'personal',
          priority: 'high',
          type: 'deep',
          taskId: null
        });
      }
    });

    candidates.slice(0, 7).forEach(function (candidate) {
      if (remaining() < 35) return;
      var length = Math.round(inputs.focus * energy.focusFactor);
      if (candidate.type !== 'deep') length = Math.min(length, 35);
      if (candidate.priority === 'low') length = Math.min(length, 25);
      if (remaining() - length < 15) length = remaining() - 15;
      if (length < 15) return;

      addItem({
        id: Planova.uid('plan'),
        start: toClock(cursor),
        end: toClock(cursor + length),
        title: candidate.title,
        desc: candidate.desc,
        type: candidate.type,
        category: candidate.category,
        priority: candidate.priority,
        duration: length,
        taskId: candidate.taskId,
        done: false
      });
      focusMinutes += length;
      cursor += length;
      blockIndex += 1;

      var shouldBreak = inputs.includeBreaks && blockIndex % 2 === 0 && remaining() > 45;
      if (shouldBreak) {
        var pause = Math.min(energy.breakLength, remaining() - 25);
        if (pause >= 5) {
          addItem({
            id: Planova.uid('plan'),
            start: toClock(cursor),
            end: toClock(cursor + pause),
            title: inputs.energy === 'recovery' ? 'Rest without guilt' : 'Breathe and reset',
            desc: BREAK_COPY[inputs.energy] || BREAK_COPY.balanced,
            type: 'break',
            category: 'personal',
            priority: 'low',
            duration: pause,
            done: false
          });
          breakMinutes += pause;
          cursor += pause;
        }
      }
    });

    var habits = Planova.getHabits();
    if (inputs.includeHabits && habits.length && remaining() >= 40) {
      var habitNames = habits.slice(0, 3).map(function (habit) { return habit.name; }).join(' · ');
      var habitLength = Math.min(20, remaining() - 15);
      if (habitLength >= 10) {
        addItem({
          id: Planova.uid('plan'),
          start: toClock(cursor),
          end: toClock(cursor + habitLength),
          title: 'Habit check-in',
          desc: habitNames,
          type: 'ritual',
          category: 'personal',
          priority: 'medium',
          duration: habitLength,
          done: false
        });
        cursor += habitLength;
      }
    }

    if (remaining() >= 15) {
      addItem({
        id: Planova.uid('plan'),
        start: toClock(cursor),
        end: toClock(cursor + 10),
        title: 'Close the loop',
        desc: 'Note what moved, what can wait, and set up tomorrow’s first step.',
        type: 'ritual',
        category: 'personal',
        priority: 'low',
        duration: 10,
        done: false
      });
      cursor += 10;
    }

    var rituals = [
      { icon: 'sun', title: 'Morning setup', desc: 'Water, light, and one clear priority before the noise begins.' },
      { icon: 'coffee', title: 'Midday reset', desc: 'Eat away from the screen. A short walk counts as a reset.' },
      { icon: 'moon', title: 'Evening close', desc: 'Write down tomorrow’s first step, then let the day be finished.' }
    ];

    return {
      id: Planova.uid('plan'),
      date: inputs.date,
      createdAt: new Date().toISOString(),
      inputs: inputs,
      energyLabel: energy.label,
      items: items,
      rituals: rituals,
      summary: {
        focus: focusMinutes,
        breaks: breakMinutes,
        blocks: items.filter(function (item) { return item.type === 'deep' || item.type === 'task'; }).length,
        rituals: items.filter(function (item) { return item.type === 'ritual'; }).length
      }
    };
  }

  /* ---------- rendering ---------- */
  function planIcon(type) {
    if (type === 'break') return 'coffee';
    if (type === 'ritual') return 'sun';
    if (type === 'deep') return 'brain';
    return 'check-square';
  }

  function blockTypeLabel(item) {
    if (item.type === 'deep') return 'Deep work';
    if (item.type === 'task') return 'Task';
    if (item.type === 'break') return 'Break';
    if (item.type === 'ritual') return 'Ritual';
    return 'Block';
  }

  function blockMarkup(item, index) {
    var meta = '<div class="plan-block__meta">' +
      PlanovaUI.icon('clock', 'icon--xs') + durationLabel(item.duration) +
      (item.type !== 'break' && item.type !== 'ritual'
        ? '<span>·</span>' + Planova.escapeHTML(Planova.categoryLabel(item.category)) +
          '<span>·</span>' + Planova.escapeHTML(blockTypeLabel(item))
        : '<span>·</span>' + Planova.escapeHTML(blockTypeLabel(item))) +
    '</div>';

    return '<div class="plan-block plan-block--' + item.type + (item.done ? ' is-done' : '') + '" data-plan-item="' + index + '">' +
      '<span class="plan-block__time">' + prettyTime(item.start) + '</span>' +
      '<span class="plan-block__dot">' + PlanovaUI.icon(planIcon(item.type)) + '</span>' +
      '<div class="plan-block__card">' +
        '<div class="plan-block__top">' +
          '<div style="display:flex;align-items:flex-start;gap:8px;min-width:0;">' +
            '<button class="plan-block__check" type="button" data-plan-done="' + index + '" aria-label="' + (item.done ? 'Mark not done' : 'Mark done') + ': ' + Planova.escapeAttr(item.title) + '">' + PlanovaUI.icon('check') + '</button>' +
            '<div style="min-width:0;">' +
              '<span class="plan-block__title">' + Planova.escapeHTML(item.title) + '</span>' +
              (item.desc ? '<p class="plan-block__desc">' + Planova.escapeHTML(item.desc) + '</p>' : '') +
            '</div>' +
          '</div>' +
          '<div class="plan-block__actions">' +
            '<button class="icon-btn" type="button" data-plan-remove="' + index + '" aria-label="Remove this block">' + PlanovaUI.icon('x') + '</button>' +
          '</div>' +
        '</div>' +
        meta +
      '</div>' +
    '</div>';
  }

  function renderPlan(plan) {
    savedPlan = plan;
    actions.hidden = false;
    outputSub.textContent = Planova.formatDate(plan.date, { weekday: 'long', month: 'long', day: 'numeric' }) + ' · ' + plan.energyLabel + ' energy';

    if (!plan.items.length) {
      stage.innerHTML = PlanovaUI.emptyState({
        icon: 'calendar',
        title: 'Nothing to schedule',
        text: 'There are no blocks in this plan yet. Add a priority and generate again.',
        action: '<button class="btn btn--primary btn--sm" type="button" data-empty-generate>Generate a plan</button>'
      });
      return;
    }

    stage.innerHTML =
      '<div class="plan-result">' +
        '<div class="plan-summary">' +
          '<div class="plan-summary__item"><small>Focus time</small><b>' + durationLabel(plan.summary.focus) + '</b></div>' +
          '<div class="plan-summary__item"><small>Deep blocks</small><b>' + plan.summary.blocks + '</b></div>' +
          '<div class="plan-summary__item"><small>Breathing room</small><b>' + durationLabel(plan.summary.breaks) + '</b></div>' +
        '</div>' +
        '<div class="plan-timeline">' + plan.items.map(blockMarkup).join('') + '</div>' +
        '<div class="plan-rituals">' +
          '<div class="plan-rituals__head"><h3>Gentle rituals for the edges of the day</h3></div>' +
          '<div class="ritual-grid">' +
            plan.rituals.map(function (ritual) {
              return '<div class="ritual-card">' +
                '<span class="ritual-card__icon">' + PlanovaUI.icon(ritual.icon) + '</span>' +
                '<b>' + Planova.escapeHTML(ritual.title) + '</b>' +
                '<small>' + Planova.escapeHTML(ritual.desc) + '</small>' +
              '</div>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<footer class="plan-footer">' +
          '<p>Simulated plan · saved in this browser' + (plan.addedToTasks ? ' · added to tasks' : '') + '</p>' +
          '<div class="plan-footer__actions">' +
            '<button class="btn btn--ghost btn--sm" type="button" data-plan-copy>' + PlanovaUI.icon('download', 'icon--xs') + 'Copy</button>' +
            '<button class="btn btn--soft btn--sm" type="button" data-plan-add>' + PlanovaUI.icon('plus', 'icon--xs') + 'Add to tasks</button>' +
            '<a class="btn btn--primary btn--sm" href="tasks.html">Open tasks</a>' +
          '</div>' +
        '</footer>' +
      '</div>';
  }

  function renderEmpty() {
    savedPlan = null;
    actions.hidden = true;
    outputSub.textContent = 'Tell Planova what matters and a schedule will appear here.';
    stage.innerHTML =
      '<div class="planner-empty">' +
        '<div class="ai-orbit" aria-hidden="true">' +
          '<span class="ai-orbit__ring"></span>' +
          '<span class="ai-orbit__ring ai-orbit__ring--two"></span>' +
          '<span class="ai-orbit__core">' + PlanovaUI.icon('wand') + '</span>' +
        '</div>' +
        '<h2>A calmer day starts <span class="serif">here.</span></h2>' +
        '<p>Give Planova your priorities and available time. It will arrange focused work, small breaks, and the rituals that keep you steady.</p>' +
        '<div class="planner-empty__examples" aria-label="Example priorities">' +
          '<button class="chip chip--button" type="button" data-example="Finish the product roadmap">Finish the roadmap</button>' +
          '<button class="chip chip--button" type="button" data-example="90 minutes of deep work on my portfolio">Deep work</button>' +
          '<button class="chip chip--button" type="button" data-example="Strength session and a long walk">Move my body</button>' +
          '<button class="chip chip--button" type="button" data-example="Weekly review and plan tomorrow">Weekly review</button>' +
        '</div>' +
      '</div>';
    bindExamples();
  }

  function bindExamples() {
    document.querySelectorAll('[data-example]').forEach(function (chip) {
      chip.onclick = function () {
        var text = chip.getAttribute('data-example');
        var current = prioritiesInput.value.trim();
        prioritiesInput.value = current ? current + '\n' + text : text;
        prioritiesInput.focus();
      };
    });
  }

  function showLoading(steps) {
    actions.hidden = true;
    outputSub.textContent = 'Listening for the shape of your day…';
    stage.innerHTML =
      '<div class="planner-loading">' +
        '<div class="ai-loader" aria-hidden="true">' +
          '<span class="ai-loader__pulse"></span><span class="ai-loader__pulse"></span><span class="ai-loader__pulse"></span>' +
          '<span class="ai-loader__core">' + PlanovaUI.icon('sparkles') + '</span>' +
        '</div>' +
        '<h3>Shaping your day</h3>' +
        '<p>Balancing your priorities, energy, and the time you actually have.</p>' +
        '<div class="generation-steps" id="generationSteps">' +
          steps.map(function (step) {
            return '<div class="generation-step">' + PlanovaUI.icon('clock') + '<span>' + Planova.escapeHTML(step) + '</span></div>';
          }).join('') +
        '</div>' +
      '</div>';

    var stepNodes = document.querySelectorAll('#generationSteps .generation-step');
    stepNodes.forEach(function (node, index) {
      setTimeout(function () {
        stepNodes.forEach(function (other) {
          other.classList.remove('is-active');
          if (Array.prototype.indexOf.call(stepNodes, other) < index) other.classList.add('is-done');
        });
        node.classList.add('is-active');
        var icon = node.querySelector('svg use');
        if (icon) icon.setAttribute('href', '#i-check');
      }, 300 + index * 360);
    });
  }

  /* ---------- persistence ---------- */
  function savePlan(plan) {
    var plans = Planova.getPlans();
    plans.push(plan);
    if (plans.length > 40) plans = plans.slice(plans.length - 40);
    Planova.savePlans(plans);
  }

  function planForDate(date) {
    return Planova.findLatestPlan(date);
  }

  function loadDate(date) {
    var plan = planForDate(date);
    if (plan) {
      renderPlan(plan);
      fillFormFromPlan(plan);
    } else {
      renderEmpty();
    }
  }

  function fillFormFromPlan(plan) {
    if (!plan.inputs) return;
    prioritiesInput.value = plan.inputs.priorities || '';
    startInput.value = plan.inputs.start;
    endInput.value = plan.inputs.end;
    focusInput.value = plan.inputs.focus;
    focusValue.textContent = plan.inputs.focus + ' min';
    var radio = form.querySelector('input[name="energy"][value="' + plan.inputs.energy + '"]');
    if (radio) radio.checked = true;
    breaksInput.checked = plan.inputs.includeBreaks !== false;
    habitsInput.checked = plan.inputs.includeHabits !== false;
  }

  /* ---------- generate flow ---------- */
  function generate(inputs) {
    if (generationTimer) clearTimeout(generationTimer);

    showLoading([
      'Reading your priorities',
      'Checking the space in your day',
      'Balancing focus and recovery',
      'Laying out your timeline'
    ]);

    PlanovaUI.buttonLoading(generateBtn, true, 'Shaping your day…');

    generationTimer = setTimeout(function () {
      var plan = buildPlan(inputs);
      savePlan(plan);
      Planova.logActivity('plan', 'Generated a plan for ' + Planova.formatDateShort(plan.date));
      PlanovaUI.buttonLoading(generateBtn, false);
      renderPlan(plan);
      PlanovaUI.toast('Your day is ready. Everything is adjustable.', 'success');
      PlanovaUI.scrollToTop(false);
    }, 1900);
  }

  if (form) {
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var inputs = readInputs();
      if (!validate(inputs)) return;
      generate(inputs);
    });
  }

  if (regenerateBtn) {
    regenerateBtn.addEventListener('click', function () {
      var inputs = readInputs();
      if (!validate(inputs)) {
        PlanovaUI.toast('Check your available hours first.', 'danger');
        return;
      }
      generate(inputs);
    });
  }

  if (discardBtn) {
    discardBtn.addEventListener('click', function () {
      if (!savedPlan) return;
      PlanovaUI.confirm({
        title: 'Clear this plan?',
        message: 'The schedule will be removed from this browser. Your tasks, goals, and habits are untouched.',
        confirmText: 'Clear plan',
        onConfirm: function () {
          var plans = Planova.getPlans().filter(function (plan) { return plan.date !== savedPlan.date; });
          Planova.savePlans(plans);
          renderEmpty();
          PlanovaUI.toast('Plan cleared. A blank page is its own kind of luxury.', 'info');
        }
      });
    });
  }

  if (dateInput) {
    dateInput.addEventListener('change', function () {
      loadDate(dateInput.value || Planova.todayISO());
    });
  }

  /* ---------- output interactions ---------- */
  if (stage) {
    stage.addEventListener('click', function (event) {
      var doneButton = event.target.closest('[data-plan-done]');
      if (doneButton && savedPlan) {
        var doneIndex = Number(doneButton.getAttribute('data-plan-done'));
        var item = savedPlan.items[doneIndex];
        if (!item) return;
        item.done = !item.done;
        updateSavedPlan(savedPlan);
        renderPlan(savedPlan);
        return;
      }

      var removeButton = event.target.closest('[data-plan-remove]');
      if (removeButton && savedPlan) {
        var removeIndex = Number(removeButton.getAttribute('data-plan-remove'));
        var removed = savedPlan.items.splice(removeIndex, 1)[0];
        savedPlan.summary.focus = savedPlan.items.reduce(function (sum, block) {
          return sum + (block.type === 'deep' || block.type === 'task' ? block.duration : 0);
        }, 0);
        savedPlan.summary.breaks = savedPlan.items.reduce(function (sum, block) {
          return sum + (block.type === 'break' ? block.duration : 0);
        }, 0);
        savedPlan.summary.blocks = savedPlan.items.filter(function (block) {
          return block.type === 'deep' || block.type === 'task';
        }).length;
        updateSavedPlan(savedPlan);
        renderPlan(savedPlan);
        if (removed) PlanovaUI.toast('Block removed from your plan.', 'info');
        return;
      }

      var addButton = event.target.closest('[data-plan-add]');
      if (addButton && savedPlan) {
        addPlanToTasks(savedPlan);
        return;
      }

      var copyButton = event.target.closest('[data-plan-copy]');
      if (copyButton && savedPlan) {
        copyPlan(savedPlan);
        return;
      }

      if (event.target.closest('[data-empty-generate]')) {
        form.requestSubmit();
      }
    });
  }

  function updateSavedPlan(plan) {
    var plans = Planova.getPlans();
    var index = plans.findIndex(function (item) { return item.id === plan.id; });
    if (index >= 0) plans[index] = plan;
    else plans.push(plan);
    Planova.savePlans(plans);
  }

  function addPlanToTasks(plan) {
    var tasks = Planova.getTasks();
    var added = 0;

    plan.items.forEach(function (block) {
      if (block.type === 'break' || block.done || block.added) return;
      var duplicate = tasks.some(function (task) {
        return task.dueDate === plan.date && task.title.toLowerCase() === block.title.toLowerCase();
      });
      if (duplicate) return;

      tasks.push({
        id: Planova.uid('task'),
        title: block.title,
        notes: block.desc || '',
        category: block.category || 'personal',
        priority: block.priority || 'medium',
        dueDate: plan.date,
        time: block.start,
        completed: false,
        createdAt: new Date().toISOString(),
        completedAt: null
      });
      block.added = true;
      added += 1;
    });

    if (!added) {
      PlanovaUI.toast('Those blocks are already in your task list.', 'info');
      return;
    }

    Planova.saveTasks(tasks);
    plan.addedToTasks = true;
    updateSavedPlan(plan);
    Planova.logActivity('task', 'Added ' + added + ' planned blocks to tasks');
    renderPlan(plan);
    PlanovaUI.toast(Planova.plural(added, 'task') + ' added from your plan.', 'success');
  }

  function copyPlan(plan) {
    var lines = ['Plan for ' + Planova.formatDate(plan.date, { weekday: 'long', month: 'long', day: 'numeric' })];
    plan.items.forEach(function (block) {
      lines.push(prettyTime(block.start) + ' – ' + prettyTime(block.end) + '  ' + block.title);
    });
    var text = lines.join('\n');

    function done() { PlanovaUI.toast('Plan copied to your clipboard.', 'success'); }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }

    function fallbackCopy() {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try { document.execCommand('copy'); done(); } catch (error) { PlanovaUI.toast('Copy is not available in this browser.', 'danger'); }
      area.remove();
    }
  }

  /* ---------- initial state ---------- */
  var initialPlan = planForDate(dateInput.value);
  if (initialPlan) {
    renderPlan(initialPlan);
    fillFormFromPlan(initialPlan);
  } else {
    renderEmpty();
  }
})();
