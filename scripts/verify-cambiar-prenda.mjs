#!/usr/bin/env node
// Cambiar prenda: el texto corto que cambia sólo la ropa de una imagen que
// ya existe. Comprueba el texto de cada prenda ofrecida (con la descripción
// que arma la página), qué prendas quedan fuera, el candado por plan y que
// la página lo abra desde Ajustes y desde cada escena. Sin cuentas ni prompts
// privados; la ventana se prueba en el navegador.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { aptaParaCambiar, prendaEnFrase, textoCambiarPrenda, listaParaCambiar, INICIO_TODAS, FIN } from '../assets/cambiar-prenda.js';

const leer = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const html = leer('index.html');
let casos = 0;
function probar(nombre, fn) { fn(); casos++; console.log('OK ' + nombre); }

// Las prendas tal como las arma la página: archivo, filtros y una del panel.
// plan: si la cuenta tiene Full; texto: lo guardado en «Mi prenda».
function pagina({ plan = true, texto = 'Camiseta azul de algodón' } = {}) {
  const ctx = vm.createContext({ document: {}, _canAccessTier: () => plan, KEY_PRENDA_PERSONAL: 'k', localStorage: { getItem: () => texto } });
  vm.runInContext(leer('data/catalog.js'), ctx);
  vm.runInContext(leer('data/modificadores.js'), ctx);
  vm.runInContext(leer('data/prendas-filtros.js'), ctx);
  const tramo = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return html.slice(i, j); };
  vm.runInContext(tramo('if(globalThis.WP_MODIFICADORES){', '// ── Mis personajes') + '\n'
    + tramo('function obtenerPrenda(', 'function bloquesDelPrompt(') + '\n'
    + tramo('function descripcionDePrenda(', 'function limpiarReferenciasDePrenda('), ctx);
  ctx.lista = [{ id: 'linen-wrap-dress', tier: 'premium', name: 'Vestido cruzado de lino', desc: 'Lino', family: 'vestido', fabrics: ['lino'],
    instruction: 'Replace only the clothing of every adult character with a natural linen midi wrap dress with short sleeves. Preserve all adult identities, original poses, hand positions, expressions, background, lighting and framing.' }];
  vm.runInContext('sumarPrendasDelPanel(lista)', ctx);
  return ctx;
}
const app = pagina();
const OUTFITS = JSON.parse(vm.runInContext('JSON.stringify(OUTFITS)', app));
const descripcion = (p) => vm.runInContext('descripcionDePrenda(' + JSON.stringify(p) + ')', app);
// Lo que recibe la ventana: «Mi prenda» resuelta con el texto de la cuenta.
const paraCambiar = (ctx) => JSON.parse(vm.runInContext('JSON.stringify(prendasParaCambiar())', ctx));
const enCambiar = paraCambiar(app);
const miPrenda = (opciones) => paraCambiar(pagina(opciones)).find((o) => o.id === 'custom-outfit');

probar('cada prenda ofrecida da un texto limpio: inicio, prenda y final, sin restos de su nota', () => {
  const aptas = enCambiar.filter(aptaParaCambiar);
  assert.ok(aptas.some((p) => p.id === 'custom-outfit'), 'Incluida «Mi prenda»');
  assert.ok(aptas.length >= 70, 'Se ofrecen ' + aptas.length);
  for (const p of aptas) {
    const t = textoCambiarPrenda(descripcion(p));
    assert.ok(t.startsWith(INICIO_TODAS), p.id);
    assert.ok(t.endsWith(FIN), p.id);
    assert.equal(t.split('Preserve ').length, 2, 'Un solo Preserve: ' + p.id);
    assert.doesNotMatch(t, /Replace (her|the) clothing|every character with|Use this wardrobe|__N|\.\.|\s{2}/, p.id);
    assert.match(t.slice(INICIO_TODAS.length), /^[a-z0-9"']/, 'Sigue en minúscula después de "with": ' + p.id);
    assert.ok(t.length < 2400, p.id);
  }
  const panel = textoCambiarPrenda(descripcion(OUTFITS.find((o) => o.id === 'linen-wrap-dress')));
  assert.equal(panel, INICIO_TODAS + 'a natural linen midi wrap dress with short sleeves. ' + FIN, 'Las del panel también');
});

probar('una persona: la cambia por orden de izquierda a derecha y deja la ropa de las demás', () => {
  const d = 'A black silk slip dress.';
  assert.equal(textoCambiarPrenda(d, '1'), 'Replace only the clothing of the second adult character from the left in this image with a black silk slip dress. Keep the clothing of everyone else unchanged. ' + FIN);
  assert.ok(textoCambiarPrenda(d, 0).includes('the first adult character'));
  assert.ok(textoCambiarPrenda(d, '2').includes('the third adult character'));
  for (const raro of ['todas', '3', '-1', 'x', undefined, null, '']) assert.ok(textoCambiarPrenda(d, raro).startsWith(INICIO_TODAS), String(raro));
  assert.equal(textoCambiarPrenda(''), '');
  assert.equal(prendaEnFrase('SPF swimsuit.'), 'SPF swimsuit', 'Una sigla no se pasa a minúscula');
  assert.equal(prendaEnFrase('An oversized shirt...  '), 'an oversized shirt');
});

probar('quedan fuera Original y las transparentes, de malla o de tul; «Sin ropa» ya no existe', () => {
  assert.ok(!OUTFITS.some((o) => o.id === 'nothing'), '«Sin ropa» se retiró del sitio (11/12/2026)');
  const fuera = enCambiar.filter((o) => !aptaParaCambiar(o)).map((o) => o.id);
  for (const id of ['none', 'sheer-camisola', 'sheer-bodysuit', 'soft-mesh-camisole', 'square-neck-microtulle-bodysuit', 'plumetis-tulle-minidress']) {
    assert.ok(fuera.includes(id), id);
  }
  for (const id of ['slip-dress', 'tank-white', 'crop-white', 'denim-shorts', 'linen-wrap-dress', 'custom-outfit']) assert.ok(!fuera.includes(id), id);
  for (const o of enCambiar.filter(aptaParaCambiar)) assert.doesNotMatch(o.instruction, /\b(sheer|see-through|transparent|translucent|mesh|tulle|nude|naked)\b/i, o.id);
  // Una del panel con esas palabras tampoco entra.
  assert.equal(aptaParaCambiar({ id: 'x', tier: 'free', instruction: 'Replace only the clothing of every adult character with a see-through dress.' }), false);
});

probar('«Mi prenda» entra con el texto de la cuenta, revisado con la misma regla', () => {
  const mia = enCambiar.find((o) => o.id === 'custom-outfit');
  assert.equal(mia.desc, 'Camiseta azul de algodón', 'La tarjeta muestra el texto propio');
  assert.equal(textoCambiarPrenda(descripcion(mia)), INICIO_TODAS + 'camiseta azul de algodón. ' + FIN);
  assert.equal(textoCambiarPrenda(descripcion(mia), '0'), 'Replace only the clothing of the first adult character from the left in this image with camiseta azul de algodón. Keep the clothing of everyone else unchanged. ' + FIN);
  assert.ok(miPrenda({ texto: 'x'.repeat(200) }).desc.length <= 90, 'Un texto largo se acorta en la tarjeta');
  // Sin Full o sin texto guardado no aparece, igual que en las escenas.
  for (const opciones of [{ plan: false, texto: 'Polera normal' }, { texto: '' }, { texto: '   ' }, { texto: 'x'.repeat(2001) }]) {
    assert.equal(aptaParaCambiar(miPrenda(opciones)), false, JSON.stringify(opciones).slice(0, 60));
  }
  // El texto libre pasa por la regla de las transparentes, también en castellano.
  for (const texto of ['Polera normal', 'red cotton t-shirt', 'Remera blanca de algodón', 'tulip skirt', 'camisa de lino']) {
    assert.equal(aptaParaCambiar(miPrenda({ texto })), true, texto);
  }
  for (const texto of ['Body transparente de encaje', 'camiseta traslúcida', 'TOP DE MALLA', 'falda de tul', 'semi-transparent blouse',
    'semitransparent shirt', 'sheer robe', 'see-through dress', 'fishnet top', 'toda desnuda', 'sin ropa', 'naked']) {
    assert.equal(aptaParaCambiar(miPrenda({ texto })), false, texto);
  }
});

probar('el candado es el del plan, en las mismas secciones que el panel Prenda', () => {
  const orden = ['free', 'premium', 'full'];
  for (const tier of orden) {
    const puede = (t) => orden.indexOf(tier) >= orden.indexOf(t);
    const filas = listaParaCambiar(OUTFITS, puede);
    for (const f of filas) assert.equal(f.bloqueada, !puede(f.prenda.tier), tier + ' ' + f.prenda.id);
    assert.ok(filas.some((f) => !f.bloqueada));
    if (tier === 'free') assert.ok(filas.some((f) => f.bloqueada && f.prenda.tier === 'full'));
    if (tier === 'full') assert.ok(filas.every((f) => !f.bloqueada));
    assert.deepEqual([...new Set(filas.map((f) => f.seccion))], ['Free', 'Premium', 'Disfraces', 'Full']);
    assert.ok(filas.filter((f) => f.seccion === 'Disfraces').every((f) => f.prenda.family === 'disfraz'));
    assert.equal(new Set(filas.map((f) => f.prenda.id)).size, filas.length, 'Sin repetidas');
  }
});

probar('la ventana no copia sin prenda, ni una bloqueada o que ya no está', () => {
  const fuente = leer('assets/cambiar-prenda.js');
  const bloque = fuente.slice(fuente.indexOf("$('cp-copiar').addEventListener"), fuente.indexOf('/** opciones:'));
  assert.match(bloque, /ctx\.outfits\(\)\.find\(\(o\) => o\.id === elegida\.id\)/);
  assert.match(bloque, /!aptaParaCambiar\(actual\) \|\| !ctx\.puede\(actual\.tier\)/);
  assert.match(fuente, /if \(bloqueada\) \{ ctx\.bloqueada\(prenda\); return; \}/);
  // Abierta desde una escena con una prenda que acá no se ofrece: ninguna elegida.
  assert.match(fuente, /elegida = pedida && aptaParaCambiar\(pedida\) && ctx\.puede\(pedida\.tier\) \? pedida : null;/);
  assert.match(fuente, /dejaVerElCuerpo\(pedida\)/, 'Dice por qué no entra una transparente');
});

probar('se abre desde Ajustes y desde cada escena, y se baja sólo al abrirla', () => {
  assert.match(html, /<button class="hdr-btn" type="button" id="cambiar-prenda-btn">/);
  assert.match(html, /getElementById\('cambiar-prenda-btn'\)\?\.addEventListener\('click',\(\)=>abrirCambiarPrenda\(\)\)/);
  assert.match(html, /#apply-all-btn, #cambiar-prenda-btn, #panel-admin-btn/, 'Cierra Ajustes al tocarlo');
  assert.match(html, /resumenCambiar\.addEventListener\('click',\(\)=>abrirCambiarPrenda\(\{\s*prenda:opcionesDestino\(\)\.outfit,\s*persona:modoActual!=='solo'&&destinoAjuste!=='all'\?destinoAjuste:'todas',/);
  assert.ok(html.includes("import(new URL('assets/cambiar-prenda.js', document.baseURI).href)"));
  assert.match(html, /outfits:prendasParaCambiar,/, 'La ventana recibe «Mi prenda» resuelta');
  assert.ok(!/<script[^>]+cambiar-prenda/.test(html));
});

const { construirSitio } = await import('./build-site.mjs');
const destino = fileURLToPath(new URL('../build/site', import.meta.url));
await construirSitio(destino);
assert.equal(fs.readFileSync(destino + '/assets/cambiar-prenda.js', 'utf8'), leer('assets/cambiar-prenda.js'));
casos++; console.log('OK se publica assets/cambiar-prenda.js');
console.log(casos + ' casos de Cambiar prenda OK');
