(function status() {
  const form = document.getElementById('status-form');
  const msg = document.getElementById('msg');
  const results = document.getElementById('results');

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    msg.className = 'hidden';
    results.replaceChildren();
    const cnic = form.cnic.value.trim();
    try {
      const regs = await api(`/registrations/status?cnic=${encodeURIComponent(cnic)}`);
      if (!regs.length) {
        showAlert(msg, 'error', 'No registration found for this CNIC.');
        return;
      }
      results.replaceChildren(...regs.map((r) => el('div', { class: `card ${r.status === 'CONFIRMED' ? 'slip' : ''}`, 'data-testid': 'status-card' },
        el('h3', { text: r.sessionTitle }),
        el('div', { class: 'meta', text: `Registration no: ${r.registrationNo}` }),
        el('div', { class: 'meta', text: `${r.fullName} | ${r.category}` }),
        el('div', { class: 'meta', text: `Exam: ${formatDate(r.examDate)} at ${r.centreCity}` }),
        el('div', { class: 'meta', text: r.centreVenue }),
        el('p', {}, el('span', { class: `badge ${r.status}`, 'data-testid': 'status-badge', text: r.status === 'CONFIRMED' ? 'Confirmed' : 'Fee pending' })),
        r.rollNo ? el('p', {}, 'Roll number: ', el('strong', { 'data-testid': 'roll-no', text: r.rollNo })) : el('span'),
      )));
    } catch (e) {
      showAlert(msg, 'error', e.message);
    }
  });
}());
