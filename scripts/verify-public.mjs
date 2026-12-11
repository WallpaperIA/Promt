#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Esta suite puede correr en un clon público y en GitHub Actions: usa el
// catálogo de metadatos y fixtures sintéticos, nunca prompts ni credenciales.
// No sustituye el round-trip y la salud del catálogo privado de `verify`.
const pruebas = [
  'verify-seguridad.mjs',
  'verify-sesion-pagina.mjs',
  'verify-reabrir-escena.mjs',
  'verify-migracion.mjs',
  'verify-build-site.mjs',
  'verify-rutas.mjs',
  // Usa Chromium si está instalado; si no (como en el CI) se omite y lo dice.
  'verify-csp-navegador.mjs',
  'verify-ejemplos.mjs',
  'verify-revision-fotos.mjs',
  'verify-versiones.mjs',
  'verify-integridad.mjs',
  'verify-publicacion.mjs',
  'verify-api-lectura.mjs',
  'verify-ajustes.mjs',
  'verify-creacion.mjs',
  'verify-catalogo-api.mjs',
  'verify-limites.mjs',
  'verify-actualizacion-catalogo.mjs',
  'verify-access.mjs',
  'verify-patreon.mjs',
  'verify-validar.mjs',
  'verify-admin-session.mjs',
  'verify-fotos-catalogo.mjs',
  'verify-rendimiento-ui.mjs',
  'verify-dev-fotos.mjs',
  'verify-comparador.mjs',
  'verify-modificadores.mjs',
  'verify-prendas-favoritas.mjs',
  'verify-cambio-prenda.mjs',
  'verify-prendas-panel.mjs',
  'verify-cambiar-prenda.mjs',
  'verify-fisico.mjs',
  'verify-texto-escena.mjs',
  'verify-estilismo.mjs',
  'verify-minificado.mjs',
];
const fallos = [];
for (const prueba of pruebas) {
  console.log('\n→ ' + prueba);
  const ruta = fileURLToPath(new URL(prueba, import.meta.url));
  const resultado = spawnSync(process.execPath, [ruta], { stdio: 'inherit' });
  if (resultado.error) console.error(resultado.error.message);
  if (resultado.status !== 0 || resultado.error) fallos.push(prueba);
}
if (fallos.length) {
  console.error('\nFallaron: ' + fallos.join(', '));
  process.exitCode = 1;
} else {
  console.log('\nLas ' + pruebas.length + ' verificaciones públicas pasaron.');
}
