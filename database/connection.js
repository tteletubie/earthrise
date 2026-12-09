const Database = require('better-sqlite3');
const { app } = require('electron');
const path = require('path');
const fs = require('fs');

const dbPath = process.env.EARTHRISE_DATABASE_PATH
  || (app.isPackaged
    ? path.join(app.getPath('userData'), 'db.db')
    : path.join(__dirname, '..', 'db.db'));
const db = new Database(dbPath);

// Enable foreign keys and Write-Ahead Logging
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

const schemaPath = path.join(__dirname, 'database.sql');

if (!fs.existsSync(schemaPath)) {
  console.warn(`[Database] Schema file not found: ${schemaPath}`);
} else {
  try {
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    db.exec(schemaSql);
    console.warn(`[Database] Schema loaded successfully: ${schemaPath}`);
  } catch (error) {
    console.error(`[Database] Failed to execute schema: ${schemaPath}`, error);
  }
}

function addColumnIfMissing(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.some((entry) => entry.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

addColumnIfMissing('libro', 'ilustrador', 'VARCHAR(120)');
addColumnIfMissing('libro', 'paginas', 'INTEGER');
addColumnIfMissing('libro', 'tipo_contenido', "VARCHAR(10) NOT NULL DEFAULT 'pdf'");
addColumnIfMissing('libro', 'minutos_lectura', 'INTEGER');
addColumnIfMissing('libro', 'estado', "VARCHAR(20) NOT NULL DEFAULT 'Borrador'");
addColumnIfMissing('actividad', 'minutos', 'INTEGER NOT NULL DEFAULT 8');
addColumnIfMissing('actividad', 'tipo', "VARCHAR(30) NOT NULL DEFAULT 'conversacion'");
addColumnIfMissing('actividad', 'contenido', "TEXT NOT NULL DEFAULT '[]'");
addColumnIfMissing('usuario', 'es_sistema', 'INTEGER NOT NULL DEFAULT 0');

require('./seedBooks')(db);

module.exports = db;
