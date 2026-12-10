#!/usr/bin/env node
// Prendas creadas desde el panel de administración, sin Supabase ni cuentas:
// reglas compartidas, endpoint de admin con una base sintética, cómo las
// suma la página (con el candado de su plan), el JSON de Gemini, el
// respaldo y su vuelco al repo. La tabla y la RPC se prueban contra
// Postgres en verify-integridad-db.mjs (CI).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import {
  normalizarPrenda, validarPrenda, FAMILIAS_PRENDA, TELAS_VALIDAS, INICIO_INSTRUCCION, FIN_INSTRUCCION,
} from '../assets/prendas-datos.js';
import { IDS_PRENDAS_FIJAS } from '../api/_prendas-fijas.js';
import { manejarPrendas } from '../api/_prendas-admin.js';
import { interpretarJsonPrendas, textoRespaldo } from '../assets/panel-prendas.js';
import { idsPrendasFijas, textoPrendasFijas } from './sync-modificadores.mjs';
import { volcarPrendas } from './volcar-prendas.mjs';

const leer = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const html = leer('index.html'), modificadores = leer('data/modificadores.js'), filtros = leer('data/prendas-filtros.js');
let casos = 0;
async function probar(nombre, fn) { await fn(); casos++; console.log('OK ' + nombre); }

// Una prenda como las que propone Gemini. Nombre con tilde y un "$1", que
// rompería un replace mal escrito.
const instruccion = (medio) => INICIO_INSTRUCCION + medio + ' ' + FIN_INSTRUCCION;
const GEMINI = {
  id: 'linen-wrap-dress', tier: 'premium', name: 'Vestido cruzado de lino', desc: 'Lino crudo · $1 midi',
  family: 'vestido', fabrics: ['lino'],
  instruction: instruccion('a natural linen midi wrap dress with a tie at the waist and short sleeves.'),
};

await probar('las listas de tipos y telas son las de los filtros del panel Prenda', () => {
  const lista = (nombre) => JSON.parse(html.match(new RegExp('const ' + nombre + '=(\\[\\[.*?\\]\\]);'))[1].replace(/'/g, '"')).map(([id]) => id);
  assert.deepEqual([...FAMILIAS_PRENDA].sort(), lista('TIPOS_PRENDA').sort());
  assert.deepEqual([...TELAS_VALIDAS].sort(), lista('TELAS_PRENDA').sort());
  const fichas = vm.runInNewContext(filtros + '\nWP_PRENDAS_FILTROS', {});
  for (const f of Object.values(fichas)) {
    assert.ok(f.family === 'original' || FAMILIAS_PRENDA.includes(f.family), f.family);
    for (const t of f.fabrics) assert.ok(TELAS_VALIDAS.includes(t), t);
  }
});

await probar('la lista de ids ocupados del servidor está al día (correr sync-modificadores si falla)', () => {
  assert.equal(leer('api/_prendas-fijas.js'), textoPrendasFijas(idsPrendasFijas(modificadores, html)),
    'api/_prendas-fijas.js quedó vieja: node scripts/sync-modificadores.mjs');
  for (const id of ['slip-dress', 'custom-outfit', 'none', 'tulle-panel-bodysuit']) assert.ok(IDS_PRENDAS_FIJAS.includes(id), id);
});

await probar('validaciones: campos, id único, tipo, telas e instrucción con su inicio y final', () => {
  const ok = normalizarPrenda(GEMINI);
  assert.deepEqual(validarPrenda(ok, { ocupados: IDS_PRENDAS_FIJAS }), { ok: true, errores: [] });
  const campos = (p, opciones = { ocupados: IDS_PRENDAS_FIJAS }) => validarPrenda(normalizarPrenda(p), opciones).errores.map((e) => e.campo);
  assert.deepEqual(campos({ ...GEMINI, id: 'slip-dress' }), ['id'], 'Repite una de data/modificadores.js');
  assert.deepEqual(campos({ ...GEMINI, id: 'tulle-panel-bodysuit' }), ['id'], 'Repite una retirada');
  assert.deepEqual(campos(GEMINI, { ocupados: ['linen-wrap-dress'] }), ['id'], 'Repite una de la base');
  assert.deepEqual(campos(GEMINI, { ocupados: ['linen-wrap-dress'], editando: true }), [], 'Al editar el id no se compara');
  for (const id of ['Vestido de lino', 'vestido-línea', 'a--b', '-a', 'x'.repeat(61)]) assert.deepEqual(campos({ ...GEMINI, id }), ['id'], id);
  assert.deepEqual(campos({}).sort(), ['desc', 'fabrics', 'family', 'id', 'instruction', 'name', 'tier']);
  assert.deepEqual(campos({ ...GEMINI, tier: 'vip' }), ['tier']);
  assert.deepEqual(campos({ ...GEMINI, family: 'lenceria' }), ['family']);
  assert.deepEqual(campos({ ...GEMINI, fabrics: ['lino', 'cuero'] }), ['fabrics']);
  assert.deepEqual(campos({ ...GEMINI, fabrics: TELAS_VALIDAS.slice(0, 7) }), ['fabrics']);
  assert.deepEqual(campos({ ...GEMINI, name: 'Vestido 👗' }), ['name']);
  assert.deepEqual(campos({ ...GEMINI, instruction: 'Replace only the clothing of every character with a dress. ' + FIN_INSTRUCCION }), ['instruction']);
  assert.deepEqual(campos({ ...GEMINI, instruction: INICIO_INSTRUCCION + 'a linen dress with short sleeves.' }), ['instruction']);
  assert.deepEqual(campos({ ...GEMINI, instruction: INICIO_INSTRUCCION + 'a dress. ' + FIN_INSTRUCCION }), ['instruction'], 'Sin describir la prenda');
  assert.deepEqual(campos({ ...GEMINI, instruction: instruccion('a dress for __N__ with long sleeves and a belt.') }), ['instruction']);
  // Lo que suele variar en el JSON de Gemini se normaliza sin inventar nada.
  const suelta = normalizarPrenda({ ...GEMINI, id: ' Linen-Wrap-Dress ', tier: 'PREMIUM', fabrics: 'Lino, algodon, lino', instruction: GEMINI.instruction.replace(' with ', ' with\n  ') });
  assert.equal(suelta.id, 'linen-wrap-dress'); assert.equal(suelta.tier, 'premium');
  assert.deepEqual(suelta.fabrics, ['lino', 'algodon']); assert.equal(suelta.instruction, GEMINI.instruction);
});

// ── Endpoint de administración con una base sintética ───────────────
function base({ filas = [], errorRpc = null } = {}) {
  const db = { llamadas: [], consultas: [] };
  db.rpc = async (nombre, args) => { db.llamadas.push({ nombre, args }); return { error: errorRpc }; };
  db.from = (tabla) => {
    assert.equal(tabla, 'outfits');
    const q = { select(c) { db.consultas.push(c); return q; }, order() { return q; }, eq() { return q; },
      then(ok, mal) { return Promise.resolve({ data: filas, error: null }).then(ok, mal); } };
    return q;
  };
  return db;
}
function respuesta() {
  return { codigo: 200, cuerpo: null, cabeceras: {}, setHeader(k, v) { this.cabeceras[k] = v; },
    status(c) { this.codigo = c; return this; }, json(c) { this.cuerpo = c; return this; }, end() { return this; } };
}
async function pedir(db, method, body = {}, query = {}) {
  const res = respuesta();
  await manejarPrendas(db, { method, headers: {}, query: { prendas: '1', ...query }, body }, res);
  return res;
}
const FILA = { id: 'prenda-en-base', tier: 'free', name: 'En base', description: 'D', family: 'top', fabrics: ['algodon'], instruction: GEMINI.instruction, hidden: true, created_at: 'c', updated_at: 'u' };

await probar('admin: crear valida, usa una sola RPC atómica y no repite ids', async () => {
  let db = base({ filas: [FILA] });
  let r = await pedir(db, 'POST', GEMINI);
  assert.equal(r.codigo, 201);
  assert.deepEqual(db.llamadas, [{ nombre: 'guardar_prenda_atomica', args: { p_id: 'linen-wrap-dress', p_crear: true,
    p_campos: { tier: 'premium', name: GEMINI.name, description: GEMINI.desc, family: 'vestido', fabrics: ['lino'], instruction: GEMINI.instruction } } }]);
  for (const id of ['slip-dress', 'prenda-en-base', 'tulle-panel-bodysuit']) {
    db = base({ filas: [FILA] });
    r = await pedir(db, 'POST', { ...GEMINI, id });
    assert.equal(r.codigo, 400, id); assert.equal(r.cuerpo.errores[0].campo, 'id'); assert.equal(db.llamadas.length, 0, 'No escribe: ' + id);
  }
  db = base(); r = await pedir(db, 'POST', { ...GEMINI, family: 'otra' });
  assert.equal(r.codigo, 400); assert.equal(db.llamadas.length, 0);
  // Dos guardados simultáneos con el mismo id: la clave primaria frena el segundo.
  r = await pedir(base({ errorRpc: { code: '23505' } }), 'POST', GEMINI);
  assert.equal(r.codigo, 409); assert.equal(r.cuerpo.error, 'id_repetido');
});

await probar('admin: editar no cambia el id ni la visibilidad; ocultar y mostrar no borran', async () => {
  let db = base();
  let r = await pedir(db, 'PUT', { ...GEMINI, id: 'prenda-en-base', name: 'Renombrada', hidden: false });
  assert.equal(r.codigo, 200);
  assert.equal(db.llamadas[0].args.p_crear, false); assert.equal(db.llamadas[0].args.p_id, 'prenda-en-base');
  assert.equal(db.llamadas[0].args.p_campos.name, 'Renombrada'); assert.ok(!('hidden' in db.llamadas[0].args.p_campos));
  db = base(); r = await pedir(db, 'PUT', { ...GEMINI, instruction: 'otra cosa' });
  assert.equal(r.codigo, 400); assert.equal(db.llamadas.length, 0);
  for (const [accion, hidden] of [['ocultar', true], ['mostrar', false]]) {
    db = base(); r = await pedir(db, 'POST', { id: 'prenda-en-base' }, { accion });
    assert.equal(r.codigo, 200); assert.deepEqual(db.llamadas[0].args, { p_id: 'prenda-en-base', p_campos: { hidden }, p_crear: false });
  }
  r = await pedir(base(), 'POST', { id: 'x' }, { accion: 'borrar' }); assert.equal(r.codigo, 400);
  r = await pedir(base(), 'DELETE', {}, {}); assert.equal(r.codigo, 405);
  r = await pedir(base({ errorRpc: { code: 'P0002' } }), 'POST', { id: 'no-existe' }, { accion: 'ocultar' }); assert.equal(r.codigo, 404);
});

await probar('admin: lista todas (también ocultas) y sin la migración responde 503', async () => {
  const r = await pedir(base({ filas: [FILA] }), 'GET');
  assert.deepEqual(r.cuerpo.prendas, [{ id: FILA.id, tier: 'free', name: 'En base', desc: 'D', family: 'top', fabrics: ['algodon'], instruction: GEMINI.instruction, hidden: true, creada: 'c', editada: 'u' }]);
  for (const code of ['PGRST202', '42883', 'PGRST205', '42P01']) {
    assert.equal((await pedir(base({ errorRpc: { code } }), 'POST', GEMINI)).codigo, 503, code);
  }
  assert.equal((await pedir(base({ errorRpc: { code: '23514' } }), 'POST', GEMINI)).codigo, 400);
});

await probar('admin: ?prendas=1 pasa por exigirAdmin antes de tocar la base', async () => {
  const codigo = leer('api/admin/categories.js').replace(/^import[^;]+;\r?\n/gm, '').replace('export default async function handler', 'async function handler');
  for (const autorizado of [false, true]) {
    const db = base();
    const ctx = vm.createContext({ process: { env: {} }, createClient: () => db, manejarPrendas, applyCors() {}, console: { error() {} },
      validarCategoria() {}, TIERS: [],
      exigirAdmin: async (_db, _req, res) => { if (autorizado) return { id: 'admin' }; res.status(401).json({ error: 'no_autorizado' }); return null; } });
    vm.runInContext(codigo, ctx);
    const res = respuesta();
    await ctx.handler({ method: 'POST', headers: {}, query: { prendas: '1' }, body: GEMINI }, res);
    assert.equal(res.codigo, autorizado ? 201 : 401);
    assert.equal(db.llamadas.length, autorizado ? 1 : 0);
    assert.equal(db.consultas.length, autorizado ? 1 : 0);
  }
});

// ── La página: cómo se suman y con qué permiso se usan ──────────────
function pagina(tier) {
  const orden = ['free', 'premium', 'full'];
  const ctx = vm.createContext({ document: {}, KEY_PRENDA_PERSONAL: 'wp_custom_outfit_v1', localStorage: { getItem: () => null },
    _canAccessTier: (t) => orden.indexOf(tier) >= orden.indexOf(t),
    // Se pasan como reglas pero esta escena no los usa.
    aplicarAjustesPersonas: (t) => t, cambiarFormato: (t) => t,
    WpTextoEscena: { construir: (texto, opciones, reglas) => reglas.cambiarPrenda(texto, opciones.outfit) } });
  vm.runInContext(leer('data/catalog.js'), ctx);
  vm.runInContext(modificadores, ctx);
  vm.runInContext(filtros, ctx);
  const tramo = (desde, hasta) => { const i = html.indexOf(desde), j = html.indexOf(hasta, i); assert.ok(i >= 0 && j > i, desde); return html.slice(i, j); };
  vm.runInContext([
    tramo('if(globalThis.WP_MODIFICADORES){', '// ── Mis personajes'),
    tramo('function obtenerPrenda(', '// Los peinados llegan en data/catalog.js'),
    tramo('function aplicarMedioArtistico(', '\nconst KEY_FORMAT'),
    tramo('function armarTextoEscena(', 'const TIPOS_PRENDA='),
    'globalThis.WpTextoEscena=WpTextoEscena;',
  ].join('\n') + '\nglobalThis.PEINADOS=[];', ctx);
  return ctx;
}
const ESCENA = 'Editorial photo of __N__ by a window.\nPose: __N__ sits on the sill, one hand on her knee.\nOutfit: a black cotton tank top and jeans.\nLighting: soft daylight.\n16:9 4K ultra-sharp resolution.';

await probar('página: se suman antes de «Mi prenda», con su tipo y telas, sin tocar las del archivo', () => {
  const app = pagina('full');
  const antes = JSON.parse(vm.runInContext('JSON.stringify(OUTFITS)', app));
  const lista = [
    { ...GEMINI },
    { ...GEMINI, id: 'slip-dress', name: 'Pisaría la del archivo' },
    { ...GEMINI, id: 'tulle-panel-bodysuit', name: 'Retirada' },
    { ...GEMINI, id: 'sin-plan', tier: 'vip' },
    { ...GEMINI, id: 'Con Espacios' },
    { ...GEMINI, id: 'linen-wrap-dress', name: 'Duplicada en la respuesta' },
  ];
  app.lista = lista;
  assert.equal(vm.runInContext('sumarPrendasDelPanel(lista)', app), true);
  const despues = JSON.parse(vm.runInContext('JSON.stringify(OUTFITS)', app));
  assert.equal(despues.length, antes.length + 1);
  assert.deepEqual(despues.filter((o) => !o.panel), antes, 'Las del archivo quedan iguales y en su orden');
  assert.equal(despues.at(-1).id, 'custom-outfit');
  assert.deepEqual(despues.at(-2), { id: 'linen-wrap-dress', tier: 'premium', name: GEMINI.name, desc: GEMINI.desc, instruction: GEMINI.instruction, family: 'vestido', fabrics: ['lino'], panel: true });
  assert.equal(vm.runInContext('sumarPrendasDelPanel(lista)', app), false, 'Lo mismo otra vez no rearma la lista');
  // Ocultarla en el panel la saca en la próxima respuesta; una respuesta
  // sin el campo (API anterior) no toca nada.
  assert.equal(vm.runInContext('sumarPrendasDelPanel(undefined)', app), false);
  assert.equal(vm.runInContext('sumarPrendasDelPanel([])', app), true);
  assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(OUTFITS)', app)), antes);
  assert.equal(vm.runInContext("prendaPara('playboy','linen-wrap-dress')", app), 'none', 'Una oculta vuelve a Original');
});

await probar('página: el prompt copiado la incluye sólo si el plan alcanza', () => {
  for (const [tier, incluye] of [['free', false], ['premium', true], ['full', true]]) {
    const app = pagina(tier);
    app.lista = [GEMINI, { ...GEMINI, id: 'full-only-dress', tier: 'full', instruction: instruccion('a long silk evening dress with a high neckline.') }];
    vm.runInContext('sumarPrendasDelPanel(lista)', app);
    app.ESCENA = ESCENA;
    const texto = vm.runInContext("armarTextoEscena(ESCENA,'solo',['Ana Sofía'],{style:'playboy',outfit:'linen-wrap-dress'})", app);
    assert.equal(texto.includes('natural linen midi wrap dress'), incluye, tier);
    assert.ok(texto.includes('Pose: __N__ sits on the sill'), 'Conserva la pose');
    if (!incluye) assert.equal(texto, ESCENA, 'Sin permiso queda la ropa original');
    const full = vm.runInContext("armarTextoEscena(ESCENA,'solo',['Ana'],{style:'playboy',outfit:'full-only-dress'})", app);
    assert.equal(full.includes('long silk evening dress'), tier === 'full', 'Full: ' + tier);
    // Dúo con prenda por persona: la descripción se recorta igual que las del archivo.
    const descripcion = vm.runInContext("descripcionDePrenda(OUTFITS.find(o=>o.id==='linen-wrap-dress'))", app);
    assert.equal(descripcion, 'A natural linen midi wrap dress with a tie at the waist and short sleeves.');
  }
});

await probar('página: si cambian con la escena abierta, se avisa y el panel Prenda se vuelve a armar', () => {
  const app = pagina('full');
  vm.runInContext(html.match(/function prepararPanelUnaVez\(construir\)\{[\s\S]*?\n\}/)[0], app);
  vm.runInContext(`globalThis.armados=0; globalThis.avisos=[];
    globalThis.preparar=prepararPanelUnaVez(()=>{armados++;});
    _prendasRefreshFns.push(()=>{avisos.push('abierta');}, ()=>{avisos.push('cerrada');return false;});`, app);
  vm.runInContext('preparar();preparar();', app);
  assert.equal(app.armados, 1, 'Se arma una sola vez');
  vm.runInContext('preparar.reiniciar();preparar();', app);
  assert.equal(app.armados, 2, 'Reiniciado se vuelve a armar');
  vm.runInContext('avisarPrendasCambiadas();avisarPrendasCambiadas();', app);
  assert.deepEqual([...app.avisos], ['abierta', 'cerrada', 'abierta'], 'La escena que ya no está se descarta');
  // Lo llama fusionarCatalogo sólo cuando la lista cambió.
  const fusion = html.slice(html.indexOf('async function fusionarCatalogo('), html.indexOf('function pedirCatalogo('));
  assert.match(fusion, /const cambiaronPrendas = sumarPrendasDelPanel\(data\.prendas\);\s+if\(cambiaronPrendas\) avisarPrendasCambiadas\(\);/);
  assert.match(fusion, /return huboBajas \|\| cambiaronPrendas;/);
});

// ── JSON de Gemini, respaldo y vuelco al repo ───────────────────────
await probar('pegar JSON: objeto, lista, {prendas}, con comillas de bloque o texto alrededor', () => {
  const uno = JSON.stringify(GEMINI);
  assert.equal(interpretarJsonPrendas(uno).length, 1);
  assert.equal(interpretarJsonPrendas('```json\n' + uno + '\n```')[0].id, 'linen-wrap-dress');
  assert.equal(interpretarJsonPrendas('Acá va:\n' + uno + '\nEspero que sirva.')[0].name, GEMINI.name);
  assert.deepEqual(interpretarJsonPrendas('[' + uno + ',' + JSON.stringify({ ...GEMINI, id: 'otra' }) + ']').map((p) => p.id), ['linen-wrap-dress', 'otra']);
  assert.equal(interpretarJsonPrendas(JSON.stringify({ prendas: [GEMINI, GEMINI] })).length, 2);
  for (const malo of ['', 'hola', '{"a":1}', '[1,2]', '{roto']) assert.equal(interpretarJsonPrendas(malo), null, malo);
});

await probar('respaldo → volcar-prendas: entra igual a los dos archivos, antes de «Mi prenda»', () => {
  const otra = { ...GEMINI, id: 'cotton-shirt-dress', tier: 'free', name: 'Vestido camisero', desc: 'Algodón `${x}` \\ "comillas"', family: 'vestido', fabrics: ['algodon', 'lino'], instruction: instruccion('a cotton shirt dress with a pointed collar, `backticks` and "quotes".') };
  const respaldo = textoRespaldo([GEMINI, otra, { ...GEMINI, id: 'oculta-dress', hidden: true }, { ...GEMINI, id: 'slip-dress' }]);
  const r = volcarPrendas({ respaldo, modificadores, filtros, html });
  assert.deepEqual(r.errores, []);
  assert.deepEqual(r.agregadas, ['linen-wrap-dress', 'cotton-shirt-dress']);
  assert.deepEqual(r.salteadas.map((s) => s.id), ['oculta-dress', 'slip-dress']);
  const ctx = vm.createContext({});
  vm.runInContext(r.modificadores + '\n' + r.filtros + '\nglobalThis.salida=JSON.stringify({OUTFITS,f:WP_PRENDAS_FILTROS});', ctx);
  const { OUTFITS, f } = JSON.parse(ctx.salida);
  assert.deepEqual(OUTFITS.slice(-3).map((o) => o.id), ['linen-wrap-dress', 'cotton-shirt-dress', 'custom-outfit']);
  assert.equal(OUTFITS.find((o) => o.id === 'cotton-shirt-dress').desc, otra.desc);
  assert.equal(OUTFITS.find((o) => o.id === 'cotton-shirt-dress').instruction, otra.instruction);
  assert.deepEqual(f['cotton-shirt-dress'], { family: 'vestido', fabrics: ['algodon', 'lino'] });
  assert.deepEqual(Object.keys(f).slice(-3), ['linen-wrap-dress', 'cotton-shirt-dress', 'custom-outfit']);
  // Ya volcadas, el mismo respaldo no agrega nada.
  assert.deepEqual(volcarPrendas({ respaldo, modificadores: r.modificadores, filtros: r.filtros, html }).agregadas, []);
  // Una inválida frena todo: no se escribe a medias.
  const mala = volcarPrendas({ respaldo: textoRespaldo([otra, { ...GEMINI, id: 'mala', family: 'nada' }]), modificadores, filtros, html });
  assert.equal(mala.errores.length, 1); assert.equal(mala.modificadores, modificadores); assert.equal(mala.filtros, filtros);
  assert.throws(() => volcarPrendas({ respaldo: '{"prendas":[]}', modificadores, filtros, html }), /wallpaperia-prendas-v1/);
});

await probar('se publican los dos archivos del panel y la página los carga a pedido', async () => {
  const { construirSitio } = await import('./build-site.mjs');
  const destino = fileURLToPath(new URL('../build/site', import.meta.url));
  await construirSitio(destino);
  for (const a of ['assets/panel-prendas.js', 'assets/prendas-datos.js']) assert.equal(fs.readFileSync(destino + '/' + a, 'utf8'), leer(a));
  assert.ok(html.includes("import(new URL('assets/panel-prendas.js', document.baseURI).href)"));
  assert.ok(!/<script[^>]+panel-prendas/.test(html), 'No se baja en cada visita');
});

console.log(casos + ' casos de prendas del panel OK');
