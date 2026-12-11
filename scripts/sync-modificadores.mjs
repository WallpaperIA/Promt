#!/usr/bin/env node
// Actualiza las copias públicas de respaldo sin leer los cuerpos privados ni
// regenerar las escenas: perder el archivo de modificadores no revive reglas viejas.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const LISTAS=['STYLES','OUTFITS','HAIRSTYLES','DETAILS'];
function cargar(codigo,expresion){
  const contexto=vm.createContext({});
  vm.runInContext(codigo+';globalThis.resultado='+expresion,contexto);
  return JSON.parse(JSON.stringify(contexto.resultado));
}
export function sincronizarModificadores(catalogo,fuente){
  const metadata=c=>cargar(c,'({CATEGORIES,CATALOG_BUILT_AT})');
  const antes=metadata(catalogo);
  const listas=cargar(fuente,'({STYLES,OUTFITS,HAIRSTYLES,DETAILS})');
  let resultado=catalogo;
  for(const nombre of LISTAS){
    const patron=new RegExp('^const '+nombre+' = [^\\n]+;','m');
    assert.ok(patron.test(resultado),'No se encontró la lista pública '+nombre);
    resultado=resultado.replace(patron,()=>`const ${nombre} = ${JSON.stringify(listas[nombre])};`);
  }
  assert.deepEqual(metadata(resultado),antes,'Se conservan las escenas y el sello');
  return resultado;
}

// Los ids que una prenda del panel no puede usar: las de data/modificadores.js
// y las retiradas de index.html (una retirada que volviera con otra ropa
// aparecería en las favoritas y elecciones viejas de alguien). El servidor
// no puede evaluar esos archivos en Vercel, así que lee esta copia
// generada; verify-prendas-panel.mjs falla si quedó vieja.
export function idsPrendasFijas(fuente,html){
  const retiradas=html.match(/const PRENDAS_RETIRADAS=new Set\((\[[^\]]*\])\)/);
  assert.ok(retiradas,'No se encontró PRENDAS_RETIRADAS en index.html');
  const ids=[...cargar(fuente,'OUTFITS').map(o=>o.id),...JSON.parse(retiradas[1])];
  return [...new Set(ids)].sort();
}
export function textoPrendasFijas(ids){
  return '// GENERADO por scripts/sync-modificadores.mjs desde data/modificadores.js\n'+
    '// y PRENDAS_RETIRADAS de index.html. No editar: correr ese script.\n'+
    '// Son los ids que una prenda creada desde el panel no puede usar.\n'+
    'export const IDS_PRENDAS_FIJAS = Object.freeze('+JSON.stringify(ids)+');\n';
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const catalogo=new URL('../data/catalog.js',import.meta.url);
  const fuente=fs.readFileSync(new URL('../data/modificadores.js',import.meta.url),'utf8');
  const antes=fs.readFileSync(catalogo,'utf8');
  const despues=sincronizarModificadores(antes,fuente);
  if(despues!==antes)fs.writeFileSync(catalogo,despues);
  const fijas=new URL('../api/_prendas-fijas.js',import.meta.url);
  const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const textoFijas=textoPrendasFijas(idsPrendasFijas(fuente,html));
  if(!fs.existsSync(fijas)||fs.readFileSync(fijas,'utf8')!==textoFijas)fs.writeFileSync(fijas,textoFijas);
  console.log('Estilos, prendas, peinados y detalles públicos sincronizados; escenas y sello intactos.');
}
