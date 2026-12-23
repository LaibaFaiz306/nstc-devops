function fill(select, items, label, value, disabled = () => false) {
  select.replaceChildren(el('option', { value: '', text: `Select ${label}` }));
  items.forEach((i) => {
    const opt = el('option', { value: value(i), text: typeof i === 'string' ? i : i.label });
    if (disabled(i)) opt.disabled = true;
    select.append(opt);
  });
}

// 1234512345671 -> 12345-1234567-1 (dashes added while typing)
function formatCnic(raw) {
  const d = raw.replace(/\D/g, '').slice(0, 13);
  return [d.slice(0, 5), d.slice(5, 12), d.slice(12)].filter(Boolean).join('-');
}

// The confirmation slip shown after a successful registration.
function slip(reg) {
  return [
    el('h2', { text: 'Registration successful' }),
    el('p', {}, 'Your registration number is ', el('strong', { 'data-testid': 'reg-no', text: reg.registrationNo })),
    el('p', { class: 'meta', text: `${reg.fullName} | ${reg.category}` }),
    el('p', { class: 'meta', text: `${reg.sessionTitle} on ${formatDate(reg.examDate)}` }),
    el('p', { class: 'meta', text: `Centre: ${reg.centreCity}, ${reg.centreVenue}` }),
    el('p', {}, 'Status: ', el('span', { class: `badge ${reg.status}`, text: reg.status })),
    el('p', { class: 'hint', text: 'Pay the fee at any bank branch. Your roll number appears on the Check Status page after verification.' }),
    el('a', { class: 'btn', href: '/status.html', text: 'Check status' }),
  ];
}

(async function register() {
  const form = document.getElementById('reg-form');
  const errorsBox = document.getElementById('errors');
  const result = document.getElementById('result');
  const submitBtn = document.getElementById('submit-btn');

  try {
    const [sessions, centres, categories] = await Promise.all([api('/sessions'), api('/centres'), api('/categories')]);
    fill(form.sessionId, sessions.map((s) => ({ ...s, label: s.open ? s.title : `${s.title} (closed)` })),
      'a session', (s) => s.id, (s) => !s.open);
    fill(form.centreId, centres.map((c) => ({ ...c, label: `${c.city} - ${c.venue}` })), 'a centre', (c) => c.id);
    fill(form.category, categories, 'a group', (c) => c);
  } catch (e) {
    showAlert(errorsBox, 'error', 'Could not load the form data. Please refresh the page.');
    submitBtn.disabled = true;
  }

  // Auto-insert dashes while typing the CNIC.
  form.cnic.addEventListener('input', () => { form.cnic.value = formatCnic(form.cnic.value); });

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    errorsBox.className = 'hidden';
    const data = Object.fromEntries(new FormData(form).entries());
    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting...';
    try {
      const reg = await api('/registrations', { method: 'POST', body: JSON.stringify(data) });
      form.classList.add('hidden');
      result.className = 'card slip';
      result.replaceChildren(...slip(reg));
    } catch (e) {
      showAlert(errorsBox, 'error', 'Please fix the following:', e.errors || [e.message]);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Submit registration';
    }
  });
}());
