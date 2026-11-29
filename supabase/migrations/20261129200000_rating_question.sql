-- A rating question (0 to 5) for feedback forms: the site sends the number picked, and the server only
-- takes a whole number from 0 to 5.
select private.patch_function('public.submit_form(text, jsonb, text, text)',
  $p$    if v_type = 'number' and v_text !~ '^-?[0-9]+([.][0-9]+)?$' then$p$,
  $p$    if v_type = 'rating' and v_text !~ '^[0-5]$' then
      v_errors := v_errors || jsonb_build_object(v_id, 'rating'); continue;
    end if;
    if v_type = 'number' and v_text !~ '^-?[0-9]+([.][0-9]+)?$' then$p$);
