require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const db = require('../db');

async function setup() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  const name = process.env.ADMIN_NAME || 'CampusHub Administrator';

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Set a valid ADMIN_EMAIL in backend/.env before running setup.');
  }
  if (password.length < 12 || password.length > 72) {
    throw new Error('Set an ADMIN_PASSWORD between 12 and 72 characters in backend/.env before running setup.');
  }

  await db.initialize();
  const hash = await bcrypt.hash(password, 12);
  await db.query(
    `INSERT INTO users (full_name, email, password_hash, role, status)
     VALUES (?, ?, ?, 'admin', 'active')
     ON DUPLICATE KEY UPDATE full_name = VALUES(full_name), password_hash = VALUES(password_hash),
       role = 'admin', status = 'active'`,
    [name, email, hash]
  );

  await db.query(
    `INSERT IGNORE INTO categories (name, status) VALUES
     ('Internships', 'active'), ('Scholarships', 'active'), ('Research', 'active'),
     ('Events', 'active'), ('Volunteer', 'active'), ('Workshops', 'active')`
  );

  console.log('CampusHub database setup completed.');
  console.log(`Admin account prepared for: ${email}`);
  console.log('For security, the password is not displayed.');
  process.exit(0);
}

setup().catch((error) => {
  console.error('Database setup failed:', error.message);
  process.exit(1);
});
