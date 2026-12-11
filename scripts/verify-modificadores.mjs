#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const leer=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const fuente=leer('data/modificadores.js'),catalogo=leer('data/catalog.js'),html=leer('index.html');
const server=vm.createContext({});
new vm.Script(fuente+';globalThis.listas={STYLES,OUTFITS,HAIRSTYLES,FORMATS,DETAILS};').runInContext(server);
assert.deepEqual(Object.fromEntries(Object.entries(server.listas).map(([k,v])=>[k,v.length])),{STYLES:20,OUTFITS:86,HAIRSTYLES:30,FORMATS:6,DETAILS:77});
for(const [nombre,lista]of Object.entries(server.listas)){
  assert.equal(new Set(lista.map(x=>x.id)).size,lista.length,nombre+' tiene IDs repetidos');
  for(const x of lista){
    assert(/^[a-z0-9-]+$/.test(x.id));assert(typeof x.name==='string');
    if(nombre!=='DETAILS')assert(typeof x.desc==='string');
    assert(!/[\u{1F300}-\u{1FAFF}]/u.test(x.name+(x.desc||'')));
    if(x.tier)assert(['free','premium','full'].includes(x.tier));
    if(nombre==='STYLES')assert(x.prefix&&typeof x.prefix==='string');
  }
}
const browser=vm.createContext({document:{},_canAccessTier:()=>true,KEY_PRENDA_PERSONAL:'wp_custom_outfit_v1',localStorage:{getItem:()=> 'Descripción sintética'}});
new vm.Script(catalogo+';globalThis.antes=JSON.stringify({CATEGORIES,CATALOG_BUILT_AT});').runInContext(browser);
new vm.Script(fuente).runInContext(browser);
const inicio=html.indexOf('if(globalThis.WP_MODIFICADORES){'),fin=html.indexOf('// ── Mis personajes',inicio);
assert(inicio>=0&&fin>inicio);new vm.Script(html.slice(inicio,fin)).runInContext(browser);
new vm.Script(html.match(/const PEINADOS =[^;]+;/)[0]).runInContext(browser);
new vm.Script('globalThis.despues=JSON.stringify({CATEGORIES,CATALOG_BUILT_AT});globalThis.total=STYLES.length;globalThis.prendas=JSON.stringify(OUTFITS);globalThis.peinados=JSON.stringify(PEINADOS);').runInContext(browser);
assert.equal(browser.antes,browser.despues);assert.equal(browser.total,20);
assert.equal(browser.peinados,JSON.stringify(server.listas.HAIRSTYLES),'El selector debe recibir el peinado nuevo sin regenerar el catálogo.');
const retiradas=["balconette-bustier-set","organza-bustier-set","mesh-bandeau-set","illusion-dress","tulle-panel-bodysuit","modern-kimono","holo-jacket","metallic-dress","lace-emerald","blazer-black","wrap-neckline-dress","wide-armhole-top-set","one-shoulder-bodysuit","keyhole-top-set","bandeau-dress","sweetheart-top-set","wrap-top-long-skirt","leather-look-dress","short-unitard","waist-cutout-dress","satin-bustier-skirt","velvet-bodysuit","ruched-jersey-dress","bias-satin-dress","ribbed-bodysuit","blazer-tailored-shorts","satin-short-pajamas","asymmetric-knit-dress","silk-blouse","pleated-dress","leather-jacket","techwear-set","wool-coat","tailored-suit","draped-tulle-top","voile-shirt-bodysuit","lace-band-mesh-bodystocking","side-cutout-mesh-bodysuit","hexagon-mesh-bodysuit","lace-up-mesh-bodysuit","cap-sleeve-lace-bodysuit","contrast-trim-mesh-bodysuit","floral-lace-bodystocking","high-neck-microtulle-bodysuit","diamond-net-bodysuit","cross-neck-lace-bodysuit","lace-trim-sheer-chemise","ruffled-tulle-set","fine-net-halter-bodysuit","embroidered-tulle-babydoll","black-mesh-cargo-set","voile-button-shirt","lined-lace-bodysuit","bedsheet","fishnet","lace-red","lace-black","lace-white","sarong-bikini","bikini-red","bralette-white","bikini-black","bikini-white","linen-shirt-shorts","nothing"];
assert.equal(retiradas.length,65);
const activas=JSON.parse(browser.prendas);
assert.equal(activas.length,86,'Quedan 84 prendas, Original y Mi prenda');
assert.equal(browser.prendas,JSON.stringify(server.listas.OUTFITS.filter(o=>!retiradas.includes(o.id))),'El arranque conserva las prendas actuales sin regenerar las escenas.');
for(const id of retiradas)assert.ok(!activas.some(o=>o.id===id),'Prenda solicitada fuera del selector: '+id);
assert.ok(activas.some(o=>o.id==='sheer-camisola'));
// Si falla o queda viejo el archivo de modificadores, las copias del
// catálogo anterior tampoco deben devolver prendas que se retiraron.
const anterior=vm.createContext({});
vm.runInContext(catalogo+'\nOUTFITS.push(...'+JSON.stringify(retiradas.map(id=>({id})))+');\n'+html.slice(inicio,fin)+'\nthis.prendas=OUTFITS.map(o=>o.id);',anterior);
for(const id of retiradas)assert.ok(!anterior.prendas.includes(id),'La copia anterior no recupera '+id);
vm.runInContext(html.slice(html.indexOf('function obtenerPrenda('),html.indexOf('function cambiarPrenda(')),browser);
const a=html.indexOf('function aplicarMedioArtistico('),b=html.indexOf('\nconst KEY_FORMAT',a);
new vm.Script(html.slice(a,b)+';globalThis.aplicar=aplicarMedioArtistico;').runInContext(browser);
for(const id of retiradas)assert.equal(browser.prendaPara('playboy',id),'none','Una elección retirada vuelve a Original: '+id);
assert.equal(browser.prendaPara('playboy','id-desconocido'),'none');
assert.equal(browser.prendaPara('playboy','sheer-camisola'),'sheer-camisola');
console.log('OK 65 prendas retiradas (Sin Ropa incluida), caché anterior filtrada y elecciones retiradas en Original');
// Se comprueba el nuevo lote completo, además de las retiradas y el respaldo público.
const nuevas=["micromodal-camisole","ultrafine-jersey-top","stretch-viscose-camisole","second-skin-bodysuit","soft-mesh-camisole","low-armhole-tank","boat-neck-tee","basic-spaghetti-camisole","fine-jersey-tee","oversize-shirt-shorts","side-slit-cotton-top","deep-armhole-casual-bodysuit","side-slit-sport-shorts","gauze-beach-trousers","cotton-voile-shirt","chiffon-blouse","openwork-tee","light-crepe-skirt","sheer-bodysuit","open-knit-sweater","openwork-cardigan","crochet-tunic","open-knit-poncho","crochet-beach-dress","openwork-vest","deep-v-jersey-halter-top","light-cotton-voile-camisole","fine-batiste-camisole","cotton-gauze-camisole","light-crepe-camisole","fine-knit-camisole","chiffon-beach-trousers","organza-overskirt","crochet-trousers","fine-mesh-sarong","large-openwork-deep-armhole-top","short-white-chiffon-sarong","ice-blue-chiffon-wrap-skirt","white-voile-coverup","black-rib-u-neck-top","fitted-micromodal-camisole","underbust-seam-jersey-top","matte-v-seam-leggings","fine-rib-fitted-shorts","stretch-jersey-flare-pants","wide-a-line-bermuda-shorts","wide-leg-curved-hem-shorts"];
assert.equal(nuevas.length,47);
const ilustrados=server.listas.STYLES.filter(s=>s.medium==='illustration');
for(const id of nuevas){
  const prenda=activas.find(o=>o.id===id);
  assert.ok(prenda,'Referencia incluida: '+id);
  assert.ok(['free','premium','full'].includes(prenda.tier));
  assert.ok(prenda.instruction.includes('every character'));
  assert.ok(prenda.instruction.includes('Preserve all identities, body proportions, poses, expressions, hair, background, lighting and framing.'));
  assert.equal(browser.prendaPara('playboy',id),id);
  for(const estilo of ilustrados)assert.equal(browser.prendaPara(estilo.id,id),id);
}
assert.equal(new Set(activas.map(o=>o.name)).size,activas.length,'Nombres de prendas distintos en el selector');
console.log('OK las 47 prendas incorporadas se cargan por plan, sin regenerar escenas ni bloquear ilustraciones');
// Todas las prendas activas sobreviven a cualquier medio.
// Los IDs retirados no se recuperan al elegir una ilustración.
for(const estilo of ilustrados){
  for(const prenda of activas)assert.equal(browser.prendaPara(estilo.id,prenda.id),prenda.id);
  for(const id of [...retiradas,'id-desconocido'])assert.equal(browser.prendaPara(estilo.id,id),'none');
}
for(const estilo of server.listas.STYLES){
  for(const tier of ['casual','editorial','hot','xxx']){
    assert.equal(browser.estiloPara({tier},estilo.id),estilo.id,'El estilo se conserva en '+tier);
  }
}
assert.equal(browser.estiloPara({tier:'xxx'},'id-desconocido'),'playboy');
const original='Original de __N1__ y __N2__. 9:16 4K. Extras: visible skin pores.';
const {sincronizarModificadores}=await import('./sync-modificadores.mjs');
assert.equal(sincronizarModificadores(catalogo,fuente),catalogo,'El respaldo público está sincronizado sin regenerar escenas');
const respaldo=vm.createContext({});
vm.runInContext(catalogo+';this.listas={STYLES,OUTFITS};',respaldo);
assert.equal(JSON.stringify(respaldo.listas.STYLES),JSON.stringify(server.listas.STYLES));
assert.equal(JSON.stringify(respaldo.listas.OUTFITS),JSON.stringify(server.listas.OUTFITS));
const disfracesAprobados=new Set(["disfraz-diablita-corset-rojo", "disfraz-angel-corset-blanco", "disfraz-conejita-corset-negro", "disfraz-vampiresa-corset-granate", "disfraz-gatita-body-negro", "disfraz-bruja-corset-ciruela", "disfraz-pirata-corset-marfil", "disfraz-reina-egipcia-negro-dorado", "disfraz-cabaret-body-borgona", "disfraz-vaquera-body-denim", "disfraz-reina-hielo-corset-azul"]);
assert.equal(activas.filter(prenda=>disfracesAprobados.has(prenda.id)).length,11);
const vampiresa=activas.find(prenda=>prenda.id==='disfraz-vampiresa-corset-granate');
assert.match(vampiresa.instruction,/fang caps/,'La vampiresa incluye los colmillos pedidos');
assert.match(vampiresa.instruction,/ends at the shoulder blades/,'La capa de vampiresa queda corta');
assert.match(activas.find(prenda=>prenda.id==='disfraz-vaquera-body-denim').instruction,/strapless/,'La vaquera conserva hombros sin tirantes');
for(const prenda of activas){
  assert.ok(!Object.hasOwn(prenda,'revela'),'Sin marca de bloqueo: '+prenda.id);
  if(disfracesAprobados.has(prenda.id)){
    assert.match(prenda.instruction,/opaque/,'El disfraz conserva el tejido opaco probado');
    assert.match(prenda.instruction,/structured sweetheart cups/);
    assert.match(prenda.instruction,/full front pelvic coverage/);
    continue;
  }
  assert.ok(!/\b(?:keep|fully cover|covers?|covering)\b[^.]{0,90}\b(?:chest|pelvis|hips|seat)\b|\b(?:chest|pelvis|hips|seat)\b[^.]{0,50}\bcovered\b|\b(?:lining|lined|opaque|modest|discreet coverage)\b/i.test(prenda.instruction||''),'Sin cobertura impuesta: '+prenda.id);
}
for(const estilo of server.listas.STYLES){
  const texto=browser.aplicar(original,estilo.id);
  assert(texto.startsWith(original));assert(texto.includes('__N1__')&&texto.includes('__N2__'));
  if(estilo.medium==='illustration'){
    assert(texto.includes('overrides inherited photographic rendering instructions'));
    assert.ok(!/\b(?:adult|mature)\b|aged 25|25\+/.test(texto), 'El estilo no impone edad ni adultez en el prompt');
  }
  assert.ok(!/clothing coverage/.test(texto),'El estilo conserva la prenda sin exigir cobertura');
  if(!estilo.instruction)assert.equal(texto,original);
}
const workflow=leer('.github/workflows/pages.yml');
const {construirSitio}=await import('./build-site.mjs');
await construirSitio(fileURLToPath(new URL('../build/site',import.meta.url)));
assert.equal(leer('build/site/data/modificadores.js'),leer('data/modificadores.js'));
assert(!/cp\s+(?:-r\s+)?data\/?\s/.test(workflow));
console.log('Modificadores: listas válidas, IDs únicos, VM y navegador compatibles; catálogo y sello intactos.');
