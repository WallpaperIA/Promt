// Pestaña Prendas del panel de administración (⚙ Ajustes → Panel).
//
// Se carga sólo cuando el admin la abre: nadie más baja este archivo. El
// permiso no se decide acá; cada pedido va a /api/admin/categories?prendas=1,
// que exige is_admin y vuelve a validar todo antes de guardar.
//
// Lo que se guarda va a la tabla outfits de Supabase y aparece en el panel
// Prenda para todos, con el candado de su plan. El botón Respaldo baja un
// archivo para volcarlas al repo (scripts/volcar-prendas.mjs), así no viven
// sólo en la base.
import {
  normalizarPrenda, validarPrenda, TIERS_PRENDA, FAMILIAS_PRENDA, TELAS_VALIDAS,
  INICIO_INSTRUCCION, FIN_INSTRUCCION, LIMITES_PRENDA,
} from './prendas-datos.js';

const RUTA = '/api/admin/categories?prendas=1';
// Lo que trae la instrucción de una prenda nueva: el inicio y el final fijos,
// con el punto ya puesto. Se escribe sólo la prenda, donde queda el cursor.
const PLANTILLA = INICIO_INSTRUCCION + '. ' + FIN_INSTRUCCION;
const PLANES = { free: 'Free', premium: 'Premium', full: 'Full/VIP' };

/**
 * Interpreta lo que devolvió Gemini: un objeto, una lista o {prendas:[...]},
 * con o sin las comillas de bloque de código y aunque venga con texto
 * alrededor. Devuelve las prendas normalizadas, o null.
 */
export function interpretarJsonPrendas(texto) {
  const limpio = String(texto || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  if (!limpio) return null;
  const intentos = [limpio];
  const a = limpio.indexOf('['), b = limpio.lastIndexOf(']');
  const c = limpio.indexOf('{'), d = limpio.lastIndexOf('}');
  // Si hay una lista y empieza antes que el primer objeto, se prueba primero.
  if (a !== -1 && b > a && (c === -1 || a < c)) intentos.push(limpio.slice(a, b + 1));
  if (c !== -1 && d > c) intentos.push(limpio.slice(c, d + 1));
  for (const t of intentos) {
    let o;
    try { o = JSON.parse(t); } catch { continue; }
    const lista = Array.isArray(o) ? o : Array.isArray(o?.prendas) ? o.prendas : Array.isArray(o?.outfits) ? o.outfits : [o];
    const prendas = lista.filter((x) => x && typeof x === 'object' && !Array.isArray(x)).map(normalizarPrenda);
    if (prendas.length && prendas.some((p) => p.id || p.name || p.instruction)) return prendas;
  }
  return null;
}

/** El archivo de respaldo: JSON para scripts/volcar-prendas.mjs. */
export function textoRespaldo(prendas, fecha = new Date()) {
  return JSON.stringify({
    formato: 'wallpaperia-prendas-v1',
    generado: fecha.toISOString(),
    nota: 'Prendas creadas desde el panel. Para pasarlas a data/modificadores.js y data/prendas-filtros.js: '
      + 'node scripts/volcar-prendas.mjs <este archivo> (sólo informa) y después con --aplicar. '
      + 'No lleva prompts de escenas.',
    prendas: prendas.map((p) => ({
      id: p.id, tier: p.tier, name: p.name, desc: p.desc, family: p.family,
      fabrics: p.fabrics, instruction: p.instruction, hidden: !!p.hidden,
    })),
  }, null, 2) + '\n';
}

/**
 * ctx: { cuerpo, api, esc, icon, toast, fijas, tipos, telas, alGuardar }
 *   fijas()  ids de data/modificadores.js y retirados, según la página
 *   tipos / telas  TIPOS_PRENDA y TELAS_PRENDA de index.html (etiquetas)
 *   alGuardar()  vuelve a pedir el catálogo, así esta pestaña ve el cambio
 */
export function montarPanelPrendas(ctx) {
  const { cuerpo, api, esc, icon, toast } = ctx;
  const etiquetaTipo = (id) => (ctx.tipos.find(([t]) => t === id) || [id, id])[1];
  const etiquetaTela = (id) => (ctx.telas.find(([t]) => t === id) || [id, id])[1];
  let prendas = [];
  let pestana = 'visibles';
  let cola = [];          // prendas pegadas que faltan revisar
  let totalCola = 0;
  let editando = null;    // la prenda abierta, o null si es nueva

  const enArchivo = (id) => new Set(ctx.fijas()).has(id);
  const ocupados = () => [...ctx.fijas(), ...prendas.map((p) => p.id)];

  async function abrir() {
    cola = []; totalCola = 0; editando = null;
    cuerpo.innerHTML = '<div class="admin-vacio">Cargando…</div>';
    try {
      const d = await api(RUTA);
      prendas = Array.isArray(d.prendas) ? d.prendas : [];
      pintarLista();
    } catch (e) {
      cuerpo.innerHTML = '<div class="admin-vacio">' + (e.message === 'storage_unavailable'
        ? 'Falta aplicar la migración de prendas en Supabase (supabase/migrations/…_prendas_panel.sql).'
        : 'No se pudo cargar: ' + esc(e.message)) + '</div>';
    }
  }

  // ── Lista ──────────────────────────────────────────────────
  function pintarLista() {
    const visibles = prendas.filter((p) => !p.hidden), ocultas = prendas.filter((p) => p.hidden);
    const lista = pestana === 'visibles' ? visibles : ocultas;
    cuerpo.innerHTML =
      '<div class="admin-tabs">'
      + [['visibles', 'Visibles', visibles.length], ['ocultas', 'Ocultas', ocultas.length]].map(([k, t, n]) =>
        '<button class="admin-tab' + (k === pestana ? ' activa' : '') + '" data-pestana="' + k + '">' + t
        + '<span class="cuenta">' + n + '</span></button>').join('')
      + '<button class="admin-btn" id="prendas-respaldo" style="margin-left:auto" title="Bajar las prendas creadas desde el panel">'
      + icon('copy') + ' Respaldo</button>'
      + '<button class="admin-btn" id="prendas-pegar">' + icon('copy') + ' Pegar JSON</button>'
      + '<button class="admin-btn principal" id="prendas-nueva">' + icon('plus') + ' Nueva prenda</button>'
      + '</div>'
      + '<div id="prendas-import"></div>'
      + (lista.length
        ? '<div class="admin-lista">' + lista.map(filaHTML).join('') + '</div>'
        : '<div class="admin-vacio">' + (pestana === 'visibles'
          ? 'Todavía no hay prendas creadas desde el panel. Creá una con “Nueva prenda” o pegá el JSON de Gemini.'
          : 'No hay prendas ocultas.') + '</div>');

    cuerpo.querySelectorAll('[data-pestana]').forEach((b) =>
      b.addEventListener('click', () => { pestana = b.dataset.pestana; pintarLista(); }));
    cuerpo.querySelector('#prendas-nueva').addEventListener('click', () => abrirFormulario(null));
    cuerpo.querySelector('#prendas-pegar').addEventListener('click', () => abrirImportador(cuerpo.querySelector('#prendas-import')));
    cuerpo.querySelector('#prendas-respaldo').addEventListener('click', descargarRespaldo);
    cuerpo.querySelectorAll('[data-accion]').forEach((b) =>
      b.addEventListener('click', () => accion(b.dataset.accion, b.dataset.id)));
  }

  function filaHTML(p) {
    const estado = enArchivo(p.id) ? ['archivo', 'En el archivo'] : p.hidden ? ['oculta', 'Oculta'] : ['visible', 'Visible'];
    return '<div class="admin-item admin-item-prenda">'
      + '<span class="estado ' + estado[0] + '">' + estado[1] + '</span>'
      + '<div class="admin-item-info">'
      + '<div class="admin-item-nombre">' + esc(p.name || p.id) + '</div>'
      + '<div class="admin-item-sub">' + esc([PLANES[p.tier] || p.tier, etiquetaTipo(p.family),
        (p.fabrics || []).map(etiquetaTela).join(', '), p.id].join(' · ')) + '</div>'
      + '</div>'
      + '<div class="admin-acciones">'
      + '<button class="admin-btn" data-accion="editar" data-id="' + esc(p.id) + '">Editar</button>'
      + (p.hidden
        ? '<button class="admin-btn" data-accion="mostrar" data-id="' + esc(p.id) + '">Mostrar</button>'
        : '<button class="admin-btn" data-accion="ocultar" data-id="' + esc(p.id) + '">Ocultar</button>')
      + '</div>'
      + '</div>';
  }

  async function accion(que, id) {
    const p = prendas.find((x) => x.id === id);
    if (!p) return;
    if (que === 'editar') { abrirFormulario(p); return; }
    if (que === 'ocultar' && !confirm('¿Ocultar «' + p.name + '»? Deja de aparecer en el panel Prenda. Se puede volver a mostrar.')) return;
    try {
      await api(RUTA + '&accion=' + que, { method: 'POST', body: JSON.stringify({ id }) });
      toast(que === 'ocultar' ? 'Prenda oculta' : 'Prenda visible otra vez', 'ct');
      ctx.alGuardar?.();
      await abrir();
    } catch (e) {
      toast('No se pudo: ' + e.message, 'dt');
    }
  }

  function descargarRespaldo() {
    if (!prendas.length) { toast('No hay prendas creadas desde el panel: nada que respaldar', 'ct'); return; }
    const blob = new Blob([textoRespaldo(prendas)], { type: 'application/json;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'wallpaperia-prendas-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    URL.revokeObjectURL(a.href);
    toast(prendas.length + (prendas.length === 1 ? ' prenda respaldada' : ' prendas respaldadas'), 'ct');
  }

  // ── Pegar JSON ─────────────────────────────────────────────
  function abrirImportador(caja) {
    if (!caja) return;
    caja.innerHTML =
      '<div class="admin-campo" style="margin-top:4px">'
      + '<label class="admin-label" for="f-prendas-pegado">Pegá el JSON de Gemini</label>'
      + '<textarea class="admin-textarea" id="f-prendas-pegado" style="min-height:150px" placeholder="Una prenda o una lista de prendas, tal como vino."></textarea>'
      + '<div class="admin-ayuda">Campos: id, tier, name, desc, family, fabrics e instruction. Si trae varias, se revisan de a una antes de guardar.</div>'
      + '<div style="display:flex;gap:8px;margin-top:10px">'
      + '<button class="admin-btn principal" id="prendas-importar">Importar</button>'
      + '<button class="admin-btn" id="prendas-cancelar-import">Cancelar</button>'
      + '</div></div>';
    const ta = caja.querySelector('#f-prendas-pegado');
    ta.focus();
    caja.querySelector('#prendas-cancelar-import').addEventListener('click', () => { caja.innerHTML = ''; });
    caja.querySelector('#prendas-importar').addEventListener('click', () => {
      const lista = interpretarJsonPrendas(ta.value);
      if (!lista) { toast('No se pudo leer el JSON. ¿Está completo?', 'dt'); return; }
      cola = lista.slice(1); totalCola = lista.length;
      abrirFormulario(null, lista[0]);
      toast(lista.length === 1 ? 'Prenda importada: revisala y guardá' : lista.length + ' prendas importadas: se revisan de a una', 'ct');
    });
  }

  // ── Formulario ─────────────────────────────────────────────
  function campo(id, etiqueta, control, ayuda) {
    return '<div class="admin-campo">'
      + '<label class="admin-label" for="fp-' + id + '">' + etiqueta + '</label>'
      + control + (ayuda ? '<div class="admin-ayuda">' + ayuda + '</div>' : '')
      + '</div>';
  }

  function abrirFormulario(prenda, importada) {
    editando = prenda;
    const nueva = !prenda;
    const p = prenda || importada || { id: '', tier: '', name: '', desc: '', family: '', fabrics: [], instruction: '' };
    const instruccion = p.instruction || (nueva ? PLANTILLA : '');
    const posicion = totalCola > 1 ? totalCola - cola.length : 0;
    cuerpo.innerHTML =
      '<div class="admin-tabs">'
      + '<button class="admin-btn" id="prendas-volver">← Volver</button>'
      + (posicion ? '<span class="admin-ayuda" style="margin:0">Prenda ' + posicion + ' de ' + totalCola + ' del JSON pegado</span>' : '')
      + (nueva ? '<button class="admin-btn" id="prendas-pegar-form" style="margin-left:auto">' + icon('copy') + ' Pegar JSON</button>' : '')
      + '</div>'
      + '<div id="prendas-import"></div>'
      + '<div id="prendas-check"></div>'
      + '<div class="admin-fila">'
      + campo('id', 'Identificador <span class="req">*</span>',
        '<input class="admin-input" id="fp-id" maxlength="' + LIMITES_PRENDA.id + '" value="' + esc(p.id) + '"' + (nueva ? '' : ' disabled') + ' placeholder="linen-wrap-dress">',
        nueva ? 'En inglés, minúsculas y guiones. No se puede cambiar después.' : 'No se puede cambiar.')
      + campo('tier', 'Plan <span class="req">*</span>',
        '<select class="admin-select" id="fp-tier">'
        + (TIERS_PRENDA.includes(p.tier) ? '' : '<option value="" selected disabled>Elegí…</option>')
        + TIERS_PRENDA.map((t) => '<option value="' + t + '"' + (p.tier === t ? ' selected' : '') + '>' + PLANES[t] + '</option>').join('')
        + '</select>', 'Quién puede usarla.')
      + '</div>'
      + '<div class="admin-fila">'
      + campo('name', 'Nombre <span class="req">*</span>',
        '<input class="admin-input" id="fp-name" maxlength="' + LIMITES_PRENDA.name + '" value="' + esc(p.name) + '" placeholder="Vestido cruzado de lino">', 'En español, como se ve en el panel Prenda.')
      + campo('desc', 'Descripción <span class="req">*</span>',
        '<input class="admin-input" id="fp-desc" maxlength="' + LIMITES_PRENDA.desc + '" value="' + esc(p.desc) + '" placeholder="Lino crudo, largo midi">', 'En español, una línea corta debajo del nombre.')
      + '</div>'
      + campo('family', 'Tipo <span class="req">*</span>',
        '<select class="admin-select" id="fp-family">'
        + (FAMILIAS_PRENDA.includes(p.family) ? '' : '<option value="" selected disabled>Elegí…</option>')
        + FAMILIAS_PRENDA.map((f) => '<option value="' + f + '"' + (p.family === f ? ' selected' : '') + '>' + esc(etiquetaTipo(f)) + '</option>').join('')
        + '</select>')
      + '<fieldset class="admin-campo admin-telas"><legend class="admin-label">Telas <span class="req">*</span></legend>'
      + TELAS_VALIDAS.map((t) => '<label class="admin-tela"><input type="checkbox" value="' + t + '"' + ((p.fabrics || []).includes(t) ? ' checked' : '') + '> ' + esc(etiquetaTela(t)) + '</label>').join('')
      + '<div class="admin-ayuda">Para los filtros del panel Prenda. Hasta ' + LIMITES_PRENDA.fabrics + '.</div></fieldset>'
      + campo('instruction', 'Instrucción (en inglés) <span class="req">*</span>',
        '<textarea class="admin-textarea" id="fp-instruction" maxlength="' + LIMITES_PRENDA.instruction + '">' + esc(instruccion) + '</textarea>',
        'Describí la prenda en el medio: corte, tela, largo y color. Empieza con <code>' + esc(INICIO_INSTRUCCION.trim()) + '</code> y termina con <code>' + esc(FIN_INSTRUCCION) + '</code>')
      + '<div class="admin-pie">'
      + '<button class="admin-btn principal" id="prendas-guardar">Guardar</button>'
      + (cola.length ? '<button class="admin-btn" id="prendas-saltar">Saltar esta</button>' : '')
      + (nueva ? '' : (prenda.hidden
        ? '<button class="admin-btn" id="prendas-visibilidad" style="margin-left:auto">Mostrar</button>'
        : '<button class="admin-btn" id="prendas-visibilidad" style="margin-left:auto">Ocultar</button>'))
      + '</div>';

    cuerpo.querySelector('#prendas-volver').addEventListener('click', () => { cola = []; totalCola = 0; pintarLista(); });
    cuerpo.querySelector('#prendas-guardar').addEventListener('click', guardar);
    cuerpo.querySelector('#prendas-pegar-form')?.addEventListener('click', () => abrirImportador(cuerpo.querySelector('#prendas-import')));
    cuerpo.querySelector('#prendas-saltar')?.addEventListener('click', siguienteOLista);
    cuerpo.querySelector('#prendas-visibilidad')?.addEventListener('click', () => accion(prenda.hidden ? 'mostrar' : 'ocultar', prenda.id));
    let espera = null;
    cuerpo.querySelectorAll('input, select, textarea').forEach((el) => {
      if (el.id === 'f-prendas-pegado') return;
      el.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(() => verificar(false), 350); });
    });
    // Con la instrucción vacía de una nueva, el cursor queda donde va la
    // prenda: entre el inicio y el final fijos. Con el mouse, el clic mueve
    // el cursor después del foco, así que se acomoda en los dos momentos.
    if (nueva && !p.instruction) {
      const ta = cuerpo.querySelector('#fp-instruction');
      const acomodar = () => { if (ta.value === PLANTILLA) ta.setSelectionRange(INICIO_INSTRUCCION.length, INICIO_INSTRUCCION.length); };
      ta.addEventListener('focus', acomodar);
      ta.addEventListener('click', acomodar);
    }
    if (importada || !nueva) verificar(false);
  }

  function leerFormulario() {
    const valor = (id) => cuerpo.querySelector('#fp-' + id)?.value ?? '';
    return normalizarPrenda({
      id: editando ? editando.id : valor('id'), tier: valor('tier'), name: valor('name'), desc: valor('desc'),
      family: valor('family'), instruction: valor('instruction'),
      fabrics: [...cuerpo.querySelectorAll('.admin-telas input:checked')].map((c) => c.value),
    });
  }

  function mostrarErrores(errores) {
    const caja = cuerpo.querySelector('#prendas-check');
    if (!caja) return;
    caja.innerHTML = errores.length
      ? '<div class="admin-check falla"><div class="admin-check-titulo">' + icon('x') + ' Falta corregir</div><ul>'
        + errores.map((e) => '<li>' + esc(e.mensaje) + '</li>').join('') + '</ul></div>'
      : '<div class="admin-check ok"><div class="admin-check-titulo">' + icon('check') + ' Lista para guardar</div></div>';
  }

  function verificar(enfocar) {
    const p = leerFormulario();
    const v = validarPrenda(p, { ocupados: ocupados(), editando: !!editando });
    mostrarErrores(v.errores);
    if (enfocar && v.errores.length) cuerpo.querySelector('#fp-' + v.errores[0].campo)?.focus?.();
    return v.ok ? p : null;
  }

  async function guardar(e) {
    const p = verificar(true);
    if (!p) { toast('Revisá lo marcado antes de guardar', 'dt'); return; }
    const boton = e.currentTarget;
    boton.disabled = true;
    try {
      await api(RUTA, { method: editando ? 'PUT' : 'POST', body: JSON.stringify(p) });
      toast(editando ? 'Prenda guardada' : 'Prenda creada: ya está en el panel Prenda', 'ct');
      ctx.alGuardar?.();
      const d = await api(RUTA);
      prendas = Array.isArray(d.prendas) ? d.prendas : prendas;
      siguienteOLista();
    } catch (err) {
      boton.disabled = false;
      if (err.data && Array.isArray(err.data.errores)) { mostrarErrores(err.data.errores); toast('El servidor marcó errores', 'dt'); return; }
      toast(err.message === 'id_repetido' ? 'Ya existe una prenda con ese id' : err.message === 'storage_unavailable'
        ? 'Falta aplicar la migración de prendas en Supabase' : 'No se pudo guardar: ' + err.message, 'dt');
    }
  }

  function siguienteOLista() {
    if (cola.length) { abrirFormulario(null, cola.shift()); return; }
    totalCola = 0; editando = null;
    pestana = 'visibles';
    pintarLista();
  }

  return { abrir };
}
