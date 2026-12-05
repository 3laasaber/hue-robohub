-- Embedded cohort invitations: the recipient must be signed in with their own student session.
-- Never disclose the invitation list or accept a request by a bare phone number.
alter table public.form_responses add column if not exists embedded_accepted uuid[] not null default '{}';
alter table public.form_responses add column if not exists embedded_declined uuid[] not null default '{}';

create or replace function private.embedded_invites(p_student uuid)
returns table(recipient uuid, sender uuid, sender_name text, form_title text, decision text)
language sql stable set search_path = '' as $$
  select r.id, s.id, coalesce(nullif(st.full_name, ''), s.name, 'BuildX member'), f.title_ar,
    case when s.id = any(r.embedded_accepted) then 'accepted'
         when s.id = any(r.embedded_declined) then 'declined' else 'pending' end
  from public.form_responses r
  join public.students me on me.id = r.student_id and me.active
  join public.forms f on f.id = r.form_id and not f.archived
  join public.form_responses s on s.form_id = r.form_id and s.id <> r.id
  join public.students st on st.id = s.student_id and st.active and st.id <> me.id
  where r.student_id = p_student
    and private.phone_key(me.phone) = private.phone_key(r.phone)
    and private.phone_key(st.phone) = private.phone_key(s.phone)
    and r.status <> 'rejected' and s.status <> 'rejected'
    and exists (select 1 from jsonb_array_elements(f.fields) q where q->>'label_en' = 'Embedded cohort gender')
    and exists (
      select 1 from jsonb_array_elements(f.fields) q
      where q->>'label_en' in ('Embedded friend phone 1', 'Embedded friend phone 2', 'Embedded friend phone 3', 'Embedded friend phone 4')
        and private.phone_key(s.answers->>(q->>'id')) = private.phone_key(r.phone)
    )
$$;
revoke all on function private.embedded_invites(uuid) from public, anon, authenticated;

create or replace function public.student_embedded_invites(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.session_student(p_token);
begin
  if v_id is null then raise exception 'session_invalid'; end if;
  if not private.throttle('embedded_invites:' || v_id, 120, interval '1 hour') then
    raise exception 'rate_limited';
  end if;
  return coalesce((select jsonb_agg(to_jsonb(x)) from private.embedded_invites(v_id) x), '[]'::jsonb);
end $$;
revoke all on function public.student_embedded_invites(text) from public;
grant execute on function public.student_embedded_invites(text) to anon, authenticated;

create or replace function public.student_embedded_invite_reply(p_token text, p_recipient uuid, p_sender uuid, p_accept boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.session_student(p_token);
begin
  if v_id is null then raise exception 'session_invalid'; end if;
  if p_accept is null or not private.throttle('embedded_invite_reply:' || v_id, 40, interval '1 hour') then
    return jsonb_build_object('ok', false);
  end if;
  -- Serialize changes to the recipient response and reject arbitrary response ids.
  perform 1 from public.form_responses where id = p_recipient and student_id = v_id for update;
  if not found or not exists (select 1 from private.embedded_invites(v_id) i where i.recipient = p_recipient and i.sender = p_sender and i.decision = 'pending') then
    return jsonb_build_object('ok', false);
  end if;
  update public.form_responses
  set embedded_accepted = case when p_accept then array_append(embedded_accepted, p_sender) else embedded_accepted end,
      embedded_declined = case when not p_accept then array_append(embedded_declined, p_sender) else embedded_declined end
  where id = p_recipient and student_id = v_id;
  return jsonb_build_object('ok', found);
end $$;
revoke all on function public.student_embedded_invite_reply(text, uuid, uuid, boolean) from public;
grant execute on function public.student_embedded_invite_reply(text, uuid, uuid, boolean) to anon, authenticated;
