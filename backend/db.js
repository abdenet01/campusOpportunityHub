const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const config = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'campushub',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  multipleStatements: true,
};

let pool;

function getPool() {
  if (!pool) pool = mysql.createPool(config);
  return pool;
}

async function initialize() {
  const server = await mysql.createConnection({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    multipleStatements: true,
  });

  try {
    await server.query(`CREATE DATABASE IF NOT EXISTS \`${config.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  } finally {
    await server.end();
  }

  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await getPool().query(schema);

  // CREATE TABLE IF NOT EXISTS does not add columns to databases created by older versions.
  const [profileImageColumn] = await getPool().query(
    `SELECT COUNT(*) AS total FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND COLUMN_NAME = 'profile_image_url'`,
    [config.database]
  );
  if (Number(profileImageColumn[0].total) === 0) {
    await getPool().query('ALTER TABLE users ADD COLUMN profile_image_url VARCHAR(500) NULL AFTER major');
  }

  // Student profile fields added safely for existing databases.
  const profileColumns = {
    telegram_username: 'VARCHAR(120) NULL', academic_year: 'VARCHAR(40) NULL', gpa: 'DECIMAL(4,2) NULL',
    experience: 'TEXT NULL', career_interests: 'VARCHAR(1000) NULL', github_url: 'VARCHAR(500) NULL',
    linkedin_url: 'VARCHAR(500) NULL', portfolio_url: 'VARCHAR(500) NULL'
  };
  for (const [column, definition] of Object.entries(profileColumns)) {
    const [found] = await getPool().query(
      `SELECT COUNT(*) AS total FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME='users' AND COLUMN_NAME=?`,
      [config.database, column]
    );
    if (Number(found[0].total) === 0) await getPool().query(`ALTER TABLE users ADD COLUMN ${column} ${definition}`);
  }
  await getPool().query(`CREATE TABLE IF NOT EXISTS student_documents (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, user_id INT UNSIGNED NOT NULL, document_type ENUM('cv','certificate','portfolio') NOT NULL,
    original_name VARCHAR(255) NOT NULL, stored_name VARCHAR(255) NOT NULL, mime_type VARCHAR(120) NOT NULL, file_size INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(id), KEY idx_student_documents_user(user_id),
    CONSTRAINT fk_student_documents_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`);
  await getPool().query(`CREATE TABLE IF NOT EXISTS student_settings (
    user_id INT UNSIGNED NOT NULL, email_notifications TINYINT(1) NOT NULL DEFAULT 1, deadline_alerts TINYINT(1) NOT NULL DEFAULT 1,
    theme ENUM('light','dark','system') NOT NULL DEFAULT 'system', updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY(user_id), CONSTRAINT fk_student_settings_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`);
}

async function query(sql, params) {
  const [rows] = await getPool().execute(sql, params || []);
  return rows;
}

async function transaction(callback) {
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { initialize, query, transaction, getPool };
