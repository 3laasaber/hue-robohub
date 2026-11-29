-- Warning the absent: from a form's attendance screen, the team sends a warning to who was expected at
-- a session and wasn't scanned. Each one gets a recorded warning (community_strikes, once per person and
-- session) and an email (WhatsApp is off). Someone who already has a standing warning isn't banned from
-- here: they're counted back so the team decides (the bans screen); the automatic rule stays as it was.
-- The automatic no-show warning and ban now also go by email, so people know they were warned.

insert into private.email_templates (key, enabled, subject, body) values
('no_show_warning', true, 'إنذار غياب – {event}', E'أهلًا {name}،\n\nكنت متسجّل في «{event}»{session} ومحضرتش، ودي بتتحسب إنذار.\nلو الغياب اتكرر بعد كده، تسجيلك في فعاليات BuildX HUE هيتوقف.\n\nلو كان عندك عذر، رد على الإيميل ده أو كلّم الفريق.\n\nفريق BuildX HUE'),
('no_show_ban', true, 'إيقاف التسجيل – BuildX HUE', E'أهلًا {name}،\n\nاتسجّلت في «{event}» ومحضرتش بعد إنذار سابق، فتسجيلك في فعاليات BuildX HUE اتوقف.\n\nلو عندك عذر، كلّم الفريق وهيراجعوا الموضوع.\n\nفريق BuildX HUE')
on conflict (key) do nothing;

/** Warn these people for missing a session of a form (team with forms rights). */
create or replace function public.staff_form_warn_absent(p_form uuid, p_session text, p_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.forms;
  s jsonb;
  v_what text;
  v_label text;
  r record;
  v_ref text;
  v_warned int := 0;
  v_emailed int := 0;
  v_had int := 0;
  v_skipped int := 0;
  v_had_names text[] := '{}';
begin
  if not private.can('forms') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into f from public.forms where id = p_form;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select x into s from jsonb_array_elements(private.form_sessions(f.attendance)) x where x ->> 'id' = p_session;
  if s is null then
    raise exception 'session' using errcode = '22023';
  end if;
  v_label := coalesce(nullif(btrim(s ->> 'name'), ''), 'الموعد');
  v_what := btrim(f.title_ar) || ' — ' || v_label;
  for r in select x.* from public.form_responses x
            where x.form_id = p_form and x.id = any (coalesce(p_ids, '{}')) and x.status <> 'rejected' loop
    -- Only who really wasn't there, once per session.
    v_ref := 'form:' || r.id || ':' || left(p_session, 40);
    if exists (select 1 from public.form_attendance a where a.response_id = r.id and a.session = p_session and a.present)
       or exists (select 1 from public.community_strikes k where k.ref = v_ref)
       or (private.phone_key(r.phone) is null and r.student_id is null) then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    if private.is_banned(r.phone, r.student_id) then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    if private.has_strike(r.phone, r.student_id) then
      v_had := v_had + 1;
      v_had_names := v_had_names || coalesce(nullif(btrim(r.name), ''), r.ref);
    end if;
    insert into public.community_strikes (student_id, phone, name, reason, outcome, ref, form_id)
    values (r.student_id, r.phone, r.name, 'غاب عن «' || v_what || '» (إنذار من الفريق)', 'warning', v_ref, p_form);
    v_warned := v_warned + 1;
    if r.email is not null and private.email_ok(lower(btrim(r.email))) then
      perform private.email_auto('no_show_warning', r.email, r.name,
        jsonb_build_object('event', btrim(f.title_ar), 'session', ' (' || v_label || ')'), 'strike:' || v_ref);
      v_emailed := v_emailed + 1;
    end if;
  end loop;
  return jsonb_build_object('warned', v_warned, 'emailed', v_emailed, 'had_warning', v_had, 'had_names', to_jsonb(v_had_names), 'skipped', v_skipped);
end $$;
revoke execute on function public.staff_form_warn_absent(uuid, text, uuid[]) from public, anon;
grant execute on function public.staff_form_warn_absent(uuid, text, uuid[]) to authenticated;

-- The automatic warning/ban also goes by email (looked up from the registration it came from).
create or replace function private.no_show_email(p_ref text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_ref ~ '^event:[0-9a-f-]{36}$' then (select r.email from public.event_registrations r where r.id = substr(p_ref, 7)::uuid)
    when p_ref ~ '^form:[0-9a-f-]{36}' then (select r.email from public.form_responses r where r.id = substr(p_ref, 6, 36)::uuid)
  end
$$;
revoke all on function private.no_show_email(text) from public, anon, authenticated;

select private.patch_function('private.no_show(text,uuid,text,text,text,uuid)',
  $p$  return 'warned';
end$p$,
  $p$  perform private.email_auto('no_show_warning', private.no_show_email(p_ref), p_name, jsonb_build_object('event', p_what, 'session', ''), 'strike:' || v_id);
  return 'warned';
end$p$);
select private.patch_function('private.no_show(text,uuid,text,text,text,uuid)',
  $p$    return 'banned';$p$,
  $p$    perform private.email_auto('no_show_ban', private.no_show_email(p_ref), p_name, jsonb_build_object('event', p_what, 'session', ''), 'strike:' || v_id);
    return 'banned';$p$);

-- One absence, one warning: someone the team already warned for a session isn't counted again by the
-- automatic rule for the same form.
select private.patch_function('private.no_show_tick()',
  $p$and not exists (select 1 from public.community_strikes k where k.ref = 'form:' || r.id)$p$,
  $p$and not exists (select 1 from public.community_strikes k where k.ref = 'form:' || r.id or k.ref like 'form:' || r.id || ':%')$p$);
