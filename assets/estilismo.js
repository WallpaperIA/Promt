// Reglas públicas de peinado, accesorios y fondo. Los originales privados no se
// guardan ni se modifican aquí: el resultado se calcula al copiar.
(function () {
  'use strict';
  // Sólo metadatos de fotos aprobadas: se mantienen fuera del catálogo y
  // de las instrucciones. Los textos originales nunca se duplican aquí.
  const REFERENCIAS = Object.freeze({
    "coleta-alta": "assets/peinados/coleta-alta.webp",
    "mono-suelto": "assets/peinados/mono-suelto.webp",
    "trenza": "assets/peinados/trenza.webp",
    "mojado": "assets/peinados/mojado.webp",
    "ondas-playa": "assets/peinados/ondas-playa.webp",
    "liso-raya": "assets/peinados/liso-raya.webp",
    "dos-monos": "assets/peinados/dos-monos.webp",
    "bob": "assets/peinados/bob.webp",
    "pixie": "assets/peinados/pixie.webp",
    "coleta-baja": "assets/peinados/coleta-baja.webp",
    "trenzas-boxeador": "assets/peinados/trenzas-boxeador.webp",
    "trenza-corona": "assets/peinados/trenza-corona.webp",
    "ondas-retro": "assets/peinados/ondas-retro.webp",
    "rulos-naturales": "assets/peinados/rulos-naturales.webp",
    "mono-bajo": "assets/peinados/mono-bajo.webp",
    "flequillo-recto": "assets/peinados/flequillo-recto.webp",
    "shag": "assets/peinados/shag.webp",
    "coleta-burbuja": "assets/peinados/coleta-burbuja.webp",
    "coleta-trenzada": "assets/peinados/coleta-trenzada.webp",
    "dos-coletas-bajas": "assets/peinados/dos-coletas-bajas.webp",
    "trenza-espiga": "assets/peinados/trenza-espiga.webp",
    "trenza-francesa": "assets/peinados/trenza-francesa.webp",
    "mono-bailarina": "assets/peinados/mono-bailarina.webp",
    "recogido-frances": "assets/peinados/recogido-frances.webp",
    "bob-ondulado": "assets/peinados/bob-ondulado.webp",
    "lob-ondas": "assets/peinados/lob-ondas.webp",
    "afro-natural": "assets/peinados/afro-natural.webp",
    "acc-eyewear-rectangular": "assets/accesorios/acc-eyewear-rectangular.webp"
  });
  function aplicarReferencias(listas) {
    for (const opcion of [...(listas?.HAIRSTYLES || []), ...(listas?.DETAILS || [])]) {
      const referencia = REFERENCIAS[opcion.id];
      if (referencia) Object.assign(opcion, {reference:referencia, referenceSource:'Gemini', referenceReviewed:true});
    }
    return listas;
  }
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
      // Las fichas por persona empiezan en la línea siguiente al encabezado.
      const entrada = original.trim() ? original.match(/^\s*/)[0] : '';
      resultado = resultado.slice(0,b.contenido) + entrada + contenido(original.trim()) + cola + resultado.slice(b.fin);
      encontrados++;
    }
    return {texto: resultado, encontrados};
  }
  // Una ficha puede describir un accesorio sólo en una de las personas.
  // Exigir todas las filas evita atribuir esa descripción al resto del grupo.
  function referenciasPorPersona(texto, cantidad) {
    const marcas = [...texto.matchAll(/(^|\n)[ \t]*Person[ \t]+([0-9]+)[ \t]*:[ \t]*/gi)];
    if (!marcas.length || texto.slice(0,marcas[0].index).trim()) return null;
    const referencias = new Map();
    for (let i=0;i<marcas.length;i++) {
      const indice = Number(marcas[i][2])-1;
      const contenido = texto.slice(marcas[i].index+marcas[i][0].length,marcas[i+1]?.index??texto.length).trim();
      if (indice<0 || indice>=cantidad || referencias.has(indice) || !contenido) return null;
      referencias.set(indice,contenido);
    }
    return referencias.size===cantidad ? referencias : null;
  }
  function cambiarPeinados(texto, personas) {
    const seleccionadas = personas.filter(p => p.peinado?.instruction);
    if (!seleccionadas.length) return texto;
    const originales = personas.filter(p => !p.peinado?.instruction);
    const descripcion = anterior => {
      const partes = [];
      const individuales = referenciasPorPersona(anterior,personas.length);
      if (individuales) {
        for (let i=0;i<personas.length;i++) if (!personas[i].peinado?.instruction) partes.push(personas[i].nombre+': '+individuales.get(i));
      } else if (originales.length) partes.push('Original hairstyle reference, only for ' + originales.map(p => p.nombre).join(' and ') + ': ' + anterior);
      for (const p of seleccionadas) {
        const color = colores(p.color || individuales?.get(personas.indexOf(p)) || (personas.length === 1 ? anterior : ''));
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
  function esFondo(detalle) { return detalle?.group === 'Fondo' && typeof detalle.prompt === 'string'; }
  function cambiarFondo(texto, fondo, luz) {
    if (!esFondo(fondo)) return texto;
    const partes = bloques(texto);
    // Sólo se conservan apoyos nombrados en la acción o la captura, no todo
    // el mobiliario decorativo del fondo que se está sustituyendo.
    const accion = [texto.slice(0,partes[0]?.inicio ?? texto.length), ...partes.filter(b=>/^(Pose|Camera|Framing|C[aá]mara|Encuadre)$/i.test(b.tipo)).map(b=>texto.slice(b.contenido,b.fin))].join(' ');
    const apoyos = [...new Set((accion.match(/\b(?:chairs?|stools?|benches|bench|sofas?|couches|couch|beds?|mattresses|mattress|tables?|countertops?|counters?|desks?|railings?|mirrors?|walls?|floors?|ground|sillas?|taburetes?|bancos?|sof[aá]s?|camas?|colchones|colch[oó]n|mesas?|barandillas?|espejos?|paredes|pared|suelo)\b/gi)||[]).map(s=>s.toLowerCase()))];
    const entorno = fondo.environment || 'Preserve natural skin texture at the existing framing scale.';
    let cambio = reemplazarBloque(texto,/^(Background|Fondo)$/i,()=>fondo.background || fondo.prompt);
    let resultado = cambio.texto;
    const luzElegida = luz?.group==='Luz' && luz.prompt ? luz.prompt : fondo.lighting;
    const luzCambiada = luzElegida ? reemplazarBloque(resultado,/^(Lighting|Iluminaci[oó]n)$/i,()=>luzElegida) : {texto:resultado,encontrados:0};
    resultado = luzCambiada.texto;
    const ambiente = reemplazarBloque(resultado,/^(Environment|Ambiente)$/i,()=>entorno);
    resultado = ambiente.texto;
    const nuevas=[];
    if(!cambio.encontrados)nuevas.push('Background: '+(fondo.background || fondo.prompt));
    if(luzElegida&&!luzCambiada.encontrados)nuevas.push('Lighting: '+luzElegida);
    if(!ambiente.encontrados)nuevas.push('Environment: '+entorno);
    const conservar='Use this background, lighting and environmental response in place of earlier location and weather descriptions. Preserve identities, expressions, gaze, winks, clothing, body pose, hand positions, camera, framing and the positions and contact points of supports required by the pose. Keep any mirror or selfie device required by the capture. Apply environmental skin and hair details only where already visible at the existing image scale.';
    nuevas.push('Scene continuity: '+conservar+(apoyos.length?' Required original supports or capture elements: '+apoyos.join(', ')+'.':''));
    // Los párrafos antiguos mezclan lugar y pose. Se conservan íntegros y
    // se añade la selección explícita; no se recortan acciones por palabras.
    const insertar=bloques(resultado).find(b=>/^(Camera|Framing|C[aá]mara|Encuadre|Resolution|Format|Resoluci[oó]n|Formato)$/i.test(b.tipo))?.inicio
      ?? resultado.search(/^\d{1,2}:\d{1,2}[^\r\n]*(?:resolution|resoluci[oó]n)/mi);
    const nota=nuevas.join('\n')+'\n';
    return insertar>=0 ? resultado.slice(0,insertar)+nota+resultado.slice(insertar) : resultado.trimEnd()+'\n\n'+nota.trimEnd();
  }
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
        const individuales=referenciasPorPersona(original,personas.length);
        if(individuales)return personas.map((p,i)=>{
          const elegida=cambiadas.find(c=>c.nombre===p.nombre)?.detalles.find(d=>d.accessorySlot===slot);
          return p.nombre+': '+(elegida?elegida.prompt:individuales.get(i));
        }).join('\n');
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
  // Las dos fuentes públicas pueden estar en memoria: la actual y su respaldo.
  // Se asignan sólo rutas de imagen; no se cambian instrucciones ni preferencias.
  aplicarReferencias(globalThis.WP_MODIFICADORES);
  aplicarReferencias({HAIRSTYLES:typeof HAIRSTYLES==='undefined'?[]:HAIRSTYLES,DETAILS:typeof DETAILS==='undefined'?[]:DETAILS});
  globalThis.WpEstilismo = Object.freeze({bloques,colores,cambiarPeinados,cambiarAccesorios,cambiarFondo,resolverAccesorios,esAccesorio,esFondo,revisar,aplicarReferencias});
})();
