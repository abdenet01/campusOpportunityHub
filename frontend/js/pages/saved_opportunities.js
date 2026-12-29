/* CampusHub — Saved opportunities (live API data) */
(function () {
  'use strict';
  var API = window.CampusHubAPI, U = window.UI, savedOpportunities = [], onlyRecent = false, removed = [], busy = {};
  function el(id) { return document.getElementById(id); }
  function esc(v) { return U.esc(v == null ? '' : v); }
  function day(v) { return v ? new Date(String(v).slice(0,10) + 'T00:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}) : 'Not specified'; }
  function norm(v) { return String(v || '').toLowerCase().trim().replace(/s$/, ''); }
  function matches(a,b) { return norm(a) === norm(b); }
  function showError(message) { var grid=el('saved-grid'); if(grid) grid.innerHTML='<p class="text-error">'+esc(message)+'</p>'; }
  function filteredItems() {
    var q=(el('saved-search')?.value||'').trim().toLowerCase(), cat=el('filter-category')?.value||'all', org=el('filter-org')?.value||'all', deadline=el('filter-deadline')?.value||'all', sort=el('sort-saved')?.value||'recent';
    return savedOpportunities.filter(function (o) {
      var hay=[o.title,o.organization,o.category_name,o.location,o.description,o.eligibility,o.skills].join(' ').toLowerCase();
      if(q && hay.indexOf(q)<0) return false;
      if(cat!=='all' && !matches(o.category_name,cat)) return false;
      if(org!=='all' && o.organization!==org) return false;
      if(deadline==='soon' && !o.closingSoon) return false;
      if(deadline==='jan' && o.deadlineBucket!=='jan') return false;
      if(deadline==='feb' && !['feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].includes(o.deadlineBucket)) return false;
      if(onlyRecent && o.savedDaysAgo>7) return false;
      return true;
    }).sort(function(a,b){
      if(sort==='deadline') return (a.deadline||'9999').localeCompare(b.deadline||'9999');
      if(sort==='title') return a.title.localeCompare(b.title);
      if(sort==='org') return a.organization.localeCompare(b.organization);
      return a.savedDaysAgo-b.savedDaysAgo;
    });
  }
  function render() {
    var count=savedOpportunities.length, items=filteredItems(), grid=el('saved-grid'), empty=el('empty-state');
    if(el('total-saved-text')) el('total-saved-text').textContent=count+' Saved';
    if(el('sidebar-saved-count')) el('sidebar-saved-count').textContent=String(count);
    if(el('total-saved-badge')) el('total-saved-badge').textContent=String(count);
    if(el('results-summary')) el('results-summary').textContent='Showing '+items.length+' of '+count+' saved';
    if(!grid) return;
    if(!items.length){ grid.innerHTML=''; if(empty) empty.removeAttribute('hidden');
      if(el('empty-title')) el('empty-title').textContent=count?'No matching saved opportunities':'No saved opportunities yet';
      if(el('empty-desc')) el('empty-desc').textContent=count?'Try changing your search or filters.':'Save opportunities from Explore Opportunities to keep them here.';
      return;
    }
    if(empty) empty.setAttribute('hidden','');
    grid.innerHTML=items.map(function(o){
      var left=o.deadline ? (new Date(String(o.deadline).slice(0,10)+'T00:00:00').getTime()-Date.now())/86400000 : Infinity;
      var badge=left>=0&&left<=21?'<span class="px-2 py-1 rounded-full font-label text-label-sm">Closing soon</span>':'';
      return '<article class="h-full flex flex-col justify-between p-gutter-lg rounded-md border border-light-border d-border bg-light-surface-card d-bg-card gap-gutter-md">'+
        '<div class="flex flex-col gap-gutter-md"><header class="flex items-start justify-between gap-gutter-sm"><div class="min-w-0"><h2 class="font-title text-title-md">'+esc(o.title)+'</h2><p class="font-label text-label-md text-light-on-surface-muted d-text-muted">'+esc(o.organization)+'</p></div>'+
        '<button type="button" data-action="removeSaved" data-args="['+JSON.stringify(String(o.id))+']" aria-label="Remove saved opportunity" class="p-2">Remove</button></header>'+
        '<div class="flex flex-wrap gap-2"><span class="px-2 py-1 rounded-full bg-light-surface-elevated d-bg-elevated">'+esc(o.category_name||'Opportunity')+'</span>'+badge+'</div>'+
        '<p class="text-body-md text-light-on-surface-muted d-text-muted">'+esc(o.location||'Location not specified')+'</p><p class="text-body-sm">Deadline: '+esc(day(o.deadline))+'</p></div>'+
        '<footer class="flex flex-wrap gap-2"><a class="flex-1 min-h-44 px-3 rounded border border-light-border inline-flex items-center justify-center" href="campushub_opportunity_details.html?id='+encodeURIComponent(o.id)+'">View Details</a>'+
        '<a class="flex-1 min-h-44 px-3 rounded bg-light-primary text-light-on-primary inline-flex items-center justify-center" href="campushub_application_questionnaire.html?id='+encodeURIComponent(o.id)+'">Prepare Application</a></footer></article>';
    }).join('');
  }
  function removeSaved(id) {
    id=String(id); if(busy[id]) return;
    var index=savedOpportunities.findIndex(function(o){return String(o.id)===id;}); if(index<0) return;
    busy[id]=true; var item=savedOpportunities[index];
    API.unsaveOpportunity(id).then(function(res){
      if(!res.ok){ alert(res.error||'Could not remove this saved opportunity.'); return; }
      savedOpportunities.splice(index,1); removed.push({item:item,index:index});
      if(el('remove-toast-text')) el('remove-toast-text').textContent='Removed “'+item.title+'” from saved opportunities.';
      if(el('remove-toast')) el('remove-toast').removeAttribute('hidden'); render();
    }).catch(function(){alert('A network error occurred. Please try again.');}).finally(function(){delete busy[id];});
  }
  function undoLastRemove(){ var last=removed.pop(); if(!last) return;
    API.saveOpportunity(last.item.id).then(function(res){ if(!res.ok){removed.push(last);alert(res.error||'Could not restore the saved opportunity.');return;} savedOpportunities.splice(Math.min(last.index,savedOpportunities.length),0,last.item); render(); if(!removed.length&&el('remove-toast')) el('remove-toast').setAttribute('hidden',''); });
  }
  function toggleRecentlySaved(){onlyRecent=!onlyRecent;var b=el('btn-recently-saved');if(b){b.setAttribute('aria-pressed',String(onlyRecent));b.classList.toggle('bg-light-primary',onlyRecent);b.classList.toggle('d-bg-primary',onlyRecent);}render();}
  function resetFilters(){['saved-search','filter-category','filter-org','filter-deadline'].forEach(function(id){if(el(id))el(id).value=id==='saved-search'?'':'all';});if(el('sort-saved'))el('sort-saved').value='recent';onlyRecent=false;render();}
  ['saved-search','filter-category','filter-org','filter-deadline','sort-saved'].forEach(function(id){if(el(id))el(id).addEventListener(id==='saved-search'?'input':'change',render);});
  function openMobileSidebar(){if(el('mobile-sidebar-overlay'))el('mobile-sidebar-overlay').removeAttribute('hidden');}
  function closeMobileSidebar(){if(el('mobile-sidebar-overlay'))el('mobile-sidebar-overlay').setAttribute('hidden','');}
  function openQuickModal(title,body){if(el('modal-title'))el('modal-title').textContent=title;if(el('modal-body'))el('modal-body').textContent=body;if(el('modal-overlay'))el('modal-overlay').removeAttribute('hidden');}
  function closeQuickModal(){if(el('modal-overlay'))el('modal-overlay').setAttribute('hidden','');}
  window.CampusHubActions=window.CampusHubActions||{};
  Object.assign(window.CampusHubActions,{removeSaved:removeSaved,undoLastRemove:undoLastRemove,toggleRecentlySaved:toggleRecentlySaved,resetFilters:resetFilters,openMobileSidebar:openMobileSidebar,closeMobileSidebar:closeMobileSidebar,openQuickModal:openQuickModal,closeQuickModal:closeQuickModal});
  if(!API||!API.getToken()){location.href='campushub_student_login.html';return;}
  API.getSaved().then(function(res){if(res.status===401){API.clearSession();location.href='campushub_student_login.html';return;}if(!res.ok){showError(res.error||'Saved opportunities could not be loaded.');return;}
    savedOpportunities=(res.data||[]).map(function(o){var date=o.saved_at?new Date(String(o.saved_at).replace(' ','T')):new Date();return Object.assign({},o,{savedDaysAgo:Math.max(0,Math.floor((Date.now()-date.getTime())/86400000)),deadlineBucket:o.deadline?String(o.deadline).slice(5,7):''});});render();
  }).catch(function(){showError('A network error occurred while loading saved opportunities.');});
})();
