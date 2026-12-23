'use strict';

// Local development only: serves the frontend and the API from one Node process
// with the in-memory store, so the UI can be tried without Docker.
//   node dev/local-server.js   ->  http://localhost:8080
const path = require('path');
const express = require('express');
const { createApp } = require('../src/app');
const { createMemoryRepo } = require('../src/repo-memory');

const port = Number(process.env.PORT || 8080);
const app = createApp({
  repo: createMemoryRepo(),
  adminToken: process.env.ADMIN_TOKEN || 'local-admin-token',
  version: 'local-dev',
});
app.use(express.static(path.join(__dirname, '../../frontend/public')));
app.listen(port, () => console.log(`NSTC local dev server on http://localhost:${port}`));
