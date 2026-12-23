'use strict';

// Reference data loaded on first start (both the PostgreSQL and in-memory stores use it).
const CENTRES = [
  { code: 'ISB', city: 'Islamabad', venue: 'HEC Secretariat, H-9', capacity: 1200 },
  { code: 'LHR', city: 'Lahore', venue: 'Punjab University, New Campus', capacity: 1500 },
  { code: 'KHI', city: 'Karachi', venue: 'NED University, University Road', capacity: 1500 },
  { code: 'PEW', city: 'Peshawar', venue: 'University of Peshawar', capacity: 900 },
  { code: 'QTA', city: 'Quetta', venue: 'University of Balochistan', capacity: 600 },
  { code: 'WAH', city: 'Wah Cantt', venue: 'COMSATS University, Wah Campus', capacity: 700 },
  { code: 'MUX', city: 'Multan', venue: 'Bahauddin Zakariya University', capacity: 800 },
];

const SESSIONS = [
  { code: 'S1-27', title: 'NSTC Spring 2027 (Session I)', examDate: '2027-02-14', lastDate: '2027-01-31', feePkr: 1500, open: true },
  { code: 'S2-27', title: 'NSTC Summer 2027 (Session II)', examDate: '2027-05-16', lastDate: '2027-04-30', feePkr: 1500, open: true },
  { code: 'S3-26', title: 'NSTC Autumn 2026 (Session III)', examDate: '2026-11-22', lastDate: '2026-11-01', feePkr: 1200, open: false },
];

module.exports = { CENTRES, SESSIONS };
