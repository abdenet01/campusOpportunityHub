/* CampusHub — Student/Admin login page */
(function () {
  'use strict';

  function byId(id) { return document.getElementById(id); }

  function togglePasswordVisibility() {
    var input = byId('login-password');
    var icon = byId('toggle-password-icon');
    var btn = byId('toggle-password-btn');
    if (!input || !icon || !btn) return;
    var show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    icon.textContent = show ? 'visibility_off' : 'visibility';
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    btn.setAttribute('aria-pressed', show ? 'true' : 'false');
  }

  function hideAllAuthBanners() {
    ['auth-success', 'auth-error-password', 'auth-error-not-found'].forEach(function (id) {
      var el = byId(id);
      if (el) el.setAttribute('hidden', '');
    });
  }

  function setValidation(field, hasError) {
    var input = byId('login-' + field);
    var msg = byId('validation-' + field);
    if (!input || !msg) return;
    if (hasError) {
      msg.removeAttribute('hidden');
      input.classList.add('border-error');
      input.classList.remove('border-light-border', 'd-border');
      input.setAttribute('aria-invalid', 'true');
    } else {
      msg.setAttribute('hidden', '');
      input.classList.remove('border-error');
      input.classList.add('border-light-border', 'd-border');
      input.removeAttribute('aria-invalid');
    }
  }

  function clearLoginValidation(field) { setValidation(field, false); }

  function setLoadingState(isLoading) {
    var btn = byId('login-submit-btn');
    var spinner = byId('login-spinner');
    var label = byId('login-btn-label');
    if (btn) btn.disabled = isLoading;
    if (spinner) spinner.toggleAttribute('hidden', !isLoading);
    if (label) label.textContent = isLoading ? 'Signing in...' : 'Login';
  }

  function getSafeRedirect(role) {
    var saved = '';
    try {
      saved = sessionStorage.getItem('campushub-redirect') || '';
      sessionStorage.removeItem('campushub-redirect');
    } catch (e) {}

    var fallback = role === 'admin' ? 'campushub_admin_dashboard.html' : 'campushub_student_dashboard.html';
    if (!saved) return fallback;
    try {
      var target = new URL(saved, window.location.href);
      if (target.origin !== window.location.origin) return fallback;
      var file = target.pathname.split('/').pop();
      if (!/^campushub_[a-z0-9_]+\.html$/i.test(file)) return fallback;
      var isAdminPage = /^campushub_(admin_|create_new_opportunity|manage_)/i.test(file);
      var isStudentOnlyPage = /^campushub_(student_|my_applications|saved_opportunities|submit_opportunity|application_questionnaire)/i.test(file);
      if (role === 'admin' && isStudentOnlyPage) return fallback;
      if (role !== 'admin' && isAdminPage) return fallback;
      return target.pathname + target.search + target.hash;
    } catch (e) {
      return fallback;
    }
  }

  function showLoginError(message) {
    var box = byId('auth-error-password');
    if (!box) return;
    var title = box.querySelector('p:first-child');
    var detail = box.querySelector('p:last-child');
    if (title) title.textContent = 'Sign-in failed';
    if (detail) detail.textContent = message || 'Email or password is incorrect. Please check your details and try again.';
    box.removeAttribute('hidden');
  }

  function handleLoginSubmit(e) {
    if (e && e.preventDefault) e.preventDefault();
    hideAllAuthBanners();

    var email = byId('login-email').value.trim().toLowerCase();
    var password = byId('login-password').value;
    var emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    var passOk = password.length >= 8;
    setValidation('email', !emailOk);
    setValidation('password', !passOk);
    if (!emailOk || !passOk) return;

    if (!window.CampusHubAPI || typeof window.CampusHubAPI.login !== 'function') {
      showLoginError('The sign-in service is unavailable. Please start the CampusHub backend and try again.');
      return;
    }

    setLoadingState(true);
    window.CampusHubAPI.login(email, password).then(function (res) {
      if (res.ok && res.user) {
        var successBanner = byId('auth-success');
        if (successBanner) {
          var first = successBanner.querySelector('p:first-child');
          var last = successBanner.querySelector('p:last-child');
          if (first) first.textContent = 'Signed in as ' + (res.user.full_name || res.user.email);
          if (last) last.textContent = 'Redirecting to your dashboard...';
          successBanner.removeAttribute('hidden');
        }
        window.setTimeout(function () {
          window.location.href = getSafeRedirect(res.user.role);
        }, 500);
      } else {
        showLoginError(res.error || 'Email or password is incorrect. Please check your details and try again.');
        setLoadingState(false);
      }
    }).catch(function () {
      showLoginError('The server could not complete your sign-in. Please try again.');
      setLoadingState(false);
    });
  }

  function showForgotNotice() {
    hideAllAuthBanners();
    var emailInput = byId('login-email');
    if (!emailInput.value.trim()) {
      setValidation('email', true);
      emailInput.focus();
      return;
    }
    showLoginError('Password reset is not available yet. Please contact the CampusHub administrator if you cannot access your account.');
  }

  window.CampusHubActions = window.CampusHubActions || {};
  window.CampusHubActions.clearLoginValidation = clearLoginValidation;
  window.CampusHubActions.handleLoginSubmit = handleLoginSubmit;
  window.CampusHubActions.hideAllAuthBanners = hideAllAuthBanners;
  window.CampusHubActions.setLoadingState = setLoadingState;
  window.CampusHubActions.setValidation = setValidation;
  window.CampusHubActions.showForgotNotice = showForgotNotice;
  window.CampusHubActions.togglePasswordVisibility = togglePasswordVisibility;
})();
