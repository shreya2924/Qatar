const API = '';

// ─── Utilities ────────────────────────────────────────────────────────────────

function showError(selector, msg) {
  const el = document.querySelector(selector);
  if (el) { el.textContent = msg; el.style.display = 'block'; }
}

function showErrorById(id, msg) {
  const el = document.getElementById(id);
  if (el) { el.textContent = msg; el.style.display = 'block'; }
}

function hideErrorById(id) {
  const el = document.getElementById(id);
  if (el) { el.style.display = 'none'; }
}

async function apiFetch(path, options = {}) {
  const res = await fetch(API + path, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

// ─── Page Detection ────────────────────────────────────────────────────────────

const page = (() => {
  const p = location.pathname.toLowerCase();
  if (p.includes('signup'))    return 'signup';
  if (p.includes('forgot'))    return 'forgot';
  if (p.includes('reset'))     return 'reset';
  if (p.includes('dashboard')) return 'dashboard';
  return 'login';
})();

// ─── LOGIN ────────────────────────────────────────────────────────────────────

if (page === 'login') {
  document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('login-form') || document.querySelector('form');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideErrorById('error');

      const email    = document.getElementById('email')?.value?.trim();
      const password = document.getElementById('password')?.value;
      const remember = document.getElementById('remember')?.checked || false;

      const { ok, data } = await apiFetch('/api/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, remember_me: remember }),
      });

      if (ok) {
        location.href = '/dashboard';
      } else {
        showErrorById('error', data.error || 'Invalid email or password.');
      }
    });
  });
}

// ─── SIGNUP ───────────────────────────────────────────────────────────────────

if (page === 'signup') {
  document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('signup-form') || document.querySelector('form');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideErrorById('error');

      const name     = document.getElementById('name')?.value?.trim();
      const email    = document.getElementById('email')?.value?.trim();
      const password = document.getElementById('password')?.value;
      const confirm  = document.getElementById('confirm_password')?.value;

      const { ok, data } = await apiFetch('/api/signup', {
        method: 'POST',
        body: JSON.stringify({ name, email, password, confirm_password: confirm }),
      });

      if (ok) {
        alert('Account created successfully! Please log in.');
        location.href = '/';
      } else {
        showErrorById('error', data.error || 'Signup failed.');
      }
    });
  });
}

// ─── FORGOT PASSWORD ──────────────────────────────────────────────────────────

if (page === 'forgot') {
  document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('forgot-form') || document.querySelector('form');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideErrorById('error');

      const email = document.getElementById('email')?.value?.trim();

      const { data } = await apiFetch('/api/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });

      // Always show success message
      form.innerHTML = `
        <div style="
          background:#f0fdf4;border:1px solid #86efac;color:#166534;
          border-radius:10px;padding:18px;text-align:center;font-size:14px;line-height:1.7;">
          <i class="fas fa-check-circle" style="font-size:28px;margin-bottom:8px;display:block;"></i>
          ${data.message || 'If this email is registered, a reset link has been sent.'}
          <br/><br/>
          <a href="/" style="color:#6B2D8B;font-weight:600;">Back to Login</a>
        </div>`;
    });
  });
}

// ─── RESET PASSWORD ───────────────────────────────────────────────────────────

if (page === 'reset') {
  document.addEventListener('DOMContentLoaded', () => {
    const token = new URLSearchParams(location.search).get('token') || '';
    const form  = document.getElementById('reset-form') || document.querySelector('form');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideErrorById('error');

      const password = document.getElementById('password')?.value;
      const confirm  = document.getElementById('confirm_password')?.value;

      const { ok, data } = await apiFetch('/api/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password, confirm_password: confirm }),
      });

      if (ok) {
        alert('Password reset successfully! Please log in.');
        location.href = '/';
      } else {
        showErrorById('error', data.error || 'Reset failed.');
      }
    });
  });
}

// ─── DASHBOARD ────────────────────────────────────────────────────────────────

if (page === 'dashboard') {

  let opportunities = [];
  let editingId     = null;

  document.addEventListener('DOMContentLoaded', async () => {
    await loadAdminName();
    await loadOpportunities();
    wireLogout();
    wireAddButton();
    wireFormButtons();
  });

  // ── Admin name ─────────────────────────────────────────────────────────────

  async function loadAdminName() {
    const { ok, data } = await apiFetch('/api/me');
    if (!ok) { location.href = '/'; return; }
    const el = document.getElementById('admin-name');
    if (el) el.textContent = data.name;
  }

  // ── Load opportunities ─────────────────────────────────────────────────────

  async function loadOpportunities() {
    const { ok, data } = await apiFetch('/api/opportunities');
    if (!ok) return;
    opportunities = data;
    renderCards();
    updateStats();
  }

  // ── Render cards ───────────────────────────────────────────────────────────

  function renderCards() {
    const container = document.getElementById('opportunities-container');
    if (!container) return;

    container.innerHTML = '';

    if (opportunities.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <i class="fas fa-folder-open"></i>
          <h5>No opportunities yet</h5>
          <p>Click "Add New Opportunity" to create your first one.</p>
        </div>`;
      return;
    }

    opportunities.forEach(opp => {
      const card = document.createElement('div');
      card.className = 'opp-card';
      card.dataset.id = opp.id;
      card.innerHTML = `
        <div class="opp-badge">${esc(opp.category)}</div>
        <div class="opp-title">${esc(opp.name)}</div>
        <div class="opp-meta">
          <span><i class="fas fa-clock"></i>${esc(opp.duration)}</span>
          <span><i class="fas fa-calendar"></i>${esc(opp.start_date)}</span>
        </div>
        <div class="opp-desc">${esc(opp.description.substring(0, 120))}${opp.description.length > 120 ? '…' : ''}</div>
        <div class="opp-actions">
          <button class="btn-view-opp" data-id="${opp.id}"><i class="fas fa-eye"></i> View</button>
          <button class="btn-edit-opp" data-id="${opp.id}"><i class="fas fa-edit"></i> Edit</button>
          <button class="btn-del-opp"  data-id="${opp.id}"><i class="fas fa-trash"></i> Delete</button>
        </div>`;

      card.querySelector('.btn-view-opp').addEventListener('click', () => openDetails(opp.id));
      card.querySelector('.btn-edit-opp').addEventListener('click', () => openEditForm(opp.id));
      card.querySelector('.btn-del-opp').addEventListener('click',  () => deleteOpp(opp.id));

      container.appendChild(card);
    });
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ── Stats ──────────────────────────────────────────────────────────────────

  function updateStats() {
    const total = opportunities.length;
    const cats  = new Set(opportunities.map(o => o.category)).size;
    const now   = new Date();
    const recent = opportunities.filter(o => {
      const d = new Date(o.created_at);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }).length;

    const s1 = document.getElementById('stat-total');
    const s2 = document.getElementById('stat-categories');
    const s3 = document.getElementById('stat-recent');
    if (s1) s1.textContent = total;
    if (s2) s2.textContent = cats;
    if (s3) s3.textContent = recent;
  }

  // ── Details Modal ──────────────────────────────────────────────────────────

  function openDetails(id) {
    const opp = opportunities.find(o => o.id === id);
    if (!opp) return;

    const title = document.getElementById('details-title');
    const table = document.getElementById('details-table');
    if (title) title.textContent = opp.name;

    if (table) {
      table.innerHTML = `
        ${row('Category',            opp.category)}
        ${row('Duration',            opp.duration)}
        ${row('Start Date',          opp.start_date)}
        ${row('Skills to Gain',      opp.skills)}
        ${row('Future Opportunities',opp.future_opportunities)}
        ${opp.max_applicants ? row('Max Applicants', opp.max_applicants) : ''}
        ${row('Description',         opp.description)}`;
    }

    openModal('details-modal');
  }

  function row(label, value) {
    return `<tr>
      <td>${esc(label)}</td>
      <td>${esc(String(value || ''))}</td>
    </tr>`;
  }

  // ── Add / Edit Form ────────────────────────────────────────────────────────

  function wireAddButton() {
    const btn = document.getElementById('add-opportunity');
    if (btn) btn.addEventListener('click', openAddForm);
  }

  function wireFormButtons() {
    const saveBtn   = document.getElementById('form-submit');
    const cancelBtn = document.getElementById('form-cancel');
    if (saveBtn)   saveBtn.addEventListener('click', submitForm);
    if (cancelBtn) cancelBtn.addEventListener('click', () => {
      closeModal('form-modal');
      editingId = null;
    });
  }

  function openAddForm() {
    editingId = null;
    clearForm();
    const title = document.getElementById('form-title');
    if (title) title.textContent = 'Add New Opportunity';
    hideErrorById('form-error');
    openModal('form-modal');
  }

  function openEditForm(id) {
    const opp = opportunities.find(o => o.id === id);
    if (!opp) return;
    editingId = id;

    const title = document.getElementById('form-title');
    if (title) title.textContent = 'Edit Opportunity';

    setVal('opp-name',        opp.name);
    setVal('opp-duration',    opp.duration);
    setVal('opp-start-date',  opp.start_date);
    setVal('opp-category',    opp.category);
    setVal('opp-skills',      opp.skills);
    setVal('opp-max',         opp.max_applicants || '');
    setVal('opp-description', opp.description);
    setVal('opp-future',      opp.future_opportunities);

    hideErrorById('form-error');
    openModal('form-modal');
  }

  function clearForm() {
    ['opp-name','opp-duration','opp-start-date','opp-skills',
     'opp-max','opp-description','opp-future'].forEach(id => setVal(id, ''));
    setVal('opp-category', '');
  }

  function setVal(id, value) {
    const el = document.getElementById(id);
    if (el) el.value = value || '';
  }

  function getVal(id) {
    const el = document.getElementById(id);
    return el ? el.value.trim() : '';
  }

  // ── Submit Form ────────────────────────────────────────────────────────────

  async function submitForm() {
    hideErrorById('form-error');

    const payload = {
      name:                 getVal('opp-name'),
      duration:             getVal('opp-duration'),
      start_date:           getVal('opp-start-date'),
      category:             getVal('opp-category'),
      skills:               getVal('opp-skills'),
      max_applicants:       getVal('opp-max') || null,
      description:          getVal('opp-description'),
      future_opportunities: getVal('opp-future'),
    };

    // Validate required fields
    const required = [
      { key: 'name',                 label: 'Opportunity Name'     },
      { key: 'duration',             label: 'Duration'             },
      { key: 'start_date',           label: 'Start Date'           },
      { key: 'category',             label: 'Category'             },
      { key: 'skills',               label: 'Skills to Gain'       },
      { key: 'description',          label: 'Description'          },
      { key: 'future_opportunities', label: 'Future Opportunities' },
    ];

    for (const field of required) {
      if (!payload[field.key]) {
        showErrorById('form-error', `"${field.label}" is required.`);
        return;
      }
    }

    const isEdit = editingId !== null;
    const url    = isEdit ? `/api/opportunities/${editingId}` : '/api/opportunities';
    const method = isEdit ? 'PUT' : 'POST';

    const { ok, data } = await apiFetch(url, {
      method,
      body: JSON.stringify(payload),
    });

    if (ok) {
      if (isEdit) {
        opportunities = opportunities.map(o => o.id === editingId ? data : o);
      } else {
        opportunities.unshift(data);
      }
      renderCards();
      updateStats();
      closeModal('form-modal');
      editingId = null;
    } else {
      showErrorById('form-error', data.error || 'Failed to save opportunity.');
    }
  }

  // ── Delete ─────────────────────────────────────────────────────────────────

  async function deleteOpp(id) {
    const opp = opportunities.find(o => o.id === id);
    if (!opp) return;

    const confirmed = confirm(`Are you sure you want to delete "${opp.name}"?\nThis cannot be undone.`);
    if (!confirmed) return;

    const { ok } = await apiFetch(`/api/opportunities/${id}`, { method: 'DELETE' });
    if (ok) {
      opportunities = opportunities.filter(o => o.id !== id);
      renderCards();
      updateStats();
    }
  }

  // ── Logout ─────────────────────────────────────────────────────────────────

  function wireLogout() {
    const btn = document.getElementById('logout');
    if (btn) {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        await apiFetch('/api/logout', { method: 'POST' });
        location.href = '/';
      });
    }
  }

  // ── Modal helpers ──────────────────────────────────────────────────────────

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) { el.classList.add('show'); el.style.display = 'flex'; }
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) { el.classList.remove('show'); el.style.display = 'none'; }
  }

} // end dashboard