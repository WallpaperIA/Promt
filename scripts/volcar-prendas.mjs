#!/usr/bin/env node
// Vuelca al repo las prendas del Respaldo del panel (⚙ Panel → Prendas →
// Respaldo). Cada una se agrega a OUTFITS de data/modificadores.js y su tipo
// y telas a data/prendas-filtros.js, antes de «Mi prenda». Después se
// actualizan las copias públicas, igual que con sync-modificadores.
//
//   node scripts/volcar-prendas.mjs <respaldo.json>             sólo informa
//   node scripts/volcar-prendas.mjs <respaldo.json> --aplicar   escribe
//
// Las ocultas no se vuelcan y las que ya están en el archivo se saltean. Si
// alguna no pasa las verificaciones no se escribe nada. Una vez en el
// archivo, la página usa esa y deja de lado la copia de la base.
//
// Después de aplicar: npm run verify. verify-modificadores.mjs y
// verify-prendas-favoritas.mjs cuentan las prendas del archivo, así que hay
// que subir esos números a mano (es a propósito: un cambio en la lista no
// pasa sin que alguien lo mire).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { normalizarPrenda, validarPrenda } from '../assets/prendas-datos.js';
import { sincronizarModificadores, idsPrendasFijas, textoPrendasFijas } from './sync-modificadores.mjs';

const objetoEnLinea = (o) => '{' + Object.entries(o).map(([k, v]) => JSON.stringify(k) + ': ' + JSON.stringify(v)).join(', ') + '}';

function leerListas(modificadores, filtros) {
  const contexto = vm.createContext({});
  vm.runInContext(modificadores + '\n' + filtros + '\nglobalThis.salida=JSON.stringify({OUTFITS,filtros:globalThis.WP_PRENDAS_FILTROS});', contexto, { timeout: 1000 });
  return JSON.parse(contexto.salida);
}

/**
 * @returns {{modificadores:string, filtros:string, agregadas:string[], salteadas:{id:string,motivo:string}[], errores:string[]}}
 */
export function volcarPrendas({ respaldo, modificadores, filtros, html }) {
  let datos;
  try { datos = typeof respaldo === 'string' ? JSON.parse(respaldo) : respaldo; } catch { throw new Error('El respaldo no es un JSON válido'); }
  if (!datos || datos.formato !== 'wallpaperia-prendas-v1' || !Array.isArray(datos.prendas)) {
    throw new Error('No es un respaldo de prendas del panel (falta formato wallpaperia-prendas-v1)');
  }
  const antes = leerListas(modificadores, filtros);
  const enArchivo = new Set(antes.OUTFITS.map((o) => o.id));
  // Las retiradas siguen ocupadas: la base ya las rechaza, esto es por si
  // alguien edita el respaldo a mano.
  const retiradas = idsPrendasFijas(modificadores, html).filter((id) => !enArchivo.has(id));
  const agregadas = [], salteadas = [], errores = [], lineasPrendas = [], lineasFiltros = [];
  for (const cruda of datos.prendas) {
    const p = normalizarPrenda(cruda);
    if (cruda && cruda.hidden) { salteadas.push({ id: p.id, motivo: 'oculta en el panel' }); continue; }
    if (enArchivo.has(p.id)) { salteadas.push({ id: p.id, motivo: 'ya está en el archivo' }); continue; }
    const v = validarPrenda(p, { ocupados: [...retiradas, ...agregadas] });
    if (!v.ok) { errores.push((p.id || '(sin id)') + ': ' + v.errores.map((e) => e.mensaje).join(' ')); continue; }
    agregadas.push(p.id);
    lineasPrendas.push('  ' + objetoEnLinea({ id: p.id, tier: p.tier, name: p.name, desc: p.desc, instruction: p.instruction }) + ',\n');
    lineasFiltros.push('  ' + JSON.stringify(p.id) + ': ' + objetoEnLinea({ family: p.family, fabrics: p.fabrics }) + ',\n');
  }
  if (errores.length || !agregadas.length) return { modificadores, filtros, agregadas: errores.length ? [] : agregadas, salteadas, errores };

  // Antes de «Mi prenda», que queda última en los dos archivos.
  const marcaPrenda = /^[ \t]*\{\s*"?id"?\s*:\s*["']custom-outfit["']/m;
  const marcaFiltro = /^[ \t]*"custom-outfit"\s*:/m;
  const i = modificadores.search(marcaPrenda), j = filtros.search(marcaFiltro);
  assert.ok(i >= 0, 'No se encontró «Mi prenda» (custom-outfit) en data/modificadores.js');
  assert.ok(j >= 0, 'No se encontró custom-outfit en data/prendas-filtros.js');
  const nuevoMod = modificadores.slice(0, i) + lineasPrendas.join('') + modificadores.slice(i);
  const nuevoFil = filtros.slice(0, j) + lineasFiltros.join('') + filtros.slice(j);

  // Lo escrito se vuelve a leer como lo leen la página y el build.
  const despues = leerListas(nuevoMod, nuevoFil);
  assert.equal(despues.OUTFITS.length, antes.OUTFITS.length + agregadas.length);
  for (const id of agregadas) {
    const original = normalizarPrenda(datos.prendas.find((x) => normalizarPrenda(x).id === id));
    const o = despues.OUTFITS.find((x) => x.id === id), f = despues.filtros[id];
    assert.deepEqual({ ...o, ...f }, { id, tier: original.tier, name: original.name, desc: original.desc, instruction: original.instruction, family: original.family, fabrics: original.fabrics });
  }
  assert.equal(despues.OUTFITS.at(-1).id, 'custom-outfit');
  return { modificadores: nuevoMod, filtros: nuevoFil, agregadas, salteadas, errores };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const archivo = process.argv.slice(2).find((a) => !a.startsWith('--'));
  const aplicar = process.argv.includes('--aplicar');
  if (!archivo) {
    console.error('Uso: node scripts/volcar-prendas.mjs <wallpaperia-prendas-AAAA-MM-DD.json> [--aplicar]');
    process.exit(2);
  }
  const raiz = (p) => new URL('../' + p, import.meta.url);
  const leer = (p) => fs.readFileSync(raiz(p), 'utf8');
  const r = volcarPrendas({
    respaldo: fs.readFileSync(archivo, 'utf8'),
    modificadores: leer('data/modificadores.js'), filtros: leer('data/prendas-filtros.js'), html: leer('index.html'),
  });
  for (const s of r.salteadas) console.log('  se saltea ' + s.id + ': ' + s.motivo);
  if (r.errores.length) {
    console.error('No se escribió nada. Corregí estas en el panel y volvé a bajar el respaldo:');
    for (const e of r.errores) console.error('  ' + e);
    process.exit(1);
  }
  if (!r.agregadas.length) { console.log('No hay prendas nuevas para volcar.'); process.exit(0); }
  console.log((aplicar ? 'Se agregan ' : 'Se agregarían ') + r.agregadas.length + ': ' + r.agregadas.join(', '));
  if (!aplicar) { console.log('Sólo informé. Para escribir: agregá --aplicar.'); process.exit(0); }
  fs.writeFileSync(raiz('data/modificadores.js'), r.modificadores);
  fs.writeFileSync(raiz('data/prendas-filtros.js'), r.filtros);
  fs.writeFileSync(raiz('data/catalog.js'), sincronizarModificadores(leer('data/catalog.js'), r.modificadores));
  fs.writeFileSync(raiz('api/_prendas-fijas.js'), textoPrendasFijas(idsPrendasFijas(r.modificadores, leer('index.html'))));
  console.log('Listo. Ahora: npm run verify (y subir los conteos de prendas en verify-modificadores y verify-prendas-favoritas).');
}
