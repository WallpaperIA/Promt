-- Prendas creadas desde el panel de administración (10/12/2026).
--
-- Hasta acá agregar una prenda era editar data/modificadores.js y
-- data/prendas-filtros.js a mano. Ahora el admin las crea desde el panel y
-- quedan acá; /api/catalog manda las visibles y la página las suma a las del
-- archivo. El botón Respaldo del panel las baja para volcarlas al repo
-- (scripts/volcar-prendas.mjs), así no viven sólo en esta tabla.
--
-- Mismo criterio que el resto de la base: RLS activo y sin políticas, sin
-- permisos para anon/authenticated. Sólo service_role, que usan las
-- funciones de /api, lee y escribe. No hay DELETE: una prenda se oculta
-- (hidden), así su id queda ocupado y no vuelve con otro significado en las
-- favoritas o elecciones guardadas de alguien.
--
-- Tipos, telas y el formato de la instrucción los comprueba el servidor con
-- assets/prendas-datos.js. Acá va sólo lo estructural, para no necesitar
-- una migración cada vez que se agregue una tela a los filtros.
begin;

create table if not exists public.outfits (
  id          text primary key,
  tier        text not null,
  name        text not null,
  description text not null,
  family      text not null,
  fabrics     text[] not null,
  instruction text not null,
  hidden      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint outfits_id_valido check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(id) <= 60),
  constraint outfits_tier_valido check (tier in ('free','premium','full')),
  constraint outfits_textos check (
    length(btrim(name)) between 1 and 60
    and length(btrim(description)) between 1 and 120
    and length(btrim(family)) between 1 and 40
    and length(btrim(instruction)) between 1 and 2000),
  constraint outfits_telas check (cardinality(fabrics) between 1 and 6 and array_position(fabrics, null) is null)
);

alter table public.outfits enable row level security;
-- service_role también se revoca primero: si la base le diera todo por
-- defecto, tendría DELETE.
revoke all on public.outfits from public, anon, authenticated, service_role;
grant select, insert, update on public.outfits to service_role;

-- /api/catalog pide sólo las visibles, en el orden en que se crearon.
create index if not exists outfits_visibles_idx on public.outfits (created_at) where not hidden;

-- Crear o editar una prenda en una sola llamada: se guarda entera o no se
-- guarda nada. Editar bloquea la fila, así dos guardados simultáneos de la
-- misma prenda no mezclan campos. El id no se puede cambiar.
create or replace function public.guardar_prenda_atomica(
  p_id text, p_campos jsonb, p_crear boolean default false
) returns void
language plpgsql security invoker set search_path = public, pg_temp
as $$
declare
  anterior public.outfits%rowtype;
  siguiente public.outfits%rowtype;
begin
  if p_id is null or p_campos is null or jsonb_typeof(p_campos) <> 'object' then
    raise exception using errcode='22023', message='invalid_outfit';
  end if;
  if exists(select 1 from jsonb_object_keys(p_campos) k where k not in
    ('tier','name','description','family','fabrics','instruction','hidden')) then
    raise exception using errcode='22023', message='invalid_fields';
  end if;
  if p_campos ? 'fabrics' and (jsonb_typeof(p_campos->'fabrics') <> 'array'
     or exists(select 1 from jsonb_array_elements(p_campos->'fabrics') e where jsonb_typeof(e) <> 'string')) then
    raise exception using errcode='22023', message='invalid_fabrics';
  end if;

  if p_crear then
    siguiente := jsonb_populate_record(null::public.outfits, p_campos);
    -- Un id repetido corta con unique_violation (23505): la API lo devuelve
    -- como 409 y no pisa la prenda que ya existe.
    insert into public.outfits(id,tier,name,description,family,fabrics,instruction,hidden,created_at,updated_at)
      values(p_id,siguiente.tier,siguiente.name,siguiente.description,siguiente.family,
             siguiente.fabrics,siguiente.instruction,coalesce(siguiente.hidden,false),now(),now());
  else
    select * into anterior from public.outfits where id=p_id for update;
    if not found then raise exception using errcode='P0002', message='outfit_not_found'; end if;
    siguiente := jsonb_populate_record(anterior, p_campos);
    update public.outfits set tier=siguiente.tier, name=siguiente.name, description=siguiente.description,
      family=siguiente.family, fabrics=siguiente.fabrics, instruction=siguiente.instruction,
      hidden=coalesce(siguiente.hidden,false), updated_at=now()
      where id=p_id;
  end if;
  -- Un CHECK que falle revierte la llamada entera.
end;
$$;
revoke all on function public.guardar_prenda_atomica(text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.guardar_prenda_atomica(text,jsonb,boolean) to service_role;

commit;
