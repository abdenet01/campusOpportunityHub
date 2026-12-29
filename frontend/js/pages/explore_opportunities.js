/* CampusHub — Explore opportunities
   Loads published opportunities from the API and keeps filters, saving and details
   connected to the existing application. */
(function () {
  'use strict';

  var API = window.CampusHubAPI;
  var U = window.UI;
  var A = window.CampusHubActions = window.CampusHubActions || {};
  var opportunities = [];
  var saved = Object.create(null);
  var selectedCategory = 'all';

  function el(id) { return document.getElementById(id); }
  function text(value) { return value == null ? '' : String(value); }
  function uniqueValues(key) {
    return Array.from(new Set(opportunities.map(function (item) {
      return text(item[key]).trim();
    }).filter(Boolean))).sort(function (a, b) { return a.localeCompare(b); });
  }
  function setEmpty(title, description) {
    var empty = el('empty-state');
    if (!empty) return;
    empty.hidden = false;
    var heading = empty.querySelector('h2');
    var paragraph = empty.querySelector('p');
    if (heading) heading.textContent = title;
    if (paragraph) paragraph.textContent = description;
  }
  function optionMarkup(values, label) {
    return '<option value="all">' + U.esc(label || 'All') + '</option>' + values.map(function (value) {
      return '<option value="' + U.esc(value) + '">' + U.esc(value) + '</option>';
    }).join('');
  }
  function fillSelect(id, values, label) {
    var select = el(id);
    if (!select) return;
    var previous = select.value;
    select.innerHTML = optionMarkup(values, label);
    if (values.indexOf(previous) !== -1) select.value = previous;
  }
  function renderCategoryChips() {
    var container = document.querySelector('[aria-label="Category navigation"]');
    if (!container) return;
    var categories = uniqueValues('category_name');
    var values = ['all'].concat(categories);
    container.innerHTML = values.map(function (value) {
      var active = value === selectedCategory;
      var label = value === 'all' ? 'All' : value;
      var classes = active
        ? 'cat-chip min-h-40 px-gutter-md rounded-full border border-light-primary d-border-primary bg-light-primary d-bg-primary text-light-on-primary d-text-on-primary font-label text-label-md transition-colors duration-state-change ease-state-change cursor-pointer'
        : 'cat-chip min-h-40 px-gutter-md rounded-full border border-light-border d-border bg-light-surface d-bg-surface text-light-on-surface d-text-surface hover-bg-elevated d-hover-bg-elevated font-label text-label-md transition-colors duration-state-change ease-state-change cursor-pointer';
      return '<button type="button" data-cat-chip="' + U.esc(value) + '" aria-pressed="' + active + '" data-action="syncCategoryAndFilter" data-args="[&quot;' + U.esc(value) + '&quot;]" class="' + classes + '">' + U.esc(label) + '</button>';
    }).join('');
  }
  function fillFilters() {
    fillSelect('m-filter-category', uniqueValues('category_name'), 'All Categories');
    fillSelect('m-filter-location', uniqueValues('location'), 'All Locations');
    fillSelect('m-filter-organization', uniqueValues('organization'), 'All Organizations');
    renderCategoryChips();
  }
  function deadlineWithin(item, days) {
    if (!days) return true;
    if (!item.deadline) return false;
    var due = new Date(String(item.deadline).slice(0, 10) + 'T23:59:59');
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var diff = due.getTime() - today.getTime();
    return !isNaN(diff) && diff >= 0 && diff <= days * 86400000;
  }
  function render() {
    var search = el('search-input');
    var query = search ? search.value.trim().toLowerCase() : '';
    var sort = el('sort-select') ? el('sort-select').value : 'deadline';
    var category = el('m-filter-category');
    var location = el('m-filter-location');
    var organization = el('m-filter-organization');
    var deadline = el('m-filter-deadline');
    var deadlineValue = deadline && deadline.value !== 'all' && deadline.value !== 'All' ? Number(deadline.value) : 0;

    var list = opportunities.filter(function (item) {
      var haystack = [item.title, item.organization, item.location, item.category_name,
        item.description, item.eligibility, item.skills, item.work_mode].join(' ').toLowerCase();
      if (query && haystack.indexOf(query) === -1) return false;
      if (selectedCategory !== 'all' && text(item.category_name) !== selectedCategory) return false;
      if (category && category.value !== 'all' && category.value !== 'All' && category.value !== text(item.category_name)) return false;
      if (location && location.value !== 'all' && location.value !== 'All' && location.value !== text(item.location)) return false;
      if (organization && organization.value !== 'all' && organization.value !== 'All' && organization.value !== text(item.organization)) return false;
      return deadlineWithin(item, deadlineValue);
    });

    if (sort === 'newest') list.sort(function (a, b) { return text(b.created_at).localeCompare(text(a.created_at)); });
    else if (sort === 'title') list.sort(function (a, b) { return text(a.title).localeCompare(text(b.title)); });
    else list.sort(function (a, b) {
      var ad = a.deadline ? String(a.deadline).slice(0, 10) : '9999-12-31';
      var bd = b.deadline ? String(b.deadline).slice(0, 10) : '9999-12-31';
      return ad.localeCompare(bd);
    });

    if (el('loading-state')) el('loading-state').hidden = true;
    if (el('total-results')) el('total-results').textContent = list.length + ' opportunit' + (list.length === 1 ? 'y' : 'ies') + ' found';
    if (el('empty-state')) el('empty-state').hidden = list.length > 0;
    if (!el('results-grid')) return;
    el('results-grid').innerHTML = list.map(function (item) {
      var id = Number(item.id);
      var isSaved = !!saved[id];
      var deadlineLabel = item.deadline ? U.day(item.deadline) : 'No deadline listed';
      var summary = text(item.description).trim();
      if (summary.length > 155) summary = summary.slice(0, 152) + '…';
      return '<article class="opportunity-card h-full flex flex-col justify-between gap-gutter-md p-gutter-lg rounded-md border border-light-border d-border bg-light-surface-card d-bg-card">' +
        '<div class="flex flex-col gap-gutter-md">' +
          '<header class="flex items-start justify-between gap-gutter-sm"><div class="min-w-0"><p class="font-label text-label-sm text-light-primary d-text-primary">' + U.esc(item.category_name || 'Opportunity') + '</p>' +
          '<h2 class="font-title text-title-md">' + U.esc(item.title) + '</h2><p class="font-body text-body-md text-light-on-surface-muted d-text-muted">' + U.esc(item.organization) + '</p></div>' +
          '<button type="button" data-action="toggleSave" data-args="[' + id + ']" aria-pressed="' + isSaved + '" aria-label="' + (isSaved ? 'Remove saved opportunity' : 'Save opportunity') + '" title="' + (isSaved ? 'Remove saved opportunity' : 'Save opportunity') + '" class="w-10 h-10 rounded cursor-pointer shrink-0"><span class="material-symbols-outlined">' + (isSaved ? 'bookmark_added' : 'bookmark_border') + '</span></button></header>' +
          '<p class="font-body text-body-md text-light-on-surface-muted d-text-muted">' + U.esc(item.location || 'Location not specified') + ' • ' + U.esc(deadlineLabel) + '</p>' +
          (summary ? '<p class="font-body text-body-md text-light-on-surface d-text-surface">' + U.esc(summary) + '</p>' : '') +
        '</div>' +
        '<button type="button" data-action="openDetailsModal" data-args="[' + id + ']" class="min-h-44 px-gutter-md rounded border border-light-border d-border cursor-pointer">View Details</button>' +
      '</article>';
    }).join('');
  }

  A.applyFilters = function () { render(); };
  A.syncCategoryAndFilter = function (value) {
    selectedCategory = !value || value === 'All' || value === 'all' ? 'all' : String(value);
    var select = el('m-filter-category');
    if (select) select.value = selectedCategory;
    renderCategoryChips();
    render();
  };
  A.openMobileFilterDrawer = function () { if (el('mobile-filter-drawer')) el('mobile-filter-drawer').hidden = false; };
  A.closeMobileFilterDrawer = function () { if (el('mobile-filter-drawer')) el('mobile-filter-drawer').hidden = true; };
  A.applyMobileFilters = function () {
    selectedCategory = el('m-filter-category') ? el('m-filter-category').value : 'all';
    if (!selectedCategory || selectedCategory === 'All') selectedCategory = 'all';
    renderCategoryChips();
    A.closeMobileFilterDrawer();
    render();
  };
  A.openDetailsModal = function (id) {
    var item = opportunities.find(function (opportunity) { return String(opportunity.id) === String(id); });
    if (!item) return;
    el('modal-badge').textContent = [item.category_name, item.location].filter(Boolean).join(' • ');
    el('modal-title').textContent = item.title || 'Opportunity details';
    el('modal-subtitle').textContent = (item.organization || '') + (item.deadline ? ' — Deadline: ' + U.day(item.deadline) : '');
    el('modal-body').textContent = (item.description || 'No description provided.') + (item.eligibility ? '\n\nEligibility: ' + item.eligibility : '') + (item.skills ? '\n\nSkills: ' + item.skills : '');
    el('modal-continue-link').href = 'campushub_opportunity_details.html?id=' + encodeURIComponent(item.id);
    el('modal-overlay').hidden = false;
  };
  A.closeModal = function () { if (el('modal-overlay')) el('modal-overlay').hidden = true; };
  A.toggleSave = function (id) {
    if (!API.getToken()) return U.login();
    var numericId = Number(id);
    if (!numericId || !opportunities.some(function (item) { return Number(item.id) === numericId; })) return;
    var wasSaved = !!saved[numericId];
    var request = wasSaved ? API.unsaveOpportunity(numericId) : API.saveOpportunity(numericId);
    request.then(function (res) {
      if (res.status === 401) return U.login();
      if (!res.ok) {
        setEmpty('Unable to update saved opportunities', res.error || 'Please try again.');
        return;
      }
      if (wasSaved) delete saved[numericId]; else saved[numericId] = true;
      render();
    }).catch(function () { setEmpty('Unable to update saved opportunities', 'The server could not complete this request. Please try again.'); });
  };

  if (el('loading-state')) el('loading-state').hidden = false;
  API.getOpportunities({ limit: 100 }).then(function (res) {
    if (el('loading-state')) el('loading-state').hidden = true;
    if (!res.ok) {
      setEmpty('Opportunities could not be loaded', res.error || 'Please check that the server is running and try again.');
      return;
    }
    opportunities = Array.isArray(res.data) ? res.data : [];
    fillFilters();
    if (!opportunities.length) {
      setEmpty('No opportunities available', 'There are currently no published opportunities. Please check again later.');
      render();
      return;
    }
    render();
    if (API.getToken()) {
      API.getSaved().then(function (savedRes) {
        if (!savedRes.ok) return;
        (Array.isArray(savedRes.data) ? savedRes.data : []).forEach(function (item) { saved[Number(item.id)] = true; });
        render();
      });
    }
  }).catch(function () {
    if (el('loading-state')) el('loading-state').hidden = true;
    setEmpty('Opportunities could not be loaded', 'A connection problem occurred. Please refresh the page and try again.');
  });
})();
