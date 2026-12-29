/* CampusHub — Admin category management */
(function () {
  'use strict';
  var API = window.CampusHubAPI, U = window.UI;
  var A = window.CampusHubActions = window.CampusHubActions || {};
  var root = document.getElementById('admin-root'), rows = [], search = '';
  var inputClass = 'w-full p-2 rounded border border-light-border d-border bg-light-surface-card d-bg-card';
  var buttonClass = 'type="button" class="px-3 py-2 rounded border border-light-border d-border font-label text-label-md"';
  function esc(v) { return U.esc(v == null ? '' : v); }
  function notice(text, error) { var el = document.getElementById('category-message'); if (el) { el.textContent = text; el.className = error ? 'text-error' : 'text-light-primary d-text-primary'; } }
  function admin(next) { API.me().then(function (r) { if (!r.ok || !r.user || r.user.role !== 'admin') return U.login(); if (window.CampusHubHydrateUser) window.CampusHubHydrateUser(r.user); next(); }); }
  root.innerHTML = '<div><h2 class="font-headline text-title-lg">Opportunity categories</h2><p class="text-light-on-surface-muted d-text-muted">Create and maintain the categories used to organize opportunities.</p></div><div id="category-message" role="status" aria-live="polite"></div><form id="category-add" class="flex flex-col sm-flex-row gap-2"><input name="name" required maxlength="120" placeholder="Enter a category name" class="' + inputClass + '"><button type="submit" class="px-4 py-2 rounded bg-light-primary d-bg-primary text-light-on-primary d-text-on-primary">Add category</button></form><input id="category-search" type="search" placeholder="Search categories" class="' + inputClass + '"><p id="category-count" class="font-label text-label-md text-light-on-surface-muted d-text-muted"></p><div id="category-list" class="flex flex-col gap-3"></div>';
  var form = document.getElementById('category-add'), list = document.getElementById('category-list');
  function render() {
    var filtered = rows.filter(function (c) { return String(c.name || '').toLowerCase().indexOf(search) !== -1; });
    document.getElementById('category-count').textContent = filtered.length + ' categories';
    list.innerHTML = filtered.map(function (c) {
      var count = Number(c.opportunity_count || 0), status = c.status || 'active';
      return '<article class="p-gutter-md rounded-md border border-light-border d-border bg-light-surface-card d-bg-card flex flex-col sm-flex-row sm-items-center justify-between gap-3"><div class="min-w-0"><strong>' + esc(c.name) + '</strong><p class="text-light-on-surface-muted d-text-muted">' + count + ' opportunities • ' + esc(status.toUpperCase()) + '</p></div><div class="flex flex-wrap gap-2"><button ' + buttonClass + ' data-action="renameCategory" data-args="[' + Number(c.id) + ']">Rename</button><button ' + buttonClass + ' data-action="toggleCategory" data-args="[' + Number(c.id) + ']">' + (status === 'active' ? 'Deactivate' : 'Activate') + '</button><button ' + buttonClass + ' data-action="deleteCategory" data-args="[' + Number(c.id) + ']">Delete</button></div></article>';
    }).join('') || '<p class="p-gutter-lg rounded border border-light-border d-border">No categories found.</p>';
  }
  function load() {
    API.getCategories().then(function (r) { if (!r.ok) { notice(r.error || 'Categories could not be loaded.', true); return; } rows = r.data || []; render(); });
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault(); var name = form.elements.name.value.trim(); if (!name) return;
    API.request('/categories', { method: 'POST', body: { name: name } }).then(function (r) {
      if (!r.ok) { notice(r.error || 'Category could not be added.', true); return; }
      form.reset(); notice('Category added successfully.'); load();
    });
  });
  A.renameCategory = function (id) {
    var c = rows.find(function (x) { return Number(x.id) === Number(id); }); if (!c) return;
    var name = window.prompt('Enter the new category name:', c.name); if (name === null) return; name = name.trim();
    if (!name || name === c.name) return;
    API.request('/categories/' + encodeURIComponent(id), { method: 'PUT', body: { name: name } }).then(function (r) { if (!r.ok) return notice(r.error || 'Category could not be renamed.', true); notice('Category renamed.'); load(); });
  };
  A.toggleCategory = function (id) {
    var c = rows.find(function (x) { return Number(x.id) === Number(id); }); if (!c) return;
    var status = c.status === 'active' ? 'inactive' : 'active';
    API.request('/categories/' + encodeURIComponent(id), { method: 'PUT', body: { status: status } }).then(function (r) { if (!r.ok) return notice(r.error || 'Category status could not be changed.', true); notice('Category status updated.'); load(); });
  };
  A.deleteCategory = function (id) {
    var c = rows.find(function (x) { return Number(x.id) === Number(id); }); if (!c) return;
    if (Number(c.opportunity_count || 0) > 0) { notice('This category has published opportunities. Move or unpublish those opportunities before deleting it.', true); return; }
    if (!window.confirm('Delete category "' + c.name + '"? This cannot be undone.')) return;
    API.request('/categories/' + encodeURIComponent(id), { method: 'DELETE' }).then(function (r) { if (!r.ok) return notice(r.error || 'Category could not be deleted. It may still be assigned to a draft or closed opportunity.', true); notice('Category deleted.'); load(); });
  };
  document.getElementById('category-search').addEventListener('input', function (e) { search = e.target.value.toLowerCase().trim(); render(); });
  A.openMobileSidebar = function () { var el = document.getElementById('mobile-sidebar'); if (el) el.hidden = false; };
  A.closeMobileSidebar = function () { var el = document.getElementById('mobile-sidebar'); if (el) el.hidden = true; };
  admin(load);
})();
