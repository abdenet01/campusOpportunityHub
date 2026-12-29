/* CampusHub — Opportunity details */
(function () {
  'use strict';

  var API = window.CampusHubAPI;
  var U = window.UI;
  var A = window.CampusHubActions = window.CampusHubActions || {};
  var box = document.getElementById('details');
  var rawId = new URLSearchParams(window.location.search).get('id');
  var id = /^\d+$/.test(rawId || '') ? Number(rawId) : 0;
  var opportunity = null;
  var alreadyApplied = false;
  var isSaved = false;
  var saving = false;

  var btnClass = 'px-gutter-md py-2 rounded border border-light-border d-border bg-light-surface d-bg-surface text-light-on-surface d-text-surface hover-bg-elevated d-hover-bg-elevated font-label text-label-lg cursor-pointer';
  var primaryBtnClass = 'px-gutter-lg py-2 rounded bg-light-primary d-bg-primary text-light-on-primary d-text-on-primary hover-opacity-90 font-label text-label-lg inline-flex items-center justify-center';

  function safeUrl(value) {
    try {
      var url = new URL(String(value || ''), window.location.origin);
      return (url.protocol === 'https:' || url.protocol === 'http:') ? url.href : '';
    } catch (e) { return ''; }
  }
  function isClosed(item) {
    if (!item) return true;
    var status = String(item.status || '').toLowerCase();
    if (status === 'closed' || status === 'expired' || status === 'draft' || status === 'inactive') return true;
    if (!item.deadline) return false;
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var due = new Date(String(item.deadline).slice(0, 10) + 'T00:00:00');
    return !isNaN(due.getTime()) && due < today;
  }
  function say(message, isError) {
    var msg = document.getElementById('msg');
    if (!msg) return;
    msg.textContent = message || '';
    msg.className = 'font-label text-label-md ' + (isError ? 'text-error' : 'text-light-primary d-text-primary');
  }
  function render() {
    if (!opportunity || !box) return;
    var closed = isClosed(opportunity);
    var applyUrl = safeUrl(opportunity.apply_url);
    var sourceUrl = safeUrl(opportunity.source_url);
    var applyMarkup;

    if (closed) {
      applyMarkup = '<span class="inline-flex items-center px-gutter-md py-2 rounded border border-error text-error font-label text-label-lg">Applications closed</span>';
    } else if (alreadyApplied) {
      applyMarkup = '<a href="campushub_my_applications.html" class="' + btnClass + '">Application saved — View My Applications</a>';
    } else if (applyUrl) {
      applyMarkup = '<a class="' + primaryBtnClass + '" target="_blank" rel="noopener noreferrer" href="' + U.esc(applyUrl) + '">Apply on Official Site</a>' +
        '<a class="' + btnClass + '" href="campushub_application_questionnaire.html?id=' + encodeURIComponent(id) + '">Prepare Application</a>';
    } else {
      applyMarkup = '<a class="' + primaryBtnClass + '" href="campushub_application_questionnaire.html?id=' + encodeURIComponent(id) + '">Start Application</a>';
    }

    box.innerHTML =
      '<a href="campushub_explore_opportunities.html" class="inline-flex items-center gap-1 font-label text-label-lg text-light-primary d-text-primary hover-underline">← Back to Explore</a>' +
      '<div class="flex flex-wrap items-center gap-2"><span class="px-3 py-1 rounded-full bg-light-surface-elevated d-bg-elevated font-label text-label-sm">' + U.esc(opportunity.category_name || 'Opportunity') + '</span>' +
      (opportunity.work_mode ? '<span class="px-3 py-1 rounded-full bg-light-surface-elevated d-bg-elevated font-label text-label-sm">' + U.esc(opportunity.work_mode) + '</span>' : '') + '</div>' +
      '<h1 class="font-headline text-headline-sm text-light-on-surface d-text-surface">' + U.esc(opportunity.title) + '</h1>' +
      '<p class="font-body text-body-md text-light-on-surface-muted d-text-muted">' + U.esc(opportunity.organization) + ' • ' + U.esc(opportunity.location || 'Location not specified') + '</p>' +
      '<p class="font-label text-label-md text-light-on-surface d-text-surface">Deadline: ' + U.esc(opportunity.deadline ? U.day(opportunity.deadline) : 'Not specified') + (opportunity.stipend ? ' • ' + U.esc(opportunity.stipend) : '') + '</p>' +
      '<h2 class="font-title text-title-md text-light-on-surface d-text-surface">Description</h2>' +
      '<p class="font-body text-body-md text-light-on-surface d-text-surface whitespace-pre-line">' + U.esc(opportunity.description || 'No description provided.') + '</p>' +
      '<h2 class="font-title text-title-md text-light-on-surface d-text-surface">Eligibility</h2>' +
      '<p class="font-body text-body-md text-light-on-surface-muted d-text-muted whitespace-pre-line">' + U.esc(opportunity.eligibility || 'Not specified') + '</p>' +
      (opportunity.skills ? '<h2 class="font-title text-title-md text-light-on-surface d-text-surface">Skills and qualifications</h2><p class="font-body text-body-md text-light-on-surface-muted d-text-muted">' + U.esc(opportunity.skills) + '</p>' : '') +
      (sourceUrl ? '<p><a href="' + U.esc(sourceUrl) + '" target="_blank" rel="noopener noreferrer" class="font-label text-label-md text-light-primary d-text-primary hover-underline">View original announcement</a></p>' : '') +
      '<div class="flex flex-wrap items-center gap-2 pt-2">' + applyMarkup +
      '<button type="button" data-action="saveOpp" class="' + btnClass + '" ' + (saving ? 'disabled' : '') + '>' + (isSaved ? 'Saved ✓' : 'Save opportunity') + '</button>' +
      '</div><p id="msg" role="status" aria-live="polite" class="font-label text-label-md text-light-primary d-text-primary"></p>';
  }

  A.saveOpp = function () {
    if (!API.getToken()) return U.login();
    if (saving || !id) return;
    saving = true;
    var request = isSaved ? API.unsaveOpportunity(id) : API.saveOpportunity(id);
    request.then(function (res) {
      saving = false;
      if (res.status === 401) return U.login();
      if (!res.ok) return say(res.error || 'Could not update your saved opportunities.', true);
      isSaved = !isSaved;
      render();
      say(isSaved ? 'Opportunity saved to your list.' : 'Opportunity removed from your saved list.');
    }).catch(function () {
      saving = false;
      say('The server could not update your saved opportunities. Please try again.', true);
    });
  };
  A.closeModal = function () {
    var modal = document.getElementById('modal-overlay');
    if (modal) modal.hidden = true;
  };

  if (!box) return;
  if (!id) {
    box.textContent = 'This opportunity link is missing a valid ID. Return to Explore Opportunities and select an opportunity.';
    return;
  }
  API.getOpportunity(id).then(function (res) {
    if (!res.ok || !res.data) {
      box.textContent = res.error || 'Opportunity could not be loaded. It may have been removed or is no longer published.';
      return;
    }
    opportunity = res.data;
    if (!API.getToken()) { render(); return; }
    Promise.all([API.request('/student/applications'), API.getSaved()]).then(function (results) {
      var apps = results[0];
      var saved = results[1];
      if (apps.ok && Array.isArray(apps.data)) {
        alreadyApplied = apps.data.some(function (application) {
          return Number(application.opportunity_id) === id && application.status === 'applied';
        });
      }
      if (saved.ok && Array.isArray(saved.data)) {
        isSaved = saved.data.some(function (item) { return Number(item.id) === id; });
      }
      render();
    }).catch(function () { render(); });
  }).catch(function () {
    box.textContent = 'A connection problem occurred while loading this opportunity. Please refresh the page.';
  });
})();
