
/* CampusHub — Student dashboard (live API data) */
(function () {
  'use strict';

  var API = window.CampusHubAPI;
  var U = window.UI;

  function el(id) {
    return document.getElementById(id);
  }

  function setText(id, value) {
    var n = el(id);
    if (n) n.textContent = value == null ? '' : String(value);
  }

  function esc(value) {
    return U.esc(value == null ? '' : value);
  }

  function day(value) {
    return value
      ? new Date(String(value).slice(0, 10) + 'T00:00:00')
          .toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric'
          })
      : 'Not specified';
  }

  function error(id, message) {
    var n = el(id);

    if (n) {
      n.innerHTML =
        '<li class="text-error">' + esc(message) + '</li>';
    }
  }

  // ==========================================
  // SAVED OPPORTUNITIES
  // ==========================================

  function renderSaved(items) {
    setText('stat-saved', items.length);

    var grid = el('dashboard-saved-grid');
    if (!grid) return;

    if (!items.length) {
      grid.innerHTML =
        '<p class="text-light-on-surface-muted d-text-muted">' +
        'No saved opportunities yet. Explore and bookmark opportunities to see them here.' +
        '</p>';
      return;
    }

    grid.innerHTML = items.slice(0, 3).map(function (o) {
      return (
        '<article class="p-gutter-lg rounded-md border border-light-border d-border bg-light-surface-card d-bg-card flex flex-col gap-gutter-sm">' +
          '<h3 class="font-title text-title-md">' +
            esc(o.title) +
          '</h3>' +
          '<p class="text-body-md text-light-on-surface-muted d-text-muted">' +
            esc(o.organization) +
          '</p>' +
          '<a href="campushub_opportunity_details.html?id=' +
            encodeURIComponent(o.id) +
          '">View Details</a>' +
        '</article>'
      );
    }).join('');
  }

  // ==========================================
  // APPLICATION ACTIVITY
  // ==========================================

  function renderApplications(items) {
    var started = items.filter(function (a) {
      return a.status === 'draft' || a.status === 'ready_to_apply';
    }).length;

    var done = items.filter(function (a) {
      return a.status === 'applied';
    }).length;

    setText('stat-applications-started', started);
    setText('stat-applications-completed', done);

    var list = el('dashboard-application-activity');
    if (!list) return;

    list.innerHTML = items.slice(0, 4).map(function (a) {
      return (
        '<li class="p-gutter-md rounded border border-light-border d-border">' +
          '<span class="font-title text-title-md">' +
            esc(a.title) +
          '</span>' +
          '<span class="block text-body-md text-light-on-surface-muted d-text-muted">' +
            esc(a.status.replace(/_/g, ' ')) +
          '</span>' +
        '</li>'
      );
    }).join('') ||
    '<li class="text-light-on-surface-muted d-text-muted">No application activity yet.</li>';
  }

  // ==========================================
  // UPCOMING DEADLINES
  // ==========================================

  function renderDeadlines(items) {
    var now = new Date();

    var upcoming = items.filter(function (o) {
      if (!o.deadline) return false;

      var d = new Date(
        String(o.deadline).slice(0, 10) + 'T23:59:59'
      );

      return d >= now;
    }).sort(function (a, b) {
      return String(a.deadline).localeCompare(String(b.deadline));
    });

    setText('stat-deadlines', upcoming.length);

    var list = el('dashboard-deadlines');

    if (list) {
      list.innerHTML = upcoming.slice(0, 4).map(function (o) {
        return (
          '<li class="p-gutter-md rounded border border-light-border d-border">' +
            '<a href="campushub_opportunity_details.html?id=' +
              encodeURIComponent(o.id) +
              '" class="font-title text-title-md">' +
              esc(o.title) +
            '</a>' +
            '<span class="block text-body-md text-light-on-surface-muted d-text-muted">' +
              esc(o.organization) + ' · ' + esc(day(o.deadline)) +
            '</span>' +
          '</li>'
        );
      }).join('') ||
      '<li class="text-light-on-surface-muted d-text-muted">No upcoming deadlines found.</li>';
    }
  }

  // ==========================================
  // NOTIFICATIONS
  // ==========================================

  function renderNotifications(items) {
  items = Array.isArray(items) ? items : [];

  var unread = items.filter(function (n) {
    return !n.read_at;
  }).length;

  // Update sidebar count.
  setText('sidebar-notif-count', unread);

  // Update header badge.
  var headerBadge = el('header-notif-count');

  if (headerBadge) {
    headerBadge.textContent = unread > 99 ? '99+' : String(unread);
    headerBadge.hidden = unread === 0;
  }

  // Display notifications.
  var list = el('notif-list');

  if (list) {
    list.innerHTML = items.slice(0, 4).map(function (n) {
      return (
        '<li class="notif-item p-gutter-md rounded border border-light-border d-border">' +
          esc(n.message || n.title || 'Notification') +
        '</li>'
      );
    }).join('') ||
    '<li class="text-light-on-surface-muted d-text-muted">No notifications.</li>';
  }
}
  // ==========================================
  // MY SUBMITTED OPPORTUNITIES
  // ==========================================

  function renderSubmissions(items) {
    var list = el('dashboard-submissions');

    if (!list) return;

    items = Array.isArray(items) ? items : [];

    if (!items.length) {
      list.innerHTML =
        '<li class="text-light-on-surface-muted d-text-muted">' +
        'You have not submitted any opportunities yet.' +
        '</li>';
      return;
    }

    list.innerHTML = items.map(function (s) {
      var status = String(s.status || 'pending').toLowerCase();

      var statusClass = status === 'approved'
        ? 'text-success'
        : status === 'rejected'
          ? 'text-error'
          : 'text-light-on-surface-muted d-text-muted';

      return (
        '<li class="p-gutter-md rounded border border-light-border d-border">' +

          '<div class="flex flex-col gap-1">' +

            '<strong class="font-title text-title-md">' +
              esc(s.title || 'Untitled opportunity') +
            '</strong>' +

            '<span class="text-body-md text-light-on-surface-muted d-text-muted">' +
              esc(s.organization || '') +
            '</span>' +

            '<span class="font-label text-label-md ' + statusClass + '">' +
              'Status: ' +
              esc(status.charAt(0).toUpperCase() + status.slice(1)) +
            '</span>' +

            (s.reviewer_note
              ? '<p class="text-body-md text-light-on-surface-muted d-text-muted">' +
                  'Admin note: ' + esc(s.reviewer_note) +
                '</p>'
              : '') +

            '<small class="text-light-on-surface-muted d-text-muted">' +
              'Submitted: ' + esc(day(s.created_at)) +
            '</small>' +

          '</div>' +

        '</li>'
      );
    }).join('');
  }

  // ==========================================
  // STUDENT PROFILE
  // ==========================================

  function loadProfile() {
    return API.getProfile().then(function (r) {
      if (r.status === 401) {
        API.clearSession();
        location.href = 'campushub_student_login.html';
        return;
      }

      if (!r.ok || !r.data) return;

      var p = r.data;
      var name = p.full_name || p.name || '';

      if (window.CampusHubHydrateUser) {
        window.CampusHubHydrateUser(p);
      }

      setText(
        'dashboard-welcome',
        name ? 'Welcome back, ' + name + '!' : 'Welcome back!'
      );

      var fields = [
        p.full_name || p.name,
        p.email,
        p.university,
        p.major,
        p.skills,
        p.bio
      ];

      var pct = Math.round(
        fields.filter(function (v) {
          return String(v || '').trim();
        }).length / fields.length * 100
      );

      setText('profile-completion-value', pct + '% Complete');

      if (el('profile-completion-bar')) {
        el('profile-completion-bar').style.width = pct + '%';
      }
    });
  }

  // ==========================================
  // MARK NOTIFICATIONS AS READ
  // ==========================================

  function markAllRead() {
  API.markAllNotificationsRead().then(function (r) {
    if (!r.ok) {
      alert(r.error || 'Could not update notifications.');
      return;
    }

    // Refresh notifications and both badge counts.
    API.getNotifications().then(function (result) {
      if (result.ok) {
        renderNotifications(result.data || []);
      }
    });
  }).catch(function (error) {
    console.error('Unable to mark notifications as read:', error);
    alert('Could not update notifications.');
  });
}

  // ==========================================
  // MODALS AND MOBILE SIDEBAR
  // ==========================================

  function openMobileSidebar() {
    if (el('mobile-sidebar-overlay')) {
      el('mobile-sidebar-overlay').removeAttribute('hidden');
    }
  }

  function closeMobileSidebar() {
    if (el('mobile-sidebar-overlay')) {
      el('mobile-sidebar-overlay').setAttribute('hidden', '');
    }
  }

  function openQuickModal(title, body) {
    if (el('modal-title')) {
      el('modal-title').textContent = title;
    }

    if (el('modal-body')) {
      el('modal-body').textContent = body;
    }

    if (el('modal-overlay')) {
      el('modal-overlay').removeAttribute('hidden');
    }
  }

  function closeQuickModal() {
    if (el('modal-overlay')) {
      el('modal-overlay').setAttribute('hidden', '');
    }
  }

  // ==========================================
  // REGISTER DASHBOARD ACTIONS
  // ==========================================

  window.CampusHubActions = window.CampusHubActions || {};

  Object.assign(window.CampusHubActions, {
    markAllRead: markAllRead,
    openMobileSidebar: openMobileSidebar,
    closeMobileSidebar: closeMobileSidebar,
    openQuickModal: openQuickModal,
    closeQuickModal: closeQuickModal
  });

  // ==========================================
  // AUTHENTICATION CHECK
  // ==========================================

  if (!API || !API.getToken()) {
    location.href = 'campushub_student_login.html';
    return;
  }

  // ==========================================
  // INITIAL LOADING STATES
  // ==========================================

  [
    'dashboard-deadlines',
    'dashboard-application-activity',
    'dashboard-submissions',
    'notif-list'
  ].forEach(function (id) {
    if (el(id)) {
      el(id).innerHTML =
        '<li class="text-light-on-surface-muted d-text-muted">Loading…</li>';
    }
  });

  loadProfile().catch(function (error) {
    console.error('Unable to load student profile:', error);
  });

  // ==========================================
  // LOAD DASHBOARD DATA
  // ==========================================

  Promise.all([
    API.getSaved(),
    API.request('/student/applications'),
    API.getNotifications(),
    API.getOpportunities({ limit: 100 }),
    API.getStudentSubmissions()
  ]).then(function (results) {

    var saved = results[0];
    var apps = results[1];
    var notes = results[2];
    var opps = results[3];
    var submissions = results[4];

    // Handle expired sessions.
    [
      saved,
      apps,
      notes,
      opps,
      submissions
    ].forEach(function (r) {
      if (r && r.status === 401) {
        API.clearSession();
        location.href = 'campushub_student_login.html';
      }
    });

    // Saved opportunities.
    if (saved && saved.ok) {
      renderSaved(saved.data || []);
    } else {
      error(
        'dashboard-saved-grid',
        saved && saved.error
          ? saved.error
          : 'Saved opportunities could not be loaded.'
      );
    }

    // Applications.
    if (apps && apps.ok) {
      renderApplications(apps.data || []);
    } else {
      error(
        'dashboard-application-activity',
        apps && apps.error
          ? apps.error
          : 'Applications could not be loaded.'
      );
    }

    // Notifications.
    if (notes && notes.ok) {
      renderNotifications(notes.data || []);
    } else {
      error(
        'notif-list',
        notes && notes.error
          ? notes.error
          : 'Notifications could not be loaded.'
      );
    }

    // Upcoming deadlines.
    if (opps && opps.ok) {
      renderDeadlines(opps.data || []);
    } else {
      error(
        'dashboard-deadlines',
        opps && opps.error
          ? opps.error
          : 'Deadlines could not be loaded.'
      );
    }

    // Student submission history.
    if (submissions && submissions.ok) {
      renderSubmissions(submissions.data || []);
    } else {
      error(
        'dashboard-submissions',
        submissions && submissions.error
          ? submissions.error
          : 'Submitted opportunities could not be loaded.'
      );
    }

  }).catch(function (error) {
    console.error('Dashboard loading error:', error);

    error(
      'dashboard-deadlines',
      'A network error occurred while loading dashboard information.'
    );

    error(
      'dashboard-submissions',
      'Submitted opportunities could not be loaded.'
    );
  });

  // ==========================================
// AUTO-REFRESH NOTIFICATIONS
// ==========================================

if (!window.studentNotificationTimer) {
  window.studentNotificationTimer = window.setInterval(function () {
    API.getNotifications().then(function (r) {
      if (r.ok) {
        renderNotifications(r.data || []);
      }
    }).catch(function (error) {
      console.error('Unable to refresh notifications:', error);
    });
  }, 30000);
}
  // ==========================================
  // RECENT ACTIVITY
  // ==========================================

  var recent = el('dashboard-recent-activity');

  if (recent) {
    recent.innerHTML =
      '<li class="text-light-on-surface-muted d-text-muted">' +
      'Your latest saved opportunities and applications are shown above.' +
      '</li>';
  }

})();
