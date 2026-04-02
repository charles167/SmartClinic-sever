import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { Pool } from 'pg';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname  = dirname(__filename);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

async function migrate() {
  const sql = readFileSync(join(__dirname, 'schema.sql'), 'utf8');
  console.log('Running schema migration…');
  await pool.query(sql);
  console.log('✅ Schema applied successfully');

  // Seed default admin user if none exists
  const { rows } = await pool.query(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`);
  if (rows.length === 0) {
    const hash = await bcrypt.hash('Admin@2026!', 12);
    await pool.query(
      `INSERT INTO users (email, password_hash, name, role) VALUES ($1, $2, $3, 'admin')`,
      ['admin@smartclinic.edu.ng', hash, 'Admin User'],
    );
    console.log('✅ Default admin seeded: admin@smartclinic.edu.ng / Admin@2026!');
  } else {
    console.log('ℹ️  Admin user already exists, skipping seed');
  }

  await pool.end();
}

migrate().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
