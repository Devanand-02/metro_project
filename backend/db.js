const { Pool } = require('pg');

const pool = new Pool({
    user: 'postgres',
    host: 'localhost',
    database: 'metro_db',
    password: 'yued4f8d44', // replace this
    port: 5432,
});

module.exports = pool;