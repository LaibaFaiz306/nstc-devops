// Shared helpers for every page.
const API = '/api';

async function api(path, options = {}) {
  const res = await fetch(API + path, {
    ...options,
    headers: { 'content-type': 'application/json', ...(options.headers || {}) },
  });
  let body = null;
  if (res.status !== 204) {
    try { body = await res.json(); } catch (e) { body = null; }
  }
  if (!res.ok) {
    const errors = (body && body.errors) || [`Request failed (${res.status})`];
    const err = new Error(errors.join(', '));
    err.errors = errors;
    err.status = res.status;
    throw err;
  }
  return body;
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v);
  }
  for (const c of children) node.append(c);
  return node;
}

function showAlert(box, kind, title, items = []) {
  box.className = `alert ${kind}`;
  box.replaceChildren(el('strong', { text: title }));
  if (items.length) {
    const ul = el('ul');
    items.forEach((i) => ul.append(el('li', { text: i })));
    box.append(ul);
  }
}

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

// Highlight the current page in the nav bar.
document.querySelectorAll('nav a').forEach((a) => {
  if (a.getAttribute('href') === location.pathname || (location.pathname === '/' && a.getAttribute('href') === '/index.html')) {
    a.classList.add('active');
  }
});
