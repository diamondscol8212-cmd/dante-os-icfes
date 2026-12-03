/**
 * Auditoría de lenguaje de las cartillas de refuerzo.
 * Busca frases cortadas (“…”), plantillas repetidas y residuos de sistema.
 *
 * Uso: node scripts/auditarLenguajeCartillas.mjs [ruta/temasRefuerzo.json]
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const file = process.argv[2] || path.join(__dirname, '..', 'public', 'temasRefuerzo.json');
const cat = JSON.parse(fs.readFileSync(file, 'utf8'));
const temas = cat.temas;

const SALTAR = new Set(['diagrama_svg', 'diagrama_opciones_svg']);
const MALAS = [
  [/Opción [A-D] \(/, 'plantilla “Opción X (…)”'],
  [/El hecho\/valor correcto es/, 'plantilla “hecho/valor correcto”'],
  [/suena…|parece del…/, 'frase cortada de plantilla'],
  [/Descarta causas absolutas o procesos que el caso no mide/, 'frase genérica ciencias'],
  [/Verifica que no mezclaste un tema vecino del mismo área/, 'frase genérica pasos'],
  [/Descarta opciones que responden otro caso o cambian la magnitud/, 'frase genérica pasos'],
  [/justifica cada descarte con el significado real/, 'frase genérica pasos'],
  [/Elegir una idea extrema, inventada o “al revés”/, 'frase genérica error'],
  [/idea\/valor/, 'lenguaje de sistema'],
  [/\bdistractor/i, 'jerga “distractor”'],
  [/hecho\/norma|proceso\/lugar|causa\/proceso|valor\/relación/, 'lenguaje de sistema'],
  [/\.\.(?!\.)/, 'doble punto'],
  [/: :/, 'doble dos puntos'],
  [/\bítem/i, 'jerga “ítem”'],
  [/«[^»]*»: «/, 'etiqueta duplicada'],
  [/ en: /, 'cola de enunciado (“en: …”)']
];

const hallazgos = new Map();
const ejemplos = new Map();
let cartillasConProblema = new Set();
function reg(tipo, id, ruta, txt) {
  hallazgos.set(tipo, (hallazgos.get(tipo) || 0) + 1);
  cartillasConProblema.add(id);
  if (!ejemplos.has(tipo)) ejemplos.set(tipo, []);
  const arr = ejemplos.get(tipo);
  if (arr.length < 4) arr.push(`${id} ${ruta}: ${String(txt).slice(0, 170)}`);
}

function recorrer(o, ruta, t, enun) {
  if (typeof o === 'string') {
    if (o === enun) return;
    if (/…/.test(o)) reg('contiene “…”', t.id, ruta, o);
    if (/\.\.\.$/.test(o)) reg('termina en “...”', t.id, ruta, o);
    for (const [re, nombre] of MALAS) if (re.test(o)) reg(nombre, t.id, ruta, o);
    return;
  }
  if (Array.isArray(o)) { o.forEach((x, i) => recorrer(x, ruta + '[' + i + ']', t, enun)); return; }
  if (o && typeof o === 'object') {
    for (const k of Object.keys(o)) {
      if (SALTAR.has(k)) continue;
      if (k === 'fuentes') continue;
      recorrer(o[k], ruta + '.' + k, t, enun);
    }
  }
}

for (const t of temas) {
  const enun = t.explicacion && t.explicacion.ejemplo_resuelto && t.explicacion.ejemplo_resuelto.enunciado;
  recorrer(t, '', t, enun);
}

// repeticiones: frases exactas largas que se repiten en muchas cartillas por pregunta
const cuenta = new Map();
for (const t of temas) {
  if (!/^q_/.test(t.id)) continue;
  const ex = t.explicacion || {};
  const lista = [ex.reglaRapida, ex.errorTipico, ex.porqueCorrecta, ...(ex.pasos || []), ...(ex.distractores || []).map((d) => d.falla)];
  for (const s of lista) {
    if (!s) continue;
    const k = String(s).replace(/«[^»]*»/g, '«X»').replace(/\d+(?:[.,]\d+)?/g, '#');
    cuenta.set(k, (cuenta.get(k) || 0) + 1);
  }
}
const repetidas = [...cuenta].filter(([, n]) => n >= 150).sort((a, b) => b[1] - a[1]).slice(0, 20);

console.log('Cartillas:', temas.length, '| con hallazgos:', cartillasConProblema.size);
for (const [k, n] of [...hallazgos].sort((a, b) => b[1] - a[1])) {
  console.log(String(n).padStart(6), k);
  (ejemplos.get(k) || []).forEach((e) => console.log('        ', e));
}
console.log('\nPlantillas (normalizadas) repetidas ≥150 veces en reglaRapida/error/porque/pasos/fallas:');
repetidas.forEach(([k, n]) => console.log(String(n).padStart(6), k.slice(0, 150)));
