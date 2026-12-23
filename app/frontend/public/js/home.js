(async function home() {
  const sessionsBox = document.getElementById('sessions');
  const centresBox = document.getElementById('centres');

  try {
    const [sessions, centres, health] = await Promise.all([
      api('/sessions'),
      api('/centres'),
      api('/health'),
    ]);

    sessionsBox.replaceChildren(...sessions.map((s) => el('div', { class: 'card', 'data-testid': 'session-card' },
      el('h3', { text: s.title }),
      el('div', { class: 'meta', text: `Exam date: ${formatDate(s.examDate)}` }),
      el('div', { class: 'meta', text: `Last date to apply: ${formatDate(s.lastDate)}` }),
      el('div', { class: 'meta', text: `Fee: PKR ${s.feePkr}` }),
      el('span', { class: `badge ${s.open ? 'open' : 'closed'}`, text: s.open ? 'Registration open' : 'Closed' }),
    )));

    centresBox.replaceChildren(...centres.map((c) => el('div', { class: 'card', 'data-testid': 'centre-card' },
      el('h3', { text: c.city }),
      el('div', { class: 'meta', text: c.venue }),
      el('div', { class: 'meta', text: `Seats: ${c.capacity}` }),
    )));

    document.getElementById('version').textContent = `API ${health.version}`;
  } catch (e) {
    sessionsBox.replaceChildren(el('div', { class: 'alert error', text: `Could not load data: ${e.message}` }));
    centresBox.replaceChildren();
  }
}());
