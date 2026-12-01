# Peinados y accesorios

La fuente pública `data/modificadores.js` ofrece 29 peinados y 20 accesorios,
además de Original y cinco controles para retirar un tipo de accesorio.
Se conservan los identificadores y preferencias anteriores. Los accesorios
son detalles personales con `accessorySlot` y una exclusividad por tipo:
lentes, aretes, collares, pulseras/relojes o anillos. Los tipos se combinan y
se pueden elegir por separado en Solo, Dúo y Trío.

Las tarjetas muestran la referencia junto al nombre cuando `reference`
contiene una ruta revisada de `assets/peinados/<id>.webp` o
`assets/accesorios/<id>.webp`. Un valor `null` muestra «Referencia pendiente».
El build copia únicamente referencias declaradas y falla ante rutas
inválidas o archivos ausentes. Las referencias se generan en Gemini y se
revisan antes de asignar la ruta. Esta preparación todavía no incluye fotos.

`assets/estilismo.js` es un motor puro que calcula el texto al copiar. No
consulta la red, guarda originales ni cambia los cuerpos de la base.
Original devuelve el texto exacto; elegir un peinado reemplaza Hair/Peinado
y conserva el color conocido, la identidad, la mirada, la pose y el encuadre.
Las personas de un grupo con Original conservan su referencia individual.
La copia de una ficha y la copia masiva siguen usando el mismo motor.

## Revisión privada de las fichas

La ampliación requiere revisar individualmente los cuerpos actuales desde
el panel. La revisión del catálogo real sigue pendiente. No se debe usar un
informe antiguo para sobrescribir textos actuales.

1. Guardar un respaldo privado de las tres variantes actuales de la ficha.
2. Identificar accesorios en apertura, Expression, Outfit, Hair, Framing y
   Micro-details, además de los que están implicados en Pose.
3. Separar los accesorios opcionales en un bloque `Accessories`, con líneas
   `Eyewear`, `Earrings`, `Necklace`, `Bracelet`, `Rings`, `Hair accessory` o
   `Headwear`. Conservar las descripciones de los tipos que existen.
4. Revisar las menciones repetidas de esos accesorios en los otros bloques.
   No confundir anillas, cadenas, broches o tirantes estructurales de la ropa
   con joyería independiente. Una mano que sujeta un accesorio necesita una
   adaptación explícita conservando su ubicación y postura; no se elimina
   toda la frase mediante una búsqueda de palabras.
5. Comparar cada variante con su respaldo. Revisar Original, retirada y
   sustitución de cada tipo, también por persona. Conservar guiños y mirada
   al lente o al lente reflejado. Guardar el resultado y verificarlo en la web.

El motor sustituye los tipos etiquetados y deja intactos los demás. En una
ficha antigua sin tipos separados conserva el texto y añade una instrucción
prioritaria: es una compatibilidad provisional, no una certificación de que
se retiraron todas las referencias antiguas. `WpEstilismo.revisar()` señala
bloques que requieren revisión y no modifica el texto.

Los cuerpos privados y los respaldos no se incluyen en este repositorio.
No se modifican prendas, fotos anteriores, ilustraciones protegidas ni el
recorrido de copia como parte de esta ampliación.

## Validación

`verify-estilismo.mjs` comprueba sustitución por bloques, color, Original
exacto, tipos independientes, alcance por persona y acciones mixtas que
requieren revisión. `verify-rendimiento-ui.mjs` ejecuta los controles reales
de las tarjetas; `verify-texto-escena.mjs` compara ficha y copia masiva.
`sync-modificadores.mjs` actualiza también Hair/Details en el respaldo
público sin leer cuerpos ni cambiar escenas o el sello del catálogo.
