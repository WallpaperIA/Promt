// Motor de texto compartido. Recibe la configuración completa: no consulta
// el DOM ni las preferencias del navegador y no contiene cuerpos privados.
(function () {
  'use strict';
  function cambiarEstilo(texto, estilo, estilos = []) {
    if (!estilo?.prefix) return texto;
    const anteriores = estilos.map(s => s.prefix).filter(Boolean).sort((a, b) => b.length - a.length);
    const anterior = anteriores.find(p => texto.startsWith(p));
    if (anterior) return estilo.prefix + texto.slice(anterior.length);
    // Una frase «of» puede estar dentro de la pose o el fondo. No se corta
    // una introducción desconocida: el nombre puede estar antes de esa frase.
    return estilo.prefix + '\n\n' + texto;
  }
  function cambiarPeinado(texto, peinado, color = '') {
    if (globalThis.WpEstilismo) return globalThis.WpEstilismo.cambiarPeinados(texto, [{nombre:'The person', peinado, color}]);
    return peinado?.instruction ? texto + ' Hairstyle note: ' + peinado.instruction + ' Keep her natural hair color.' : texto;
  }
  function agregarDetalles(texto, detalles = []) {
    const notas = detalles.map(d => d?.prompt).filter(Boolean);
    return notas.length ? texto.trimEnd() + '\n\nAdditional details: ' + notas.join(', ') + '.' : texto;
  }
  function construir(texto, opciones, reglas) {
    const { modo = 'solo', nombres = [], style, outfit = 'none', hair = 'none', format = '16-9', details = [], figure = {}, people = {} } = opciones;
    const estilo = reglas.estilos.find(s => s.id === style) || reglas.estilos[0];
    const elegidos = Array.from(details).map(id=>reglas.detalles.find(d=>d.id===id)).filter(Boolean);
    const ambiente = globalThis.WpEstilismo;
    const fondo = ambiente?.cambiarFondo ? elegidos.filter(d=>ambiente.esFondo(d)).at(-1) : null;
    const luz = fondo ? elegidos.filter(d=>d.group==='Luz').at(-1) : null;
    // Fondo y luz son comunes: se aplican una sola vez después de resolver
    // los detalles de cada persona y no se duplican como notas personales.
    const ids = Array.from(details).filter(id=>!fondo || !elegidos.some(d=>d.id===id&&(ambiente.esFondo(d)||d.group==='Luz')));
    let t = cambiarEstilo(texto, estilo, reglas.estilos);
    if (modo === 'solo') {
      t = reglas.cambiarPrenda(t, outfit, nombres);
      t = cambiarPeinado(t, reglas.peinados.find(p => p.id === hair), reglas.coloresPelo?.[0]);
      const detalles = ids.map(id => reglas.detalles.find(d => d.id === id)).filter(Boolean);
      if (globalThis.WpEstilismo) t = globalThis.WpEstilismo.cambiarAccesorios(t, [{nombre:'The person',detalles}]);
      t = agregarDetalles(t, detalles.filter(d => !globalThis.WpEstilismo?.esAccesorio(d)));
      if (reglas.fisico) t = reglas.fisico.aplicar(t, figure, reglas.obtenerPrenda(outfit));
    } else {
      t = reglas.aplicarPersonas(t, modo, nombres, { outfit, hair, details: ids, figure }, people);
    }
    if(fondo)t=ambiente.cambiarFondo(t,fondo,luz);
    const formato = reglas.formatos.find(f => f.id === format);
    if (formato && format !== '16-9') t = reglas.cambiarFormato(t, formato);
    return reglas.aplicarMedio(t, estilo?.id);
  }
  globalThis.WpTextoEscena = Object.freeze({ cambiarEstilo, cambiarPeinado, agregarDetalles, construir });
})();
