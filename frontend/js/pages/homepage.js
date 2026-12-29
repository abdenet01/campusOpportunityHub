/* CampusHub — Homepage behaviour
 * Uses the live Express API when available and keeps the existing HTML cards
 * as a graceful fallback if the API is temporarily unavailable.
 */
(function () {
  'use strict';

  var API = window.CampusHubAPI;
  var Actions = window.CampusHubActions = window.CampusHubActions || {};
  var opportunities = [];
  var saved = Object.create(null);
  var usingLiveData = false;
  var activeCategory = 'All';

  function byId(id) { return document.getElementById(id); }
  function text(value) { return String(value == null ? '' : value); }
  function esc(value) {
    return window.UI && typeof window.UI.esc === 'function'
      ? window.UI.esc(value)
      : text(value).replace(/[&<>"']/g, function (c) {
          return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
        });
  }
  function attr(value) { return esc(value).replace(/`/g, '&#96;'); }
  function formatDate(value) {
    if (!value) return 'Deadline not specified';
    if (window.UI && typeof window.UI.day === 'function') return window.UI.day(value);
    var date = new Date(text(value).slice(0, 10) + 'T00:00:00');
    return isNaN(date.getTime()) ? 'Deadline not specified' : date.toLocaleDateString();
  }
  function normalize(value) { return text(value).trim().toLowerCase(); }

  function categoryForFilter(label) {
    var value = normalize(label);
    var aliases = {
      'internships': 'internship',
      'scholarships': 'scholarship',
      'jobs': 'job opportunity',
      'job opportunities': 'job opportunity',
      'training programs': 'training',
      'research opportunities': 'research',
      'volunteer opportunities': 'volunteer'
    };
    return aliases[value] || value;
  }

  function categoryMatches(itemCategory, selected) {
    if (!selected || selected === 'All') return true;
    return categoryForFilter(itemCategory) === categoryForFilter(selected);
  }

  function getSearchValues() {
    var keyword = byId('search-keyword');
    var category = byId('search-category');
    return {
      keyword: normalize(keyword ? keyword.value : ''),
      category: category && category.value && category.value !== 'All' ? category.value : activeCategory
    };
  }

  function getCardData(card) {
    return {
      title: card.getAttribute('data-title') || '',
      organization: card.getAttribute('data-org') || '',
      category: card.getAttribute('data-category') || '',
      location: card.getAttribute('data-location') || '',
      description: card.textContent || ''
    };
  }

  function renderStaticFallback() {
    var cards = document.querySelectorAll('#opportunities-grid .opportunity-card');
    var query = getSearchValues();
    var count = 0;
    cards.forEach(function (card) {
      var data = getCardData(card);
      var haystack = normalize([data.title, data.organization, data.category, data.location, data.description].join(' '));
      var matches = categoryMatches(data.category, query.category) && (!query.keyword || haystack.indexOf(query.keyword) !== -1);
      card.hidden = !matches;
      if (matches) count++;
    });
    updateSummary(count, false);
    var empty = byId('homepage-empty-state');
    if (empty) empty.hidden = count > 0;
  }

  function updateSummary(count, live) {
    var summary = byId('results-summary');
    if (!summary) return;
    var noun = count === 1 ? 'opportunity' : 'opportunities';
    summary.textContent = 'Showing ' + count + ' ' + noun + (live ? ' from CampusHub.' : ' in the sample preview.');
  }

  function renderCategoryPills(categories) {
    var container = document.querySelector('[aria-label="Filter featured opportunities"]');
    if (!container || !categories.length) return;
    var all = ['All'].concat(categories);
    container.innerHTML = all.map(function (category, index) {
      var active = index === 0;
      var classes = 'filter-pill min-h-40 px-gutter-md rounded-full font-label text-label-md cursor-pointer ' +
        (active
          ? 'border border-light-primary d-border-primary bg-light-primary d-bg-primary text-light-on-primary d-text-on-primary'
          : 'border border-light-border d-border bg-light-surface-card d-bg-card text-light-on-surface d-text-surface hover-bg-elevated d-hover-bg-elevated');
      return '<button type="button" data-filter-btn="' + attr(category) + '" data-action="filterByCategory" data-args="' +
        attr(JSON.stringify([category])) + '" class="' + classes + '">' + esc(category) + '</button>';
    }).join('');
  }

  function fillHeroCategory(categories) {
    var select = byId('search-category');
    if (!select) return;
    var current = select.value || 'All';
    select.innerHTML = '<option value="All">All categories</option>' + categories.map(function (category) {
      return '<option value="' + attr(category) + '">' + esc(category) + '</option>';
    }).join('');
    if (categories.indexOf(current) !== -1) select.value = current;
  }

  function cardMarkup(item) {
    var category = item.category_name || 'Other';
    var location = item.location || 'Location not specified';
    var isSaved = !!saved[item.id];
    var savedIcon = isSaved ? 'bookmark' : 'bookmark_border';
    var deadline = formatDate(item.deadline);
    var details = [item.description || '', item.eligibility || '', item.skills || ''].join(' ');
    return '<article class="opportunity-card h-full flex flex-col justify-between gap-gutter-md p-gutter-lg rounded-md border border-light-border d-border bg-light-surface-card d-bg-card hover-bg-elevated d-hover-bg-elevated transition-colors duration-surface-enter ease-surface-enter"' +
      ' data-category="' + attr(category) + '" data-location="' + attr(location) + '" data-title="' + attr(item.title) + '" data-org="' + attr(item.organization) + '">' +
      '<div class="flex flex-col gap-gutter-md">' +
        '<header class="flex items-start justify-between gap-gutter-sm"><div class="min-w-0">' +
          '<h3 class="font-title text-title-md text-light-on-surface-card d-text-card">' + esc(item.title) + '</h3>' +
          '<p class="font-body text-body-md text-light-on-surface-muted d-text-muted">' + esc(item.organization) + '</p>' +
        '</div>' +
        '<button type="button" data-action="toggleSave" data-args="[' + Number(item.id) + ']" aria-label="' + (isSaved ? 'Remove saved opportunity' : 'Save opportunity') + '" aria-pressed="' + (isSaved ? 'true' : 'false') + '" class="save-btn inline-flex items-center justify-center w-10 h-10 rounded text-light-on-surface-muted d-text-muted hover-text-primary d-hover-text-primary cursor-pointer shrink-0">' +
          '<span class="material-symbols-outlined fs-22" aria-hidden="true">' + savedIcon + '</span></button></header>' +
        '<div class="flex flex-wrap items-center gap-gutter-sm"><span class="inline-flex items-center px-2h py-1 rounded-full bg-light-sky-tint d-bg-sky text-light-on-sky-tint d-text-on-sky font-label text-label-md">' + esc(category) + '</span>' +
          '<span class="font-label text-label-md text-light-on-surface-muted d-text-muted">' + esc(location) + '</span></div>' +
        '<p class="font-body text-body-sm text-light-on-surface-muted d-text-muted">Deadline: ' + esc(deadline) + (item.stipend ? ' · ' + esc(item.stipend) : '') + '</p>' +
        '<p class="font-body text-body-md text-light-on-surface-muted d-text-muted">' + esc(text(item.description).slice(0, 150)) + (text(item.description).length > 150 ? '…' : '') + '</p>' +
      '</div>' +
      '<footer class="pt-gutter-sm border-t border-light-border d-border flex items-center justify-end">' +
        '<button type="button" data-action="openHomeOpportunityDetails" data-args="[' + Number(item.id) + ']" class="inline-flex items-center justify-center min-h-44 px-gutter-md py-gutter-xs rounded border border-light-border d-border bg-light-surface d-bg-surface text-light-on-surface d-text-surface hover-bg-primary hover-text-on-primary d-hover-bg-primary d-hover-text-on-primary cursor-pointer">View Details</button>' +
      '</footer></article>';
  }

  function filteredOpportunities() {
    var values = getSearchValues();
    return opportunities.filter(function (item) {
      var haystack = normalize([
        item.title, item.organization, item.category_name, item.location,
        item.description, item.eligibility, item.skills, item.work_mode
      ].join(' '));
      return categoryMatches(item.category_name, values.category) && (!values.keyword || haystack.indexOf(values.keyword) !== -1);
    });
  }

  function renderLiveOpportunities() {
    var grid = byId('opportunities-grid');
    if (!grid) return;
    var list = filteredOpportunities();
    grid.innerHTML = list.map(cardMarkup).join('');
    updateSummary(list.length, true);
    var empty = byId('homepage-empty-state');
    if (empty) empty.hidden = list.length > 0;
  }

  function render() {
    if (usingLiveData) renderLiveOpportunities();
    else renderStaticFallback();
  }

  function filterByCategory(category, keyword, locationValue) {
    activeCategory = category || 'All';
    var select = byId('search-category');
    if (select) {
      var options = Array.prototype.map.call(select.options, function (option) { return option.value; });
      var desired = categoryForFilter(activeCategory);
      var match = options.find(function (option) { return categoryForFilter(option) === desired; });
      select.value = match || 'All';
    }
    if (typeof keyword === 'string' && byId('search-keyword')) byId('search-keyword').value = keyword;
    document.querySelectorAll('.filter-pill').forEach(function (pill) {
      var active = categoryForFilter(pill.getAttribute('data-filter-btn')) === categoryForFilter(activeCategory);
      pill.classList.toggle('bg-light-primary', active);
      pill.classList.toggle('d-bg-primary', active);
      pill.classList.toggle('text-light-on-primary', active);
      pill.classList.toggle('d-text-on-primary', active);
      pill.classList.toggle('border-light-primary', active);
      pill.classList.toggle('d-border-primary', active);
      pill.classList.toggle('bg-light-surface-card', !active);
      pill.classList.toggle('d-bg-card', !active);
      pill.classList.toggle('text-light-on-surface', !active);
      pill.classList.toggle('d-text-surface', !active);
      pill.classList.toggle('border-light-border', !active);
      pill.classList.toggle('d-border', !active);
    });
    render();
    var explore = byId('explore');
    if (explore) explore.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handleHeroSearch(event) {
    if (event && event.preventDefault) event.preventDefault();
    activeCategory = byId('search-category') ? byId('search-category').value : 'All';
    render();
    var explore = byId('explore');
    if (explore) explore.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function toggleSave(buttonOrId) {
    var id = typeof buttonOrId === 'object' && buttonOrId ? null : Number(buttonOrId);
    if (id === null) {
      var pressed = buttonOrId.getAttribute('aria-pressed') === 'true';
      buttonOrId.setAttribute('aria-pressed', pressed ? 'false' : 'true');
      var icon = buttonOrId.querySelector('.material-symbols-outlined');
      if (icon) icon.textContent = pressed ? 'bookmark_border' : 'bookmark';
      return;
    }
    if (!API || !API.getToken || !API.getToken()) {
      if (window.UI && window.UI.login) window.UI.login();
      else window.location.href = 'campushub_student_login.html';
      return;
    }
    var wasSaved = !!saved[id];
    var request = wasSaved ? API.unsaveOpportunity(id) : API.saveOpportunity(id);
    request.then(function (response) {
      if (response.status === 401) {
        if (window.UI && window.UI.login) window.UI.login();
        return;
      }
      if (!response.ok) {
        window.alert(response.error || 'The opportunity could not be updated. Please try again.');
        return;
      }
      if (wasSaved) delete saved[id]; else saved[id] = true;
      render();
    }).catch(function () {
      window.alert('The server could not update your saved opportunities. Please try again.');
    });
  }

  function openHomeOpportunityDetails(id) {
    var item = opportunities.find(function (entry) { return String(entry.id) === String(id); });
    if (!item) return;
    var badge = byId('modal-badge');
    var title = byId('modal-title');
    var subtitle = byId('modal-subtitle');
    var body = byId('modal-body');
    var link = byId('modal-continue-link');
    if (badge) badge.textContent = (item.category_name || 'Opportunity') + ' • ' + (item.location || 'Location not specified');
    if (title) title.textContent = item.title || 'Opportunity details';
    if (subtitle) subtitle.textContent = (item.organization || 'Organization') + ' — Deadline: ' + formatDate(item.deadline);
    if (body) body.textContent = (item.description || 'No description provided.') + (item.eligibility ? '\n\nEligibility: ' + item.eligibility : '');
    if (link) link.href = 'campushub_opportunity_details.html?id=' + encodeURIComponent(item.id);
    var modal = byId('modal-overlay');
    if (modal) modal.hidden = false;
  }

  function openDetailsModal(title, organization, category, location, deadline, eligibility, summary) {
    if (byId('modal-badge')) byId('modal-badge').textContent = category + ' • ' + location;
    if (byId('modal-title')) byId('modal-title').textContent = title;
    if (byId('modal-subtitle')) byId('modal-subtitle').textContent = organization + ' — Deadline: ' + deadline;
    if (byId('modal-body')) byId('modal-body').textContent = (summary ? summary + '\n\n' : '') + 'Eligibility: ' + eligibility;
    var link = byId('modal-continue-link');
    if (link) link.href = 'campushub_explore_opportunities.html';
    if (byId('modal-overlay')) byId('modal-overlay').hidden = false;
  }

  function openAuthNotice(mode) {
    if (byId('modal-badge')) byId('modal-badge').textContent = 'Student Account';
    if (byId('modal-title')) byId('modal-title').textContent = mode === 'login' ? 'Sign in to CampusHub' : 'Create Your CampusHub Account';
    if (byId('modal-subtitle')) byId('modal-subtitle').textContent = 'Personalized student features';
    if (byId('modal-body')) byId('modal-body').textContent = 'Visitors can browse opportunities without registering. Sign in to save opportunities and track applications.';
    if (byId('modal-overlay')) byId('modal-overlay').hidden = false;
  }

  function closeModal() {
    var modal = byId('modal-overlay');
    if (modal) modal.hidden = true;
  }

  Actions.filterByCategory = filterByCategory;
  Actions.handleHeroSearch = handleHeroSearch;
  Actions.toggleSave = toggleSave;
  Actions.openHomeOpportunityDetails = openHomeOpportunityDetails;
  Actions.openDetailsModal = openDetailsModal;
  Actions.openAuthNotice = openAuthNotice;
  Actions.closeModal = closeModal;

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') closeModal();
  });
  var modal = byId('modal-overlay');
  if (modal) modal.addEventListener('click', function (event) {
    if (event.target === modal) closeModal();
  });

  if (byId('search-keyword')) byId('search-keyword').addEventListener('input', render);
  if (byId('search-category')) byId('search-category').addEventListener('change', function () {
    activeCategory = byId('search-category').value;
    render();
  });

  // Load published opportunities from MySQL. Existing sample cards remain visible
  // if the API is offline, so the homepage does not become blank during setup.
  if (!API || typeof API.getOpportunities !== 'function') {
    renderStaticFallback();
    return;
  }

  API.getOpportunities({ limit: 9 }).then(function (response) {
    if (!response || !response.ok || !Array.isArray(response.data)) {
      renderStaticFallback();
      return;
    }
    opportunities = response.data;
    usingLiveData = true;
    var categoryMap = Object.create(null);
    opportunities.forEach(function (item) {
      var name = text(item.category_name).trim();
      var key = categoryForFilter(name);
      if (name && !categoryMap[key]) categoryMap[key] = name;
    });
    var categories = Object.keys(categoryMap).map(function (key) { return categoryMap[key]; }).sort();
    renderCategoryPills(categories);
    fillHeroCategory(categories);
    if (API.getToken && API.getToken() && typeof API.getSaved === 'function') {
      API.getSaved().then(function (savedResponse) {
        if (savedResponse && savedResponse.ok && Array.isArray(savedResponse.data)) {
          savedResponse.data.forEach(function (item) { saved[item.id] = true; });
        }
        render();
      }).catch(render);
    } else {
      render();
    }
  }).catch(function () {
    renderStaticFallback();
  });
})();
