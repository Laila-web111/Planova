/**
 * PLANOVA — Storage Layer (localStorage)
 * Handles users, session, and per-user app data.
 */
(function () {
  'use strict';

  var KEYS = {
    users: 'planova_users',
    session: 'planova_session',
    remember: 'planova_remember'
  };

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function todayISO() {
    var d = new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function addDays(iso, n) {
    var d = new Date(iso + 'T00:00:00');
    d.setDate(d.getDate() + n);
    return toISODate(d);
  }

  function toISODate(d) {
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function parseDate(iso) { return new Date((iso || todayISO()) + 'T00:00:00'); }

  function formatDate(iso, opts) {
    if (!iso) return 'No date';
    return parseDate(iso).toLocaleDateString(undefined, opts || { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function formatLongDate(iso) {
    return parseDate(iso || todayISO()).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  }

  function relativeDay(iso) {
    if (!iso) return 'No date';
    var t = todayISO();
    var diff = Math.round((parseDate(iso) - parseDate(t)) / 86400000);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    if (diff === -1) return 'Yesterday';
    if (diff > 1 && diff < 7) return 'In ' + diff + ' days';
    if (diff < -1 && diff > -7) return Math.abs(diff) + ' days ago';
    return formatDate(iso, { month: 'short', day: 'numeric' });
  }

  function formatTime(hm) {
    if (!hm) return '';
    var parts = String(hm).split(':');
    var h = parseInt(parts[0], 10);
    var m = parseInt(parts[1] || '0', 10);
    if (isNaN(h)) return hm;
    var ampm = h >= 12 ? 'PM' : 'AM';
    var h12 = h % 12 || 12;
    return h12 + ':' + String(m).padStart(2, '0') + ' ' + ampm;
  }

  function escapeHTML(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getInitials(name) {
    var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'P';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function categoryLabel(cat) {
    var map = { career: 'Career', education: 'Education', health: 'Health', finance: 'Finance', personal: 'Personal Growth', work: 'Work', home: 'Home', wellness: 'Wellness', other: 'Other' };
    return map[cat] || (cat ? cat.charAt(0).toUpperCase() + cat.slice(1) : 'Other');
  }

  function priorityWeight(p) { return p === 'high' ? 3 : p === 'medium' ? 2 : 1; }

  function readJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function writeJSON(key, value) { localStorage.setItem(key, JSON.stringify(value)); }

  // Simple demo hash (NOT for production)
  function hash(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) { h = ((h << 5) - h) + str.charCodeAt(i); h |= 0; }
    return 'pv_' + Math.abs(h).toString(36) + '_' + str.length;
  }

  function getUsers() { return readJSON(KEYS.users, []); }
  function saveUsers(users) { writeJSON(KEYS.users, users); }

  function getSession() { return readJSON(KEYS.session, null); }
  function setSession(session) { writeJSON(KEYS.session, session); }
  function clearSession() { localStorage.removeItem(KEYS.session); }

  function getRememberedEmail() { return localStorage.getItem(KEYS.remember) || ''; }
  function setRememberedEmail(email) {
    if (email) localStorage.setItem(KEYS.remember, email);
    else localStorage.removeItem(KEYS.remember);
  }

  function findUserByEmail(email) {
    var target = String(email || '').trim().toLowerCase();
    return getUsers().find(function (u) { return u.email.toLowerCase() === target; }) || null;
  }

  function getUserById(id) {
    return getUsers().find(function (u) { return u.id === id; }) || null;
  }

  function updateUser(userId, patch) {
    var users = getUsers();
    var idx = users.findIndex(function (u) { return u.id === userId; });
    if (idx === -1) return null;
    users[idx] = Object.assign({}, users[idx], patch, { updatedAt: new Date().toISOString() });
    saveUsers(users);
    var session = getSession();
    if (session && session.userId === userId) {
      setSession(Object.assign({}, session, { name: users[idx].name, email: users[idx].email }));
    }
    return users[idx];
  }

  function createUser(payload) {
    var users = getUsers();
    var email = String(payload.email || '').trim().toLowerCase();
    if (findUserByEmail(email)) return { error: 'An account with this email already exists.' };

    var user = {
      id: uid('usr'),
      name: String(payload.name || '').trim(),
      email: email,
      password: hash(payload.password || ''),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      settings: {
        theme: 'beige',
        notifications: { reminders: true, weeklyDigest: true, focusAlerts: false },
        planning: { dayStart: '08:00', focusBlock: 60, weekStartsOn: 'monday' },
        ai: { enabled: false, provider: 'openai-compatible', endpoint: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini', apiKey: '' }
      }
    };

    users.push(user);
    saveUsers(users);
    seedUserData(user.id, user.name.split(/\s+/)[0] || 'Friend');
    return { user: user };
  }

  function authenticate(email, password) {
    var user = findUserByEmail(email);
    if (!user) return { error: 'No account found for this email address.' };
    if (user.password !== hash(password)) return { error: 'Incorrect password. Please try again.' };
    return { user: user };
  }

  function resetPassword(email, newPassword) {
    var users = getUsers();
    var target = String(email || '').trim().toLowerCase();
    var idx = users.findIndex(function (u) { return u.email.toLowerCase() === target; });
    if (idx === -1) return { error: 'No account found for this email address.' };
    users[idx].password = hash(newPassword);
    users[idx].updatedAt = new Date().toISOString();
    saveUsers(users);
    return { ok: true };
  }

  function login(user, remember) {
    setSession({ userId: user.id, name: user.name, email: user.email, loggedInAt: new Date().toISOString() });
    if (remember) setRememberedEmail(user.email);
    else setRememberedEmail('');
  }

  function logout() { clearSession(); }

  function getCurrentUser() {
    var session = getSession();
    if (!session || !session.userId) return null;
    return getUserById(session.userId);
  }

  function requireUser() {
    var user = getCurrentUser();
    if (!user) {
      window.location.href = 'auth.html?mode=login';
      return null;
    }
    return user;
  }

  // Per-user data
  function dataKey(userId) { return 'planova_data_' + userId; }
  function getData(userId) {
    var data = readJSON(dataKey(userId), null);
    if (!data) {
      data = defaultData();
      writeJSON(dataKey(userId), data);
    }
    // basic shape guard
    data.tasks = data.tasks || [];
    data.goals = data.goals || [];
    data.habits = data.habits || [];
    data.habitLogs = data.habitLogs || {};
    data.plans = data.plans || [];
    data.events = data.events || [];
    data.notes = data.notes || [];
    return data;
  }
  function saveData(userId, data) { writeJSON(dataKey(userId), data); }

  function defaultData() {
    return { tasks: [], goals: [], habits: [], habitLogs: {}, plans: [], events: [], notes: [] };
  }

  function seedUserData(userId, firstName) {
    // Start with a clean slate so the user can fill in their own information.
    var data = defaultData();
    saveData(userId, data);
  }

  function updateSettings(userId, patch) {
    var user = getUserById(userId);
    if (!user) return null;
    var settings = Object.assign({}, user.settings || {}, patch);
    // deep merge for nested
    if (patch.notifications) settings.notifications = Object.assign({}, (user.settings && user.settings.notifications) || {}, patch.notifications);
    if (patch.planning) settings.planning = Object.assign({}, (user.settings && user.settings.planning) || {}, patch.planning);
    if (patch.ai) settings.ai = Object.assign({}, (user.settings && user.settings.ai) || {}, patch.ai);
    return updateUser(userId, { settings: settings });
  }

  // Public API
  window.PlanovaStore = {
    uid: uid,
    todayISO: todayISO,
    addDays: addDays,
    toISODate: toISODate,
    parseDate: parseDate,
    formatDate: formatDate,
    formatLongDate: formatLongDate,
    relativeDay: relativeDay,
    formatTime: formatTime,
    escapeHTML: escapeHTML,
    getInitials: getInitials,
    categoryLabel: categoryLabel,
    priorityWeight: priorityWeight,
    hash: hash,

    getUsers: getUsers,
    findUserByEmail: findUserByEmail,
    getUserById: getUserById,
    createUser: createUser,
    authenticate: authenticate,
    resetPassword: resetPassword,
    updateUser: updateUser,
    updateSettings: updateSettings,
    login: login,
    logout: logout,
    getSession: getSession,
    getCurrentUser: getCurrentUser,
    requireUser: requireUser,
    getRememberedEmail: getRememberedEmail,
    setRememberedEmail: setRememberedEmail,

    getData: getData,
    saveData: saveData
  };
})();
