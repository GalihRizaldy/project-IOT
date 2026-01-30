const sqlite3 = require("sqlite3").verbose();
const path = require("path");

const dbPath = path.resolve(__dirname, "monitor.db");
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error("Error opening database " + dbPath + ": " + err.message);
  } else {
    console.log("Connected to SQLite database.");
    db.run(
      `CREATE TABLE IF NOT EXISTS sensor_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            temperature REAL,
            humidity REAL,
            distance REAL,
            rssi INTEGER DEFAULT 0,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
      (err) => {
        if (err) {
          console.error("Error creating table:", err.message);
        } else {
             // Attempt to add column if it doesn't exist (Simple migration)
             db.run(`ALTER TABLE sensor_logs ADD COLUMN rssi INTEGER DEFAULT 0`, (err) => {
                // Ignore error if column exists
             });
        }
      }
    );
  }
});

module.exports = db;
