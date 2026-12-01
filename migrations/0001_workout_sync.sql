CREATE TABLE workout_sync (
  key_hash TEXT PRIMARY KEY,
  revision INTEGER NOT NULL CHECK (revision > 0),
  snapshot TEXT NOT NULL
);
