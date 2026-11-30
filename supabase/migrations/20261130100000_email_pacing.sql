-- Emails go out at Resend's pace. Resend takes 10 requests a second; a batch (the absent warnings, a
-- reminder round) used to fire all at once and the extra ones failed with "Too many requests". Now:
--  · at most 8 go out in the same couple of seconds; the rest wait in the queue (status «queued»);
--  · every reconcile run (each minute) sends up to 8 more of the waiting ones;
--  · a message Resend refused for the rate limit is put back in the queue and tried again (5 tries).
-- The 10 warnings refused that way on 29/11 are queued again here.

alter table public.email_messages
  add column if not exists tries int not null default 0,
  add column if not exists queued_at timestamptz,
  add column if not exists unsub boolean not null default false;

/** Send one queued message to Resend (from what's stored on it). */
create or replace function private.email_post(p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a private.email_account;
  m public.email_messages;
  v_unsub text;
  v_body jsonb;
begin
  select * into a from private.email_account where id = 1;
  if a.status is distinct from 'ok' then
    return;
  end if;
  select * into m from public.email_messages where id = p_id and status = 'queued' and request_id is null;
  if not found then
    return;
  end if;
  v_unsub := case when m.unsub then private.email_unsub_url(m.to_email) end;
  v_body := jsonb_build_object(
    'from', a.from_name || ' <' || a.from_email || '>',
    'to', jsonb_build_array(m.to_email),
    'subject', m.subject,
    'text', coalesce(m.body, '') || case when v_unsub is null then '' else E'\n\n—\nإلغاء الاشتراك: ' || v_unsub end,
    'html', private.email_html_branded(m.subject, coalesce(m.body, ''), m.template, v_unsub))
    || case when a.reply_to is null then '{}'::jsonb else jsonb_build_object('reply_to', a.reply_to) end
    || case when v_unsub is null then '{}'::jsonb else jsonb_build_object('headers', jsonb_build_object('List-Unsubscribe', '<' || v_unsub || '>')) end;
  update public.email_messages set request_id = net.http_post(
      url := 'https://api.resend.com/emails',
      body := v_body,
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || private.email_key()),
      timeout_milliseconds := 15000),
         queued_at = now(), tries = tries + 1
   where id = p_id;
end $$;
revoke all on function private.email_post(bigint) from public, anon, authenticated;

/** How many more can go out right now (8 per couple of seconds). */
create or replace function private.email_room()
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(0, 8 - (select count(*) from public.email_messages where queued_at > now() - interval '2 seconds'))::int
$$;
revoke all on function private.email_room() from public, anon, authenticated;

-- email_queue: stores the message (and whether it carries the unsubscribe link) and sends it now only
-- while there's room; otherwise it waits for the next reconcile run.
create or replace function private.email_queue(p_to text, p_name text, p_subject text, p_text text, p_kind text, p_template text, p_context text, p_by uuid, p_bulk boolean)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  a private.email_account;
  v_to text := lower(btrim(coalesce(p_to, '')));
  v_id bigint;
begin
  select * into a from private.email_account where id = 1;
  if a.status is distinct from 'ok' then
    raise exception 'email_not_connected' using errcode = 'P0001';
  end if;
  if not private.email_ok(v_to) then
    raise exception 'invalid_email' using errcode = '22023';
  end if;
  if exists (select 1 from public.email_suppressions where email = v_to) then
    insert into public.email_messages (to_email, to_name, subject, kind, template, context, status, error, created_by)
    values (v_to, nullif(left(btrim(coalesce(p_name, '')), 120), ''), left(p_subject, 200), p_kind, p_template, left(p_context, 120), 'skipped', 'unsubscribed', p_by);
    return null;
  end if;
  if (select count(*) from public.email_messages where created_at > now() - interval '1 day' and status in ('queued', 'sent')) >= a.daily_limit then
    raise exception 'daily_limit' using errcode = '22023';
  end if;
  insert into public.email_messages (to_email, to_name, subject, body, kind, template, context, created_by, unsub)
  values (v_to, nullif(left(btrim(coalesce(p_name, '')), 120), ''), left(p_subject, 200), left(p_text, 20000), p_kind, p_template, left(p_context, 120), p_by, coalesce(p_bulk, false))
  returning id into v_id;
  if private.email_room() > 0 then
    perform private.email_post(v_id);
  end if;
  return v_id;
end $$;

-- Every minute: answers in, rate-limited ones back in the queue, then up to 8 waiting ones out.
create or replace function private.email_reconcile()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a private.email_account;
  r record;
  c jsonb;
  v_room int;
begin
  select * into a from private.email_account where id = 1;
  if found and a.status = 'checking' and a.check_request is not null then
    select * into r from net._http_response where id = a.check_request;
    if found then
      c := case when r.content ~ '^\s*[\{\[]' then r.content::jsonb else '{}'::jsonb end;
      if r.status_code = 200 then
        update private.email_account set status = 'ok', error = null, checked_at = now(),
               domains = coalesce((select jsonb_agg(jsonb_build_object('name', d ->> 'name', 'status', d ->> 'status'))
                                     from jsonb_array_elements(case when jsonb_typeof(c -> 'data') = 'array' then c -> 'data' else '[]'::jsonb end) d), '[]'::jsonb)
         where id = 1;
      elsif r.status_code = 401 and coalesce(c ->> 'name', '') = 'restricted_api_key' then
        -- A "sending access" key: it can send but can't list the domains.
        update private.email_account set status = 'ok', error = null, checked_at = now(), domains = null where id = 1;
      else
        update private.email_account set status = 'failed', checked_at = now(),
               error = left(coalesce(c ->> 'message', r.error_msg, 'HTTP ' || r.status_code), 300) where id = 1;
      end if;
    elsif a.updated_at < now() - interval '2 minutes' then
      update private.email_account set status = 'failed', error = 'Resend did not answer', checked_at = now() where id = 1;
    end if;
  end if;
  for r in select m.id, m.tries, h.status_code, h.content, h.error_msg from public.email_messages m
             join net._http_response h on h.id = m.request_id
            where m.status = 'queued' loop
    c := case when r.content ~ '^\s*\{' then r.content::jsonb else '{}'::jsonb end;
    if r.status_code between 200 and 299 and c ->> 'id' is not null then
      update public.email_messages set status = 'sent', provider_id = left(c ->> 'id', 100), sent_at = now(), error = null where id = r.id;
    elsif r.status_code = 429 and r.tries < 5 then
      -- Too many at once: back in the queue, it goes out on a later run.
      update public.email_messages set request_id = null, error = 'rate limited, will retry' where id = r.id;
    else
      update public.email_messages set status = 'failed',
             error = left(coalesce(c ->> 'message', r.error_msg, 'HTTP ' || r.status_code), 300) where id = r.id;
    end if;
  end loop;
  update public.email_messages set status = 'failed', error = 'no answer from Resend'
   where status = 'queued' and request_id is not null and coalesce(queued_at, created_at) < now() - interval '10 minutes';
  update public.email_messages set status = 'failed', error = coalesce(error, 'not sent in a day')
   where status = 'queued' and request_id is null and created_at < now() - interval '1 day';
  -- The waiting ones, oldest first, as many as there's room for.
  v_room := private.email_room();
  for r in select id from public.email_messages where status = 'queued' and request_id is null order by id limit v_room loop
    perform private.email_post(r.id);
  end loop;
end $$;
revoke all on function private.email_reconcile() from public, anon, authenticated;

select cron.schedule('email-reconcile', '* * * * *', 'select private.email_reconcile()');

-- The warnings Resend refused on 29/11 for sending too many at once: queued again.
update public.email_messages set status = 'queued', request_id = null, error = null
 where status = 'failed' and error like 'Too many requests%' and created_at > now() - interval '3 days';
