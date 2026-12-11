// Cambiar prenda (pedido del dueño, 11/12/2026): un texto corto para pegar en
// la IA junto con una imagen que ya existe, que cambia sólo la ropa. Sin
// volver a pegar el prompt de la escena.
//
// Se carga recién al abrir la ventana. Usa la misma lista de prendas que el
// panel Prenda (las del archivo y las del panel de administración), con el
// candado de cada plan. No lee ni guarda prompts de escenas, nombres ni
// imágenes: arma el texto con la descripción pública de la prenda.
//
// A diferencia de una escena, el texto se aplica sobre una foto que ya
// existe y que podría ser de una persona real. Por eso acá no aparecen las
// prendas transparentes, de malla o de tul: siguen disponibles en las
// escenas, donde la persona la crea el generador. «Mi prenda» sí (pedido del
// dueño, 11/12/2026: una polera común no pasaba), con su texto revisado con
// la misma regla. «Sin ropa» ya no existe en el sitio.

export const INICIO_TODAS = 'Replace only the clothing of every adult character in this image with ';
export const FIN = 'Preserve all adult identities, original poses, hand positions, expressions, background, lighting and framing.';
const ORDINALES = ['first', 'second', 'third'];
// Prendas que dejan ver el cuerpo, o desnudez. «Mi prenda» es texto libre y
// puede venir en castellano: van las dos lenguas.
const NO_APTA = /\b(?:(?:semi-?)?(?:sheer|transparent|translucent|transparentes?|trasl[uú]cid[ao]s?|transl[uú]cid[ao]s?)|see-through|mesh|fishnet|tulle|microtulle|nude|naked|topless|unclothed|undressed|completely bare|bare skin|without (?:any )?cloth(?:es|ing)|mallas?|rejillas?|tul(?:es)?|microtul|desnud[ao]s?|sin ropa|sin nada)\b/i;
const PLANES = { free: 'Free', premium: 'Premium', full: 'Full' };

/** Si la nota de la prenda deja ver el cuerpo (ver arriba por qué no va). */
export function dejaVerElCuerpo(prenda) {
  return NO_APTA.test(String(prenda?.instruction || ''));
}

/**
 * Si la prenda se ofrece en Cambiar prenda. «Mi prenda» llega ya resuelta
 * con el texto de la cuenta (prendasParaCambiar() de la página); sin texto o
 * sin plan no tiene nota y queda fuera, como Original.
 */
export function aptaParaCambiar(prenda) {
  return !!prenda && typeof prenda.instruction === 'string' && !!prenda.instruction.trim()
    && prenda.id !== 'none' && !dejaVerElCuerpo(prenda);
}

/** La descripción de la prenda lista para ir después de "with". */
export function prendaEnFrase(descripcion) {
  let t = String(descripcion || '').replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '');
  // descripcionDePrenda() pone la primera en mayúscula; "with A dress" no.
  // Una sigla (SPF, LED) queda como está.
  if (/^[A-Z](?:[a-z\s'’-]|$)/.test(t)) t = t[0].toLowerCase() + t.slice(1);
  return t;
}

/**
 * El texto para copiar.
 *   persona: 'todas', o 0, 1 o 2 (de izquierda a derecha)
 */
export function textoCambiarPrenda(descripcion, persona = 'todas') {
  const prenda = prendaEnFrase(descripcion);
  if (!prenda) return '';
  // Sólo 0, 1 o 2: un valor vacío o raro es «todas», nunca la persona 1.
  const n = ['0', '1', '2'].includes(String(persona)) ? Number(persona) : -1;
  if (n < 0) return INICIO_TODAS + prenda + '. ' + FIN;
  return 'Replace only the clothing of the ' + ORDINALES[n] + ' adult character from the left in this image with '
    + prenda + '. Keep the clothing of everyone else unchanged. ' + FIN;
}

/**
 * Las prendas que se ofrecen, en las mismas secciones que el panel Prenda.
 * puede(tier) es _canAccessTier de la página: el candado es el mismo.
 */
export function listaParaCambiar(outfits, puede) {
  const aptas = outfits.filter(aptaParaCambiar);
  const secciones = [['free', 'Free'], ['premium', 'Premium'], ['disfraz', 'Disfraces'], ['full', 'Full']];
  return secciones.flatMap(([clave, titulo]) => aptas
    .filter((o) => (clave === 'disfraz' ? o.family === 'disfraz' : o.tier === clave && o.family !== 'disfraz'))
    .map((prenda) => ({ seccion: titulo, prenda, bloqueada: !puede(prenda.tier) })));
}

/**
 * ctx: { outfits(), puede(tier), descripcion(prenda), tipos, telas, favoritas(),
 *        icon, esc, toast, copiar(texto, alTerminar), bloqueada(prenda), sinTildes }
 */
export function montarCambiarPrenda(ctx) {
  const { icon, esc } = ctx;
  let elegida = null, persona = 'todas', origen = null, aviso = '';

  const bg = document.createElement('div');
  bg.className = 'aa-modal-bg hidden';
  bg.id = 'cp-modal-bg';
  bg.innerHTML =
    '<div class="aa-modal cp-modal" role="dialog" aria-modal="true" aria-labelledby="cp-titulo">'
    + '<div class="aa-modal-head">'
    + '<div><div class="aa-modal-title" id="cp-titulo">' + icon('dress') + ' Cambiar prenda</div>'
    + '<div class="aa-modal-sub">Para una imagen que ya tenés: cambia sólo la ropa.</div></div>'
    + '<button class="aa-modal-x" id="cp-x" aria-label="Cerrar">' + icon('x') + '</button>'
    + '</div>'
    + '<div class="aa-modal-body">'
    + '<p class="cp-ayuda">Elegí la prenda, copiá el texto y pegalo en tu IA junto con la imagen. No hace falta el prompt de la escena.</p>'
    + '<label class="cp-fila"><span>¿A quién?</span><select id="cp-persona">'
    + '<option value="todas">Todas las personas</option>'
    + '<option value="0">Persona 1 (la de la izquierda)</option>'
    + '<option value="1">Persona 2</option>'
    + '<option value="2">Persona 3</option>'
    + '</select></label>'
    + '<div class="cp-herramientas">'
    + '<input type="search" class="mods-search" id="cp-buscar" placeholder="Buscá prendas" maxlength="80" aria-label="Buscar prendas">'
    + '<select id="cp-tipo" aria-label="Tipo de prenda"></select>'
    + '<select id="cp-tela" aria-label="Tela de la prenda"></select>'
    + '<button type="button" class="outfit-favs-filter" id="cp-favs" aria-pressed="false">' + icon('heart') + ' Favoritas</button>'
    + '</div>'
    + '<ul class="outfit-grid outfit-list" id="cp-lista" aria-label="Prendas"></ul>'
    + '<p class="mods-empty" id="cp-vacio" role="status" hidden>No encontramos prendas con esa búsqueda.</p>'
    + '<p class="cp-etiqueta">Texto para copiar</p>'
    + '<pre class="cp-texto" id="cp-texto" aria-live="polite"></pre>'
    + '<p class="cp-aviso">Usalo con imágenes hechas con Wallpaperia o tuyas, nunca con fotos de otras personas sin su permiso. Las prendas transparentes, de malla o de tul se usan sólo dentro de las escenas.</p>'
    + '</div>'
    + '<div class="aa-footer">'
    + '<span class="aa-count" id="cp-estado"></span>'
    + '<button class="aa-copy-all-btn" id="cp-copiar">' + icon('copy') + ' Copiar</button>'
    + '</div>'
    + '</div>';
  document.body.appendChild(bg);

  const $ = (id) => bg.querySelector('#' + id);
  const lista = $('cp-lista'), buscar = $('cp-buscar'), tipo = $('cp-tipo'), tela = $('cp-tela'), favs = $('cp-favs');

  function cerrar() {
    bg.classList.add('hidden');
    document.removeEventListener('keydown', alTeclado);
    origen?.focus?.();
  }
  function alTeclado(e) { if (e.key === 'Escape') cerrar(); }
  $('cp-x').addEventListener('click', cerrar);
  bg.addEventListener('click', (e) => { if (e.target === bg) cerrar(); });

  function pintarTexto() {
    const texto = elegida ? textoCambiarPrenda(ctx.descripcion(elegida), persona) : '';
    $('cp-texto').textContent = texto || 'Elegí una prenda de la lista.';
    $('cp-estado').textContent = elegida ? 'Prenda: ' + elegida.name : (aviso || 'Sin prenda elegida');
    $('cp-copiar').disabled = !texto;
    return texto;
  }

  function filtrar() {
    const q = ctx.sinTildes(buscar.value.trim()), soloFavs = favs.getAttribute('aria-pressed') === 'true';
    const ids = ctx.favoritas();
    let hay = false;
    lista.querySelectorAll('.outfit-option').forEach((li) => {
      const ok = (!q || ctx.sinTildes(li.textContent + ' ' + li.dataset.busqueda).includes(q))
        && (!tipo.value || li.dataset.tipo === tipo.value)
        && (!tela.value || li.dataset.telas.split(' ').includes(tela.value))
        && (!soloFavs || ids.has(li.dataset.id));
      li.hidden = !ok; hay ||= ok;
    });
    lista.querySelectorAll('.tier-section-label').forEach((t) => {
      let c = t.nextElementSibling, alguna = false;
      while (c && !c.matches('.tier-section-label')) { if (!c.hidden) alguna = true; c = c.nextElementSibling; }
      t.hidden = !alguna;
    });
    $('cp-vacio').hidden = hay;
  }

  function opcionesSelect(select, todas, pares, usadas) {
    select.innerHTML = '';
    for (const [valor, texto] of [['', todas], ...pares.filter(([v]) => usadas.has(v))]) {
      const o = document.createElement('option'); o.value = valor; o.textContent = texto; select.appendChild(o);
    }
  }

  function pintarLista() {
    const filas = listaParaCambiar(ctx.outfits(), ctx.puede);
    if (elegida && !filas.some((f) => f.prenda.id === elegida.id && !f.bloqueada)) elegida = null;
    opcionesSelect(tipo, 'Todos los tipos', ctx.tipos, new Set(filas.map((f) => f.prenda.family)));
    opcionesSelect(tela, 'Todas las telas', ctx.telas, new Set(filas.flatMap((f) => f.prenda.fabrics || [])));
    lista.replaceChildren();
    let seccion = '';
    for (const { seccion: s, prenda, bloqueada } of filas) {
      if (s !== seccion) {
        seccion = s;
        const titulo = document.createElement('li'); titulo.className = 'tier-section-label'; titulo.setAttribute('role', 'presentation');
        titulo.textContent = s; lista.appendChild(titulo);
      }
      const li = document.createElement('li'); li.className = 'outfit-option';
      li.dataset.id = prenda.id; li.dataset.tipo = prenda.family || 'otros'; li.dataset.telas = (prenda.fabrics || []).join(' ');
      li.dataset.busqueda = [ctx.tipos.find(([id]) => id === prenda.family)?.[1] || '', ...ctx.telas.filter(([id]) => prenda.fabrics?.includes(id)).map(([, n]) => n)].join(' ');
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'outfit-card' + (bloqueada ? ' locked' : '') + (elegida?.id === prenda.id ? ' selected' : '');
      b.dataset.id = prenda.id;
      b.setAttribute('aria-pressed', String(elegida?.id === prenda.id));
      b.setAttribute('aria-label', prenda.name + (bloqueada ? ' (requiere ' + (PLANES[prenda.tier] || prenda.tier) + ')' : ''));
      const mini = document.createElement('span'); mini.className = 'outfit-thumb'; mini.setAttribute('aria-hidden', 'true');
      if (prenda.foto) {
        const img = document.createElement('img'); img.alt = ''; img.width = 42; img.height = 42; img.loading = 'lazy'; img.decoding = 'async';
        img.addEventListener('error', () => { img.remove(); mini.innerHTML = icon('dress'); }, { once: true });
        img.src = 'assets/prendas/' + prenda.id + '.webp'; mini.appendChild(img);
      } else mini.innerHTML = icon('dress');
      const texto = document.createElement('span'); texto.className = 'outfit-card-text';
      texto.innerHTML = '<span class="outfit-card-name">' + esc(prenda.name) + '</span><span class="outfit-card-desc">' + esc(prenda.desc || '') + '</span>';
      if (bloqueada) b.innerHTML = icon('lock', 'lock-mark');
      b.append(mini, texto);
      b.addEventListener('click', () => {
        if (bloqueada) { ctx.bloqueada(prenda); return; }
        elegida = prenda; aviso = '';
        lista.querySelectorAll('.outfit-card').forEach((c) => { const si = c === b; c.classList.toggle('selected', si); c.setAttribute('aria-pressed', String(si)); });
        pintarTexto();
      });
      li.appendChild(b); lista.appendChild(li);
    }
    filtrar();
  }

  buscar.addEventListener('input', filtrar);
  tipo.addEventListener('change', filtrar);
  tela.addEventListener('change', filtrar);
  favs.addEventListener('click', () => { favs.setAttribute('aria-pressed', String(favs.getAttribute('aria-pressed') !== 'true')); filtrar(); });
  $('cp-persona').addEventListener('change', (e) => { persona = e.target.value; pintarTexto(); });
  $('cp-copiar').addEventListener('click', () => {
    // Se vuelve a comprobar al copiar: el plan o la lista pudieron cambiar
    // (las prendas del panel se renuevan al volver a la pestaña).
    const actual = elegida && ctx.outfits().find((o) => o.id === elegida.id);
    if (!actual || !aptaParaCambiar(actual) || !ctx.puede(actual.tier)) {
      elegida = null; pintarLista(); pintarTexto();
      ctx.toast('Elegí una prenda de la lista', 'ct', 'dress');
      return;
    }
    elegida = actual;
    const texto = pintarTexto();
    ctx.copiar(texto, () => ctx.toast('Copiado · Cambiar prenda: ' + elegida.name, 'ct', 'copy'));
  });

  /** opciones: { prenda: id elegido antes, persona: 'todas' | '0' | '1' | '2' } */
  function abrir(opciones = {}) {
    origen = document.activeElement;
    aviso = '';
    if (opciones.prenda && opciones.prenda !== 'none') {
      // Desde una escena: su prenda, o ninguna si acá no se ofrece. Nunca
      // otra que haya quedado de antes: se copiaría algo que no se eligió.
      const pedida = ctx.outfits().find((o) => o.id === opciones.prenda);
      elegida = pedida && aptaParaCambiar(pedida) && ctx.puede(pedida.tier) ? pedida : null;
      if (!elegida) {
        aviso = pedida && dejaVerElCuerpo(pedida)
          ? 'Las prendas transparentes, de malla o de tul no se usan acá: elegí otra.'
          : 'La prenda de la escena no está acá: elegí otra.';
      }
    } else if (elegida) {
      const actual = ctx.outfits().find((o) => o.id === elegida.id);
      elegida = actual && aptaParaCambiar(actual) && ctx.puede(actual.tier) ? actual : null;
    }
    persona = ['0', '1', '2'].includes(String(opciones.persona)) ? String(opciones.persona) : 'todas';
    $('cp-persona').value = persona;
    pintarLista(); pintarTexto();
    bg.classList.remove('hidden');
    document.addEventListener('keydown', alTeclado);
    lista.querySelector('.outfit-card.selected')?.scrollIntoView?.({ block: 'nearest' });
    buscar.focus({ preventScroll: true });
  }

  return { abrir, cerrar };
}
