// Buttons for one registration: confirm the fee (if still pending) and delete.
function rowActions(r, adminApi, reload) {
  const actions = el('td');
  if (r.status !== 'CONFIRMED') {
    const ok = el('button', { class: 'btn small', 'data-testid': 'confirm-btn', text: 'Confirm fee' });
    ok.addEventListener('click', async () => {
      await adminApi(`/registrations/${r.id}/confirm`, { method: 'PATCH' });
      reload();
    });
    actions.append(ok, ' ');
  }
  const del = el('button', { class: 'btn small danger', text: 'Delete' });
  del.addEventListener('click', async () => {
    if (!confirm(`Delete registration ${r.registrationNo}?`)) return;
    await adminApi(`/registrations/${r.id}`, { method: 'DELETE' });
    reload();
  });
  actions.append(del);
  return actions;
}

function adminRow(r, adminApi, reload) {
  return el('tr', { 'data-testid': 'admin-row' },
    el('td', { text: r.registrationNo }),
    el('td', { text: r.fullName }),
    el('td', { text: r.cnic }),
    el('td', { text: r.sessionTitle }),
    el('td', { text: r.centreCity }),
    el('td', {}, el('span', { class: `badge ${r.status}`, text: r.rollNo || r.status })),
    rowActions(r, adminApi, reload),
  );
}

(function admin() {
  const loginForm = document.getElementById('login-form');
  const loginMsg = document.getElementById('login-msg');
  const dash = document.getElementById('dashboard');
  const rows = document.getElementById('rows');
  const filter = document.getElementById('filter');
  // Token lives only in this tab's sessionStorage, never in a cookie or URL.
  let token = sessionStorage.getItem('nstc-admin-token') || '';

  const adminApi = (path, opts = {}) => api(`/admin${path}`, { ...opts, headers: { 'x-admin-token': token } });

  async function load() {
    const q = filter.value ? `?status=${filter.value}` : '';
    const [stats, regs] = await Promise.all([adminApi('/stats'), adminApi(`/registrations${q}`)]);
    document.getElementById('s-total').textContent = stats.total;
    document.getElementById('s-confirmed').textContent = stats.confirmed;
    document.getElementById('s-pending').textContent = stats.pending;

    rows.replaceChildren(...regs.map((r) => adminRow(r, adminApi, load)));
  }

  async function open() {
    try {
      await load();
      loginForm.classList.add('hidden');
      dash.classList.remove('hidden');
    } catch (e) {
      sessionStorage.removeItem('nstc-admin-token');
      showAlert(loginMsg, 'error', e.status === 401 ? 'Wrong admin token.' : e.message);
    }
  }

  loginForm.addEventListener('submit', (ev) => {
    ev.preventDefault();
    token = loginForm.token.value;
    sessionStorage.setItem('nstc-admin-token', token);
    open();
  });
  filter.addEventListener('change', load);
  document.getElementById('logout').addEventListener('click', () => {
    sessionStorage.removeItem('nstc-admin-token');
    location.reload();
  });

  if (token) open();
}());
