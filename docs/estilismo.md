# Peinados, accesorios y fondos

La fuente pública `data/modificadores.js` ofrece 29 peinados, 20 accesorios y 22 fondos,
además de Original y cinco controles para retirar un tipo de accesorio.
Se conservan los identificadores y preferencias anteriores. Los accesorios
son detalles personales con `accessorySlot` y una exclusividad por tipo:
lentes, aretes, collares, pulseras/relojes o anillos. Los tipos se combinan y
se pueden elegir por separado en Solo, Dúo y Trío.

Las tarjetas muestran la referencia junto al nombre cuando `reference`
contiene una ruta revisada de `assets/peinados/<id>.webp` o
`assets/accesorios/<id>.webp` o `assets/fondos/<id>.webp`. Un valor `null` muestra el icono del tipo
(peine o destello), como una prenda sin foto: desde el 11/12/2026 no se escribe «Referencia pendiente».
Las nuevas rutas de peinados y accesorios están en `assets/estilismo.js`,
separadas de las instrucciones del catálogo. `aplicarReferencias()` asigna
sólo los tres campos de imagen a las listas públicas en memoria, incluidas
las listas de respaldo. El build ejecuta esa misma asignación para copiar
los archivos necesarios. No hace falta reescribir ni duplicar el catálogo.
La tanda actual tiene 27 referencias de peinados, lentes rectangulares y los 22 fondos generados en Gemini y aprobados tras revisión. Se apartaron dos semirrecogidos que no reproducían su flequillo o mechones: deben repetirse. Las otras 19 referencias de accesorios siguen pendientes por cuota.
El build copia únicamente referencias declaradas y falla ante rutas
inválidas o archivos ausentes. Las referencias se generan en Gemini y se
revisan antes de asignar la ruta. Sólo las referencias con origen Gemini,
revisión declarada y archivo disponible entran al build. Las demás siguen pendientes.

`assets/estilismo.js` es un motor puro que calcula el texto al copiar. No
consulta la red, guarda originales ni cambia los cuerpos de la base.
Original devuelve el texto exacto; elegir un peinado reemplaza Hair/Peinado
y conserva el color conocido, la identidad, la mirada, la pose y el encuadre.
Las personas de un grupo con Original conservan su referencia individual.
La copia de una ficha y la copia masiva siguen usando el mismo motor.

## Revisión privada de las fichas

Se completó una lectura del catálogo privado actual para localizar referencias
de peinado y accesorios. La normalización de los cuerpos detectados sigue
pendiente; esa lectura no certifica sustituciones ni correspondencia fotográfica.
No se debe usar un informe antiguo para sobrescribir textos actuales.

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

Cuando una referencia corresponde sólo a una persona, Hair o el tipo de
accesorio puede contener filas `Person 1:`, `Person 2:` y `Person 3:` según
el orden de los nombres de la escena. Deben estar todas las filas, también
con `None.` cuando corresponda. Al cambiar a una persona, el motor conserva
únicamente las filas originales de las demás: no vuelve a introducir el
peinado o accesorio retirado dentro de una referencia colectiva. Para listas
incompletas o repetidas mantiene la compatibilidad provisional; no interpreta
un dato ausente como una ausencia confirmada. Las descripciones compartidas
por todo el grupo conservan el formato anterior.

Los cuerpos privados y los respaldos no se incluyen en este repositorio.
No se modifican prendas, fotos anteriores, ilustraciones protegidas ni el
recorrido de copia como parte de esta ampliación.

## Fondos dentro del menú actual

Se conserva el grupo Fondo de Extras: no hay un panel ni almacenamiento nuevo.
Original elimina sólo la elección de fondo. Elegir un fondo aplica escenario,
luz recomendada y respuesta ambiental una sola vez para Solo, Dúo o Trío.
Una luz elegida explícitamente tiene prioridad sobre la recomendada.

El motor sustituye Background/Fondo, Lighting/Iluminación y Environment cuando
están separados. Mantiene ropa, pose, mirada, guiños, encuadre y las referencias
de apoyos o espejos presentes en la acción y la captura. Los poros se conservan
a la escala del encuadre; el calor, frío, brisa o humedad pertenecen al ambiente
elegido y no cambian el vestuario. La lluvia del ventanal queda en el cristal.

En párrafos antiguos donde el escenario comparte frase con la pose, el texto
se conserva y se añade la selección explícita. Es una compatibilidad provisional:
la sustitución completa de referencias ambientales mezcladas requiere revisar
esa estructura. Los cuerpos canónicos de la base no se reescriben en lote.

Las fotos de fondo representan sólo el entorno, sin modelos. Sólo se publican
como referencias del selector; no se sustituyen las fotos de ninguna escena.

## Validación

`verify-estilismo.mjs` comprueba sustitución por bloques, color, Original
exacto, tipos independientes, alcance por persona y acciones mixtas que
requieren revisión. `verify-rendimiento-ui.mjs` ejecuta los controles reales
de las tarjetas; `verify-texto-escena.mjs` compara ficha y copia masiva.
`sync-modificadores.mjs` actualiza también Hair/Details en el respaldo
público sin leer cuerpos ni cambiar escenas o el sello del catálogo.
