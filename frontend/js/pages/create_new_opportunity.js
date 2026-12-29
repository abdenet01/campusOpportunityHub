
/* CampusHub — External JavaScript for campushub_create_new_opportunity.html */

(function () {
  'use strict';

  var questions = [
    {
      id: 1,
      prompt: 'Why are you interested in this opportunity?',
      type: 'Long text',
      required: true,
      hasRule: false,
      ruleNote: ''
    },
    {
      id: 2,
      prompt: 'Are you available during the required program dates?',
      type: 'Multiple choice',
      required: true,
      hasRule: true,
      ruleNote: 'Must select "Yes" to pass eligibility check'
    }
  ];

  var nextQId = 3;

  var questionTypes = [
    'Short text',
    'Long text',
    'Multiple choice',
    'Checkbox',
    'Dropdown',
    'File upload',
    'URL input',
    'Date'
  ];

  function getValue(id) {
    var el = document.getElementById(id);
    return el ? String(el.value || '').trim() : '';
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function renderQuestions() {
    var container = document.getElementById('question-builder-list');
    if (!container) return;

    container.innerHTML = questions.map(function (q, idx) {
      var opts = questionTypes.map(function (type) {
        return '<option value="' + escapeHtml(type) + '" ' +
          (q.type === type ? 'selected' : '') + '>' +
          escapeHtml(type) + '</option>';
      }).join('');

      return (
        '<div class="p-gutter-md rounded border border-light-border d-border bg-light-surface d-bg-surface flex flex-col gap-gutter-sm">' +

          '<div class="flex items-center justify-between gap-2">' +
            '<span class="font-label text-label-md text-light-primary d-text-primary">Question ' + (idx + 1) + '</span>' +
            '<button type="button" data-action="removeQuestion" data-args="[' + q.id + ']" aria-label="Remove question ' + (idx + 1) + '" class="min-h-10 px-2h rounded border border-light-border d-border text-error font-label text-label-sm cursor-pointer">Remove</button>' +
          '</div>' +

          '<div class="grid grid-cols-1 md-grid-cols-12 gap-gutter-sm">' +

            '<div class="md-col-span-6 flex flex-col gap-1">' +
              '<label class="font-label text-label-sm text-light-on-surface-muted d-text-muted">Question Prompt</label>' +
              '<input type="text" value="' + escapeHtml(q.prompt) + '" data-change-action="updateQuestion" data-change-args="[' + q.id + ',&quot;prompt&quot;,&quot;$value&quot;]" class="w-full min-h-44 px-3 rounded border border-light-border d-border bg-light-surface-card d-bg-card font-body text-body-md" />' +
            '</div>' +

            '<div class="md-col-span-3 flex flex-col gap-1">' +
              '<label class="font-label text-label-sm text-light-on-surface-muted d-text-muted">Question Type</label>' +
              '<select data-change-action="updateQuestion" data-change-args="[' + q.id + ',&quot;type&quot;,&quot;$value&quot;]" class="w-full min-h-44 px-3 rounded border border-light-border d-border bg-light-surface-card d-bg-card font-body text-body-md">' +
                opts +
              '</select>' +
            '</div>' +

            '<div class="md-col-span-3 flex flex-col gap-1">' +
              '<label class="font-label text-label-sm text-light-on-surface-muted d-text-muted">Requirement</label>' +
              '<select data-change-action="updateQuestionReq" data-change-args="[' + q.id + ',&quot;$value&quot;]" class="w-full min-h-44 px-3 rounded border border-light-border d-border bg-light-surface-card d-bg-card font-body text-body-md">' +
                '<option value="required" ' + (q.required ? 'selected' : '') + '>Required</option>' +
                '<option value="optional" ' + (!q.required ? 'selected' : '') + '>Optional</option>' +
              '</select>' +
            '</div>' +

          '</div>' +

          '<div class="flex flex-col sm-flex-row sm-items-center gap-gutter-sm pt-1">' +
            '<label class="inline-flex items-center gap-2 cursor-pointer">' +
              '<input type="checkbox" ' + (q.hasRule ? 'checked' : '') + ' data-change-action="updateQuestion" data-change-args="[' + q.id + ',&quot;hasRule&quot;,&quot;$checked&quot;]" class="rounded border-light-border d-border text-light-primary d-text-primary" />' +
              '<span class="font-label text-label-sm text-light-on-surface d-text-surface">Associate eligibility rule with answer</span>' +
            '</label>' +

            (q.hasRule
              ? '<input type="text" value="' + escapeHtml(q.ruleNote) + '" placeholder="Specify expected answer or rule..." data-change-action="updateQuestion" data-change-args="[' + q.id + ',&quot;ruleNote&quot;,&quot;$value&quot;]" class="flex-1 min-h-10 px-3 rounded border border-light-border d-border bg-light-surface-card d-bg-card font-body text-body-md" />'
              : '') +

          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function addQuestion() {
    questions.push({
      id: nextQId++,
      prompt: 'New opportunity-specific question',
      type: 'Short text',
      required: false,
      hasRule: false,
      ruleNote: ''
    });

    renderQuestions();
  }

  function removeQuestion(id) {
    questions = questions.filter(function (q) {
      return q.id !== Number(id);
    });

    renderQuestions();
  }

  function updateQuestion(id, key, value) {
    questions.forEach(function (q) {
      if (q.id === Number(id)) {
        q[key] = value;
      }
    });

    if (key === 'hasRule') {
      renderQuestions();
    }
  }

  function updateQuestionReq(id, value) {
    updateQuestion(id, 'required', value === 'required');
  }

  function updateProgress() {
    var fields = [
      'opp-title',
      'opp-org',
      'opp-location',
      'opp-short-desc',
      'opp-full-desc',
      'opp-elig-req',
      'opp-deadline',
      'opp-url'
    ];

    var filled = 0;

    fields.forEach(function (id) {
      if (getValue(id)) filled++;
    });

    var pct = Math.max(10, Math.round((filled / fields.length) * 100));

    var badge = document.getElementById('form-progress-badge');
    var bar = document.getElementById('form-progress-bar');

    if (badge) badge.textContent = pct + '% Complete';
    if (bar) bar.style.width = pct + '%';
  }

  function showFeedback(message, isError) {
    var banner = document.getElementById('admin-feedback');
    var icon = document.getElementById('admin-feedback-icon');
    var text = document.getElementById('admin-feedback-text');

    if (text) text.textContent = message;

    if (icon) {
      icon.textContent = isError ? 'error' : 'check_circle';
      icon.className =
        'material-symbols-outlined fs-20 shrink-0 ' +
        (isError ? 'text-error' : 'text-success');
    }

    if (banner) {
      banner.removeAttribute('hidden');
      banner.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest'
      });
    }
  }

  function validateForm() {
    var valid = true;

    function check(id, errorId, condition) {
      var field = document.getElementById(id);
      var error = document.getElementById(errorId);

      if (!field) return true;

      var passed = condition(field.value || '');

      if (error) {
        if (passed) {
          error.setAttribute('hidden', '');
        } else {
          error.removeAttribute('hidden');
        }
      }

      return passed;
    }

    valid = check('opp-title', 'err-opp-title', function (v) {
      return v.trim().length > 0;
    }) && valid;

    valid = check('opp-org', 'err-opp-org', function (v) {
      return v.trim().length > 0;
    }) && valid;

    valid = check('opp-short-desc', 'err-opp-short-desc', function (v) {
      return v.trim().length > 0;
    }) && valid;

    valid = check('opp-deadline', 'err-opp-deadline', function (v) {
      return v.trim().length > 0;
    }) && valid;

    valid = check('opp-url', 'err-opp-url', function (v) {
      return /^https?:\/\/.+/i.test(v.trim());
    }) && valid;

    return valid;
  }


function buildPayload(status) {
  var fullDescription = getValue('opp-full-desc');
  var shortDescription = getValue('opp-short-desc');
  var category = getValue('opp-category');

  var logoInput = document.getElementById('opp-logo');
  var logoFile = logoInput && logoInput.files
    ? logoInput.files[0] || null
    : null;

  return {
    title: getValue('opp-title'),
    organization: getValue('opp-org'),
    category_id: category ? Number(category) : null,
    location: getValue('opp-location') || 'Remote',
    opportunity_type: getValue('opp-type'),
    deadline: getValue('opp-deadline') || null,
    description: fullDescription || shortDescription,
    benefits: getValue('opp-benefits'),
    eligibility: getValue('opp-elig-req'),
    skills: getValue('opp-skills'),
    academic_requirements: getValue('opp-academic'),
    restrictions: getValue('opp-restrictions'),
    instructions: getValue('opp-instructions'),

    cv_requirement: getValue('opp-cv-requirement'),
    certificates_requirement: getValue('opp-certificates-requirement'),
    portfolio_requirement: getValue('opp-portfolio-requirement'),
    supporting_documents_requirement: getValue('opp-supporting-documents-requirement'),

    logo: logoFile,

    apply_url: getValue('opp-url'),
    source_url: getValue('opp-source-url'),
    status: status,

    questions: questions.map(function (q) {
      return {
        prompt: q.prompt,
        type: q.type,
        required: Boolean(q.required),
        hasRule: Boolean(q.hasRule),
        ruleNote: q.hasRule ? q.ruleNote : ''
      };
    })
  };
}


  function saveDraft() {
    if (!window.CampusHubAPI ||
        typeof window.CampusHubAPI.createOpportunity !== 'function') {
      showFeedback('The API service is unavailable. The draft was not saved.', true);
      return;
    }

    window.CampusHubAPI.createOpportunity(buildPayload('draft'))
      .then(function (res) {
        if (res && res.ok) {
          showFeedback(
            'Draft saved. Continue editing from Manage Opportunities.',
            false
          );
        } else {
          showFeedback(
            (res && res.error) || 'The draft could not be saved.',
            true
          );
        }
      })
      .catch(function (error) {
        console.error('Save draft error:', error);
        showFeedback(
          'A server or network error occurred. The draft was not saved.',
          true
        );
      });
  }

  function publishOpportunity() {
    if (!validateForm()) {
      showFeedback(
        'Please complete all required fields and provide a valid application URL before publishing.',
        true
      );
      return;
    }

    if (!window.CampusHubAPI ||
        typeof window.CampusHubAPI.createOpportunity !== 'function') {
      showFeedback(
        'The API service is unavailable. The opportunity was not published.',
        true
      );
      return;
    }

    window.CampusHubAPI.createOpportunity(buildPayload('published'))
      .then(function (res) {
        if (res && res.ok) {
          showFeedback(
            'Opportunity saved to the database (ID #' +
            res.id +
            ') and published for CampusHub students!',
            false
          );
        } else {
          showFeedback(
            (res && res.error) ||
            'Please sign in with an administrator account to publish opportunities.',
            true
          );
        }
      })
      .catch(function (error) {
        console.error('Publish opportunity error:', error);
        showFeedback(
          'A server or network error occurred. The opportunity was not published.',
          true
        );
      });
  }

  function openPreview() {
    var title = getValue('opp-title') || 'Untitled Opportunity';
    var organization = getValue('opp-org') || 'Organization Name';

    var categoryElement = document.getElementById('opp-category');
    var category = '';

    if (categoryElement && categoryElement.selectedOptions.length) {
      category = categoryElement.selectedOptions[0].text;
    }

    var deadline = getValue('opp-deadline') || 'No deadline set';

    var body = document.getElementById('preview-modal-body');
    var modal = document.getElementById('preview-modal');

    if (!body || !modal) return;

    body.innerHTML =
      '<p><strong>Title:</strong> ' + escapeHtml(title) + '</p>' +
      '<p><strong>Organization:</strong> ' + escapeHtml(organization) + '</p>' +
      '<p><strong>Category:</strong> ' + escapeHtml(category) + '</p>' +
      '<p><strong>Deadline:</strong> ' + escapeHtml(deadline) + '</p>' +
      '<p><strong>Custom Questions:</strong> ' + questions.length + ' configured</p>';

    modal.removeAttribute('hidden');
  }

  function closePreview() {
    var modal = document.getElementById('preview-modal');
    if (modal) modal.setAttribute('hidden', '');
  }

  function openMobileSidebar() {
    var sidebar = document.getElementById('mobile-sidebar');
    if (sidebar) sidebar.removeAttribute('hidden');
  }

  function closeMobileSidebar() {
    var sidebar = document.getElementById('mobile-sidebar');
    if (sidebar) sidebar.setAttribute('hidden', '');
  }

  // Render initial question builder and progress.
  renderQuestions();
  updateProgress();

  // Register page actions for declarative event binding.
  window.CampusHubActions = window.CampusHubActions || {};

  window.CampusHubActions.addQuestion = addQuestion;
  window.CampusHubActions.removeQuestion = removeQuestion;
  window.CampusHubActions.updateQuestion = updateQuestion;
  window.CampusHubActions.updateQuestionReq = updateQuestionReq;
  window.CampusHubActions.renderQuestions = renderQuestions;
  window.CampusHubActions.saveDraft = saveDraft;
  window.CampusHubActions.publishOpportunity = publishOpportunity;
  window.CampusHubActions.openPreview = openPreview;
  window.CampusHubActions.closePreview = closePreview;
  window.CampusHubActions.openMobileSidebar = openMobileSidebar;
  window.CampusHubActions.closeMobileSidebar = closeMobileSidebar;
  window.CampusHubActions.showFeedback = showFeedback;
  window.CampusHubActions.updateProgress = updateProgress;
  window.CampusHubActions.validateForm = validateForm;

  // Check administrator access and load active categories.
  if (!window.CampusHubAPI ||
      typeof window.CampusHubAPI.me !== 'function') {
    showFeedback('The API service is unavailable. Please check your connection.', true);
    return;
  }

  window.CampusHubAPI.me()
    .then(function (me) {
      if (!me.ok || !me.user || me.user.role !== 'admin') {
        window.location.href = 'campushub_student_login.html';
        return;
      }

      return window.CampusHubAPI.getCategories();
    })
    .then(function (response) {
      if (!response) return;

      var categoryElement = document.getElementById('opp-category');

      if (!response.ok || !categoryElement) return;

      var activeCategories = (response.data || []).filter(function (category) {
        return category.status === 'active';
      });

      categoryElement.innerHTML =
        '<option value="">Select a category</option>' +
        activeCategories.map(function (category) {
          return '<option value="' + Number(category.id) + '">' +
            escapeHtml(category.name) +
            '</option>';
        }).join('');
    })
    .catch(function (error) {
      console.error('Admin page initialization error:', error);
      showFeedback('Could not load administrator information or categories.', true);
    });

})();
