import { normalizarPrenda, validarPrenda, desdeFila } from '../assets/prendas-datos.js';
import { IDS_PRENDAS_FIJAS } from './_prendas-fijas.js';

/**
 * Prendas creadas desde el panel (tabla outfits). Lo llama
 * api/admin/categories.js con ?prendas=1, DESPUÉS de exigirAdmin: Vercel
 * Hobby admite 12 funciones y ya hay 11, así que esto no es una ruta propia.
 *
 *   GET                        todas, también las ocultas
 *   POST   {prenda}            crea una (el id no se puede repetir)
 *   PUT    {id, ...}           edita; el id no cambia
 *   POST   ?accion=ocultar     {id} deja de aparecer en el panel Prenda
 *   POST   ?accion=mostrar     {id} vuelve a aparecer
 *
 * No se borra: ocultar conserva el id ocupado, así no vuelve con otra ropa
 * en las favoritas o elecciones guardadas de alguien.
 */

const CAMPOS = 'id, tier, name, description, family, fabrics, instruction, hidden, created_at, updated_at';
// Sin la migración la tabla o la función no existen: el panel lo dice en vez
// de dar un error genérico.
const SIN_MIGRACION = ['42P01', 'PGRST205', 'PGRST202', '42883'];

function leerCuerpo(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch { return {}; }
}

/** Lo que se guarda, con los nombres de columna de la tabla. */
function columnas(p) {
  return { tier: p.tier, name: p.name, description: p.desc, family: p.family, fabrics: p.fabrics, instruction: p.instruction };
}

/** Todo el guardado en una llamada a Postgres: entero o nada. */
async function guardar(supabase, id, campos, crear) {
  const { error } = await supabase.rpc('guardar_prenda_atomica', { p_id: id, p_campos: campos, p_crear: crear });
  if (error) throw error;
}

export async function manejarPrendas(supabase, req, res) {
  try {
    if (req.method === 'GET') {
      const { data, error } = await supabase.from('outfits').select(CAMPOS).order('created_at', { ascending: true });
      if (error) throw error;
      return res.status(200).json({
        prendas: (data || []).map((r) => ({ ...desdeFila(r), creada: r.created_at, editada: r.updated_at })),
      });
    }

    const cuerpo = leerCuerpo(req);
    const accion = typeof req.query.accion === 'string' ? req.query.accion : '';

    if (req.method === 'POST' && accion) {
      if (accion !== 'ocultar' && accion !== 'mostrar') return res.status(400).json({ error: 'accion_desconocida' });
      const id = typeof cuerpo.id === 'string' ? cuerpo.id.trim() : '';
      if (!id) return res.status(400).json({ error: 'falta_id' });
      await guardar(supabase, id, { hidden: accion === 'ocultar' }, false);
      return res.status(200).json({ ok: true, id, oculta: accion === 'ocultar' });
    }

    if (req.method === 'POST') {
      const prenda = normalizarPrenda(cuerpo);
      const { data: enBase, error } = await supabase.from('outfits').select('id');
      if (error) throw error;
      // Las del archivo y las retiradas vienen de la copia generada; las de
      // la base, ocultas incluidas, de la tabla. La clave primaria lo frena
      // igual si dos guardados llegan a la vez (23505 → 409).
      const v = validarPrenda(prenda, { ocupados: [...IDS_PRENDAS_FIJAS, ...(enBase || []).map((r) => r.id)] });
      if (!v.ok) return res.status(400).json({ error: 'no_pasa_verificaciones', errores: v.errores });
      await guardar(supabase, prenda.id, columnas(prenda), true);
      return res.status(201).json({ ok: true, id: prenda.id });
    }

    if (req.method === 'PUT') {
      const id = typeof cuerpo.id === 'string' ? cuerpo.id.trim() : '';
      if (!id) return res.status(400).json({ error: 'falta_id' });
      const prenda = normalizarPrenda({ ...cuerpo, id });
      const v = validarPrenda(prenda, { editando: true });
      if (!v.ok) return res.status(400).json({ error: 'no_pasa_verificaciones', errores: v.errores });
      // Sin `hidden`: editar no la muestra ni la oculta.
      await guardar(supabase, id, columnas(prenda), false);
      return res.status(200).json({ ok: true, id });
    }

    return res.status(405).json({ error: 'metodo_no_permitido' });
  } catch (e) {
    if (e && e.code === '23505') return res.status(409).json({ error: 'id_repetido' });
    if (e && e.code === 'P0002') return res.status(404).json({ error: 'no_encontrada' });
    if (e && SIN_MIGRACION.includes(e.code)) return res.status(503).json({ error: 'storage_unavailable' });
    if (e && ['22023', '23514'].includes(e.code)) return res.status(400).json({ error: 'datos_invalidos' });
    console.error('admin/prendas', (e && e.code) || 'database_error');
    return res.status(500).json({ error: 'server_error' });
  }
}
