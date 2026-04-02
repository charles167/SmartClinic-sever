import dotenv from 'dotenv';
dotenv.config();

import app from './app.js';
import { testConnection } from './db/index.js';

const PORT = Number(process.env.PORT) || 3005;

async function start() {
  await testConnection();

  app.listen(PORT, () => {
    console.log(`SmartClinic API running on http://localhost:${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV ?? 'development'}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
