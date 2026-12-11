#!/usr/bin/env node
// Publicar en un paso (11/12/2026): sin la fase «en prueba» ni la
// confirmación manual. Comprueba que el servidor publique lo que pasa las
// verificaciones aunque nadie lo haya «probado», que siga rechazando lo que
// no las pasa y lo que no viene de un admin, y que el botón Publicar del
// panel guarde, revise y publique sin perder lo pegado. Base sintética.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { validarCategoria, TIERS } from '../api/_validar.js';

const leer = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const html = leer('index.html');
let casos = 0;
async function probar(nombre, fn) { await fn(); casos++; console.log('OK ' + nombre); }

const SOLO = 'Editorial photograph of __N__ sitting by a large window in the late afternoon. Pose: one hand on her knee, chin resting on the other hand, looking at the camera. Soft directional light across her face, __N_HAIR__ catching the warm tones. Shot on 85mm.';

// ── Servidor ─────────────────────────────────────────────────────────
function base(cat, cuerpos) {
  const db = { actualizaciones: [], consultas: 0 };
  db.rpc = async () => ({ error: null });
  db.from = (tabla) => {
    const q = {
      select() { return q; }, eq() { return q; }, order() { return q; }, limit() { return q; },
      single: async () => { db.consultas++; return { data: tabla === 'categories' ? cat : null, error: null }; },
      update(campos) { db.actualizaciones.push({ tabla, campos }); return { eq: async () => ({ error: null }) }; },
      then(ok, mal) { db.consultas++; return Promise.resolve({ data: tabla === 'prompt_bodies' ? cuerpos : [], error: null }).then(ok, mal); },
    };
    return q;
  };
  return db;
}
function handler(db, autorizado = true) {
  const codigo = leer('api/admin/categories.js').replace(/^import[^;]+;\r?\n/gm, '').replace('export default async function handler', 'async function handler');
  const ctx = vm.createContext({ process: { env: {} }, createClient: () => db, validarCategoria, TIERS, manejarPrendas() {},
    applyCors() {}, console: { error() {} },
    exigirAdmin: async (_db, _req, res) => { if (autorizado) return { id: 'admin' }; res.status(401).json({ error: 'no_autorizado' }); return null; } });
  vm.runInContext(codigo, ctx);
  return ctx.handler;
}
async function publicarEn(db, autorizado = true) {
  const res = { codigo: 200, setHeader() {}, status(c) { this.codigo = c; return this; }, json(d) { this.cuerpo = d; return this; }, end() { return this; } };
  await handler(db, autorizado)({ method: 'POST', headers: {}, query: { accion: 'publicar' }, body: { id: 'ventana-tarde' } }, res);
  return res;
}
const BORRADOR = { id: 'ventana-tarde', tier: 'casual', status: 'borrador', name: 'Ventana · Tarde', sub: 'Luz natural', tested_at: null };

await probar('servidor: publica un borrador que pasa las verificaciones, sin prueba manual', async () => {
  for (const status of ['borrador', 'prueba']) {
    const db = base({ ...BORRADOR, status }, [{ variant: 'prompt', body: SOLO }]);
    const r = await publicarEn(db);
    assert.equal(r.codigo, 200, status + ' ' + JSON.stringify(r.cuerpo));
    assert.deepEqual({ ...r.cuerpo }, { ok: true, status: 'publicada' });
    assert.equal(db.actualizaciones.length, 1);
    assert.equal(db.actualizaciones[0].campos.status, 'publicada');
    assert.equal(db.actualizaciones[0].campos.ready, true);
  }
});

await probar('servidor: sigue sin publicar lo que no pasa las verificaciones ni lo que no pide un admin', async () => {
  let db = base(BORRADOR, [{ variant: 'prompt', body: 'Muy corto, sin nombre.' }]);
  let r = await publicarEn(db);
  assert.equal(r.codigo, 400); assert.equal(r.cuerpo.error, 'no_pasa_verificaciones'); assert.ok(r.cuerpo.errores.length);
  assert.equal(db.actualizaciones.length, 0);
  db = base({ ...BORRADOR, tier: 'otro' }, [{ variant: 'prompt', body: SOLO }]);
  r = await publicarEn(db); assert.equal(r.codigo, 400); assert.equal(db.actualizaciones.length, 0);
  db = base(BORRADOR, [{ variant: 'prompt', body: SOLO }]);
  r = await publicarEn(db, false); assert.equal(r.codigo, 401); assert.equal(db.consultas, 0); assert.equal(db.actualizaciones.length, 0);
  assert.ok(!leer('api/admin/categories.js').includes("error: 'sin_prueba_manual'"));
  assert.ok(!leer('scripts/dev-server.mjs').includes('sin_prueba_manual'), 'El servidor local decide igual');
});

// ── Panel: el botón Publicar ─────────────────────────────────────────
function extraer(desde, hasta) {
  const i = html.indexOf(desde), j = html.indexOf(hasta, i);
  assert.ok(i >= 0 && j > i, desde);
  return html.slice(i, j);
}
const codigoPublicar = extraer('  async function publicar(){', '  async function borrar(){');
function panel({ datos, validacion = { ok: true, errores: [], avisos: [] }, editando = null, falla = {} }) {
  const llamadas = [], toasts = [], abiertos = [], checks = [];
  const boton = { disabled: false, textContent: 'Publicar', isConnected: true };
  const ctx = vm.createContext({
    leerFormulario: () => ({ ...datos }), verificar: () => validacion, editando, pestana: 'borrador',
    cuerpo: { querySelector: (s) => (s === '#admin-publicar' ? boton : null) },
    api: async (ruta, opciones = {}) => {
      const metodo = opciones.method || 'GET';
      llamadas.push(metodo + ' ' + ruta);
      const error = falla[metodo + ' ' + ruta];
      if (error) throw Object.assign(new Error(error.error), { data: error });
      if (metodo === 'GET') return { categoria: { ...datos, status: 'borrador' } };
      return { ok: true };
    },
    showToast: (m, t) => toasts.push([m, t]), abrirFormulario: (c, v) => abiertos.push([c.id, v]), mostrarCheck: (v) => checks.push(v),
    cargarLista: async () => llamadas.push('lista'), actualizarCatalogo: () => llamadas.push('catalogo'), encodeURIComponent,
  });
  vm.runInContext(codigoPublicar + '\nglobalThis.publicar=publicar;globalThis.refrescarSitio=refrescarSitio;', ctx);
  return { ctx, llamadas, toasts, abiertos, checks, boton };
}
const NUEVA = { id: 'ventana-tarde', tier: 'casual', name: 'Ventana · Tarde', sub: '', prompts: { prompt: SOLO } };
const RUTA = '/api/admin/categories', PUBLICAR = '/api/admin/categories?accion=publicar', LEER = '/api/admin/categories?id=ventana-tarde';

await probar('panel: una nueva que pasa todo se guarda y se publica con un clic', async () => {
  const p = panel({ datos: NUEVA });
  await p.ctx.publicar();
  assert.deepEqual(p.llamadas, ['POST ' + RUTA, 'POST ' + PUBLICAR, 'catalogo', 'lista']);
  assert.equal(p.ctx.pestana, 'publicada');
  assert.match(p.toasts.at(-1)[0], /^Publicada/);
  assert.equal(p.boton.disabled, false); assert.equal(p.boton.textContent, 'Publicar');
});

await probar('panel: con errores se guarda como borrador, no se publica y muestra qué corregir', async () => {
  const v = { ok: false, errores: [{ campo: 'name', mensaje: 'Falta el nombre' }], avisos: [] };
  const p = panel({ datos: NUEVA, validacion: v });
  await p.ctx.publicar();
  assert.deepEqual(p.llamadas, ['POST ' + RUTA, 'GET ' + LEER]);
  assert.equal(p.abiertos.length, 1); assert.equal(p.abiertos[0][1], v);
  assert.match(p.toasts.at(-1)[0], /Guardada como borrador/);
});

await probar('panel: si el servidor no la publica queda como borrador abierta con sus errores', async () => {
  const rechazo = { error: 'no_pasa_verificaciones', errores: [{ campo: 'prompts.prompt', mensaje: 'x' }], avisos: [] };
  const p = panel({ datos: NUEVA, editando: { id: 'ventana-tarde', status: 'borrador' }, falla: { ['POST ' + PUBLICAR]: rechazo } });
  await p.ctx.publicar();
  assert.deepEqual(p.llamadas, ['PUT ' + RUTA, 'POST ' + PUBLICAR, 'GET ' + LEER]);
  assert.equal(p.abiertos[0][1].error, 'no_pasa_verificaciones');
});

await probar('panel: si no se pudo guardar (id repetido) no abre otra escena ni publica', async () => {
  const repetido = { error: 'id_invalido_o_repetido', errores: [{ campo: 'id', mensaje: 'Ya existe' }] };
  const p = panel({ datos: NUEVA, falla: { ['POST ' + RUTA]: repetido } });
  await p.ctx.publicar();
  assert.deepEqual(p.llamadas, ['POST ' + RUTA]);
  assert.equal(p.abiertos.length, 0); assert.equal(p.checks.length, 1);
  assert.match(p.toasts.at(-1)[0], /^No se pudo guardar/);
  const sinTier = panel({ datos: { ...NUEVA, tier: '' } });
  await sinTier.ctx.publicar();
  assert.deepEqual(sinTier.llamadas, []);
});

await probar('panel: dos pestañas, sin «en prueba» ni «Ya la probé»', () => {
  const ctx = vm.createContext({});
  vm.runInContext(extraer('  const enPestana =', '\n  function pintarLista(){') + ';globalThis.en=enPestana;', ctx);
  assert.equal(ctx.en({ status: 'prueba' }, 'borrador'), true, 'Lo que quedó en prueba se ve en Borradores');
  assert.equal(ctx.en({ status: 'borrador' }, 'publicada'), false);
  assert.equal(ctx.en({ status: 'publicada' }, 'publicada'), true);
  assert.equal(ctx.en({ status: 'publicada' }, 'borrador'), false);
  assert.match(html, /\['borrador','publicada'\]\.map\(est=>/);
  for (const viejo of ['admin-probar', 'Ya la probé', 'En prueba', 'sin_prueba_manual', 'marcarProbada']) assert.ok(!html.includes(viejo), viejo);
  assert.match(html, /<button class="admin-btn principal" id="admin-publicar">Publicar<\/button>/);
  assert.match(html, /<button class="admin-btn" id="admin-guardar">Guardar borrador<\/button>/);
  assert.match(html, /bp\.addEventListener\('click', publicar\)/);
});

console.log(casos + ' casos de publicación en un paso OK');
