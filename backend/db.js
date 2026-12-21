const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const mysql = require('mysql2/promise');

const dbName = process.env.DB_NAME || 'taskflow_db';

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: dbName,
  dateStrings: ['DATE'],
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

async function testConnection() {
  const missingVars = [];
  if (!process.env.DB_USER) missingVars.push('DB_USER');
  if (process.env.DB_PASSWORD === undefined) missingVars.push('DB_PASSWORD');

  if (missingVars.length > 0) {
    console.error(
      `Missing required database environment variable(s): ${missingVars.join(', ')}`
    );
    return false;
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.ping();
    console.log(`Connected to MySQL database "${dbName}".`);
    return true;
  } catch (error) {
    console.error('Database connection failed:', error.code || error.message);
    return false;
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

if (require.main === module) {
  testConnection().finally(() => pool.end());
}

module.exports = {
  pool,
  testConnection,
};
