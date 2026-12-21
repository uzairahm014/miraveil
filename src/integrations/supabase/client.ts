// Optional Supabase compatibility stub for migrated WatchParty component.
// Miraveil itself uses PostgreSQL/PGlite via src/lib/db.ts.
export const supabase = {
  channel: () => ({
    on() { return this; },
    subscribe(cb?: (status: string) => void) {
      if (cb) cb("CHANNEL_ERROR");
      return this;
    },
    send: async () => "error",
    unsubscribe: async () => "ok",
  }),
  removeChannel: async () => "ok",
};
