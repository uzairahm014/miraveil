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
  role TEXT NOT NULL DEFAULT 'member',
  created_at TEXT NOT NULL
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'member';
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
  streaming TEXT,
  origin TEXT NOT NULL DEFAULT 'catalogue',
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  published INTEGER NOT NULL DEFAULT 1
);
ALTER TABLE anime ADD COLUMN IF NOT EXISTS origin TEXT NOT NULL DEFAULT 'catalogue';
ALTER TABLE anime ADD COLUMN IF NOT EXISTS owner_id TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE anime ADD COLUMN IF NOT EXISTS published INTEGER NOT NULL DEFAULT 1;
CREATE INDEX IF NOT EXISTS anime_origin_idx ON anime(origin, published);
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
  site_url TEXT,
  origin TEXT NOT NULL DEFAULT 'catalogue',
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  published INTEGER NOT NULL DEFAULT 1
);
ALTER TABLE manga ADD COLUMN IF NOT EXISTS origin TEXT NOT NULL DEFAULT 'catalogue';
ALTER TABLE manga ADD COLUMN IF NOT EXISTS owner_id TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE manga ADD COLUMN IF NOT EXISTS published INTEGER NOT NULL DEFAULT 1;
CREATE INDEX IF NOT EXISTS manga_origin_idx ON manga(origin, published);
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

-- Admin content depends on uploads, so the table must exist before the
-- season, episode and chapter tables that reference it.
CREATE TABLE IF NOT EXISTS uploads (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('image', 'audio', 'video', 'archive', 'subtitle')),
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL CHECK (byte_size > 0),
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'shared')),
  created_at TEXT NOT NULL,
  file_bytes BYTEA NOT NULL,
  storage_key TEXT
);

DO $$
BEGIN
  ALTER TABLE uploads DROP CONSTRAINT IF EXISTS uploads_kind_check;
  ALTER TABLE uploads ADD CONSTRAINT uploads_kind_check CHECK (kind IN ('image', 'audio', 'video', 'archive', 'subtitle'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS series_seasons (
  id TEXT PRIMARY KEY,
  anime_id INTEGER NOT NULL REFERENCES anime(id) ON DELETE CASCADE,
  number INTEGER NOT NULL CHECK (number > 0),
  title TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (anime_id, number)
);
CREATE INDEX IF NOT EXISTS series_seasons_anime_idx ON series_seasons(anime_id, number);

CREATE TABLE IF NOT EXISTS series_episodes (
  id TEXT PRIMARY KEY,
  anime_id INTEGER NOT NULL REFERENCES anime(id) ON DELETE CASCADE,
  season_id TEXT NOT NULL REFERENCES series_seasons(id) ON DELETE CASCADE,
  number INTEGER NOT NULL CHECK (number > 0),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  runtime INTEGER NOT NULL DEFAULT 0 CHECK (runtime >= 0),
  subtitle_url TEXT,
  dub_audio_url TEXT,
  published INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE (anime_id, season_id, number)
);
ALTER TABLE series_episodes ADD COLUMN IF NOT EXISTS subtitle_url TEXT;
ALTER TABLE series_episodes ADD COLUMN IF NOT EXISTS dub_audio_url TEXT;
CREATE INDEX IF NOT EXISTS series_episodes_anime_idx ON series_episodes(anime_id, number);

CREATE TABLE IF NOT EXISTS episode_sources (
  id TEXT PRIMARY KEY,
  episode_id TEXT NOT NULL REFERENCES series_episodes(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('upload', 'url')),
  upload_id TEXT REFERENCES uploads(id) ON DELETE SET NULL,
  url TEXT NOT NULL,
  quality TEXT NOT NULL DEFAULT 'Original',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS episode_sources_episode_idx ON episode_sources(episode_id, created_at);

CREATE TABLE IF NOT EXISTS watch_parties (
  id TEXT PRIMARY KEY,
  anime_id INTEGER NOT NULL REFERENCES anime(id) ON DELETE CASCADE,
  episode_id TEXT NOT NULL REFERENCES series_episodes(id) ON DELETE CASCADE,
  host_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  "current_time" DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK ("current_time" >= 0),
  is_playing INTEGER NOT NULL DEFAULT 0 CHECK (is_playing IN (0, 1)),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  updated_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS watch_parties_host_idx ON watch_parties(host_user_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS watch_party_members (
  party_id TEXT NOT NULL REFERENCES watch_parties(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TEXT NOT NULL,
  PRIMARY KEY (party_id, user_id)
);
CREATE INDEX IF NOT EXISTS watch_party_members_user_idx ON watch_party_members(user_id, joined_at DESC);

CREATE TABLE IF NOT EXISTS manga_chapters (
  id TEXT PRIMARY KEY,
  manga_id INTEGER NOT NULL REFERENCES manga(id) ON DELETE CASCADE,
  number INTEGER NOT NULL CHECK (number > 0),
  title TEXT NOT NULL,
  upload_id TEXT REFERENCES uploads(id) ON DELETE SET NULL,
  archive_url TEXT,
  page_count INTEGER NOT NULL DEFAULT 0,
  pages TEXT NOT NULL DEFAULT '[]',
  summary TEXT,
  published INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE (manga_id, number)
);
ALTER TABLE manga_chapters ADD COLUMN IF NOT EXISTS pages TEXT NOT NULL DEFAULT '[]';
ALTER TABLE manga_chapters ADD COLUMN IF NOT EXISTS summary TEXT;
CREATE INDEX IF NOT EXISTS manga_chapters_manga_idx ON manga_chapters(manga_id, number);

CREATE TABLE IF NOT EXISTS activity_events (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('play', 'page_read')),
  ref TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS activity_events_kind_idx ON activity_events(kind, created_at DESC);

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
  chapter_id TEXT,
  page INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, manga_id)
);
ALTER TABLE manga_progress ADD COLUMN IF NOT EXISTS chapter_id TEXT;

-- Older reader progress stored only the chapter label. Match it to a published
-- chapter so the continue-reading row can open the saved chapter again.
UPDATE manga_progress p SET chapter_id = c.id
FROM manga_chapters c
WHERE p.chapter_id IS NULL AND c.manga_id = p.manga_id AND c.published = 1
  AND (
    p.chapter = 'Ch. ' || c.number::text || ' · ' || c.title OR
    p.chapter = c.title OR
    p.chapter = 'Ch. ' || c.number::text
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
  kind TEXT NOT NULL CHECK (kind IN ('image', 'audio', 'video', 'archive', 'subtitle')),
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL CHECK (byte_size > 0),
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'shared')),
  created_at TEXT NOT NULL,
  file_bytes BYTEA NOT NULL,
  storage_key TEXT
);

ALTER TABLE uploads ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'private';
ALTER TABLE uploads ADD COLUMN IF NOT EXISTS storage_key TEXT;
DO $$
BEGIN
  ALTER TABLE uploads DROP CONSTRAINT IF EXISTS uploads_kind_check;
  ALTER TABLE uploads ADD CONSTRAINT uploads_kind_check CHECK (kind IN ('image', 'audio', 'video', 'archive', 'subtitle'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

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
  s3_upload_id TEXT,
  s3_key TEXT,
  etag TEXT,
  PRIMARY KEY (upload_id, chunk_index)
);

ALTER TABLE upload_chunks ADD COLUMN IF NOT EXISTS s3_upload_id TEXT;
ALTER TABLE upload_chunks ADD COLUMN IF NOT EXISTS s3_key TEXT;
ALTER TABLE upload_chunks ADD COLUMN IF NOT EXISTS etag TEXT;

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

-- Organic growth. Visits are stored without cookies or full IP addresses.
-- The visitor value is a salted hash of IP, user agent and day.
ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_code TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS referred_by TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS users_referral_code_idx ON users (referral_code);

CREATE TABLE IF NOT EXISTS growth_visits (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  path TEXT NOT NULL,
  referrer TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'direct',
  visitor TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS growth_visits_unique ON growth_visits (visitor, path, day);
CREATE INDEX IF NOT EXISTS growth_visits_day_idx ON growth_visits (day);
CREATE INDEX IF NOT EXISTS growth_visits_path_idx ON growth_visits (path);

CREATE TABLE IF NOT EXISTS growth_referrals (
  id TEXT PRIMARY KEY,
  referrer_id TEXT NOT NULL,
  visitor TEXT NOT NULL,
  landing TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS growth_referrals_unique ON growth_referrals (referrer_id, visitor);

CREATE TABLE IF NOT EXISTS feedback (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  kind TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS feedback_created_idx ON feedback (created_at);

-- Saved results and usage counters for the Miraveil anime intelligence apps.
CREATE TABLE IF NOT EXISTS app_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  app TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'result',
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS app_history_user_app_idx ON app_history (user_id, app, updated_at);

CREATE TABLE IF NOT EXISTS app_usage (
  user_id TEXT NOT NULL,
  app TEXT NOT NULL,
  day TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, app, day)
);

-- Saved state for Miraveil Worlds sessions.
CREATE TABLE IF NOT EXISTS world_saves (
  user_id TEXT NOT NULL,
  world TEXT NOT NULL,
  save TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, world)
);

-- One row per claimed daily-mission badge. Aura badges and the leaderboard read the count from here.
CREATE TABLE IF NOT EXISTS world_daily_claims (
  user_id TEXT NOT NULL,
  world TEXT NOT NULL,
  day TEXT NOT NULL,
  claimed_at TEXT NOT NULL,
  PRIMARY KEY (user_id, world, day)
);

-- Watch party rooms with a voice call. Rooms are short lived and expire after 12 hours.
CREATE TABLE IF NOT EXISTS party_rooms (
  id TEXT PRIMARY KEY,
  host_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  anime_id INTEGER NOT NULL,
  episode INTEGER NOT NULL DEFAULT 1 CHECK (episode > 0),
  audio TEXT NOT NULL DEFAULT 'sub' CHECK (audio IN ('sub', 'dub')),
  title TEXT NOT NULL,
  cover TEXT,
  "current_time" DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK ("current_time" >= 0),
  is_playing INTEGER NOT NULL DEFAULT 0 CHECK (is_playing IN (0, 1)),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS party_rooms_active_idx ON party_rooms(is_active, expires_at);
CREATE TABLE IF NOT EXISTS party_members (
  room_id TEXT NOT NULL REFERENCES party_rooms(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mic_on INTEGER NOT NULL DEFAULT 0 CHECK (mic_on IN (0, 1)),
  in_voice INTEGER NOT NULL DEFAULT 0 CHECK (in_voice IN (0, 1)),
  joined_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  PRIMARY KEY (room_id, user_id)
);
CREATE INDEX IF NOT EXISTS party_members_room_idx ON party_members(room_id, last_seen_at);
CREATE TABLE IF NOT EXISTS party_signals (
  seq BIGSERIAL PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES party_rooms(id) ON DELETE CASCADE,
  from_user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('offer', 'answer', 'candidate')),
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS party_signals_inbox_idx ON party_signals(room_id, to_user, seq);

-- Miraveil Apps (Labs): saved per-user data for each app.
CREATE TABLE IF NOT EXISTS lab_saves (
  user_id TEXT NOT NULL,
  app TEXT NOT NULL,
  key TEXT NOT NULL,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, app, key)
);
CREATE INDEX IF NOT EXISTS lab_saves_user_app_idx ON lab_saves (user_id, app, updated_at);

-- Collaboration Workspace: shared boards, members and cards.
CREATE TABLE IF NOT EXISTS lab_workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS lab_workspace_members (
  workspace_id TEXT NOT NULL REFERENCES lab_workspaces(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TEXT NOT NULL,
  PRIMARY KEY (workspace_id, user_id)
);
CREATE TABLE IF NOT EXISTS lab_workspace_cards (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES lab_workspaces(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS lab_workspace_cards_board_idx ON lab_workspace_cards (workspace_id, created_at);
