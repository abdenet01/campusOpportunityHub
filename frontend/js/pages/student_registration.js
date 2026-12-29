/* CampusHub — Student registration page */
(function () {
  'use strict';

  function byId(id) { return document.getElementById(id); }

  function toggleVisibility(inputId, iconId, btnId) {
    var input = byId(inputId), icon = byId(iconId), btn = byId(btnId);
    if (!input || !icon || !btn) return;
    var show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    icon.textContent = show ? 'visibility_off' : 'visibility';
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    btn.setAttribute('aria-pressed', show ? 'true' : 'false');
  }

  function setRegValidation(field, hasError) {
    var msg = byId('validation-' + field);
    var input = byId('reg-' + field);
    if (!msg) return;
    msg.toggleAttribute('hidden', !hasError);
    if (input && input.type !== 'checkbox') {
      if (hasError) {
        input.classList.add('border-error');
        input.classList.remove('border-light-border', 'd-border');
        input.setAttribute('aria-invalid', 'true');
      } else {
        input.classList.remove('border-error');
        input.classList.add('border-light-border', 'd-border');
        input.removeAttribute('aria-invalid');
      }
    }
  }

  function clearRegValidation(field) { setRegValidation(field, false); }

  function onPasswordInput() {
    var val = byId('reg-password').value;
    var score = 0;
    if (val.length >= 8) score++;
    if (/[A-Z]/.test(val) && /[a-z]/.test(val)) score++;
    if (/[0-9]/.test(val)) score++;
    if (/[^A-Za-z0-9]/.test(val)) score++;

    var colors = ['bg-error', 'bg-warning', 'bg-light-primary', 'bg-success'];
    var labels = ['Weak', 'Fair', 'Good', 'Strong'];
    var label = byId('str-label');
    for (var i = 1; i <= 4; i++) {
      var bar = byId('str-bar-' + i);
      if (bar) bar.className = 'h-1h rounded-full transition-colors duration-state-change ' +
        (val.length > 0 && i <= score ? colors[Math.max(0, score - 1)] : 'bg-light-border d-bg-border');
    }
    if (label) label.textContent = val.length ? labels[Math.max(0, score - 1)] : 'Enter a password';
    if (val.length >= 8) clearRegValidation('password');
    if (byId('reg-confirm').value.length) checkPasswordMatch(false);
  }

  function checkPasswordMatch(forceShow) {
    var pass = byId('reg-password').value;
    var confirmVal = byId('reg-confirm').value;
    var mismatch = (confirmVal.length > 0 || forceShow) && pass !== confirmVal;
    setRegValidation('confirm', mismatch);
    return pass === confirmVal && confirmVal.length > 0;
  }

  function getSafeStudentRedirect() {
    var saved = '';
    try {
      saved = sessionStorage.getItem('campushub-redirect') || '';
      sessionStorage.removeItem('campushub-redirect');
    } catch (e) {}
    if (!saved) return 'campushub_student_dashboard.html';
    try {
      var target = new URL(saved, window.location.href);
      if (target.origin !== window.location.origin) return 'campushub_student_dashboard.html';
      var file = target.pathname.split('/').pop();
      if (!/^campushub_[a-z0-9_]+\.html$/i.test(file)) return 'campushub_student_dashboard.html';
      if (/^campushub_(admin_|create_new_opportunity|manage_)/i.test(file)) return 'campushub_student_dashboard.html';
      return target.pathname + target.search + target.hash;
    } catch (e) {
      return 'campushub_student_dashboard.html';
    }
  }

  function setRegisterLoading(isLoading) {
    var btn = byId('reg-submit-btn');
    if (!btn) return;
    btn.disabled = isLoading;
    var label = btn.querySelector('[data-register-label]');
    if (label) label.textContent = isLoading ? 'Creating account...' : 'Register';
    else if (!btn.querySelector('[data-register-spinner]')) {
      var span = document.createElement('span');
      span.setAttribute('data-register-spinner', '');
      span.className = 'material-symbols-outlined fs-20';
      span.textContent = 'progress_activity';
      span.hidden = true;
      btn.insertBefore(span, btn.firstChild);
    }
    var spinner = btn.querySelector('[data-register-spinner]');
    if (spinner) spinner.hidden = !isLoading;
    if (label) label.textContent = isLoading ? 'Creating account...' : 'Register';
  }

  function showRegisterError(message) {
    var banner = byId('reg-error-banner');
    if (!banner) return;
    var p = banner.querySelector('p:last-child');
    if (p) p.textContent = message || 'Could not create your account. Please try again.';
    banner.removeAttribute('hidden');
  }

  function handleRegisterSubmit(e) {
    if (e && e.preventDefault) e.preventDefault();
    byId('reg-success').setAttribute('hidden', '');
    byId('reg-error-banner').setAttribute('hidden', '');

    var name = byId('reg-name').value.trim().replace(/\s+/g, ' ');
    var email = byId('reg-email').value.trim().toLowerCase();
    var pass = byId('reg-password').value;
    var confirmVal = byId('reg-confirm').value;
    var termsChecked = byId('reg-terms').checked;
    var nameOk = name.length >= 2 && name.length <= 120;
    var emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 190;
    var passOk = pass.length >= 8;
    var matchOk = passOk && pass === confirmVal;

    setRegValidation('name', !nameOk);
    setRegValidation('email', !emailOk);
    setRegValidation('password', !passOk);
    setRegValidation('confirm', !matchOk);
    setRegValidation('terms', !termsChecked);
    if (!(nameOk && emailOk && passOk && matchOk && termsChecked)) {
      showRegisterError('Please correct the highlighted fields before creating your account.');
      return;
    }
    if (!window.CampusHubAPI || typeof window.CampusHubAPI.register !== 'function') {
      showRegisterError('Registration service is unavailable. Please start the CampusHub backend and try again.');
      return;
    }

    setRegisterLoading(true);
    window.CampusHubAPI.register({ full_name: name, email: email, password: pass }).then(function (res) {
      if (res.ok && res.user) {
        var success = byId('reg-success');
        if (success) success.removeAttribute('hidden');
        window.setTimeout(function () { window.location.href = getSafeStudentRedirect(); }, 600);
      } else {
        showRegisterError(res.error || 'Could not create your account. Please try again.');
        setRegisterLoading(false);
      }
    }).catch(function () {
      showRegisterError('The server could not complete registration. Please try again.');
      setRegisterLoading(false);
    });
  }

  window.CampusHubActions = window.CampusHubActions || {};
  window.CampusHubActions.checkPasswordMatch = checkPasswordMatch;
  window.CampusHubActions.clearRegValidation = clearRegValidation;
  window.CampusHubActions.handleRegisterSubmit = handleRegisterSubmit;
  window.CampusHubActions.onPasswordInput = onPasswordInput;
  window.CampusHubActions.setRegValidation = setRegValidation;
  window.CampusHubActions.toggleVisibility = toggleVisibility;
})();
