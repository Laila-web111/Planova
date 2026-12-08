/* =========================================================
   Planova — settings
   Profile, appearance, planning defaults, notifications,
   and the account / danger zone.
   ========================================================= */
(function () {
  'use strict';

  var current = Planova.currentUser();
  if (!current) return;

  var settings = Planova.getSettings();

  function byId(id) { return document.getElementById(id); }

  var NOTIFY_FIELDS = [
    { key: 'dailyBrief', id: 'notifyDailyBrief' },
    { key: 'taskReminders', id: 'notifyTaskReminders' },
    { key: 'habitNudges', id: 'notifyHabitNudges' },
    { key: 'weeklyReport', id: 'notifyWeeklyReport' },
    { key: 'productUpdates', id: 'notifyProductUpdates' }
  ];

  /* ---------- panel navigation ---------- */
  var panelButtons = Array.prototype.slice.call(document.querySelectorAll('[data-settings-panel]'));
  var panelNodes = {};
  Array.prototype.forEach.call(document.querySelectorAll('[data-panel]'), function (node) {
    panelNodes[node.getAttribute('data-panel')] = node;
  });

  function showPanel(name, updateHash) {
    if (!panelNodes[name]) name = 'profile';
    panelButtons.forEach(function (button) {
      var active = button.getAttribute('data-settings-panel') === name;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    });
    Object.keys(panelNodes).forEach(function (key) {
      panelNodes[key].classList.toggle('is-active', key === name);
    });
    if (updateHash && window.history && window.history.replaceState) {
      window.history.replaceState(null, '', '#' + name);
    }
  }

  panelButtons.forEach(function (button) {
    button.addEventListener('click', function () {
      showPanel(button.getAttribute('data-settings-panel'), true);
    });
  });

  function initialPanel() {
    var query = new URLSearchParams(window.location.search);
    var requested = query.get('panel') || window.location.hash.replace('#', '');
    return panelNodes[requested] ? requested : 'profile';
  }

  showPanel(initialPanel(), false);

  /* ---------- identity ---------- */
  function updateIdentityShell(user) {
    var initials = Planova.initials(user.name);
    var firstName = user.name ? user.name.split(' ')[0] : 'You';

    document.querySelectorAll('.sidebar-user .avatar, .profile-chip .avatar, .popover__account-head .avatar').forEach(function (node) {
      node.textContent = initials;
    });
    document.querySelectorAll('.sidebar-user__meta b, .popover__account-head b').forEach(function (node) {
      node.textContent = user.name;
    });
    document.querySelectorAll('.sidebar-user__meta small, .popover__account-head small').forEach(function (node) {
      node.textContent = user.email;
    });
    var chipName = document.querySelector('.profile-chip__text b');
    if (chipName) chipName.textContent = firstName;
  }

  function renderProfile() {
    current = Planova.currentUser();
    if (!current) return;

    var nameInput = byId('profileName');
    var emailInput = byId('profileEmail');
    if (nameInput) nameInput.value = current.name;
    if (emailInput) emailInput.value = current.email;

    byId('profileNameDisplay').textContent = current.name;
    byId('profileEmailDisplay').textContent = current.email;
    byId('profileAvatar').innerHTML = PlanovaUI.avatar(current.name, 'lg');

    byId('accountEmail').textContent = current.email;
    var joined = current.createdAt ? String(current.createdAt).slice(0, 10) : '';
    byId('accountSince').textContent = joined
      ? 'Member since ' + Planova.formatDate(joined, { month: 'short', year: 'numeric' })
      : 'Local account';
  }

  var profileForm = byId('profileForm');
  if (profileForm) {
    profileForm.addEventListener('submit', function (event) {
      event.preventDefault();
      PlanovaUI.clearFormErrors(profileForm);

      var nameInput = byId('profileName');
      var emailInput = byId('profileEmail');
      var name = nameInput.value.trim();
      var email = emailInput.value.trim();
      var invalid = false;

      if (name.length < 2) {
        PlanovaUI.setFieldError(nameInput, 'Please enter your full name.');
        invalid = true;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        PlanovaUI.setFieldError(emailInput, 'Please enter a valid email address.');
        invalid = true;
      }
      if (invalid) return;

      var result = Planova.updateCurrentUser({ name: name, email: email });
      if (result.error) {
        PlanovaUI.setFieldError(emailInput, result.error);
        PlanovaUI.toast(result.error, 'danger');
        return;
      }

      renderProfile();
      updateIdentityShell(result.user);
      PlanovaUI.toast('Profile updated. It suits you.', 'success');
    });
  }

  /* ---------- appearance ---------- */
  function renderAppearance() {
    document.querySelectorAll('[data-theme-choice]').forEach(function (button) {
      var active = button.getAttribute('data-theme-choice') === settings.theme;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    var motion = byId('reduceMotionToggle');
    if (motion) motion.checked = !!settings.reduceMotion;
  }

  document.querySelectorAll('[data-theme-choice]').forEach(function (button) {
    button.addEventListener('click', function () {
      settings.theme = button.getAttribute('data-theme-choice');
      Planova.saveSettings(settings);
      renderAppearance();
      var labels = { dark: 'Dark', light: 'Light', system: 'System' };
      PlanovaUI.toast('Appearance set to ' + (labels[settings.theme] || 'Dark') + '.', 'info');
    });
  });

  var reduceToggle = byId('reduceMotionToggle');
  if (reduceToggle) {
    reduceToggle.addEventListener('change', function () {
      settings.reduceMotion = reduceToggle.checked;
      Planova.saveSettings(settings);
      PlanovaUI.toast(settings.reduceMotion ? 'Reduced motion is on.' : 'Reduced motion is off.', 'info');
    });
  }

  /* ---------- planning defaults ---------- */
  function fillPlanning() {
    var planning = settings.planning || {};
    byId('planningStart').value = planning.startTime || '08:00';
    byId('planningEnd').value = planning.endTime || '18:00';
    byId('planningFocus').value = String(planning.focusLength || 45);
    byId('planningEnergy').value = planning.energy || 'balanced';
    byId('planningWeekStart').value = planning.weekStart || 'monday';
    byId('planningAuto').checked = planning.autoSchedule !== false;
  }

  var planningForm = byId('planningForm');
  if (planningForm) {
    planningForm.addEventListener('submit', function (event) {
      event.preventDefault();
      PlanovaUI.clearFormErrors(planningForm);

      var start = byId('planningStart');
      var end = byId('planningEnd');
      if (!start.value) {
        PlanovaUI.setFieldError(start, 'Choose a start time.');
        return;
      }
      if (!end.value) {
        PlanovaUI.setFieldError(end, 'Choose an end time.');
        return;
      }
      if (end.value <= start.value) {
        PlanovaUI.setFieldError(end, 'The day should end after it starts.');
        return;
      }

      settings.planning = {
        startTime: start.value,
        endTime: end.value,
        focusLength: Number(byId('planningFocus').value) || 45,
        energy: byId('planningEnergy').value,
        weekStart: byId('planningWeekStart').value,
        autoSchedule: byId('planningAuto').checked
      };
      Planova.saveSettings(settings);
      PlanovaUI.toast('Planning defaults saved. The planner will start here next time.', 'success');
    });
  }

  /* ---------- notifications ---------- */
  function fillNotifications() {
    NOTIFY_FIELDS.forEach(function (field) {
      var input = byId(field.id);
      if (input) input.checked = settings.notifications[field.key] !== false;
    });
  }

  var notificationsForm = byId('notificationsForm');
  if (notificationsForm) {
    notificationsForm.addEventListener('submit', function (event) {
      event.preventDefault();
      settings.notifications = {};
      NOTIFY_FIELDS.forEach(function (field) {
        settings.notifications[field.key] = byId(field.id).checked;
      });
      Planova.saveSettings(settings);
      PlanovaUI.toast('Notification preferences saved.', 'success');
    });
  }

  /* ---------- account ---------- */
  var exportButton = byId('exportDataBtn');
  if (exportButton) {
    exportButton.addEventListener('click', function () {
      var payload = Planova.exportWorkspace();
      Planova.download('planova-workspace-' + Planova.todayISO() + '.json', JSON.stringify(payload, null, 2));
      PlanovaUI.toast('Workspace exported as JSON.', 'success');
    });
  }

  var passwordButton = byId('passwordResetBtn');
  if (passwordButton) {
    passwordButton.addEventListener('click', function () {
      PlanovaUI.confirm({
        title: 'Send a reset link?',
        message: 'This demo will simulate sending a reset link to ' + current.email + '. No real email leaves your device.',
        confirmText: 'Send link',
        danger: false,
        onConfirm: function () {
          PlanovaUI.toast('Reset link sent to ' + current.email + ' (simulated).', 'info');
        }
      });
    });
  }

  var resetButton = byId('resetWorkspaceBtn');
  if (resetButton) {
    resetButton.addEventListener('click', function () {
      PlanovaUI.confirm({
        title: 'Reset your workspace?',
        message: 'This restores the starter tasks, goals, habits, events, and settings. Anything you have added will be removed.',
        confirmText: 'Reset workspace',
        danger: true,
        onConfirm: function () {
          Planova.resetWorkspace();
          PlanovaUI.toast('Workspace reset to starter data.', 'success');
          setTimeout(function () { window.location.reload(); }, 900);
        }
      });
    });
  }

  var deleteButton = byId('deleteAccountBtn');
  if (deleteButton) {
    deleteButton.addEventListener('click', function () {
      PlanovaUI.confirm({
        title: 'Delete this account?',
        message: 'Every task, goal, habit, event, plan, and setting stored for this account on this device will be permanently removed. This cannot be undone.',
        confirmText: 'Delete account',
        danger: true,
        onConfirm: function () {
          Planova.deleteAccount();
        }
      });
    });
  }

  /* ---------- boot ---------- */
  renderProfile();
  renderAppearance();
  fillPlanning();
  fillNotifications();
})();
