/**
 * Verifica que armarCuadernillo no repita enunciados ni plantillas.
 * Uso: node scripts/auditarSimulacroUnicos.mjs
 */
import { armarCuadernillo, PLAN_CUADERNO, areaDe } from '../src/services/cat/puntajeOficial.js';

function claveEnunciado(item) {
  return String((item && (item.enunciado || item.pregunta_texto || item.texto)) || '')
    .replace(/\s+/g, ' ').trim().toLowerCase();
}
function clavePlantilla(item) {
  return claveEnunciado(item).replace(/\d+([.,]\d+)?/g, '#').replace(/\s+/g, ' ').trim();
}

const totalEsperado = PLAN_CUADERNO.reduce((s, p) => s + p.n, 0);
let fallos = 0;
for (const semilla of [1, 42, 0xD4E705, Date.now() >>> 0, 987654321]) {
  const reactivos = armarCuadernillo(semilla);
  if (!reactivos || reactivos.length !== totalEsperado) {
    console.error('FAIL semilla', semilla, 'largo', reactivos && reactivos.length);
    fallos += 1;
    continue;
  }
  const ids = new Set();
  const enuns = new Set();
  const plants = new Set();
  let dupId = 0; let dupEn = 0; let dupPl = 0;
  const porArea = {};
  for (const item of reactivos) {
    const id = String(item.id);
    const en = claveEnunciado(item);
    const pl = clavePlantilla(item);
    if (ids.has(id)) dupId += 1; else ids.add(id);
    if (enuns.has(en)) dupEn += 1; else enuns.add(en);
    if (plants.has(pl)) dupPl += 1; else plants.add(pl);
    const a = areaDe(item);
    porArea[a] = (porArea[a] || 0) + 1;
  }
  const ok = dupId === 0 && dupEn === 0 && dupPl === 0;
  console.log(ok ? 'OK' : 'FAIL', 'semilla', semilla, { dupId, dupEn, dupPl, porArea });
  if (!ok) fallos += 1;
}
if (fallos) {
  console.error('Auditoría falló:', fallos);
  process.exit(1);
}
console.log('OK: sin repeticiones de id/enunciado/plantilla en', totalEsperado, 'preguntas.');
