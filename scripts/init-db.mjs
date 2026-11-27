import { createClient } from "@libsql/client";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN,
});

async function ensureColumn(table, column, definition) {
  try {
    await db.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
    console.log(`Added missing column ${table}.${column}`);
  } catch (err) {
    const msg = String(err?.message || err).toLowerCase();
    if (!msg.includes("duplicate column")) {
      throw err;
    }
  }
}

async function init() {
  console.log("Creating tables in Turso...");

  await db.execute(`
    CREATE TABLE IF NOT EXISTS movies (
      tmdb_id INTEGER PRIMARY KEY,
      title TEXT NOT NULL,
      year INTEGER,
      poster_url TEXT,
      rating REAL DEFAULT 0,
      popularity REAL DEFAULT 0,
      language TEXT,
      genres TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Ensure newer metadata columns exist on pre-existing tables
  await ensureColumn("movies", "rating", "REAL DEFAULT 0");
  await ensureColumn("movies", "popularity", "REAL DEFAULT 0");
  await ensureColumn("movies", "language", "TEXT");
  await ensureColumn("movies", "genres", "TEXT");

  await db.execute(`
    CREATE TABLE IF NOT EXISTS streaming_providers (
      tmdb_id INTEGER NOT NULL,
      region TEXT NOT NULL,
      providers_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (tmdb_id, region),
      FOREIGN KEY (tmdb_id) REFERENCES movies(tmdb_id) ON DELETE CASCADE
    );
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS stats (
      id TEXT PRIMARY KEY,
      views INTEGER NOT NULL DEFAULT 0
    );
  `);

  // Index to speed up region & freshness lookups
  await db.execute(`
    CREATE INDEX IF NOT EXISTS idx_streaming_region_updated 
    ON streaming_providers(tmdb_id, region, updated_at);
  `);

  await db.execute(`
    CREATE INDEX IF NOT EXISTS idx_movies_title_lower
    ON movies(LOWER(title));
  `);

  console.log("Database initialized successfully!");
}

init().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});