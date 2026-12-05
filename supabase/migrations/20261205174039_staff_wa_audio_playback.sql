create extension if not exists http with schema extensions;
create or replace function public.staff_wa_audio(p_id bigint)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  m public.whatsapp_inbox;
  a private.whatsapp_account;
  r extensions.http_response;
  meta jsonb;
  media_url text;
  bytes bytea;
  mime text;
begin
  if auth.uid() is null or not private.can_read('whatsapp') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into m from public.whatsapp_inbox where id=p_id and kind in ('audio','voice','ptt');
  if not found or m.media_id is null or m.media_id !~ '^[0-9]{1,30}$' then raise exception 'audio_unavailable'; end if;
  select * into a from private.whatsapp_account where id=1;
  if not found or a.token_secret is null then raise exception 'audio_not_connected'; end if;
  begin
    select * into r from extensions.http(('GET',format('https://graph.facebook.com/%s/%s',a.api_version,m.media_id),
      array[extensions.http_header('Authorization','Bearer ' || private.wa_token())],null,null)::extensions.http_request);
    if r.status <> 200 then raise exception 'audio_provider_unavailable'; end if;
    meta := r.content::jsonb;
    media_url := meta->>'url';
    if media_url is null or media_url !~ '^https://lookaside\.fbsbx\.com/whatsapp_business/attachments/' then raise exception 'audio_unavailable'; end if;
    if coalesce((meta->>'file_size')::bigint,0) not between 1 and 16777216 then raise exception 'audio_size_invalid'; end if;
    select * into r from extensions.http(('GET',media_url,
      array[extensions.http_header('Authorization','Bearer ' || private.wa_token())],null,null)::extensions.http_request);
    if r.status <> 200 then raise exception 'audio_provider_unavailable'; end if;
    mime := lower(split_part(coalesce(meta->>'mime_type',m.media_mime,r.content_type),';',1));
    if mime not in ('audio/ogg','audio/opus','audio/mpeg','audio/mp4','audio/aac','audio/amr','audio/wav','audio/webm') then raise exception 'audio_format_invalid'; end if;
    bytes := extensions.text_to_bytea(r.content);
    if octet_length(bytes) not between 1 and 16777216 then raise exception 'audio_size_invalid'; end if;
    return jsonb_build_object('mime',mime,'base64',encode(bytes,'base64'));
  exception when others then
    raise exception 'audio_provider_unavailable';
  end;
end $$;
revoke all on function public.staff_wa_audio(bigint) from public, anon, authenticated;
grant execute on function public.staff_wa_audio(bigint) to authenticated;
