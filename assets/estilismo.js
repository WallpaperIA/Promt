// Reglas públicas de peinado y accesorios. Los originales privados no se
// guardan ni se modifican aquí: el resultado se calcula al copiar.
(function () {
  'use strict';
  const CABECERA = /(^|[\r\n]+|[.!?][ \t]+)[ \t]*(?:\*\*)?(Pose|Expression|Outfit|Wardrobe|Clothing|Accessories|Accesorios|Hair|Peinado|Skin|Lighting|Background|Camera|Framing|Micro[- ]details|Avoid completely|Negative prompt|Art direction|Environment|Resolution|Format|Vestuario|Ropa|Prenda|Expresi[oó]n|Piel|Iluminaci[oó]n|Fondo|C[aá]mara|Encuadre|Microdetalles|Evitar|Resoluci[oó]n|Formato)(?:[ \t]+[123])?[ \t]*(?:\*\*)?[ \t]*[:：][ \t]*(?:\*\*)?[ \t]*/gi;
  const COLORES = /\b(?:jet[- ]black|blue[- ]black|dark[- ]brown|light[- ]brown|chestnut[- ]brown|golden[- ]blonde|platinum[- ]blonde|ash[- ]blonde|strawberry[- ]blonde|copper[- ]red|silver[- ]gray|salt[- ]and[- ]pepper|black|brown|brunette|blond(?:e)?|auburn|chestnut|copper|red|ginger|gray|grey|silver|white|pink|purple|blue|green|rubio|rubia|castaño|castaña|negro|negra|pelirrojo|pelirroja|gris|canoso|canosa)\b/gi;
  function bloques(texto) {
    const cabeceras = [...texto.matchAll(new RegExp(CABECERA.source, CABECERA.flags))].map(m => ({
      inicio: m.index + m[1].length, contenido: m.index + m[0].length, tipo: m[2],
    }));
    const resolucion = [...texto.matchAll(/^\d{1,2}:\d{1,2}[^\r\n]*(?:resolution|resoluci[oó]n)[^\r\n]*$/gim)].map(m => m.index);
    const limites = [...cabeceras.map(b => b.inicio), ...resolucion, texto.length].sort((a,b) => a-b);
    return cabeceras.map(b => ({...b, fin: limites.find(i => i >= b.contenido) ?? texto.length}));
  }
  function colores(texto) {
    return [...new Set((String(texto || '').match(COLORES) || []).map(c => c.toLowerCase()))];
  }
  function reemplazarBloque(texto, tipos, contenido) {
    let resultado = texto, encontrados = 0;
    for (const b of bloques(texto).filter(b => tipos.test(b.tipo)).reverse()) {
      const original = texto.slice(b.contenido,b.fin), cola = original.match(/\s*$/)[0];
      resultado = resultado.slice(0,b.contenido) + contenido(original.trim()) + cola + resultado.slice(b.fin);
      encontrados++;
    }
    return {texto: resultado, encontrados};
  }
  function cambiarPeinados(texto, personas) {
    const seleccionadas = personas.filter(p => p.peinado?.instruction);
    if (!seleccionadas.length) return texto;
    const originales = personas.filter(p => !p.peinado?.instruction);
    const descripcion = anterior => {
      const partes = [];
      if (originales.length) partes.push('Original hairstyle reference, only for ' + originales.map(p => p.nombre).join(' and ') + ': ' + anterior);
      for (const p of seleccionadas) {
        const color = colores(p.color || (personas.length === 1 ? anterior : ''));
        partes.push(p.nombre + ': ' + p.peinado.instruction + (color.length ? ' Hair color: ' + color.join(' / ') + '.' : ' Preserve this person\'s supplied hair color.'));
      }
      partes.push('Change only the hairstyle. Keep the face, expression, gaze, body pose, hand positions, setting and crop.');
      return partes.join('\n');
    };
    const catalogo=globalThis.WP_MODIFICADORES?.HAIRSTYLES||globalThis.HAIRSTYLES||[];
    for(const peinado of catalogo)if(peinado.instruction)texto=texto.replace(' Hairstyle note: '+peinado.instruction+' Keep her natural hair color.','');
    const cambio = reemplazarBloque(texto,/^(Hair|Peinado)$/i,descripcion);
    if (cambio.encontrados) return cambio.texto;
    // No se recortan párrafos antiguos que mezclan el pelo con la pose.
    return texto.trimEnd() + '\n\nHairstyle override: ' + descripcion('Keep the hairstyle described in the original scene.') + '\nThe selected hairstyle replaces earlier hairstyle descriptions only for the listed participants.';
  }
  function esAccesorio(detalle) { return typeof detalle?.accessorySlot === 'string'; }
  function resolverAccesorios(detalles) {
    const porTipo = new Map();
    for (const d of detalles) if (esAccesorio(d)) porTipo.set(d.accessorySlot,d);
    return [...porTipo.values()];
  }
  function cambiarAccesorios(texto, personas) {
    const seleccionadas = personas.map(p => ({...p, detalles: resolverAccesorios(p.detalles || [])})).filter(p => p.detalles.length);
    if (!seleccionadas.length) return texto;
    const descripcion = seleccionadas.map(p => p.nombre + ': ' + p.detalles.map(d => d.prompt).join(' ')).join('\n');
    // El bloque dedicado permite retirar realmente el accesorio anterior
    // después de revisar y separar cada ficha en el panel privado.
    const etiquetas={eyewear:'Eyewear',earrings:'Earrings',necklace:'Necklace',bracelet:'Bracelet',rings:'Rings','hair-accessory':'Hair accessory',headwear:'Headwear'};
    const cambio = reemplazarBloque(texto,/^(Accessories|Accesorios)$/i,anterior => {
      const filas=[...anterior.matchAll(/(^|\n)[ \t]*(Eyewear|Earrings|Necklace|Bracelet|Rings|Hair accessory|Headwear)[ \t]*:[ \t]*/gi)];
      if(!filas.length||anterior.slice(0,filas[0].index).trim())return 'Original reference only for unmodified accessory types and participants: '+anterior+'\n'+descripcion;
      const salida=[],vistos=new Set();
      function tipo(slot,original){
        const cambiadas=seleccionadas.filter(p=>p.detalles.some(d=>d.accessorySlot===slot));
        if(!cambiadas.length)return original;
        const partes=[],sinCambio=personas.filter(p=>!cambiadas.some(c=>c.nombre===p.nombre));
        if(sinCambio.length)partes.push('Original reference only for '+sinCambio.map(p=>p.nombre).join(' and ')+': '+original);
        for(const p of cambiadas)partes.push(p.nombre+': '+p.detalles.find(d=>d.accessorySlot===slot).prompt);
        return partes.join('\n');
      }
      filas.forEach((fila,i)=>{
        const slot=Object.keys(etiquetas).find(k=>etiquetas[k].toLowerCase()===fila[2].toLowerCase());
        const contenido=anterior.slice(fila.index+fila[0].length,filas[i+1]?.index??anterior.length).trim();
        vistos.add(slot);salida.push(etiquetas[slot]+': '+tipo(slot,contenido));
      });
      for(const slot of new Set(seleccionadas.flatMap(p=>p.detalles.map(d=>d.accessorySlot))))if(!vistos.has(slot))salida.push(etiquetas[slot]+': '+tipo(slot,'No original accessory description for this type.'));
      return salida.join('\n');
    });
    const nota = 'Apply only the selected accessory types to the listed people; replace earlier descriptions of those types. Preserve other accessories, clothing construction, garment fastenings, pose, hand positions, expression, direct eye contact, setting and framing. Do not add a new hand gesture or change the crop to display an accessory.';
    return cambio.encontrados ? cambio.texto.trimEnd() + '\n\nAccessory styling: ' + nota : texto.trimEnd() + '\n\nAccessory styling: ' + descripcion + '\n' + nota;
  }
  function revisar(texto) {
    const partes = bloques(texto), hallazgos = [];
    const accesorio = /\b(?:sunglasses|glasses|eyewear|earrings?|necklaces?|pendants?|bracelets?|bangles?|rings?|chokers?|headbands?|barrettes?|hair clips?|hats?|sombreros?|lentes|gafas|aretes|pendientes|collares?|pulseras?|anillos?)\b/i;
    for (const b of partes) {
      const contenido = texto.slice(b.contenido,b.fin);
      if (accesorio.test(contenido) && !/^(Accessories|Accesorios)$/i.test(b.tipo)) hallazgos.push({tipo:b.tipo,requiereRevision:true});
    }
    const dedicados=partes.filter(b=>/^(Accessories|Accesorios)$/i.test(b.tipo));
    return {bloqueAccesorios:dedicados.length>0,tiposSeparados:dedicados.length>0&&dedicados.every(b=>/^\s*(?:Eyewear|Earrings|Necklace|Bracelet|Rings|Hair accessory|Headwear)\s*:/i.test(texto.slice(b.contenido,b.fin))), hallazgos};
  }
  globalThis.WpEstilismo = Object.freeze({bloques,colores,cambiarPeinados,cambiarAccesorios,resolverAccesorios,esAccesorio,revisar});
})();
