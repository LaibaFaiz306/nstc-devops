'use strict';

const { Pool } = require('pg');
const { CENTRES, SESSIONS } = require('./seed');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS test_centres (
  id        SERIAL PRIMARY KEY,
  code      VARCHAR(5)   NOT NULL UNIQUE,
  city      VARCHAR(60)  NOT NULL,
  venue     VARCHAR(120) NOT NULL,
  capacity  INTEGER      NOT NULL
);
CREATE TABLE IF NOT EXISTS exam_sessions (
  id         SERIAL PRIMARY KEY,
  code       VARCHAR(10)  NOT NULL UNIQUE,
  title      VARCHAR(120) NOT NULL,
  exam_date  DATE         NOT NULL,
  last_date  DATE         NOT NULL,
  fee_pkr    INTEGER      NOT NULL,
  open       BOOLEAN      NOT NULL DEFAULT TRUE
);
CREATE TABLE IF NOT EXISTS registrations (
  id               SERIAL PRIMARY KEY,
  registration_no  VARCHAR(20)  UNIQUE,
  full_name        VARCHAR(80)  NOT NULL,
  father_name      VARCHAR(80)  NOT NULL,
  cnic             VARCHAR(15)  NOT NULL,
  email            VARCHAR(120) NOT NULL,
  phone            VARCHAR(12)  NOT NULL,
  category         VARCHAR(40)  NOT NULL,
  centre_id        INTEGER      NOT NULL REFERENCES test_centres(id),
  session_id       INTEGER      NOT NULL REFERENCES exam_sessions(id),
  status           VARCHAR(10)  NOT NULL DEFAULT 'PENDING',
  roll_no          VARCHAR(20),
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  UNIQUE (cnic, session_id)
);
CREATE TABLE IF NOT EXISTS roll_counters (
  key   VARCHAR(20) PRIMARY KEY,
  last  INTEGER NOT NULL
);
`;

const SELECT_REG = `
SELECT r.id, r.registration_no, r.full_name, r.father_name, r.cnic, r.email, r.phone,
       r.category, r.centre_id, r.session_id, r.status, r.roll_no, r.created_at,
       c.city AS centre_city, c.venue AS centre_venue,
       s.title AS session_title, to_char(s.exam_date, 'YYYY-MM-DD') AS exam_date
FROM registrations r
JOIN test_centres c ON c.id = r.centre_id
JOIN exam_sessions s ON s.id = r.session_id`;

const mapReg = (r) => ({
  id: r.id,
  registrationNo: r.registration_no,
  fullName: r.full_name,
  fatherName: r.father_name,
  cnic: r.cnic,
  email: r.email,
  phone: r.phone,
  category: r.category,
  centreId: r.centre_id,
  sessionId: r.session_id,
  status: r.status,
  rollNo: r.roll_no,
  createdAt: r.created_at,
  centreCity: r.centre_city,
  centreVenue: r.centre_venue,
  sessionTitle: r.session_title,
  examDate: r.exam_date,
});

const mapSession = (s) => ({
  id: s.id,
  code: s.code,
  title: s.title,
  examDate: s.exam_date,
  lastDate: s.last_date,
  feePkr: s.fee_pkr,
  open: s.open,
});

function createPgRepo(config) {
  const pool = new Pool({ ...config, max: 10 });

  async function one(sql, params) {
    const { rows } = await pool.query(sql, params);
    return rows[0] || null;
  }

  return {
    kind: 'postgres',
    async init() {
      await pool.query(SCHEMA);
      for (const c of CENTRES) {
        await pool.query(
          `INSERT INTO test_centres (code, city, venue, capacity) VALUES ($1,$2,$3,$4)
           ON CONFLICT (code) DO NOTHING`,
          [c.code, c.city, c.venue, c.capacity],
        );
      }
      for (const s of SESSIONS) {
        await pool.query(
          `INSERT INTO exam_sessions (code, title, exam_date, last_date, fee_pkr, open)
           VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (code) DO NOTHING`,
          [s.code, s.title, s.examDate, s.lastDate, s.feePkr, s.open],
        );
      }
    },
    async ping() {
      await pool.query('SELECT 1');
      return true;
    },
    async close() {
      await pool.end();
    },
    async listCentres() {
      const { rows } = await pool.query('SELECT id, code, city, venue, capacity FROM test_centres ORDER BY city');
      return rows;
    },
    async getCentre(id) {
      return one('SELECT id, code, city, venue, capacity FROM test_centres WHERE id = $1', [id]);
    },
    async listSessions() {
      const { rows } = await pool.query(
        `SELECT id, code, title, to_char(exam_date,'YYYY-MM-DD') AS exam_date,
                to_char(last_date,'YYYY-MM-DD') AS last_date, fee_pkr, open
         FROM exam_sessions ORDER BY exam_date`,
      );
      return rows.map(mapSession);
    },
    async getSession(id) {
      const s = await one(
        `SELECT id, code, title, to_char(exam_date,'YYYY-MM-DD') AS exam_date,
                to_char(last_date,'YYYY-MM-DD') AS last_date, fee_pkr, open
         FROM exam_sessions WHERE id = $1`,
        [id],
      );
      return s && mapSession(s);
    },

    async createRegistration(v) {
      try {
        const ins = await one(
          `INSERT INTO registrations (full_name, father_name, cnic, email, phone, category, centre_id, session_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
          [v.fullName, v.fatherName, v.cnic, v.email, v.phone, v.category, v.centreId, v.sessionId],
        );
        const regNo = `NSTC-${new Date().getFullYear()}-${String(ins.id).padStart(6, '0')}`;
        await pool.query('UPDATE registrations SET registration_no = $1 WHERE id = $2', [regNo, ins.id]);
        return mapReg(await one(`${SELECT_REG} WHERE r.id = $1`, [ins.id]));
      } catch (e) {
        if (e.code === '23505') {
          const dup = new Error('duplicate');
          dup.code = 'DUPLICATE';
          throw dup;
        }
        throw e;
      }
    },

    async findByCnic(cnic) {
      const { rows } = await pool.query(`${SELECT_REG} WHERE r.cnic = $1 ORDER BY r.id`, [cnic]);
      return rows.map(mapReg);
    },

    async listRegistrations({ status } = {}) {
      const { rows } = status
        ? await pool.query(`${SELECT_REG} WHERE r.status = $1 ORDER BY r.id DESC`, [status])
        : await pool.query(`${SELECT_REG} ORDER BY r.id DESC`);
      return rows.map(mapReg);
    },

    async confirmRegistration(id) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows } = await client.query(
          `SELECT r.status, c.code AS centre_code, s.code AS session_code
           FROM registrations r JOIN test_centres c ON c.id = r.centre_id
           JOIN exam_sessions s ON s.id = r.session_id
           WHERE r.id = $1 FOR UPDATE OF r`,
          [id],
        );
        if (!rows[0]) {
          await client.query('ROLLBACK');
          return null;
        }
        if (rows[0].status !== 'CONFIRMED') {
          const key = `${rows[0].session_code}-${rows[0].centre_code}`;
          const seq = await client.query(
            `INSERT INTO roll_counters (key, last) VALUES ($1, 1)
             ON CONFLICT (key) DO UPDATE SET last = roll_counters.last + 1 RETURNING last`,
            [key],
          );
          const rollNo = `${key}-${String(seq.rows[0].last).padStart(5, '0')}`;
          await client.query(`UPDATE registrations SET status = 'CONFIRMED', roll_no = $1 WHERE id = $2`, [rollNo, id]);
        }
        await client.query('COMMIT');
      } catch (e) {
        await client.query('ROLLBACK');
        throw e;
      } finally {
        client.release();
      }
      return mapReg(await one(`${SELECT_REG} WHERE r.id = $1`, [id]));
    },

    async deleteRegistration(id) {
      const res = await pool.query('DELETE FROM registrations WHERE id = $1', [id]);
      return res.rowCount > 0;
    },

    async stats() {
      const totals = await one(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status = 'CONFIRMED')::int AS confirmed,
                COUNT(*) FILTER (WHERE status = 'PENDING')::int AS pending
         FROM registrations`,
      );
      const { rows } = await pool.query(
        `SELECT c.city, COUNT(r.id)::int AS total
         FROM test_centres c LEFT JOIN registrations r ON r.centre_id = c.id
         GROUP BY c.city ORDER BY c.city`,
      );
      return { ...totals, byCentre: rows };
    },
  };
}

module.exports = { createPgRepo };
