-- Sólo para el Postgres desechable de CI. Nunca ejecutar en producción.
-- Prueba la tabla de prendas del panel con datos sintéticos.
begin;
do $$
declare fallo text;
begin
  perform public.guardar_prenda_atomica('fixture-prenda',
    '{"tier":"premium","name":"Prenda sintética","description":"Sólo para pruebas","family":"vestido","fabrics":["lino","algodon"],"instruction":"Replace only the clothing of every adult character with a SINTETICO dress. Preserve all adult identities, original poses, hand positions, expressions, background, lighting and framing."}',
    true);
  if not exists(select 1 from public.outfits where id='fixture-prenda' and tier='premium'
    and fabrics=array['lino','algodon'] and not hidden) then
    raise exception 'No se guardó la prenda nueva';
  end if;

  -- Un id repetido no pisa la que ya existe.
  fallo := null;
  begin
    perform public.guardar_prenda_atomica('fixture-prenda',
      '{"tier":"free","name":"Otra","description":"Otra","family":"top","fabrics":["lino"],"instruction":"Otra"}', true);
  exception when unique_violation then fallo := 'repetido'; end;
  if fallo is distinct from 'repetido' or not exists(select 1 from public.outfits where id='fixture-prenda' and name='Prenda sintética') then
    raise exception 'Un id repetido pisó la prenda';
  end if;

  -- Un dato inválido revierte todo el guardado, también lo ya asignado.
  fallo := null;
  begin
    perform public.guardar_prenda_atomica('fixture-prenda', '{"name":"Cambiada","tier":"vip"}', false);
  exception when check_violation then fallo := 'check'; end;
  if fallo is distinct from 'check' or not exists(select 1 from public.outfits where id='fixture-prenda' and name='Prenda sintética' and tier='premium') then
    raise exception 'Un tier inválido dejó la prenda a medias';
  end if;

  -- Campos que no existen, telas que no son texto e ids con otro formato.
  foreach fallo in array array['{"precio":1}','{"fabrics":"lino"}','{"fabrics":[1]}'] loop
    begin
      perform public.guardar_prenda_atomica('fixture-prenda', fallo::jsonb, false);
      raise exception 'Se aceptó %', fallo;
    exception when invalid_parameter_value then null; end;
  end loop;
  begin
    perform public.guardar_prenda_atomica('Con Espacios',
      '{"tier":"free","name":"X","description":"X","family":"top","fabrics":["lino"],"instruction":"X"}', true);
    raise exception 'Se aceptó un id con espacios';
  exception when check_violation then null; end;

  -- Editar sólo lo enviado y ocultar sin borrar.
  perform public.guardar_prenda_atomica('fixture-prenda', '{"name":"Renombrada"}', false);
  perform public.guardar_prenda_atomica('fixture-prenda', '{"hidden":true}', false);
  if not exists(select 1 from public.outfits where id='fixture-prenda' and name='Renombrada' and hidden
    and fabrics=array['lino','algodon'] and tier='premium') then
    raise exception 'Editar u ocultar cambió otros campos';
  end if;
  begin
    perform public.guardar_prenda_atomica('no-existe', '{"name":"X"}', false);
    raise exception 'Se editó una prenda que no existe';
  exception when no_data_found then null; end;

  -- Sólo service_role: ni la tabla ni la función son públicas.
  if has_table_privilege('anon','public.outfits','SELECT') or has_table_privilege('authenticated','public.outfits','SELECT')
    or has_table_privilege('anon','public.outfits','INSERT') or has_table_privilege('service_role','public.outfits','DELETE') then
    raise exception 'Permisos de la tabla de prendas abiertos';
  end if;
  if has_function_privilege('anon','public.guardar_prenda_atomica(text,jsonb,boolean)','EXECUTE')
    or has_function_privilege('authenticated','public.guardar_prenda_atomica(text,jsonb,boolean)','EXECUTE') then
    raise exception 'La RPC de prendas quedó pública';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.outfits'::regclass) then
    raise exception 'RLS apagado en outfits';
  end if;
  if exists(select 1 from pg_policies where tablename='outfits') then
    raise exception 'outfits no debe tener políticas';
  end if;
end $$;
rollback;
