'use strict';

const CATEGORIES = [
  'Pre-Engineering',
  'Pre-Medical',
  'Computer Science',
  'Business & Commerce',
  'Arts & Humanities',
];

const CNIC_RE = /^\d{5}-\d{7}-\d$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^03\d{2}-?\d{7}$/;
const NAME_RE = /^[A-Za-z][A-Za-z .'-]{2,79}$/;

function clean(v) {
  return typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : v;
}

function toId(v) {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function matches(re) {
  return (v) => typeof v === 'string' && re.test(v);
}

// Each rule: the field to check, a test that must pass, and the message shown when it fails.
const RULES = [
  ['fullName', matches(NAME_RE), 'Full name must be 3-80 letters'],
  ['fatherName', matches(NAME_RE), "Father's name must be 3-80 letters"],
  ['cnic', matches(CNIC_RE), 'CNIC must look like 12345-1234567-1'],
  ['email', (v) => matches(EMAIL_RE)(v) && v.length <= 120, 'Email address is not valid'],
  ['phone', matches(PHONE_RE), 'Phone must look like 0300-1234567'],
  ['category', (v) => CATEGORIES.includes(v), 'Choose a valid subject group'],
  ['centreId', Boolean, 'Choose a test centre'],
  ['sessionId', Boolean, 'Choose an exam session'],
];

function normalisePhone(phone) {
  if (matches(PHONE_RE)(phone) && !phone.includes('-')) return `${phone.slice(0, 4)}-${phone.slice(4)}`;
  return phone;
}

function validateRegistration(body) {
  const b = body || {};
  const value = {
    fullName: clean(b.fullName),
    fatherName: clean(b.fatherName),
    cnic: clean(b.cnic),
    email: typeof b.email === 'string' ? b.email.trim().toLowerCase() : b.email,
    phone: clean(b.phone),
    category: clean(b.category),
    centreId: toId(b.centreId),
    sessionId: toId(b.sessionId),
  };
  const errors = RULES.filter(([field, ok]) => !ok(value[field])).map(([, , message]) => message);
  value.phone = normalisePhone(value.phone);
  return { errors, value };
}

function isValidCnic(cnic) {
  return typeof cnic === 'string' && CNIC_RE.test(cnic.trim());
}

module.exports = { validateRegistration, isValidCnic, CATEGORIES };
