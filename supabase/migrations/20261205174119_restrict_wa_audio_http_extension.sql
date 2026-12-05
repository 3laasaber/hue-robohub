-- Only the checked staff audio RPC may initiate HTTP requests.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as signature
    from pg_proc p join pg_depend d on d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e'
    join pg_extension e on d.refclassid='pg_extension'::regclass and d.refobjid=e.oid
    where e.extname='http'
  loop
    execute format('revoke execute on function %s from public, anon, authenticated',f.signature);
  end loop;
end $$;
