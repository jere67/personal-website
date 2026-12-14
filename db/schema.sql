-- The content database: every saved version of the site's content, as whole JSON documents.
-- Safe to run more than once (npm run db:setup). See lib/content/store.ts for how it is used.

create table if not exists content_revisions (
  id bigserial primary key,
  -- The revision this one was based on. Unique, so a revision has at most one successor and two saves based on
  -- the same revision cannot both succeed: history is one line, and a stale save fails instead of overwriting.
  parent bigint unique references content_revisions (id),
  content jsonb not null check (jsonb_typeof(content) = 'object'),
  note text,
  created_at timestamptz not null default now()
);

-- Only one revision may lack a parent: the first. Without this, two first saves into an empty table could both
-- succeed, since a unique column allows many nulls.
create unique index if not exists content_revisions_one_root on content_revisions ((parent is null)) where parent is null;
