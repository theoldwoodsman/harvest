-- Integration assertions. Run as project administrator. All synthetic users,
-- households and test changes are rolled back; no emails are sent.
begin;
insert into auth.users(id) values
 ('00000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000002'),
 ('00000000-0000-4000-8000-000000000003');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$
declare h jsonb; code text; v bigint;
begin
 h:=public.harvest_create('{"schema":1,"plans":[],"recipes":[]}'::jsonb);
 if h->>'owner'<>'00000000-0000-4000-8000-000000000001' then raise exception 'Owner mismatch'; end if;
 code:=h->>'invite';
 v:=public.harvest_write(1,'{"schema":1,"plans":[],"recipes":[],"test":"owner"}');
 if v<>2 then raise exception 'Write failed'; end if;
 if public.harvest_write(1,'{"schema":1,"plans":[],"recipes":[]}') is not null then raise exception 'Stale write allowed'; end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
 if public.harvest_read() is not null then raise exception 'Outsider read allowed'; end if;
 if public.harvest_write(2,'{"schema":1,"plans":[],"recipes":[]}') is not null then raise exception 'Outsider write allowed'; end if;
 begin
  perform public.harvest_join('not-the-invite');raise exception 'Bad invite accepted';
 exception when raise_exception then if sqlerrm<>'Invalid invite code' then raise; end if;end;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
 h:=public.harvest_join(code);
 if h->'document'->>'test'<>'owner' then raise exception 'Partner cannot read'; end if;
 if h->>'invite' is not null then raise exception 'Partner received owner invite'; end if;
 v:=public.harvest_write(2,'{"schema":1,"plans":[],"recipes":[],"test":"partner"}');
 if v<>3 then raise exception 'Partner cannot write';end if;
 begin
  perform public.harvest_rotate_invite();raise exception 'Partner rotated owner invite';
 exception when raise_exception then if sqlerrm<>'Only the household owner can replace the invite' then raise;end if;end;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
 begin
  perform public.harvest_join(code);raise exception 'Third member allowed';
 exception when raise_exception then if sqlerrm<>'This household already has two members' then raise;end if;end;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 h:=public.harvest_read();
 if h->'document'->>'test'<>'partner' then raise exception 'Owner cannot see partner changes';end if;
 if has_table_privilege('authenticated','public.harvest_households','SELECT') then raise exception 'Direct table read granted';end if;
 if has_table_privilege('authenticated','public.harvest_households','UPDATE') then raise exception 'Direct table update granted';end if;
 if has_function_privilege('anon','public.harvest_read()','EXECUTE') then raise exception 'Anonymous RPC granted';end if;
 if has_function_privilege('anon','public.harvest_create(jsonb)','EXECUTE') then raise exception 'Anonymous create granted';end if;
end $$;
rollback;
select 'PASS: owner and partner read/write, stale writes refused, outsider blocked, invalid invite blocked, two-member cap, owner-only invite, no direct table access, no anonymous RPC access; all test records rolled back' as result;
