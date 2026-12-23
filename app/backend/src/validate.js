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

function validateRegistration(body) {
  const b = body || {};
  const errors = [];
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

  if (!value.fullName || !NAME_RE.test(value.fullName)) errors.push('Full name must be 3-80 letters');
  if (!value.fatherName || !NAME_RE.test(value.fatherName)) errors.push("Father's name must be 3-80 letters");
  if (!value.cnic || !CNIC_RE.test(value.cnic)) errors.push('CNIC must look like 12345-1234567-1');
  if (!value.email || value.email.length > 120 || !EMAIL_RE.test(value.email)) errors.push('Email address is not valid');
  if (!value.phone || !PHONE_RE.test(value.phone)) errors.push('Phone must look like 0300-1234567');
  if (!CATEGORIES.includes(value.category)) errors.push('Choose a valid subject group');
  if (!value.centreId) errors.push('Choose a test centre');
  if (!value.sessionId) errors.push('Choose an exam session');

  if (value.phone && PHONE_RE.test(value.phone) && !value.phone.includes('-')) {
    value.phone = `${value.phone.slice(0, 4)}-${value.phone.slice(4)}`;
  }
  return { errors, value };
}

function isValidCnic(cnic) {
  return typeof cnic === 'string' && CNIC_RE.test(cnic.trim());
}

module.exports = { validateRegistration, isValidCnic, CATEGORIES };
