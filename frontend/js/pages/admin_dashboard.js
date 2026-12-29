
/* CampusHub — Admin dashboard */
(function () {
  'use strict';

  var API = window.CampusHubAPI;
  var U = window.UI;
  var A = window.CampusHubActions = window.CampusHubActions || {};
  var analyticsCache = {};

  function byId(id) {
    return document.getElementById(id);
  }

  function setText(id, value) {
    var el = byId(id);
    if (el) el.textContent = value;
  }

  function showError(message) {
    var list = byId('submissions-list');

    if (list) {
      list.innerHTML =
        '<p class="font-body text-body-md text-error">' +
        U.esc(message) +
        '</p>';
    }
  }

  // ==========================================
  // DASHBOARD STATISTICS
  // ==========================================

  function renderAnalytics(data) {
    analyticsCache = data || {};

    function updateNumber(id, key) {
      var value = Number(analyticsCache[key] || 0);
      setText(id, value.toLocaleString());
    }

    updateNumber('stat-students-count', 'students');
    updateNumber('stat-total-opportunities', 'total_opportunities');
    updateNumber('stat-active-opportunities', 'active_opportunities');
    updateNumber('stat-pending-count', 'pending_submissions');
    updateNumber('stat-expired-opportunities', 'expired_opportunities');

    setText(
      'sidebar-pending-badge',
      String(Number(analyticsCache.pending_submissions || 0))
    );
  }

  function refreshAnalytics() {
    API.getAdminAnalytics().then(function (r) {
      if (!r.ok) {
        console.error('Analytics error:', r.error);
        return;
      }

      renderAnalytics(r.data || {});
    }).catch(function (error) {
      console.error('Unable to load analytics:', error);
    });
  }

  // ==========================================
  // CATEGORY ANALYTICS
  // ==========================================

  function renderCategoryAnalytics(rows) {
    var list = byId('category-analytics-list');
    var description = byId('category-analytics-description');

    if (!list) return;

    rows = Array.isArray(rows) ? rows : [];

    var total = rows.reduce(function (sum, item) {
      return sum + Number(item.opportunity_count || 0);
    }, 0);

    if (description) {
      description.textContent =
        'Distribution across ' + total + ' published listings';
    }

    var colors = [
      'bg-light-primary d-bg-primary',
      'bg-muted-blue',
      'bg-sky-blue',
      'bg-success',
      'bg-soft-peach'
    ];

    if (!rows.length) {
      list.innerHTML =
        '<p class="font-body text-body-md text-light-on-surface-muted d-text-muted">' +
        'No categories found.</p>';
      return;
    }

    list.innerHTML = rows.map(function (item, index) {
      var name = U.esc(item.category_name || 'Uncategorized');
      var count = Number(item.opportunity_count || 0);

      var percentage = total > 0
        ? Math.round((count / total) * 100)
        : 0;

      var color = colors[index % colors.length];

      return (
        '<div class="flex flex-col gap-1">' +

          '<div class="flex justify-between font-label text-label-md">' +
            '<span class="text-light-on-surface d-text-surface">' +
              name +
            '</span>' +

            '<span class="text-light-on-surface-muted d-text-muted tabular-nums">' +
              count.toLocaleString() + ' (' + percentage + '%)' +
            '</span>' +
          '</div>' +

          '<div class="w-full h-2h rounded-full bg-light-surface-elevated d-bg-elevated overflow-hidden">' +
            '<div class="h-full rounded-full ' + color +
              '" style="width:' + percentage + '%"></div>' +
          '</div>' +

        '</div>'
      );
    }).join('');
  }

  function refreshCategoryAnalytics() {
    API.getAdminCategoryAnalytics().then(function (r) {
      if (!r.ok) {
        console.error('Category analytics error:', r.error);
        return;
      }

      renderCategoryAnalytics(r.data || []);
    }).catch(function (error) {
      console.error('Unable to load category analytics:', error);
    });
  }


function renderRegistrationAnalytics(rows) {
  var chart = byId('student-registration-chart');
  var badge = byId('student-registration-badge');
  var description = byId('student-registration-description');

  if (!chart) return;

  rows = Array.isArray(rows) ? rows : [];

  // Prepare the most recent six months.
  var months = [];
  var today = new Date();

  for (var i = 5; i >= 0; i--) {
    var date = new Date(
      today.getFullYear(),
      today.getMonth() - i,
      1
    );

    var year = date.getFullYear();
    var month = String(date.getMonth() + 1).padStart(2, '0');

    months.push({
      key: year + '-' + month,
      label: date.toLocaleString('en', { month: 'short' }),
      count: 0
    });
  }

  // Match database values to the six months.
  rows.forEach(function (item) {
    var month = months.find(function (m) {
      return m.key === item.month_key;
    });

    if (month) {
      month.count = Number(item.registrations || 0);
    }
  });

  var total = months.reduce(function (sum, m) {
    return sum + m.count;
  }, 0);

  if (badge) {
    badge.textContent = total.toLocaleString() + ' registrations';
  }

  if (description) {
    description.textContent =
      'New student registrations over the last six months';
  }

  // Chart coordinates.
  var xPositions = [35, 105, 175, 245, 315, 385];
  var maxCount = Math.max.apply(null, months.map(function (m) {
    return m.count;
  }));

  var points = months.map(function (m, index) {
    var y = maxCount > 0
      ? 120 - (m.count / maxCount) * 95
      : 120;

    return {
      x: xPositions[index],
      y: y,
      count: m.count,
      label: m.label
    };
  });

  var pointString = points.map(function (p) {
    return p.x + ',' + p.y;
  }).join(' ');

  // Update the chart line.
  var polyline = chart.querySelector('polyline');

  if (polyline) {
    polyline.setAttribute('points', pointString);
  }

  // Update the shaded chart area.
  var polygon = chart.querySelector('polygon');

  if (polygon) {
    polygon.setAttribute(
      'points',
      pointString + ' 385,120 35,120'
    );
  }

  // Update the six chart circles.
  var circles = chart.querySelectorAll('circle');

  circles.forEach(function (circle, index) {
    var point = points[index];

    circle.setAttribute('cx', point.x);
    circle.setAttribute('cy', point.y);
    circle.setAttribute(
      'aria-label',
      point.label + ': ' + point.count + ' registrations'
    );
  });

  // Update the month labels.
  var labels = chart.querySelectorAll('g text');

  labels.forEach(function (label, index) {
    if (points[index]) {
      label.textContent = points[index].label;
      label.setAttribute('x', points[index].x);
    }
  });

  chart.setAttribute(
    'aria-label',
    'Student registrations over the last six months. Total: ' + total
  );
}

function refreshRegistrationAnalytics() {
  API.getAdminRegistrationAnalytics().then(function (r) {
    if (!r.ok) {
      console.error('Registration analytics error:', r.error);
      return;
    }

    renderRegistrationAnalytics(r.data || []);
  }).catch(function (error) {
    console.error('Unable to load registration analytics:', error);
  });
}

function refreshPublishingAnalytics() {
  var chart = byId('publishing-analytics-chart');
  if (!chart) return;

  var adminBars = chart.querySelectorAll('[data-publishing-admin]');
  var studentBars = chart.querySelectorAll('[data-publishing-student]');
  var monthLabels = chart.querySelectorAll('[data-publishing-month]');

  API.getAdminPublishingAnalytics().then(function (r) {
    if (!r.ok) {
      console.error('Publishing analytics error:', r.error);
      return;
    }

    var rows = Array.isArray(r.data) ? r.data : [];
    var dataByMonth = {};

    rows.forEach(function (item) {
      dataByMonth[item.month_key] = item;
    });

    var months = [];
    var today = new Date();

    for (var i = 5; i >= 0; i--) {
      var date = new Date(
        today.getFullYear(),
        today.getMonth() - i,
        1
      );

      var key = date.getFullYear() + '-' +
        String(date.getMonth() + 1).padStart(2, '0');

      months.push({
        key: key,
        label: date.toLocaleDateString('en-US', { month: 'short' }),
        admin: Number(dataByMonth[key]?.admin_published || 0),
        student: Number(dataByMonth[key]?.student_approved || 0)
      });
    }

    var maxValue = Math.max(
      0,
      ...months.map(function (m) {
        return Math.max(m.admin, m.student);
      })
    );

    months.forEach(function (month, index) {
      var adminHeight = maxValue
        ? (month.admin / maxValue) * 100
        : 0;

      var studentHeight = maxValue
        ? (month.student / maxValue) * 100
        : 0;

      if (adminBars[index]) {
        adminBars[index].style.height = adminHeight + '%';
        adminBars[index].title = 'Admin: ' + month.admin;
      }

      if (studentBars[index]) {
        studentBars[index].style.height = studentHeight + '%';
        studentBars[index].title = 'Student: ' + month.student;
      }

      if (monthLabels[index]) {
        monthLabels[index].textContent = month.label;
      }
    });

  }).catch(function (error) {
    console.error('Unable to load publishing analytics:', error);
  });
}

  // ==========================================
  // PENDING OPPORTUNITY SUBMISSIONS
  // ==========================================

  function renderSubmissions(rows) {
    var list = byId('submissions-list');

    if (!list) return;

    rows = Array.isArray(rows) ? rows : [];

    setText('stat-pending-count', String(rows.length));
    setText('sidebar-pending-badge', String(rows.length));

    list.innerHTML = rows.map(function (s) {
      var id = Number(s.id);

      var title = s.title ||
        s.opportunity_title ||
        ('Submission #' + id);

      var organization = s.organization || '';

      var category =
        s.category_name ||
        s.category ||
        '';

      var submitter = s.submitted_by_name || '';

      return (
        '<article class="submission-row p-gutter-md rounded border border-light-border d-border flex flex-col sm-flex-row sm-items-center justify-between gap-gutter-sm">' +

          '<div class="min-w-0">' +
            '<strong>' + U.esc(title) + '</strong>' +

            '<p class="font-body text-body-md text-light-on-surface-muted d-text-muted">' +
              U.esc(organization) +
              (category ? ' • ' + U.esc(category) : '') +
              (submitter ? ' • Submitted by ' + U.esc(submitter) : '') +
            '</p>' +
          '</div>' +

          '<div class="flex gap-2 shrink-0">' +

            '<button type="button" data-action="approveSubmission" data-args="[' + id + ']" class="min-h-10 px-3 rounded bg-light-primary d-bg-primary text-light-on-primary d-text-on-primary">' +
              'Approve' +
            '</button>' +

            '<button type="button" data-action="rejectSubmission" data-args="[' + id + ']" class="min-h-10 px-3 rounded border border-light-border d-border">' +
              'Reject' +
            '</button>' +

          '</div>' +

        '</article>'
      );
    }).join('') ||
    '<p class="font-body text-body-md text-light-on-surface-muted d-text-muted">There are no pending submissions.</p>';
  }

  function loadSubmissions() {
    API.getAdminSubmissions().then(function (r) {
      if (!r.ok) {
        showError(r.error || 'Submissions could not be loaded.');
        return;
      }

      renderSubmissions(r.data || []);
    }).catch(function (error) {
      console.error('Unable to load submissions:', error);
      showError('Submissions could not be loaded.');
    });
  }

  function decide(id, decision) {
    var note = decision === 'rejected'
      ? (prompt('Reviewer note (optional):') || '')
      : '';

    API.decideSubmission(id, decision, note).then(function (r) {
      if (!r.ok) {
        showError(
          r.error || 'The submission decision could not be saved.'
        );
        return;
      }

      loadSubmissions();
      refreshAnalytics();
    });
  }

  // ==========================================
  // MANAGE STUDENTS
  // ==========================================

  function loadUsers() {
    var body = byId('admin-modal-body');

    if (!body) return;

    body.textContent = 'Loading students…';

    API.getAdminStudents().then(function (r) {
      if (!r.ok) {
        body.textContent =
          r.error || 'Students could not be loaded.';
        return;
      }

      var users = r.data || [];

      body.innerHTML =
        '<div class="flex flex-col gap-2">' +
          '<label class="font-label text-label-md">' +
            'Search students' +
            '<input id="admin-user-search" type="search" placeholder="Name or email" class="w-full p-2 rounded border border-light-border d-border bg-light-surface-card d-bg-card">' +
          '</label>' +
          '<div id="admin-user-list"></div>' +
        '</div>';

      function draw(query) {
        var q = String(query || '').toLowerCase();

        var filtered = users.filter(function (u) {
          return (
            String(u.full_name || '').toLowerCase().includes(q) ||
            String(u.email || '').toLowerCase().includes(q)
          );
        });

        var userList = byId('admin-user-list');

        if (!userList) return;

        userList.innerHTML = filtered.map(function (u) {
          var status = u.status || 'active';

          return (
            '<div class="flex items-center justify-between gap-2 p-2 border-b border-light-border d-border">' +

              '<div class="min-w-0">' +
                '<strong>' + U.esc(u.full_name || 'Student') + '</strong>' +
                '<p>' + U.esc(u.email || '') + '</p>' +
                '<small>' + U.esc(status) + '</small>' +
              '</div>' +

              '<button type="button" data-action="setStudentStatus" data-args="[' +
                Number(u.id) + ',&quot;' +
                (status === 'active' ? 'inactive' : 'active') +
                '&quot;]" class="min-h-10 px-3 rounded border border-light-border d-border">' +
                (status === 'active' ? 'Deactivate' : 'Activate') +
              '</button>' +

            '</div>'
          );
        }).join('') ||
        '<p>No students match this search.</p>';
      }

      var search = byId('admin-user-search');

      if (search) {
        search.addEventListener('input', function (e) {
          draw(e.target.value);
        });
      }

      draw('');
    });
  }

  function setStudentStatus(id, status) {
    API.setStudentStatus(id, status).then(function (r) {
      if (!r.ok) {
        var body = byId('admin-modal-body');

        if (body) {
          body.textContent =
            r.error || 'Student status could not be updated.';
        }

        return;
      }

      loadUsers();
    });
  }

  function refreshAdminNotificationBadge() {
  var badge = byId('admin-notification-badge');

  if (!badge) return;

  API.getAdminNotifications()
    .then(function (r) {
      if (!r.ok) {
        console.error('Unable to load notification count:', r.error);
        return;
      }

      var notifications = Array.isArray(r.data) ? r.data : [];

      var unread = notifications.filter(function (n) {
        return !n.read_at;
      }).length;

      badge.textContent = unread > 99 ? '99+' : String(unread);
      badge.hidden = unread === 0;
    })
    .catch(function (error) {
      console.error('Unable to load notification count:', error);
    });
}
// ==========================================
// ADMIN NOTIFICATIONS
// ==========================================


function loadAdminNotifications() {
  var target = byId('admin-modal-body');

  if (!target) return;

  target.textContent = 'Loading notifications...';

  API.getAdminNotifications()
    .then(function (r) {
      if (!r.ok) {
        target.textContent =
          r.error || 'Notifications could not be loaded.';
        return;
      }

      var notifications = Array.isArray(r.data) ? r.data : [];

      if (!notifications.length) {
        target.textContent = 'You have no notifications.';
        return;
      }

      target.innerHTML =
        '<div class="flex flex-col gap-3">' +
        notifications.map(function (n) {
          return (
            '<article class="p-3 rounded border border-light-border d-border">' +
              '<div class="flex justify-between items-start gap-2">' +
                '<strong>' + U.esc(n.title || 'Notification') + '</strong>' +
                (!n.read_at
                  ? '<span class="text-light-primary d-text-primary">New</span>'
                  : '') +
              '</div>' +
              '<p class="mt-2">' + U.esc(n.message || '') + '</p>' +
              '<small class="text-light-on-surface-muted d-text-muted">' +
                U.esc(n.created_at || '') +
              '</small>' +
            '</article>'
          );
        }).join('') +
        '</div>';

      // Mark notifications as read after displaying their original status.
      return API.markAdminNotificationsRead()
        .then(function () {
          refreshAdminNotificationBadge();
        });
    })
    .catch(function (error) {
      console.error('Unable to load admin notifications:', error);
      target.textContent = 'Notifications could not be loaded.';
    });
}

  // ==========================================
  // ADMIN MODAL
  // ==========================================

  function openAdminModal(title, body) {
    setText('admin-modal-title', title);

    var target = byId('admin-modal-body');

    if (!target) return;

    target.textContent = body || '';

    var modal = byId('admin-modal');

    if (modal) {
      modal.removeAttribute('hidden');
    }

    if (title === 'Manage Users') {
      loadUsers();
    }

    if (title === 'Add New Opportunity') {
      target.innerHTML =
        '<a href="campushub_create_new_opportunity.html" class="font-label text-label-lg text-light-primary d-text-primary">' +
        'Open Create Opportunity</a>';
    }

    if (title === 'Admin Notifications') {
         loadAdminNotifications();
    }

    if (title === 'Admin Profile') {
      var user = API.getUser();

      target.textContent = user
        ? (user.full_name || user.name || '') +
          (user.email ? ' • ' + user.email : '')
        : 'No authenticated user was found.';
    }
  }

  function closeAdminModal() {
    var modal = byId('admin-modal');

    if (modal) {
      modal.setAttribute('hidden', '');
    }
  }

  // ==========================================
  // MOBILE SIDEBAR
  // ==========================================

  function openMobileSidebar() {
    var sidebar = byId('mobile-sidebar');

    if (sidebar) {
      sidebar.removeAttribute('hidden');
    }
  }

  function closeMobileSidebar() {
    var sidebar = byId('mobile-sidebar');

    if (sidebar) {
      sidebar.setAttribute('hidden', '');
    }
  }

  // ==========================================
  // INITIALIZE ADMIN DASHBOARD
  // ==========================================

  function load() {
  API.me().then(function (r) {

    if (!r.ok) {
      alert(
        'ADMIN AUTHENTICATION FAILED\n' +
        'Status: ' + (r.status || 'Unknown') + '\n' +
        'Error: ' + (r.error || 'Unknown error')
      );
      return;
    }

    if (!r.user) {
      alert('No user information returned by the server.');
      return;
    }

    if (r.user.role !== 'admin') {
      alert('Wrong user role received: ' + r.user.role);
      return;
    }

    if (window.CampusHubHydrateUser) {
      window.CampusHubHydrateUser(r.user);
    }
    refreshAdminNotificationBadge();
    if (!window.adminNotificationTimer) {
  window.adminNotificationTimer = window.setInterval(
    refreshAdminNotificationBadge,
    30000
  );
}
    refreshAnalytics();
    refreshCategoryAnalytics();
     refreshRegistrationAnalytics();
     refreshPublishingAnalytics();
    loadSubmissions();
  }).catch(function (error) {
    alert('Dashboard error: ' + error.message);
    console.error(error);
  });
}

  // ==========================================
  // ACTIONS
  // ==========================================

  A.approveSubmission = function (id) {
    decide(id, 'approved');
  };

  A.rejectSubmission = function (id) {
    decide(id, 'rejected');
  };

  A.setStudentStatus = setStudentStatus;
  A.closeAdminModal = closeAdminModal;
  A.closeMobileSidebar = closeMobileSidebar;
  A.openAdminModal = openAdminModal;
  A.openMobileSidebar = openMobileSidebar;

  // Start dashboard.
  load();

})();
