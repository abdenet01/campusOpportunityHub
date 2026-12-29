/* CampusHub — Admin opportunity management */
(function () {
  'use strict';
  var API = window.CampusHubAPI, U = window.UI;
  var A = window.CampusHubActions = window.CampusHubActions || {};
  var root = document.getElementById('admin-root');
  var rows = [], cats = [], editing = null, search = '', statusFilter = 'all', categoryFilter = 'all';
  var inputClass = 'w-full p-2 rounded border border-light-border d-border bg-light-surface-card d-bg-card';
  var buttonClass = 'type="button" class="px-3 py-2 rounded border border-light-border d-border font-label text-label-md"';
  function esc(v) { return U.esc(v == null ? '' : v); }
  function message(text, error) { var el = document.getElementById('admin-message'); if (el) { el.textContent = text; el.className = error ? 'text-error' : 'text-light-primary d-text-primary'; } }
  function requireAdmin(next) { API.me().then(function (r) { if (!r.ok || !r.user || r.user.role !== 'admin') return U.login(); if (window.CampusHubHydrateUser) window.CampusHubHydrateUser(r.user); next(); }); }
  root.innerHTML = '<div class="flex flex-wrap items-center justify-between gap-3"><div><h2 class="font-headline text-title-lg">Opportunity inventory</h2><p class="text-light-on-surface-muted d-text-muted">Search, edit, publish, or remove opportunities.</p></div><a href="campushub_create_new_opportunity.html" class="px-4 py-2 rounded bg-light-primary d-bg-primary text-light-on-primary d-text-on-primary">+ Add opportunity</a></div>' +
    '<div id="admin-message" role="status" aria-live="polite"></div><div class="grid grid-cols-1 md-grid-cols-3 gap-2"><input id="opp-search" type="search" placeholder="Search title, organization, or location" class="' + inputClass + '"><select id="opp-status" class="' + inputClass + '"><option value="all">All statuses</option><option value="published">Published</option><option value="draft">Draft</option><option value="closed">Closed</option><option value="expired">Expired</option></select><select id="opp-category" class="' + inputClass + '"><option value="all">All categories</option></select></div>' +
    '<p id="opp-count" class="font-label text-label-md text-light-on-surface-muted d-text-muted"></p><form id="opp-edit" hidden class="p-gutter-lg rounded-md border border-light-border d-border bg-light-surface-card d-bg-card flex flex-col gap-3"></form><div id="opp-list" class="flex flex-col gap-3"></div>';
  var form = document.getElementById('opp-edit'), list = document.getElementById('opp-list');
  function render() {
    var filtered = rows.filter(function (o) {
      var hay = [o.title, o.organization, o.location].join(' ').toLowerCase();
      return (!search || hay.indexOf(search) !== -1) && (statusFilter === 'all' || o.status === statusFilter) && (categoryFilter === 'all' || String(o.category_id || '') === categoryFilter);
    });
    document.getElementById('opp-count').textContent = 'Showing ' + filtered.length + ' of ' + rows.length + ' opportunities';
    list.innerHTML = filtered.map(function (o) {
      var status = String(o.status || 'draft');
      return '<article class="p-gutter-md rounded-md border border-light-border d-border bg-light-surface-card d-bg-card flex flex-col md-flex-row md-items-center justify-between gap-3"><div class="min-w-0"><strong>' + esc(o.title) + '</strong><p class="text-light-on-surface-muted d-text-muted">' + esc(o.organization) + ' • ' + esc(o.category_name || 'Uncategorized') + (o.location ? ' • ' + esc(o.location) : '') + '</p><span class="font-label text-label-sm">' + esc(status.toUpperCase()) + '</span></div><div class="flex flex-wrap gap-2"><button ' + buttonClass + ' data-action="editOpportunity" data-args="[' + Number(o.id) + ']">Edit</button><button ' + buttonClass + ' data-action="toggleOpportunity" data-args="[' + Number(o.id) + ']">' + (status === 'published' ? 'Unpublish' : 'Publish') + '</button><button ' + buttonClass + ' data-action="deleteOpportunity" data-args="[' + Number(o.id) + ']">Delete</button></div></article>';
    }).join('') || '<p class="p-gutter-lg rounded border border-light-border d-border">No opportunities match these filters.</p>';
  }
  function load() {
    Promise.all([API.getOpportunities({ all: 'true', limit: 100, sort: 'newest' }), API.getCategories()]).then(function (results) {
      if (!results[0].ok) { message(results[0].error || 'Opportunities could not be loaded.', true); return; }
      if (!results[1].ok) { message(results[1].error || 'Categories could not be loaded.', true); return; }
      rows = results[0].data || []; cats = results[1].data || [];
      document.getElementById('opp-category').innerHTML = '<option value="all">All categories</option>' + cats.map(function (c) { return '<option value="' + Number(c.id) + '">' + esc(c.name) + '</option>'; }).join('');
      render();
    });
  }
  function field(name, label, value, type, required) {
    return '<label class="flex flex-col gap-1">' + label + '<input class="' + inputClass + '" name="' + name + '" type="' + (type || 'text') + '" value="' + esc(value || '') + '" ' + (required ? 'required' : '') + '></label>';
  }

A.editOpportunity = function (id) {
  var o = rows.find(function (x) { return Number(x.id) === Number(id); });
  if (!o) return;

  editing = Number(id);

  function requirementField(name, label, value) {
    return '<label class="flex flex-col gap-1">' + label +
      '<select name="' + name + '" class="' + inputClass + '">' +
      '<option value="none" ' + (value === 'none' ? 'selected' : '') + '>Not required</option>' +
      '<option value="optional" ' + (value === 'optional' ? 'selected' : '') + '>Optional</option>' +
      '<option value="required" ' + (value === 'required' ? 'selected' : '') + '>Required</option>' +
      '</select></label>';
  }

  form.innerHTML =
    '<h3 class="font-headline text-title-md">Edit opportunity</h3>' +

    field('title', 'Title', o.title, 'text', true) +
    field('organization', 'Organization', o.organization, 'text', true) +

    '<label class="flex flex-col gap-1">Category<select name="category_id" class="' + inputClass + '">' +
    cats.map(function (c) {
      return '<option value="' + Number(c.id) + '" ' +
        (Number(c.id) === Number(o.category_id) ? 'selected' : '') +
        '>' + esc(c.name) + '</option>';
    }).join('') +
    '</select></label>' +

    field('location', 'Location', o.location) +
    field('opportunity_type', 'Opportunity type', o.opportunity_type) +
    field('deadline', 'Deadline', o.deadline ? String(o.deadline).slice(0, 10) : '', 'date') +
    field('stipend', 'Stipend', o.stipend) +
    field('apply_url', 'Application URL', o.apply_url, 'url') +
    field('source_url', 'Source URL', o.source_url, 'url') +

    '<label class="flex flex-col gap-1">Logo image' +
    '<input type="file" name="logo" accept="image/jpeg,image/png,image/webp" class="' + inputClass + '">' +
    (o.logo_url ? '<span class="text-sm">Current logo: <img src="' + esc(o.logo_url) + '" alt="Current opportunity logo" style="max-width:100px;max-height:100px;object-fit:contain"></span>' : '') +
    '</label>' +

    '<label class="flex flex-col gap-1">Description<textarea name="description" required class="' + inputClass + '" rows="5">' + esc(o.description) + '</textarea></label>' +

    '<label class="flex flex-col gap-1">Benefits<textarea name="benefits" class="' + inputClass + '" rows="3">' + esc(o.benefits) + '</textarea></label>' +

    '<label class="flex flex-col gap-1">Eligibility<textarea name="eligibility" class="' + inputClass + '" rows="3">' + esc(o.eligibility) + '</textarea></label>' +

    '<label class="flex flex-col gap-1">Academic requirements<textarea name="academic_requirements" class="' + inputClass + '" rows="3">' + esc(o.academic_requirements) + '</textarea></label>' +

    '<label class="flex flex-col gap-1">Restrictions<textarea name="restrictions" class="' + inputClass + '" rows="3">' + esc(o.restrictions) + '</textarea></label>' +

    '<label class="flex flex-col gap-1">Skills<textarea name="skills" class="' + inputClass + '" rows="2">' + esc(o.skills) + '</textarea></label>' +

    '<label class="flex flex-col gap-1">Instructions<textarea name="instructions" class="' + inputClass + '" rows="3">' + esc(o.instructions) + '</textarea></label>' +

    requirementField('cv_requirement', 'CV requirement', o.cv_requirement) +
    requirementField('certificates_requirement', 'Certificates requirement', o.certificates_requirement) +
    requirementField('portfolio_requirement', 'Portfolio requirement', o.portfolio_requirement) +
    requirementField('supporting_documents_requirement', 'Supporting documents requirement', o.supporting_documents_requirement) +

    '<div class="flex flex-wrap gap-2">' +
    '<button type="submit" class="px-4 py-2 rounded bg-light-primary d-bg-primary text-light-on-primary d-text-on-primary">Save changes</button>' +
    '<button type="button" data-action="cancelOpportunityEdit" class="px-4 py-2 rounded border border-light-border d-border">Cancel</button>' +
    '</div>';

  form.hidden = false;
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

  A.cancelOpportunityEdit = function () { form.hidden = true; editing = null; };
  A.toggleOpportunity = function (id) {
    var o = rows.find(function (x) { return Number(x.id) === Number(id); }); if (!o) return;
    var next = o.status === 'published' ? 'draft' : 'published';
    if (!window.confirm((next === 'published' ? 'Publish' : 'Unpublish') + ' "' + o.title + '"?')) return;
    API.updateOpportunity(id, { status: next }).then(function (r) { if (!r.ok) return message(r.error || 'Status could not be changed.', true); message('Opportunity status updated.'); load(); });
  };
  A.deleteOpportunity = function (id) {
    var o = rows.find(function (x) { return Number(x.id) === Number(id); }); if (!o) return;
    if (!window.confirm('Delete "' + o.title + '"? This may also remove related saved items and applications. This cannot be undone.')) return;
    API.deleteOpportunity(id).then(function (r) { if (!r.ok) return message(r.error || 'Opportunity could not be deleted.', true); message('Opportunity deleted.'); load(); });
  };
  form.addEventListener('submit', function (e) {
    e.preventDefault(); if (!editing) return;
    var payload = Object.fromEntries(new FormData(form).entries());
    payload.category_id = payload.category_id ? Number(payload.category_id) : null;
    API.updateOpportunity(editing, payload).then(function (r) { if (!r.ok) return message(r.error || 'Changes could not be saved.', true); form.hidden = true; editing = null; message('Opportunity updated successfully.'); load(); });
  });
  document.getElementById('opp-search').addEventListener('input', function (e) { search = e.target.value.toLowerCase().trim(); render(); });
  document.getElementById('opp-status').addEventListener('change', function (e) { statusFilter = e.target.value; render(); });
  document.getElementById('opp-category').addEventListener('change', function (e) { categoryFilter = e.target.value; render(); });
  A.openMobileSidebar = function () { var el = document.getElementById('mobile-sidebar'); if (el) el.hidden = false; };
  A.closeMobileSidebar = function () { var el = document.getElementById('mobile-sidebar'); if (el) el.hidden = true; };
  requireAdmin(load);
})();
