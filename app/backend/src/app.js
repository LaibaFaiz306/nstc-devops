'use strict';

const crypto = require('crypto');
const express = require('express');
const { validateRegistration, isValidCnic, CATEGORIES } = require('./validate');
const metrics = require('./metrics');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function tokenMatches(given, expected) {
  if (!expected || typeof given !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function createApp({ repo, adminToken, version = 'dev' }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '20kb' }));
  app.use(metrics.middleware);

  // ---- health & metrics ----
  app.get('/api/health', (req, res) => res.json({ status: 'ok', version }));
  app.get('/api/ready', wrap(async (req, res) => {
    try {
      await repo.ping();
      res.json({ status: 'ready', store: repo.kind });
    } catch (e) {
      res.status(503).json({ status: 'database unavailable' });
    }
  }));
  app.get('/metrics', metrics.handler);

  // ---- public API ----
  app.get('/api/centres', wrap(async (req, res) => res.json(await repo.listCentres())));
  app.get('/api/sessions', wrap(async (req, res) => res.json(await repo.listSessions())));
  app.get('/api/categories', (req, res) => res.json(CATEGORIES));

  app.post('/api/registrations', wrap(async (req, res) => {
    const { errors, value } = validateRegistration(req.body);
    if (errors.length) return res.status(400).json({ errors });

    const centre = await repo.getCentre(value.centreId);
    if (!centre) return res.status(400).json({ errors: ['Selected test centre does not exist'] });
    const session = await repo.getSession(value.sessionId);
    if (!session) return res.status(400).json({ errors: ['Selected exam session does not exist'] });
    if (!session.open) return res.status(409).json({ errors: ['Registration for this session is closed'] });

    try {
      const reg = await repo.createRegistration(value);
      metrics.registrations.inc({ centre: centre.city });
      return res.status(201).json(reg);
    } catch (e) {
      if (e.code === 'DUPLICATE') {
        return res.status(409).json({ errors: ['This CNIC is already registered for the selected session'] });
      }
      throw e;
    }
  }));

  app.get('/api/registrations/status', wrap(async (req, res) => {
    const cnic = String(req.query.cnic || '').trim();
    if (!isValidCnic(cnic)) return res.status(400).json({ errors: ['CNIC must look like 12345-1234567-1'] });
    const regs = await repo.findByCnic(cnic);
    // Only return what an applicant needs to see about their own registration.
    res.json(regs.map((r) => ({
      registrationNo: r.registrationNo,
      fullName: r.fullName,
      category: r.category,
      sessionTitle: r.sessionTitle,
      examDate: r.examDate,
      centreCity: r.centreCity,
      centreVenue: r.centreVenue,
      status: r.status,
      rollNo: r.rollNo,
    })));
  }));

  // ---- admin API (header: x-admin-token) ----
  const admin = express.Router();
  admin.use((req, res, next) => {
    if (!tokenMatches(req.get('x-admin-token'), adminToken)) {
      return res.status(401).json({ errors: ['Admin token is missing or wrong'] });
    }
    next();
  });
  admin.get('/registrations', wrap(async (req, res) => {
    const status = ['PENDING', 'CONFIRMED'].includes(req.query.status) ? req.query.status : undefined;
    res.json(await repo.listRegistrations({ status }));
  }));
  admin.get('/stats', wrap(async (req, res) => res.json(await repo.stats())));
  admin.patch('/registrations/:id/confirm', wrap(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ errors: ['Bad id'] });
    const reg = await repo.confirmRegistration(id);
    if (!reg) return res.status(404).json({ errors: ['Registration not found'] });
    res.json(reg);
  }));
  admin.delete('/registrations/:id', wrap(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ errors: ['Bad id'] });
    const ok = await repo.deleteRegistration(id);
    if (!ok) return res.status(404).json({ errors: ['Registration not found'] });
    res.status(204).end();
  }));
  app.use('/api/admin', admin);

  app.use('/api', (req, res) => res.status(404).json({ errors: ['Not found'] }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ errors: ['Body must be valid JSON'] });
    console.error(err);
    res.status(500).json({ errors: ['Something went wrong, please try again'] });
  });

  return app;
}

module.exports = { createApp };
