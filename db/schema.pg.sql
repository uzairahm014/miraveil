-- Miraveil database schema (PostgreSQL, hosted Neon)
-- Applied by src/lib/db.ts on cold start and by scripts/migrate.mjs on deploy.

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  handle TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  avatar_url TEXT,
  banner_url TEXT,
  bio TEXT DEFAULT '',
  plan TEXT NOT NULL DEFAULT 'free',
  plan_renews_at TEXT,
  points INTEGER NOT NULL DEFAULT 0,
  last_seen TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS users_handle_idx ON users(handle);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS anime (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  title_english TEXT,
  title_native TEXT,
  description TEXT,
  cover TEXT,
  banner TEXT,
  colour TEXT,
  genres TEXT,
  score INTEGER,
  popularity INTEGER,
  season TEXT,
  year INTEGER,
  status TEXT,
  format TEXT,
  episodes INTEGER,
  duration INTEGER,
  studio TEXT,
  site_url TEXT,
  streaming TEXT
);
CREATE INDEX IF NOT EXISTS anime_title_idx ON anime(title);
CREATE INDEX IF NOT EXISTS anime_pop_idx ON anime(popularity DESC);
CREATE INDEX IF NOT EXISTS anime_year_idx ON anime(year DESC);

CREATE TABLE IF NOT EXISTS manga (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  title_english TEXT,
  description TEXT,
  cover TEXT,
  banner TEXT,
  colour TEXT,
  genres TEXT,
  score INTEGER,
  popularity INTEGER,
  chapters INTEGER,
  volumes INTEGER,
  status TEXT,
  format TEXT,
  year INTEGER,
  site_url TEXT
);
CREATE INDEX IF NOT EXISTS manga_pop_idx ON manga(popularity DESC);

CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'text',
  title TEXT,
  body TEXT NOT NULL,
  media_url TEXT,
  thumb_url TEXT,
  anime_id INTEGER,
  views INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS posts_created_idx ON posts(created_at DESC);
CREATE INDEX IF NOT EXISTS posts_user_idx ON posts(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS post_likes (
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_id TEXT,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS comments_post_idx ON comments(post_id, created_at);

CREATE TABLE IF NOT EXISTS post_saves (
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS profile_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  private INTEGER NOT NULL DEFAULT 0,
  favourite_anime_id INTEGER,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS follows (
  follower_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  following_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (follower_id, following_id)
);
CREATE INDEX IF NOT EXISTS follows_following_idx ON follows(following_id);

CREATE TABLE IF NOT EXISTS threads (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'dm',
  title TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS thread_members (
  thread_id TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_at TEXT,
  PRIMARY KEY (thread_id, user_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL DEFAULT '',
  media_url TEXT,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS messages_thread_idx ON messages(thread_id, created_at);

CREATE TABLE IF NOT EXISTS call_sessions (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  caller_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  callee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('voice', 'video')),
  status TEXT NOT NULL DEFAULT 'ringing' CHECK (status IN ('ringing', 'active', 'ended', 'declined', 'missed', 'failed')),
  created_at TEXT NOT NULL,
  answered_at TEXT,
  ended_at TEXT,
  ended_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  end_reason TEXT,
  last_seen_at TEXT
);
ALTER TABLE call_sessions ADD COLUMN IF NOT EXISTS last_seen_at TEXT;
CREATE INDEX IF NOT EXISTS call_sessions_caller_idx ON call_sessions(caller_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS call_sessions_callee_idx ON call_sessions(callee_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS call_sessions_thread_idx ON call_sessions(thread_id, created_at DESC);

CREATE TABLE IF NOT EXISTS call_signals (
  seq BIGSERIAL PRIMARY KEY,
  call_id TEXT NOT NULL REFERENCES call_sessions(id) ON DELETE CASCADE,
  from_user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('offer', 'answer', 'candidate', 'hangup', 'decline')),
  payload TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS call_signals_call_idx ON call_signals(call_id, seq);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT,
  body TEXT NOT NULL,
  href TEXT,
  read_at TEXT,
  created_at TEXT NOT NULL
);
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS title TEXT;
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON push_subscriptions(user_id);

CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  master INTEGER NOT NULL DEFAULT 0,
  messages INTEGER NOT NULL DEFAULT 1,
  calls INTEGER NOT NULL DEFAULT 1,
  chapters INTEGER NOT NULL DEFAULT 1,
  episodes INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS content_updates (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('chapter', 'episode')),
  content_id INTEGER NOT NULL,
  label TEXT NOT NULL,
  title TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (kind, content_id, label)
);

CREATE TABLE IF NOT EXISTS points_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  points INTEGER NOT NULL,
  note TEXT,
  ref TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS points_user_idx ON points_ledger(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS achievements (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, key)
);

CREATE TABLE IF NOT EXISTS wallpapers (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'static',
  category TEXT,
  style TEXT,
  orientation TEXT,
  anime TEXT,
  character TEXT,
  colours TEXT,
  effect TEXT,
  tags TEXT,
  thumb_url TEXT,
  video_url TEXT,
  source_url TEXT,
  external_url TEXT,
  asset_type TEXT,
  mature INTEGER NOT NULL DEFAULT 0,
  featured INTEGER NOT NULL DEFAULT 0,
  verified_media INTEGER NOT NULL DEFAULT 0,
  downloads INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  origin TEXT,
  created_at TEXT NOT NULL,
  uploaded_by TEXT
);
CREATE INDEX IF NOT EXISTS wallpapers_kind_idx ON wallpapers(kind);
CREATE INDEX IF NOT EXISTS wallpapers_cat_idx ON wallpapers(category);
CREATE INDEX IF NOT EXISTS wallpapers_mature_idx ON wallpapers(mature, kind);

CREATE TABLE IF NOT EXISTS wallpaper_likes (
  wallpaper_id TEXT NOT NULL REFERENCES wallpapers(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (wallpaper_id, user_id)
);

CREATE TABLE IF NOT EXISTS watchlist (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  anime_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'plan',
  score INTEGER,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, anime_id)
);

CREATE TABLE IF NOT EXISTS progress (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  ref TEXT NOT NULL,
  label TEXT,
  position DOUBLE PRECISION NOT NULL DEFAULT 0,
  duration DOUBLE PRECISION NOT NULL DEFAULT 0,
  meta TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, kind, ref)
);

CREATE TABLE IF NOT EXISTS manga_progress (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  manga_id INTEGER NOT NULL,
  chapter TEXT,
  page INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, manga_id)
);

CREATE TABLE IF NOT EXISTS favourites (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  ref TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, kind, ref)
);

CREATE TABLE IF NOT EXISTS editor_projects (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  data TEXT NOT NULL,
  thumb TEXT,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS editor_projects_user_idx ON editor_projects(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS themes (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  config TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS uploads (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('image', 'audio', 'video')),
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL CHECK (byte_size > 0),
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'shared')),
  created_at TEXT NOT NULL,
  file_bytes BYTEA NOT NULL
);

ALTER TABLE uploads ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'private';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uploads_visibility_check') THEN
    ALTER TABLE uploads ADD CONSTRAINT uploads_visibility_check CHECK (visibility IN ('private', 'shared'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS uploads_owner_idx ON uploads (owner_id, created_at);

-- Files that are already used in public places become readable to signed-in
-- users. Everything else stays private until it is used.
UPDATE uploads SET visibility = 'shared'
WHERE visibility = 'private'
  AND (
    EXISTS (SELECT 1 FROM posts p WHERE p.media_url LIKE '/api/uploads/' || uploads.id || '?%')
    OR EXISTS (SELECT 1 FROM messages m WHERE m.media_url LIKE '/api/uploads/' || uploads.id || '?%')
    OR EXISTS (
      SELECT 1 FROM users x
      WHERE x.avatar_url LIKE '/api/uploads/' || uploads.id || '?%'
         OR x.banner_url LIKE '/api/uploads/' || uploads.id || '?%'
    )
    OR EXISTS (
      SELECT 1 FROM wallpapers w
      WHERE w.thumb_url LIKE '/api/uploads/' || uploads.id || '?%'
         OR w.video_url LIKE '/api/uploads/' || uploads.id || '?%'
    )
  );

CREATE TABLE IF NOT EXISTS upload_chunks (
  upload_id TEXT NOT NULL,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  chunk_count INTEGER NOT NULL,
  mime_type TEXT NOT NULL,
  file_name TEXT NOT NULL,
  total_bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  data BYTEA NOT NULL,
  PRIMARY KEY (upload_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS upload_chunks_owner_idx ON upload_chunks (owner_id, created_at);

CREATE TABLE IF NOT EXISTS ai_connections (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'openai-compatible',
  base_url TEXT NOT NULL,
  model TEXT NOT NULL,
  api_key_hash TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_secrets (
  connection_id TEXT PRIMARY KEY,
  iv TEXT NOT NULL,
  tag TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_preferences (
  user_id TEXT PRIMARY KEY,
  connection_id TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_tasks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL,
  goal TEXT NOT NULL,
  plan TEXT NOT NULL,
  status TEXT NOT NULL,
  logs TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_tasks_user_idx ON ai_tasks(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ai_messages (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  thread TEXT NOT NULL DEFAULT 'studio',
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_messages_user_idx ON ai_messages(user_id, thread, created_at);

CREATE TABLE IF NOT EXISTS companions (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  config TEXT NOT NULL,
  state TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS image_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL,
  status TEXT NOT NULL,
  url TEXT,
  error TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS library_items (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  ref TEXT NOT NULL,
  title TEXT,
  meta TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, kind, ref)
);

CREATE TABLE IF NOT EXISTS game_saves (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  target_kind TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS blocks (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, blocked_id)
);
