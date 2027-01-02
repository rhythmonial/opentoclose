-- Canned responses: the font they're written in (site font or Verdana).
alter table public.canned_emails add column font text not null default 'site' check (font in ('site', 'verdana'));
update public.canned_emails set font = 'verdana' where key like 'audit_%';
