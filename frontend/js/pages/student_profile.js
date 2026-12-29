/* CampusHub student profile repairs: reliable editing, image upload, private documents and settings. */
(function () {
  'use strict';
  const API = window.CampusHubAPI;
  const $ = (id) => document.getElementById(id);
  let originalProfile = null;
  const fieldMap = {
    'prof-name': 'full_name', 'prof-bio': 'bio', 'prof-skills': 'skills',
    'prof-university': 'university', 'prof-major': 'major', 'prof-telegram': 'telegram_username',
    'prof-year': 'academic_year', 'prof-gpa': 'gpa', 'prof-experience': 'experience',
    'prof-interests': 'career_interests', 'prof-github': 'github_url',
    'prof-linkedin': 'linkedin_url', 'prof-portfolio': 'portfolio_url'
  };
  const documentTypes = ['cv', 'certificate', 'portfolio'];

  function showMessage(message, isError) {
    const errorBox = $('profile-error-banner');
    const errorText = $('profile-error-text');
    const successBox = $('save-banner');
    if (isError) {
      if (successBox) successBox.hidden = true;
      if (errorText) errorText.textContent = message;
      if (errorBox) { errorBox.hidden = false; errorBox.style.display = 'flex'; }
    } else {
      if (errorBox) { errorBox.hidden = true; errorBox.style.display = 'none'; }
      if (successBox) {
        const span = successBox.querySelector('[data-save-message]') || successBox.querySelector('span');
        if (span) span.textContent = message;
        successBox.hidden = false;
        successBox.style.display = 'flex';
      }
    }
  }


function renderAvatar(profile) {
  const initials = (profile.full_name || 'Student')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join('') || 'S';

  document.querySelectorAll('[data-user-initials]').forEach(avatar => {
    avatar.replaceChildren();

    const imagePath = profile.profile_image_url;

    if (!imagePath) {
      avatar.textContent = initials;
      return;
    }

    const img = document.createElement('img');

    img.alt = 'Profile picture';
   img.src = 'http://localhost:3000' + imagePath;
    img.style.cssText =
      'width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;';

    img.onerror = () => {
      img.remove();
      avatar.textContent = initials;
    };

    avatar.appendChild(img);
  });
}
  function fillProfile(profile) {
    if (!profile) return;
    originalProfile = { ...profile };
    Object.entries(fieldMap).forEach(([id, key]) => {
      const input = $(id);
      if (input) input.value = profile[key] == null ? '' : String(profile[key]);
    });
    if ($('prof-email')) $('prof-email').value = profile.email || '';
    if ($('header-full-name')) $('header-full-name').textContent = profile.full_name || 'Student';
    if ($('header-email')) $('header-email').textContent = profile.email || '';
    renderAvatar(profile);
    const skills = $('skills-preview');
    if (skills) {
      skills.replaceChildren();
      String(profile.skills || '').split(',').map(s => s.trim()).filter(Boolean).forEach(skill => {
        const tag = document.createElement('span');
        tag.className = 'px-2 py-1 rounded-full border';
        tag.textContent = skill;
        skills.appendChild(tag);
      });
    }
    if (typeof window.CampusHubHydrateUser === 'function') window.CampusHubHydrateUser(profile);
  }

  function setEditMode(enabled) {
    document.querySelectorAll('.profile-input').forEach(input => {
      input.readOnly = !enabled || input.id === 'prof-email';
      input.style.backgroundColor = enabled && input.id !== 'prof-email' ? '#ffffff' : '';
      input.style.cursor = enabled && input.id !== 'prof-email' ? 'text' : 'default';
    });
    document.querySelectorAll('.profile-select').forEach(select => { select.disabled = !enabled; });
    const cancel = $('cancel-edit-btn');
    const save = $('save-profile-btn');
    if (cancel) { cancel.hidden = !enabled; cancel.style.display = enabled ? 'inline-flex' : 'none'; }
    if (save) { save.hidden = !enabled; save.style.display = enabled ? 'inline-flex' : 'none'; }
    const hint = $('edit-mode-hint');
    if (hint) hint.textContent = enabled ? 'Edit your details, then select Save Changes.' : 'Select Edit Profile to update your information.';
    const edit = $('edit-profile-btn');
    if (edit) edit.style.display = enabled ? 'none' : 'inline-flex';
  }

  async function loadProfile() {
    if (!API || !API.getToken || !API.getToken()) {
      location.href = 'campushub_student_login.html';
      return;
    }
    const result = await API.getProfile();
    if (!result.ok) { showMessage(result.error || 'Could not load your profile.', true); return; }
    fillProfile(result.data || result.user || {});
    await loadDocuments();
  }

  async function saveProfile(event) {
    event.preventDefault();
    const payload = {};
    Object.entries(fieldMap).forEach(([id, key]) => {
      const element = $(id);
      payload[key] = element ? element.value.trim() : '';
    });
    if (!payload.full_name) { showMessage('Full name is required.', true); $('prof-name')?.focus(); return; }
    const saveButton = $('save-profile-btn');
    if (saveButton) { saveButton.disabled = true; saveButton.textContent = 'Saving…'; }
    try {
      const result = await API.updateProfile(payload);
      if (!result.ok) throw new Error(result.error || 'Could not save your profile.');
      fillProfile(result.user || result.data || payload);
      setEditMode(false);
      showMessage('Your profile changes have been saved.', false);
    } catch (error) {
      showMessage(error.message || 'Could not save your profile.', true);
    } finally {
      if (saveButton) { saveButton.disabled = false; saveButton.textContent = 'Save Changes'; }
    }
  }

  function cancelProfileEdit() {
    if (originalProfile) fillProfile(originalProfile);
    setEditMode(false);
    const errorBox = $('profile-error-banner');
    if (errorBox) { errorBox.hidden = true; errorBox.style.display = 'none'; }
  }

  function setupProfilePicture() {
    const input = $('profile-picture-input');
    const button = $('change-profile-picture-btn');
    if (!input || !button) return;
    button.addEventListener('click', () => input.click());
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
        showMessage('Choose a JPG, PNG, or WebP image no larger than 5 MB.', true);
        input.value = '';
        return;
      }
      const formData = new FormData();
      formData.append('profile_picture', file);
      button.disabled = true;
      try {
        const result = await API.request('/student/profile/photo', { method: 'POST', body: formData });
        if (!result.ok) throw new Error(result.error || 'Photo upload failed.');
        const updated = result.user || { ...(originalProfile || {}), profile_image_url: result.profile_image_url };
        updated.profile_image_url = result.profile_image_url || updated.profile_image_url;
        fillProfile(updated);
        showMessage('Profile picture updated successfully.', false);
      } catch (error) {
        showMessage(error.message || 'Photo upload failed.', true);
      } finally {
        button.disabled = false;
        input.value = '';
      }
    });
  }

  function documentCard(type) {
    return document.querySelector(`[data-document-card="${type}"]`);
  }

  async function loadDocuments() {
    const result = await API.request('/student/documents');
    if (!result.ok) { showMessage(result.error || 'Could not load your documents.', true); return; }
    documentTypes.forEach(type => {
      const card = documentCard(type);
      if (!card) return;
      let list = card.querySelector('.document-list');
      if (!list) {
        list = document.createElement('div');
        list.className = 'document-list flex flex-col gap-2 mt-3';
        card.appendChild(list);
      }
      list.replaceChildren();
      const docs = (result.data || []).filter(doc => doc.document_type === type);
      const summary = card.querySelector('[data-document-summary]');
      if (summary) summary.textContent = docs.length ? `${docs.length} file(s) saved` : 'No document loaded';
      docs.forEach(doc => {
        const row = document.createElement('div');
        row.className = 'flex flex-wrap items-center justify-between gap-2 text-sm border rounded p-2';
        const name = document.createElement('span');
        name.textContent = `${doc.original_name} (${Math.max(1, Math.ceil(doc.file_size / 1024))} KB)`;
        const actions = document.createElement('div');
        actions.className = 'flex gap-3';
        const download = document.createElement('button');
        download.type = 'button'; download.textContent = 'Download'; download.className = 'underline';
        download.addEventListener('click', () => downloadDocument(doc.id));
        const remove = document.createElement('button');
        remove.type = 'button'; remove.textContent = 'Delete'; remove.className = 'underline text-red-600';
        remove.addEventListener('click', () => deleteDocument(doc.id));
        actions.append(download, remove); row.append(name, actions); list.appendChild(row);
      });
    });
  }

  function setupDocumentUploads() {
    const section = document.querySelector('section[aria-labelledby="sec-documents"]');
    if (!section) return;
    const articles = Array.from(section.querySelectorAll('article'));
    articles.forEach((card, index) => {
      const type = documentTypes[index];
      if (!type) return;
      card.dataset.documentCard = type;
      const summary = card.querySelector('.font-label.text-label-md');
      if (summary) summary.dataset.documentSummary = 'true';
      const button = card.querySelector('button');
      if (!button) return;
      button.removeAttribute('data-action');
      button.removeAttribute('data-args');
      button.addEventListener('click', () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = type === 'cv' ? '.pdf,application/pdf' : type === 'certificate'
          ? '.pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp'
          : '.pdf,.docx,.pptx,.zip,.png,.jpg,.jpeg,.webp,application/pdf';
        input.style.position = 'fixed'; input.style.left = '-10000px';
        document.body.appendChild(input);
        input.addEventListener('change', async () => {
          const file = input.files && input.files[0];
          if (!file) { input.remove(); return; }
          if (file.size > 10 * 1024 * 1024) {
            showMessage('Maximum document size is 10 MB.', true); input.remove(); return;
          }
          const data = new FormData(); data.append('document', file);
          button.disabled = true;
          try {
            const uploaded = await API.request('/student/documents/' + type, { method: 'POST', body: data });
            if (!uploaded.ok) throw new Error(uploaded.error || 'Document upload failed.');
            await loadDocuments();
            showMessage(`${file.name} uploaded successfully.`, false);
          } catch (error) {
            showMessage(error.message || 'Document upload failed.', true);
          } finally { button.disabled = false; input.remove(); }
        }, { once: true });
        input.click();
      });
    });
  }

  async function downloadDocument(id) {
    try {
      const response = await fetch('/api/student/documents/' + encodeURIComponent(id) + '/download', {
        headers: { Authorization: 'Bearer ' + API.getToken() }
      });
      if (!response.ok) throw new Error('Could not download this document.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = 'CampusHub-document';
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { showMessage(error.message, true); }
  }

  async function deleteDocument(id) {
    if (!window.confirm('Delete this document?')) return;
    const result = await API.request('/student/documents/' + encodeURIComponent(id), { method: 'DELETE' });
    if (!result.ok) { showMessage(result.error || 'Could not delete this document.', true); return; }
    await loadDocuments();
    showMessage('Document deleted.', false);
  }

  function closeSettingsModal() {
    const modal = $('student-settings-modal');
    if (modal) modal.remove();
  }

  async function openSettings(event) {
    if (event) event.preventDefault();
    closeSettingsModal();
    const modal = document.createElement('div');
    modal.id = 'student-settings-modal';
    modal.setAttribute('role', 'presentation');
    Object.assign(modal.style, {
      position: 'fixed', inset: '0', zIndex: '99999', display: 'flex', alignItems: 'center',
      justifyContent: 'center', padding: '20px', background: 'rgba(15,23,42,.72)', overflowY: 'auto'
    });
    const panel = document.createElement('section');
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'student-settings-title');
    Object.assign(panel.style, {
      width: 'min(100%, 560px)', maxHeight: '90vh', overflowY: 'auto', background: '#ffffff',
      color: '#172033', borderRadius: '16px', padding: '24px', boxShadow: '0 20px 60px rgba(0,0,0,.3)'
    });
    panel.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:18px">
        <h2 id="student-settings-title" style="font-size:22px;font-weight:700;margin:0">Student Settings</h2>
        <button type="button" id="close-student-settings" aria-label="Close settings" style="font-size:24px;padding:4px 10px">×</button>
      </div>
      <p style="margin:0 0 20px;color:#475569">Manage your notification preferences and appearance.</p>
      <label style="display:flex;align-items:center;gap:12px;margin:16px 0"><input id="setting-email" type="checkbox" style="width:18px;height:18px"> Email notifications</label>
      <label style="display:flex;align-items:center;gap:12px;margin:16px 0"><input id="setting-deadline" type="checkbox" style="width:18px;height:18px"> Opportunity deadline alerts</label>
      <label for="setting-theme" style="display:block;font-weight:600;margin:20px 0 8px">Appearance</label>
      <select id="setting-theme" style="width:100%;padding:12px;border:1px solid #cbd5e1;border-radius:8px;background:white;color:#172033">
        <option value="system">Use device setting</option><option value="light">Light</option><option value="dark">Dark</option>
      </select>
      <p id="settings-feedback" role="status" aria-live="polite" style="min-height:24px;margin:14px 0;color:#334155"></p>
      <div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap">
        <button type="button" id="cancel-student-settings" style="padding:10px 18px;border:1px solid #cbd5e1;border-radius:8px">Cancel</button>
        <button type="button" id="save-student-settings" style="padding:10px 18px;background:#245d86;color:#fff;border-radius:8px;font-weight:600">Save settings</button>
      </div>`;
    modal.appendChild(panel); document.body.appendChild(modal);
    $('close-student-settings').addEventListener('click', closeSettingsModal);
    $('cancel-student-settings').addEventListener('click', closeSettingsModal);
    modal.addEventListener('click', e => { if (e.target === modal) closeSettingsModal(); });
    $('save-student-settings').addEventListener('click', saveSettings);
    const result = await API.request('/student/settings');
    if (!result.ok) { $('settings-feedback').textContent = result.error || 'Could not load settings.'; return; }
    $('setting-email').checked = !!Number(result.data.email_notifications);
    $('setting-deadline').checked = !!Number(result.data.deadline_alerts);
    $('setting-theme').value = result.data.theme || 'system';
  }

  async function saveSettings() {
    const payload = {
      email_notifications: $('setting-email').checked,
      deadline_alerts: $('setting-deadline').checked,
      theme: $('setting-theme').value
    };
    const result = await API.request('/student/settings', { method: 'PUT', body: payload });
    $('settings-feedback').textContent = result.ok ? 'Settings saved successfully.' : (result.error || 'Could not save settings.');
    if (result.ok && payload.theme !== 'system' && typeof window.CampusHubApplyTheme === 'function') {
      window.CampusHubApplyTheme(payload.theme);
    }
  }

  function bindControls() {
    const edit = $('edit-profile-btn');
    if (edit) { edit.removeAttribute('data-action'); edit.removeAttribute('data-args'); edit.addEventListener('click', () => setEditMode(true)); }
    const cancel = $('cancel-edit-btn');
    if (cancel) { cancel.removeAttribute('data-action'); cancel.removeAttribute('data-args'); cancel.addEventListener('click', cancelProfileEdit); }
    const form = $('profile-form');
    if (form) form.addEventListener('submit', saveProfile);
    document.querySelectorAll('a[href="#settings"]').forEach(link => {
      link.removeAttribute('data-action'); link.removeAttribute('data-args'); link.removeAttribute('data-prevent');
      link.addEventListener('click', openSettings);
    });
    document.querySelectorAll('[data-hide-target="save-banner"]').forEach(button => {
      button.addEventListener('click', () => { const banner = $('save-banner'); if (banner) { banner.hidden = true; banner.style.display = 'none'; } });
    });
  }

  bindControls();
  setupProfilePicture();
  setupDocumentUploads();
  setEditMode(false);
  loadProfile().catch(error => showMessage(error.message || 'Could not load profile.', true));
})();
