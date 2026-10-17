/*******************************************************************************
 * Author : PIYUSH KUMAR
 * User ID: 2501AI01
 * Course : CS2102 Digital Logic and Computer Organization
 *
 * DECLARATION OF AUTHORSHIP - "I declare that this submission is entirely my own work, neither
 * copied from nor shared with others."
 *
 * Vite settings: React, plus our API (api.js) inside Vite's own server.
 ******************************************************************************/
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { iitpsxApi } from './api.js';

// 127.0.0.1 only: the API runs programs, so it must not be reachable from the network
const server = { host: '127.0.0.1', port: 8000, strictPort: true };

export default defineConfig({
  plugins: [react(), iitpsxApi()],
  base: './',
  server,
  preview: server,
});