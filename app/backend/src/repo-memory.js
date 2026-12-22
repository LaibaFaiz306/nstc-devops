'use strict';

const { CENTRES, SESSIONS } = require('./seed');

// In-memory store used by unit tests and quick local runs without PostgreSQL.
function createMemoryRepo() {
  const centres = CENTRES.map((c, i) => ({ id: i + 1, ...c }));
  const sessions = SESSIONS.map((s, i) => ({ id: i + 1, ...s }));
  let regs = [];
  let nextId = 1;
  const rollSeq = {};

  const view = (r) => {
    const c = centres.find((x) => x.id === r.centreId);
    const s = sessions.find((x) => x.id === r.sessionId);
    return { ...r, centreCity: c.city, centreVenue: c.venue, sessionTitle: s.title, examDate: s.examDate };
  };

  return {
    kind: 'memory',
    async init() {},
    async ping() { return true; },
    async close() {},
    async listCentres() { return centres; },
    async getCentre(id) { return centres.find((c) => c.id === id) || null; },
    async listSessions() { return sessions; },
    async getSession(id) { return sessions.find((s) => s.id === id) || null; },

    async createRegistration(v) {
      if (regs.some((r) => r.cnic === v.cnic && r.sessionId === v.sessionId)) {
        const e = new Error('duplicate');
        e.code = 'DUPLICATE';
        throw e;
      }
      const id = nextId++;
      const reg = {
        id,
        registrationNo: `NSTC-${new Date().getFullYear()}-${String(id).padStart(6, '0')}`,
        ...v,
        status: 'PENDING',
        rollNo: null,
        createdAt: new Date().toISOString(),
      };
      regs.push(reg);
      return view(reg);
    },

    async findByCnic(cnic) {
      return regs.filter((r) => r.cnic === cnic).map(view);
    },

    async listRegistrations({ status } = {}) {
      return regs.filter((r) => !status || r.status === status).map(view).reverse();
    },

    async confirmRegistration(id) {
      const r = regs.find((x) => x.id === id);
      if (!r) return null;
      if (r.status !== 'CONFIRMED') {
        const c = centres.find((x) => x.id === r.centreId);
        const s = sessions.find((x) => x.id === r.sessionId);
        const key = `${s.code}-${c.code}`;
        rollSeq[key] = (rollSeq[key] || 0) + 1;
        r.status = 'CONFIRMED';
        r.rollNo = `${key}-${String(rollSeq[key]).padStart(5, '0')}`;
      }
      return view(r);
    },

    async deleteRegistration(id) {
      const before = regs.length;
      regs = regs.filter((r) => r.id !== id);
      return regs.length < before;
    },

    async stats() {
      const byCentre = centres.map((c) => ({
        city: c.city,
        total: regs.filter((r) => r.centreId === c.id).length,
      }));
      return {
        total: regs.length,
        confirmed: regs.filter((r) => r.status === 'CONFIRMED').length,
        pending: regs.filter((r) => r.status === 'PENDING').length,
        byCentre,
      };
    },
  };
}

module.exports = { createMemoryRepo };
