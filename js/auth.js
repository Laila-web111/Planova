/**
 * PLANOVA — Auth Page Logic
 */
(function () {
  'use strict';

  var store = window.PlanovaStore;
  if (!store) return;

  var panels = {
    login: document.getElementById('panel-login'),
    register: document.getElementById('panel-register'),
    forgot: document.getElementById('panel-forgot')
  };

  function showPanel(name) {
    Object.keys(panels).forEach(function (key) {
      if (!panels[key]) return;
      var active = key === name;
      panels[key].hidden = !active;
      panels[key].style.display = active ? 'block' : 'none';
    });
    // update URL without reload
    var url = new URL(window.location.href);
    url.searchParams.set('mode', name === 'register' ? 'register' : (name === 'forgot' ? 'forgot' : 'login'));
    window.history.replaceState({}, '', url);
    clearAllMessages();
  }

  function getMode() {
    var params = new URLSearchParams(window.location.search);
    var mode = params.get('mode');
    if (mode === 'signup' || mode === 'register') return 'register';
    if (mode === 'forgot') return 'forgot';
    return 'login';
  }

  function setFieldError(id, message) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = message || '';
    el.classList.toggle('show', !!message);
  }

  function setInputError(input, hasError) {
    if (!input) return;
    input.classList.toggle('error', !!hasError);
  }

  function showMessage(id, message, type) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = message;
    el.className = 'auth-message show ' + (type || 'error');
  }
  function clearMessage(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = '';
    el.className = 'auth-message';
  }
  function clearAllMessages() {
    ['loginMessage','registerMessage','forgotMessage'].forEach(clearMessage);
    document.querySelectorAll('.form-error').forEach(function (el) { el.textContent = ''; el.classList.remove('show'); });
    document.querySelectorAll('.input.error').forEach(function (el) { el.classList.remove('error'); });
  }

  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
  }

  function passwordStrengthIssues(pw) {
    var issues = [];
    if ((pw || '').length < 8) issues.push('at least 8 characters');
    if (!/[A-Za-z]/.test(pw || '')) issues.push('a letter');
    if (!/[0-9]/.test(pw || '')) issues.push('a number');
    return issues;
  }

  // Panel switches
  var goRegister = document.getElementById('goRegister');
  var goLogin = document.getElementById('goLogin');
  var goForgot = document.getElementById('goForgot');
  var backToLogin = document.getElementById('backToLogin');
  if (goRegister) goRegister.addEventListener('click', function () { showPanel('register'); });
  if (goLogin) goLogin.addEventListener('click', function () { showPanel('login'); });
  if (goForgot) goForgot.addEventListener('click', function () { showPanel('forgot'); });
  if (backToLogin) backToLogin.addEventListener('click', function () { showPanel('login'); });

  // Password toggles
  document.querySelectorAll('.password-toggle[data-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var id = btn.getAttribute('data-toggle');
      var input = document.getElementById(id);
      if (!input) return;
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.setAttribute('aria-pressed', show ? 'true' : 'false');
      btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    });
  });

  // Prefill remembered email
  var remembered = store.getRememberedEmail();
  var loginEmail = document.getElementById('loginEmail');
  var rememberMe = document.getElementById('rememberMe');
  if (remembered && loginEmail) {
    loginEmail.value = remembered;
    if (rememberMe) rememberMe.checked = true;
  }

  // If already logged in, go to app
  if (store.getCurrentUser() && getMode() !== 'forgot') {
    // keep them here only if they explicitly came; otherwise forward
    // but avoid loops: forward gently
    // We'll show a small message by redirecting.
    window.location.href = 'app.html';
    return;
  }

  // Login
  var loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', function (e) {
      e.preventDefault();
      clearMessage('loginMessage');
      setFieldError('loginEmailError', ''); setFieldError('loginPasswordError', '');
      setInputError(loginEmail, false); setInputError(document.getElementById('loginPassword'), false);

      var email = (loginEmail.value || '').trim();
      var password = (document.getElementById('loginPassword').value || '');
      var ok = true;

      if (!email) { setFieldError('loginEmailError', 'Please enter your email address.'); setInputError(loginEmail, true); ok = false; }
      else if (!isValidEmail(email)) { setFieldError('loginEmailError', 'Please enter a valid email address.'); setInputError(loginEmail, true); ok = false; }

      if (!password) { setFieldError('loginPasswordError', 'Please enter your password.'); setInputError(document.getElementById('loginPassword'), true); ok = false; }
      if (!ok) return;

      var result = store.authenticate(email, password);
      if (result.error) {
        showMessage('loginMessage', result.error, 'error');
        setInputError(document.getElementById('loginPassword'), true);
        return;
      }

      store.login(result.user, !!(rememberMe && rememberMe.checked));
      showMessage('loginMessage', 'Welcome back. Taking you to your dashboard...', 'success');
      window.setTimeout(function () { window.location.href = 'app.html'; }, 500);
    });
  }

  // Register
  var registerForm = document.getElementById('registerForm');
  if (registerForm) {
    registerForm.addEventListener('submit', function (e) {
      e.preventDefault();
      clearMessage('registerMessage');
      ['registerNameError','registerEmailError','registerPasswordError','registerConfirmError','termsError'].forEach(function(id){ setFieldError(id,''); });
      ['registerName','registerEmail','registerPassword','registerConfirm'].forEach(function(id){ setInputError(document.getElementById(id), false); });

      var name = (document.getElementById('registerName').value || '').trim();
      var email = (document.getElementById('registerEmail').value || '').trim();
      var password = document.getElementById('registerPassword').value || '';
      var confirm = document.getElementById('registerConfirm').value || '';
      var terms = document.getElementById('acceptTerms').checked;
      var ok = true;

      if (name.length < 2) { setFieldError('registerNameError', 'Please enter your full name.'); setInputError(document.getElementById('registerName'), true); ok = false; }
      if (!email) { setFieldError('registerEmailError', 'Please enter your email address.'); setInputError(document.getElementById('registerEmail'), true); ok = false; }
      else if (!isValidEmail(email)) { setFieldError('registerEmailError', 'Please enter a valid email address.'); setInputError(document.getElementById('registerEmail'), true); ok = false; }

      var pwIssues = passwordStrengthIssues(password);
      if (pwIssues.length) { setFieldError('registerPasswordError', 'Password needs ' + pwIssues.join(', ') + '.'); setInputError(document.getElementById('registerPassword'), true); ok = false; }

      if (!confirm) { setFieldError('registerConfirmError', 'Please confirm your password.'); setInputError(document.getElementById('registerConfirm'), true); ok = false; }
      else if (password && confirm !== password) { setFieldError('registerConfirmError', 'Passwords do not match.'); setInputError(document.getElementById('registerConfirm'), true); ok = false; }

      if (!terms) { setFieldError('termsError', 'Please agree to the Terms and Privacy Policy to continue.'); ok = false; }

      if (!ok) return;

      var result = store.createUser({ name: name, email: email, password: password });
      if (result.error) {
        showMessage('registerMessage', result.error, 'error');
        setInputError(document.getElementById('registerEmail'), true);
        return;
      }

      store.login(result.user, true);
      showMessage('registerMessage', 'Your account has been created. Preparing your space...', 'success');
      window.setTimeout(function () { window.location.href = 'app.html'; }, 700);
    });
  }

  // Forgot password
  var forgotForm = document.getElementById('forgotForm');
  if (forgotForm) {
    forgotForm.addEventListener('submit', function (e) {
      e.preventDefault();
      clearMessage('forgotMessage');
      setFieldError('forgotEmailError',''); setFieldError('forgotPasswordError','');
      setInputError(document.getElementById('forgotEmail'), false);
      setInputError(document.getElementById('forgotNewPassword'), false);

      var email = (document.getElementById('forgotEmail').value || '').trim();
      var newPw = document.getElementById('forgotNewPassword').value || '';
      var ok = true;
      if (!email) { setFieldError('forgotEmailError', 'Please enter your email address.'); setInputError(document.getElementById('forgotEmail'), true); ok = false; }
      else if (!isValidEmail(email)) { setFieldError('forgotEmailError', 'Please enter a valid email address.'); setInputError(document.getElementById('forgotEmail'), true); ok = false; }
      var issues = passwordStrengthIssues(newPw);
      if (issues.length) { setFieldError('forgotPasswordError', 'Password needs ' + issues.join(', ') + '.'); setInputError(document.getElementById('forgotNewPassword'), true); ok = false; }
      if (!ok) return;

      var result = store.resetPassword(email, newPw);
      if (result.error) {
        showMessage('forgotMessage', result.error, 'error');
        setInputError(document.getElementById('forgotEmail'), true);
        return;
      }
      showMessage('forgotMessage', 'Password updated successfully. You can now sign in.', 'success');
      forgotForm.reset();
      window.setTimeout(function () { showPanel('login'); showMessage('loginMessage', 'Password updated. Please sign in with your new password.', 'success'); }, 900);
    });
  }

  // Initial panel
  showPanel(getMode());
})();
