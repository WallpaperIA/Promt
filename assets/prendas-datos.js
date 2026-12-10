// Reglas de las prendas que se crean desde el panel de administración.
//
// Las usan el panel (para avisar mientras se escribe) y el servidor (que es
// quien decide al guardar), igual que assets/ajustes-datos.js: un solo
// archivo, así las dos copias no se desincronizan. No importa nada y no
// lleva prompts de escenas: sólo listas públicas y textos de error.
//
// Los tipos y las telas son los de TIPOS_PRENDA y TELAS_PRENDA de
// index.html (los filtros del panel Prenda). Si se agrega uno allá, va acá
// también; verify-prendas-panel.mjs compara las dos listas.

export const TIERS_PRENDA = ['free', 'premium', 'full'];
export const FAMILIAS_PRENDA = ['abrigo', 'bano', 'body', 'camisa', 'camisola', 'conjunto', 'disfraz', 'falda', 'otros', 'pantalon', 'shorts', 'top', 'vestido'];
export const TELAS_VALIDAS = ['algodon', 'lino', 'denim', 'punto', 'jersey', 'modal-viscosa', 'crepe', 'seda-saten', 'gasa-voile', 'organza', 'tul', 'red-malla', 'encaje', 'elastico', 'otros'];

// La instrucción sigue el formato que pidió el dueño para las prendas
// nuevas (10/12/2026). Las de data/modificadores.js no se tocan.
export const INICIO_INSTRUCCION = 'Replace only the clothing of every adult character with ';
export const FIN_INSTRUCCION = 'Preserve all adult identities, original poses, hand positions, expressions, background, lighting and framing.';

export const ID_PRENDA = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const LIMITES_PRENDA = Object.freeze({ id: 60, name: 60, desc: 120, instruction: 2000, fabrics: 6, descripcionMinima: 20 });

const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
const texto = (x) => (typeof x === 'string' ? x : x == null ? '' : String(x));
// Un salto de línea en medio de la nota rompería la copia en una sola línea.
const unaLinea = (x) => texto(x).replace(/\s+/g, ' ').trim();

/**
 * Deja una prenda con los campos que se guardan y nada más. Acepta el JSON
 * que propone Gemini (id, tier, name, desc, family, fabrics, instruction),
 * con mayúsculas o telas separadas por comas, sin inventar valores.
 */
export function normalizarPrenda(x) {
  const o = x && typeof x === 'object' && !Array.isArray(x) ? x : {};
  const telas = Array.isArray(o.fabrics) ? o.fabrics : typeof o.fabrics === 'string' ? o.fabrics.split(',') : [];
  return {
    id: unaLinea(o.id).toLowerCase(),
    tier: unaLinea(o.tier).toLowerCase(),
    name: unaLinea(o.name),
    desc: unaLinea(o.desc ?? o.description),
    family: unaLinea(o.family).toLowerCase(),
    fabrics: [...new Set(telas.map((t) => unaLinea(t).toLowerCase()).filter(Boolean))],
    instruction: unaLinea(o.instruction),
  };
}

/**
 * Comprueba una prenda ya normalizada.
 *   ocupados: ids que no se pueden usar (las de data/modificadores.js, las
 *             retiradas y las de la base). Al editar no se mira el id: no
 *             se puede cambiar.
 * @returns {{ok:boolean, errores:{campo:string, mensaje:string}[]}}
 */
export function validarPrenda(p, { ocupados = [], editando = false } = {}) {
  const errores = [];
  const error = (campo, mensaje) => errores.push({ campo, mensaje });
  const L = LIMITES_PRENDA;

  if (!editando) {
    if (!p.id) error('id', 'Falta el id.');
    else if (p.id.length > L.id || !ID_PRENDA.test(p.id)) error('id', 'El id va en inglés, en minúsculas y con guiones, sin espacios ni tildes (por ejemplo linen-wrap-dress).');
    else if (new Set(ocupados).has(p.id)) error('id', 'Ya existe una prenda con ese id. Elegí otro.');
  }

  if (!TIERS_PRENDA.includes(p.tier)) error('tier', 'Elegí el plan: free, premium o full.');

  if (!p.name) error('name', 'Falta el nombre.');
  else if (p.name.length > L.name) error('name', 'El nombre es muy largo (máximo ' + L.name + ' caracteres).');
  else if (EMOJI.test(p.name)) error('name', 'Sin emojis en el nombre.');

  if (!p.desc) error('desc', 'Falta la descripción.');
  else if (p.desc.length > L.desc) error('desc', 'La descripción es muy larga (máximo ' + L.desc + ' caracteres).');
  else if (EMOJI.test(p.desc)) error('desc', 'Sin emojis en la descripción.');

  if (!FAMILIAS_PRENDA.includes(p.family)) error('family', 'Elegí un tipo de la lista.');

  const telas = Array.isArray(p.fabrics) ? p.fabrics : [];
  if (!telas.length) error('fabrics', 'Marcá al menos una tela.');
  else if (telas.length > L.fabrics) error('fabrics', 'Como mucho ' + L.fabrics + ' telas.');
  else {
    const malas = telas.filter((t) => !TELAS_VALIDAS.includes(t));
    if (malas.length) error('fabrics', 'Tela que no está en la lista: ' + malas.join(', ') + '.');
  }

  const ins = texto(p.instruction);
  if (!ins) error('instruction', 'Falta la instrucción.');
  else if (ins.length > L.instruction) error('instruction', 'La instrucción es muy larga (máximo ' + L.instruction + ' caracteres).');
  else if (!ins.startsWith(INICIO_INSTRUCCION)) error('instruction', 'La instrucción tiene que empezar con: "' + INICIO_INSTRUCCION.trim() + '…"');
  else if (!ins.endsWith(FIN_INSTRUCCION)) error('instruction', 'La instrucción tiene que terminar con: "' + FIN_INSTRUCCION + '"');
  else if (ins.length - INICIO_INSTRUCCION.length - FIN_INSTRUCCION.length < L.descripcionMinima) error('instruction', 'Falta describir la prenda entre el inicio y el final.');
  else if (/__N\d?(?:_HAIR|_FEATURES)?__/.test(ins)) error('instruction', 'La instrucción no lleva marcadores de nombre.');

  return { ok: !errores.length, errores };
}

/** Las filas de la base con los nombres de campo de OUTFITS. */
export function desdeFila(r) {
  return {
    id: r.id, tier: r.tier, name: r.name, desc: r.description, family: r.family,
    fabrics: Array.isArray(r.fabrics) ? r.fabrics : [], instruction: r.instruction,
    ...(r.hidden !== undefined ? { hidden: !!r.hidden } : {}),
  };
}
