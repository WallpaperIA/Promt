#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';

const leer=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const ctx=vm.createContext({});
vm.runInContext(leer('data/modificadores.js')+'\n'+leer('assets/estilismo.js'),ctx);
const motor=ctx.WpEstilismo;
// Las fotos pueden cambiar sin reescribir instrucciones ni el catálogo.
const metadata={HAIRSTYLES:[{id:'coleta-alta',instruction:'KEEP_HAIR_INSTRUCTION',reference:null},{id:'semi-recogido',instruction:'KEEP_BANGS',reference:null}],DETAILS:[]};
motor.aplicarReferencias(metadata);
assert.equal(metadata.HAIRSTYLES[0].instruction,'KEEP_HAIR_INSTRUCTION');
assert.equal(metadata.HAIRSTYLES[0].reference,'assets/peinados/coleta-alta.webp');
assert.equal(metadata.HAIRSTYLES[1].reference,null,'Una referencia descartada sigue pendiente');
const asignada=JSON.stringify(metadata);motor.aplicarReferencias(metadata);
assert.equal(JSON.stringify(metadata),asignada,'Asignación idempotente');
const respaldo=vm.createContext({});
vm.runInContext(leer('data/catalog.js')+'\n'+leer('assets/estilismo.js'),respaldo);
assert.equal(vm.runInContext("HAIRSTYLES.find(h=>h.id==='coleta-alta').reference",respaldo),'assets/peinados/coleta-alta.webp','El catálogo de respaldo recibe las mismas fotos');
const peinado=ctx.HAIRSTYLES.find(h=>h.id==='bob-ondulado');
const gafas=ctx.DETAILS.find(d=>d.id==='acc-eyewear-round');
const sinGafas=ctx.DETAILS.find(d=>d.id==='acc-eyewear-none');
const aretes=ctx.DETAILS.find(d=>d.id==='acc-earrings-pearl-studs');
const base='Photographic portrait of __N__.\nPose: KEEP_HANDS_AND_POSE.\nExpression: KEEP_DIRECT_GAZE_AND_WINK.\nOutfit: KEEP_COTTON_SHIRT_AND_METAL_FASTENERS.\nAccessories:\nEyewear: ORIGINAL_RED_RECTANGULAR_GLASSES.\nEarrings: ORIGINAL_SILVER_EARRINGS.\nNecklace: ORIGINAL_GOLD_NECKLACE.\nHair: Long dark brown hair in a low bun.\nSkin: KEEP_SKIN.\nLighting: KEEP_LIGHT.\nBackground: KEEP_ROOM.\nCamera: KEEP_CAMERA.\nFraming: KEEP_CROP.\n16:9 4K ultra-sharp resolution.';
const persona=(peinado,detalles=[])=>({nombre:'__N__',color:'dark brown hair',peinado,detalles});
for(const f of [motor.cambiarPeinados,motor.cambiarAccesorios])assert.equal(f(base,[persona(null)]),base,'Original conserva el cuerpo byte por byte');
const nuevo=motor.cambiarPeinados(base,[persona(peinado)]);
assert.ok(!nuevo.includes('in a low bun'));
assert.ok(nuevo.includes(peinado.instruction)&&nuevo.includes('Hair color: dark brown.'));
for(const t of ['KEEP_HANDS_AND_POSE','KEEP_DIRECT_GAZE_AND_WINK','KEEP_COTTON_SHIRT_AND_METAL_FASTENERS','ORIGINAL_RED_RECTANGULAR_GLASSES','KEEP_SKIN','KEEP_LIGHT','KEEP_ROOM','KEEP_CAMERA','KEEP_CROP','16:9 4K ultra-sharp resolution.'])assert.ok(nuevo.includes(t));
for(const etiqueta of ['Hair','Peinado'])assert.ok(!motor.cambiarPeinados(base.replace('Hair:',etiqueta+':'),[persona(peinado)]).includes('in a low bun'));
const sinBloques='__N__ stands at the wall with one hand raised; long brown hair touches the shoulder.';
assert.ok(motor.cambiarPeinados(sinBloques,[persona(peinado)]).startsWith(sinBloques),'Los párrafos mixtos no se recortan automáticamente');
const anterior=ctx.HAIRSTYLES.find(h=>h.id==='coleta-alta');
assert.ok(!motor.cambiarPeinados(base+' Hairstyle note: '+anterior.instruction+' Keep her natural hair color.',[persona(peinado)]).includes(anterior.instruction),'Se retira una nota antigua exacta del catálogo');

const cambiado=motor.cambiarAccesorios(base,[persona(null,[gafas])]);
assert.ok(!cambiado.includes('ORIGINAL_RED_RECTANGULAR_GLASSES'),'El accesorio elegido reemplaza el texto anterior del tipo revisado');
assert.ok(cambiado.includes('ORIGINAL_SILVER_EARRINGS')&&cambiado.includes('ORIGINAL_GOLD_NECKLACE'),'Los tipos sin cambio se conservan');
assert.ok(cambiado.includes(gafas.prompt));
const retirado=motor.cambiarAccesorios(base,[persona(null,[sinGafas])]);
assert.ok(!retirado.includes('ORIGINAL_RED_RECTANGULAR_GLASSES')&&retirado.includes(sinGafas.prompt),'Sin lentes retira el texto anterior y especifica la ausencia');
const dos=motor.cambiarAccesorios(base,[persona(null,[gafas,aretes])]);
assert.ok(!dos.includes('ORIGINAL_RED_RECTANGULAR_GLASSES')&&!dos.includes('ORIGINAL_SILVER_EARRINGS'));
assert.ok(dos.includes(gafas.prompt)&&dos.includes(aretes.prompt)&&dos.includes('ORIGINAL_GOLD_NECKLACE'));
const normalizadas=motor.resolverAccesorios([sinGafas,aretes,gafas]);
assert.equal(normalizadas.length,2);assert.equal(normalizadas.find(d=>d.accessorySlot==='eyewear').id,gafas.id,'Un tipo no pide agregar y retirar a la vez');
for(const t of ['KEEP_HANDS_AND_POSE','KEEP_DIRECT_GAZE_AND_WINK','KEEP_COTTON_SHIRT_AND_METAL_FASTENERS','KEEP_SKIN','KEEP_LIGHT','KEEP_ROOM','KEEP_CAMERA','KEEP_CROP'])assert.ok(dos.includes(t));

const grupo=[{nombre:'Person 1',peinado,detalles:[gafas],color:'copper red hair'},{nombre:'Person 2',peinado:null,detalles:[aretes],color:'black hair'},{nombre:'Person 3',peinado:null,detalles:[],color:'blonde hair'}];
const peloGrupo=motor.cambiarPeinados(base,grupo);
assert.ok(peloGrupo.includes('Original hairstyle reference, only for Person 2 and Person 3'));
assert.ok(peloGrupo.includes('Person 1: '+peinado.instruction)&&peloGrupo.includes('Hair color: copper red.'));
const accesoriosGrupo=motor.cambiarAccesorios(base,grupo);
assert.ok(accesoriosGrupo.includes('Original reference only for Person 2 and Person 3: ORIGINAL_RED_RECTANGULAR_GLASSES.'));
assert.ok(accesoriosGrupo.includes('Person 1: '+gafas.prompt));
assert.ok(accesoriosGrupo.includes('Person 2: '+aretes.prompt));
assert.ok(accesoriosGrupo.includes('Original reference only for Person 1 and Person 3: ORIGINAL_SILVER_EARRINGS.'));
assert.ok(accesoriosGrupo.includes('ORIGINAL_GOLD_NECKLACE'));

// Una descripción de la primera persona no debe reaparecer como Original
// de la segunda cuando se cambia sólo el peinado o accesorio de la primera.
const bangle=ctx.DETAILS.find(d=>d.id==='acc-bracelet-none');
const individuales=base.replace('Eyewear: ORIGINAL_RED_RECTANGULAR_GLASSES.','Eyewear:\nPerson 1: FIRST_GLASSES.\nPerson 2: SECOND_GLASSES.')
  .replace('Necklace: ORIGINAL_GOLD_NECKLACE.','Necklace:\nPerson 1: FIRST_NECKLACE.\nPerson 2: None.')
  .replace('Hair: Long dark brown hair in a low bun.','Hair:\nPerson 1: Long dark brown hair in a low bun. FIRST_HAIR.\nPerson 2: Short silver hair. SECOND_HAIR.')
  .replace('Accessories:\n','Accessories:\nBracelet:\nPerson 1: FIRST_BANGLE.\nPerson 2: None.\n');
const pareja=[{nombre:'Person 1 (named "Iris")',peinado,detalles:[sinGafas,bangle]}, {nombre:'Person 2 (named "Luna")',peinado:null,detalles:[]}];
assert.equal(motor.cambiarAccesorios(individuales,pareja.map(p=>({...p,detalles:[]}))),individuales);
const accesoriosPorPersona=motor.cambiarAccesorios(individuales,pareja);
assert.ok(accesoriosPorPersona.includes('\nAccessories:\nBracelet:'),'El primer tipo mantiene su línea después del encabezado');
assert.ok(!accesoriosPorPersona.includes('FIRST_GLASSES')&&!accesoriosPorPersona.includes('FIRST_BANGLE'));
assert.ok(accesoriosPorPersona.includes('Person 2 (named "Luna"): SECOND_GLASSES.'));
assert.ok(accesoriosPorPersona.includes('Person 2 (named "Luna"): None.'));
assert.ok(accesoriosPorPersona.includes('FIRST_NECKLACE'),'Los tipos sin selección se conservan');
const peloPorPersona=motor.cambiarPeinados(individuales,pareja);
assert.ok(peloPorPersona.includes('\nHair:\n'),'Las referencias por persona mantienen el salto tras Hair');
assert.ok(!peloPorPersona.includes('FIRST_HAIR')&&peloPorPersona.includes('SECOND_HAIR'));
assert.ok(peloPorPersona.includes('Hair color: dark brown.')&&!peloPorPersona.includes('Hair color: dark brown / silver.'));
const incompleta=individuales.replace('Person 2: SECOND_GLASSES.','');
assert.ok(motor.cambiarAccesorios(incompleta,pareja).includes('FIRST_GLASSES'),'Una lista incompleta se conserva para revisión, sin borrar referencias a ciegas');
for(const fila of ['Person 4: EXTRA_PERSON.','Person 0: INVALID_PERSON.','Person 1: DUPLICATE_PERSON.']){
  const invalida=individuales.replace('Person 2: SECOND_GLASSES.','Person 2: SECOND_GLASSES.\n'+fila);
  assert.ok(motor.cambiarAccesorios(invalida,pareja).includes('FIRST_GLASSES'),'Los índices inválidos o repetidos no se interpretan como una lista completa');
}

const mixta=base.replace('KEEP_HANDS_AND_POSE','Her hand holds the sunglasses beside her shoulder.').replace('KEEP_COTTON_SHIRT_AND_METAL_FASTENERS','A cotton shirt with a metal ring fastener and a necklace.');
const revision=motor.revisar(mixta);
assert.ok(revision.tiposSeparados);
assert.ok(revision.hallazgos.some(h=>h.tipo==='Pose'));
assert.ok(revision.hallazgos.some(h=>h.tipo==='Outfit'));
const salidaMixta=motor.cambiarAccesorios(mixta,[persona(null,[sinGafas])]);
assert.ok(salidaMixta.includes('Her hand holds the sunglasses beside her shoulder.'),'Las acciones mixtas se señalan para revisión individual, no se borran a ciegas');
assert.ok(salidaMixta.includes('A cotton shirt with a metal ring fastener'),'No se confunden los herrajes de ropa con joyas');

const accesorios=ctx.DETAILS.filter(motor.esAccesorio);
assert.equal(accesorios.length,25);assert.equal(accesorios.filter(d=>!d.remove).length,20);
assert.equal(ctx.HAIRSTYLES.filter(h=>h.instruction).length,29);
const referencias=[...ctx.HAIRSTYLES.filter(h=>h.instruction),...accesorios.filter(d=>!d.remove),...ctx.DETAILS.filter(motor.esFondo)];
for(const o of referencias)assert.ok(o.reference===null||(o.referenceSource==='Gemini'&&o.referenceReviewed===true&&/^assets\/(?:peinados|accesorios|fondos)\/[a-z0-9-]+\.webp$/.test(o.reference)&&existsSync(new URL('../'+o.reference,import.meta.url))),'Cada referencia publicada debe estar generada, revisada y disponible: '+o.id);
assert.equal(new Set(accesorios.map(a=>a.id)).size,accesorios.length);
for(const a of accesorios)assert.equal(a.excl,'acc-'+a.accessorySlot);
const html=leer('index.html');
assert.ok(!html.includes('Referencia pendiente')&&html.includes("foto.loading='lazy'"));
assert.ok(html.includes("caja.innerHTML=icon(tipo==='hair'?'comb':'sparkle')"),'Sin foto se ve el icono del tipo');
assert.ok(html.includes('card.append(referenciaEstilismo(h,\'hair\'),texto)'));
assert.ok(html.includes("chip.append(referenciaEstilismo(d,d.accessorySlot?'accessory':'background'),texto)"));
assert.ok(html.indexOf('assets/estilismo.js')<html.indexOf('assets/texto-escena.js'));
assert.ok(leer('scripts/build-site.mjs').includes("'assets/estilismo.js'"));
assert.ok(!/fetch\(|localStorage|document\./.test(leer('assets/estilismo.js')),'El motor no guarda ni envía los cuerpos');
console.log('OK peinados, accesorios por tipo/persona, originales exactos y acciones mixtas; '+referencias.filter(o=>o.reference).length+' referencias disponibles y '+referencias.filter(o=>!o.reference).length+' pendientes');

// Fondos: la selección sustituye sólo los bloques ambientales y conserva
// los datos necesarios para que la postura siga apoyada en el lugar nuevo.
const fondos=ctx.DETAILS.filter(motor.esFondo);
assert.equal(fondos.length,22);
const luz=ctx.DETAILS.find(d=>d.id==='li-window');
const apoyada=base.replace('KEEP_HANDS_AND_POSE','__N__ sits on a stool with one palm on the table.').replace('KEEP_CAMERA','A single phone sees the mirror reflection.');
assert.equal(motor.cambiarFondo(apoyada,null),apoyada,'Original es exacto');
for(const fondo of fondos){
  const salida=motor.cambiarFondo(apoyada,fondo);
  assert.ok(!salida.includes('KEEP_ROOM')&&!salida.includes('KEEP_LIGHT'));
  for(const t of [fondo.background,fondo.lighting,fondo.environment,'KEEP_DIRECT_GAZE_AND_WINK','KEEP_COTTON_SHIRT_AND_METAL_FASTENERS','KEEP_SKIN','KEEP_CROP','ORIGINAL_RED_RECTANGULAR_GLASSES','sits on a stool with one palm on the table','phone sees the mirror reflection','Required original supports or capture elements: stool, table, mirror.'])assert.ok(salida.includes(t),fondo.id+': conserva pose y captura');
  assert.ok(salida.endsWith('16:9 4K ultra-sharp resolution.'));
  const elegida=motor.cambiarFondo(apoyada,fondo,luz);
  assert.ok(elegida.includes(luz.prompt)&&!elegida.includes(fondo.lighting),'La luz explícita sustituye la recomendada');
  assert.equal((elegida.match(/^Lighting:/gm)||[]).length,1);
}
const antiguo='Portrait of __N__, sitting on a bench in an old room, with a hand on the bench.';
assert.ok(motor.cambiarFondo(antiguo,fondos[0]).startsWith(antiguo),'Los párrafos mixtos no se recortan por palabras');
assert.ok(fondos.every(f=>f.excl==='fondo'));
const nieve=fondos.find(f=>f.id==='bg-snow');
assert.ok(/pores/i.test(nieve.environment)&&/breath/i.test(nieve.environment));
assert.ok(/perspiration/i.test(fondos.find(f=>f.id==='bg-beach-sun').environment));
assert.ok(/stay on the window/i.test(fondos.find(f=>f.id==='bg-rain-window').environment));
console.log('OK 22 fondos, Original exacto, luz elegida, clima coherente y conservación de apoyos, ropa y captura');
