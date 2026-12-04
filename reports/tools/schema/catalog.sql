select json_agg(t order by t.name) from (
select c.relname as name, c.relrowsecurity as rls, c.relforcerowsecurity as force_rls,
 obj_description(c.oid) as comment,
 (select json_agg(json_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod),'not_null',a.attnotnull,
   'default',pg_get_expr(d.adbin,d.adrelid),'generated',nullif(a.attgenerated,''),'identity',nullif(a.attidentity,''),'comment',col_description(c.oid,a.attnum)) order by a.attnum)
   from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
   where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped) as columns,
 (select json_agg(json_build_object('name',k.conname,'type',k.contype,'def',pg_get_constraintdef(k.oid),
   'cols',(select json_agg(attname) from pg_attribute where attrelid=k.conrelid and attnum=any(k.conkey)),
   'ref_table',k.confrelid::regclass::text,
   'ref_cols',(select json_agg(attname) from pg_attribute where attrelid=k.confrelid and attnum=any(k.confkey)),
   'on_delete',k.confdeltype,'on_update',k.confupdtype) order by k.contype,k.conname)
   from pg_constraint k where k.conrelid=c.oid) as constraints,
 (select json_agg(json_build_object('name',i.relname,'def',pg_get_indexdef(i.oid)) order by i.relname)
   from pg_index x join pg_class i on i.oid=x.indexrelid where x.indrelid=c.oid) as indexes,
 (select json_agg(json_build_object('name',p.policyname,'cmd',p.cmd,'roles',p.roles,'using',p.qual,'check',p.with_check) order by p.policyname)
   from pg_policies p where p.schemaname='public' and p.tablename=c.relname) as policies,
 (select json_agg(json_build_object('name',tg.tgname,'def',pg_get_triggerdef(tg.oid))) from pg_trigger tg where tg.tgrelid=c.oid and not tg.tgisinternal) as triggers
from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r') t;
