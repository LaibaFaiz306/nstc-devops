'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');
const { createMemoryRepo } = require('../src/repo-memory');
const { validateRegistration } = require('../src/validate');

const ADMIN = 'test-admin-token';
let server;
let base;

before(async () => {
  const app = createApp({ repo: createMemoryRepo(), adminToken: ADMIN, version: 'test' });
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

const applicant = (over = {}) => ({
  fullName: 'Ayesha Khan',
  fatherName: 'Imran Khan',
  cnic: '37405-1234567-8',
  email: 'ayesha@example.com',
  phone: '03001234567',
  category: 'Computer Science',
  centreId: 6,
  sessionId: 1,
  ...over,
});

const post = (path, body, headers = {}) =>
  fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

test('health endpoint reports ok', async () => {
  const res = await fetch(`${base}/api/health`);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).status, 'ok');
});

test('lists test centres and sessions', async () => {
  const centres = await (await fetch(`${base}/api/centres`)).json();
  const sessions = await (await fetch(`${base}/api/sessions`)).json();
  assert.equal(centres.length, 7);
  assert.ok(sessions.some((s) => s.open));
  assert.ok(sessions.some((s) => !s.open));
});

test('validation rejects a bad CNIC and phone', () => {
  const { errors } = validateRegistration(applicant({ cnic: '123', phone: '12345' }));
  assert.equal(errors.length, 2);
});

test('validation normalises phone and email', () => {
  const { errors, value } = validateRegistration(applicant({ email: ' AYESHA@Example.com ' }));
  assert.equal(errors.length, 0);
  assert.equal(value.phone, '0300-1234567');
  assert.equal(value.email, 'ayesha@example.com');
});

test('registers an applicant and blocks a duplicate', async () => {
  const res = await post('/api/registrations', applicant());
  assert.equal(res.status, 201);
  const reg = await res.json();
  assert.match(reg.registrationNo, /^NSTC-\d{4}-\d{6}$/);
  assert.equal(reg.status, 'PENDING');

  const dup = await post('/api/registrations', applicant());
  assert.equal(dup.status, 409);
});

test('refuses a closed session', async () => {
  const res = await post('/api/registrations', applicant({ cnic: '61101-7654321-2', sessionId: 3 }));
  assert.equal(res.status, 409);
});

test('returns 400 with all validation errors', async () => {
  const res = await post('/api/registrations', { fullName: 'x' });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.ok(body.errors.length >= 5);
});

test('status lookup finds the registration by CNIC', async () => {
  const res = await fetch(`${base}/api/registrations/status?cnic=37405-1234567-8`);
  assert.equal(res.status, 200);
  const list = await res.json();
  assert.equal(list.length, 1);
  assert.equal(list[0].centreCity, 'Wah Cantt');
  assert.equal(list[0].email, undefined, 'status lookup must not leak contact details');
});

test('admin API needs the token', async () => {
  const res = await fetch(`${base}/api/admin/registrations`);
  assert.equal(res.status, 401);
});

test('admin confirms a registration and a roll number is issued', async () => {
  const headers = { 'x-admin-token': ADMIN };
  const list = await (await fetch(`${base}/api/admin/registrations`, { headers })).json();
  const res = await fetch(`${base}/api/admin/registrations/${list[0].id}/confirm`, { method: 'PATCH', headers });
  assert.equal(res.status, 200);
  const reg = await res.json();
  assert.equal(reg.status, 'CONFIRMED');
  assert.equal(reg.rollNo, 'S1-27-WAH-00001');

  const stats = await (await fetch(`${base}/api/admin/stats`, { headers })).json();
  assert.equal(stats.confirmed, 1);
});

test('exposes Prometheus metrics', async () => {
  const text = await (await fetch(`${base}/metrics`)).text();
  assert.match(text, /http_requests_total/);
  assert.match(text, /nstc_registrations_total/);
});
