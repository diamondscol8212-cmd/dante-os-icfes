/**
 * Pulido de lenguaje de las cartillas de "Temas de refuerzo".
 *
 * - No cambia estructura, orden de secciones, ids, opciones ni la lógica de la práctica.
 * - No inventa contenido: reescribe lo que ya existe con el texto completo de la pregunta
 *   (opciones y respuesta correcta del banco) y con frases más naturales.
 *
 * Uso:
 *   node scripts/pulirLenguajeCartillas.mjs            # escribe public/temasRefuerzo.json y el banco
 *   DRY=1 node scripts/pulirLenguajeCartillas.mjs      # solo reporta (no escribe)
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { razonamientoDeItem } from './razonamientoCartilla.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const CAT_PATH = process.env.CAT_PATH || path.join(ROOT, 'public', 'temasRefuerzo.json');
const BANK_PATH = process.env.BANK_PATH || path.join(ROOT, 'public', 'bancoPreguntas.json');
const OUT_CAT = process.env.OUT_CAT || CAT_PATH;
const OUT_BANK = process.env.OUT_BANK || BANK_PATH;
const DRY = process.env.DRY === '1';

/* ------------------------------------------------------------------ utilidades */

const limpio = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const sinPunto = (s) => limpio(s).replace(/[.\s]+$/, '');
const cita = (s) => '«' + sinPunto(s) + '»';
const hash = (s) => {
  let h = 0;
  for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
};
const pick = (seed, arr) => arr[hash(seed) % arr.length];
const mayus = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const finFrase = (s) => {
  const t = limpio(s);
  if (!t) return t;
  return /[.!?:)»”"]$/.test(t) ? t : t + '.';
};

/** Reemplaza versiones cortadas (prefijo + «…») de `orig` por `nuevo`. */
function reemplazarTruncado(s, orig, nuevo) {
  if (!s || s.indexOf('…') === -1 || orig.length < 24) return s;
  const key = orig.slice(0, 16);
  let from = 0;
  let out = '';
  let idx;
  while ((idx = s.indexOf(key, from)) !== -1) {
    let m = 16;
    while (m < orig.length && idx + m < s.length && s[idx + m] === orig[m]) m++;
    let end = idx + m;
    let ok = false;
    if (m < orig.length) {
      if (s[end] === '…') { end += 1; ok = true; }
      else if (s[end] === ' ' && s[end + 1] === '…') { end += 2; ok = true; }
    }
    if (ok) {
      out += s.slice(from, idx) + nuevo;
      from = end;
    } else {
      out += s.slice(from, idx + 16);
      from = idx + 16;
    }
  }
  return out + s.slice(from);
}

/**
 * El texto completo `s` es una copia cortada de `orig` (con o sin “A) ” delante):
 * se sustituye entero por `nuevo`.
 */
function reemplazarTruncadoTotal(s, orig, nuevo) {
  if (orig.length < 24) return s;
  const m = s.match(/^([A-D]\) )?(.*?)\s?…$/s);
  if (!m) return s;
  const cuerpo = m[2];
  if (cuerpo.length < 16 || cuerpo.length >= orig.length) return s;
  if (!orig.startsWith(cuerpo)) return s;
  return (m[1] || '') + nuevo;
}

function aplicarPares(s, pares) {
  if (typeof s !== 'string' || !s) return s;
  let r = s;
  for (const [o, n] of pares) {
    if (!o) continue;
    if (o === n) {
      if (o.length >= 24 && r.indexOf('…') !== -1) r = reemplazarTruncado(r, o, n);
      continue;
    }
    if (r.indexOf(o) !== -1) r = r.split(o).join(n);
    if (r.indexOf('…') !== -1) r = reemplazarTruncadoTotal(r, o, n);
  }
  return r;
}

/* ------------------------------------------------------------------ retoques generales de estilo */

const RETOQUES = [
  [/ se obtiene con la relación del enunciado a(?: partir de(?: los(?: datos(?: del)?)?)?)?…$/, ' se obtiene aplicando la relación del enunciado a los datos del problema.'],
  [/ que describe la oración: [^«»]*?…\.?/g, ' que describe la oración.'],
  [/Omite el verbo y deja solo by…/g, 'Omite el verbo y deja solo «by» y el agente'],
  [/([A-Za-zÁ-úÑñ0-9²³\)])…(?=\s*[\)\.;,]|$)(?<=,[^,]{1,40}…)/g, '$1, etc.'],
  [/\s+en: (?=[A-Z¿¡"'])[^«»]{20,}$/s, '.'],
  [/(«[^»]+») es la intención del mensaje en: .*$/s, '$1 es lo que el mensaje quiere comunicar.'],
  [/(«[^»]+») es el valor\/relación que resulta al aplicar el procedimiento completo a los datos del enunciado\./g, '$1 es el resultado de aplicar el procedimiento completo a los datos del enunciado.'],
  [/En esta pregunta debes reconocer este hecho\/norma: («[^»]+»)/g, 'La idea que debes reconocer aquí es $1'],
  [/(«[^»]+»): \1: /g, '$1: '],
  [/\.»/g, '»'],
  [/\.\.(?!\.)/g, '.'],
  [/: :/g, ':'],
  [/\bese ítem\b/g, 'esa pregunta'],
  [/\beste ítem\b/g, 'esta pregunta'],
  [/\bEste ítem\b/g, 'Esta pregunta'],
  [/\bdel ítem\b/g, 'de la pregunta'],
  [/\bal ítem\b/g, 'a la pregunta'],
  [/\bel ítem\b/g, 'la pregunta'],
  [/\bEl ítem\b/g, 'La pregunta'],
  [/\bun ítem\b/g, 'una pregunta'],
  [/\bUn ítem\b/g, 'Una pregunta'],
  [/\bítems\b/g, 'preguntas'],
  [/\bítem\b/g, 'pregunta'],
  [/\bEn la pregunta que fallaste, ¿cuál opción sí responde el enunciado\?/g, 'En la pregunta que fallaste, ¿cuál opción responde de verdad lo que pide el enunciado?'],
  [/Según el concepto del caso, ¿cuál es la idea\/valor correcto\?/g, 'Repaso rápido: ¿cuál es la respuesta correcta de este caso?'],
  [/Según el concepto del caso, ¿qué idea debes conservar\?/g, 'Repaso rápido: ¿qué idea debes conservar de este caso?'],
  [/Ese es el error típico de otro distractor\./g, 'Ese es el error de otra opción, no el que explica esta.'],
  [/Eso es el método válido\./g, 'Eso es un paso correcto del método, no el error.'],
  [/Eso también es correcto\./g, 'Eso también es un paso correcto, no el error.'],
  [/Eso es el método correcto, no el error\./g, 'Eso es un paso correcto del método, no el error.'],
  [/Ese valor es distractor; no cierra el procedimiento\./g, 'Ese valor es una opción incorrecta: no cierra el procedimiento.'],
  [/Esa relación lleva a la correcta, no al distractor\./g, 'Esa relación lleva a la respuesta correcta, no a la opción incorrecta.'],
  [/Una conversión sola no explica ese distractor\./g, 'Una conversión sola no explica esa opción incorrecta.'],
  [/Eso no explica cómo se fabricó específicamente («[^»]+»)\./g, 'Eso no explica cómo se llegó a $1.'],
  [/Esa relación da la correcta\./g, 'Esa relación da la respuesta correcta.'],
  [/Esa opción ya falló en la pregunta original\./g, 'Esa opción ya era incorrecta en la pregunta original.'],
  [/\bdistractores\b/g, 'opciones incorrectas'],
  [/\bDistractores\b/g, 'Opciones incorrectas'],
  [/\bdistractor\b/g, 'opción incorrecta'],
  [/\bDistractor\b/g, 'Opción incorrecta'],
  [/\s+([,;])/g, '$1']
];

function retocar(s) {
  if (typeof s !== 'string' || !s) return s;
  let r = s;
  for (const [re, rep] of RETOQUES) r = r.replace(re, rep);
  return r;
}

/* ------------------------------------------------------------------ reglas de redacción */

const Q = '«([^»]+)»';

/** Frases de “por qué falla esta opción”: de plantilla a lenguaje directo. */
const REGLAS_FALLA = [
  // sociales
  [new RegExp(`^${Q} no es el hecho del enunciado\\. Lo que sí responde el caso es ${Q}\\.?$`),
    (m, s) => pick(s, [
      `${cita(m[1])} no es lo que plantea el caso. Lo que sí responde la pregunta es ${cita(m[2])}.`,
      `${cita(m[1])} habla de otra cosa distinta de la que pide el enunciado; la respuesta es ${cita(m[2])}.`,
      `El caso no apunta a ${cita(m[1])}, sino a ${cita(m[2])}.`
    ])],
  [new RegExp(`^${Q} no es el mecanismo del enunciado\\. El correcto es ${Q}:?\\s*(.*)$`),
    (m, s) => `${cita(m[1])} corresponde a otro mecanismo de participación, no al que describe el caso. El que sí encaja es ${cita(m[2])}${m[3] ? ': ' + sinPunto(m[3]) : ''}.`],
  [new RegExp(`^${Q} atribuye mal la función\\. En este caso la función correcta es la de ${Q}\\.?$`),
    (m) => `${cita(m[1])} le atribuye una función que no le corresponde. En este caso la función correcta es la de ${cita(m[2])}.`],
  [new RegExp(`^${Q} restringe derechos o participación\\. El hecho que responde el caso es ${Q}\\.?$`),
    (m) => `${cita(m[1])} restringe derechos o participación, y el caso no lo plantea así. Lo que sí responde la pregunta es ${cita(m[2])}.`],
  // lectura crítica
  [new RegExp(`^${Q} no está dicha ni se sigue del texto; la idea pedida es ${Q}\\.?$`),
    (m, s) => pick(s, [
      `${cita(m[1])} no aparece en el texto ni se puede deducir de él. La idea que sí se sostiene es ${cita(m[2])}.`,
      `El texto no dice ${cita(m[1])} ni permite concluirlo; lo que sí plantea es ${cita(m[2])}.`,
      `${cita(m[1])} añade algo que el texto no respalda. La idea correcta es ${cita(m[2])}.`
    ])],
  [new RegExp(`^${Q} contradice la idea central; no responde lo que pide el enunciado\\.?$`),
    (m) => `${cita(m[1])} va en contra de la idea central del texto, así que no responde lo que pregunta el enunciado.`],
  [new RegExp(`^${Q} extremiza lo dicho; el texto sostiene ${Q}\\.?$`),
    (m) => `${cita(m[1])} exagera lo que dice el texto; lo que en realidad sostiene es ${cita(m[2])}.`],
  [new RegExp(`^No hay respaldo textual para ${Q}; ancla la respuesta en ${Q}\\.?$`),
    (m) => `El texto no respalda ${cita(m[1])}; la respuesta debe apoyarse en ${cita(m[2])}.`],
  // ciencias
  [new RegExp(`^${Q} describe otra causa/proceso\\. Lo que el caso sostiene es ${Q}\\.?$`),
    (m, s) => pick(s, [
      `${cita(m[1])} explica otro proceso, no el que muestra el caso. Lo que sí sostiene la evidencia es ${cita(m[2])}.`,
      `${cita(m[1])} no corresponde a lo que ocurre en el caso; la evidencia apunta a ${cita(m[2])}.`
    ])],
  [new RegExp(`^${Q} no es el resultado de la relación del enunciado; el valor del caso es (.+)$`),
    (m) => `${cita(m[1])} no sale de aplicar la relación del enunciado; el resultado correcto es ${sinPunto(m[2])}.`],
  [new RegExp(`^${Q} no es el resultado de (.+?); el valor del caso es (.+)$`),
    (m) => `${cita(m[1])} no es lo que resulta de ${m[2]}; el valor correcto es ${sinPunto(m[3])}.`],
  [new RegExp(`^${Q} es un dato de partida; el resultado con (.+?) es (.+)$`),
    (m) => `${cita(m[1])} es un dato de partida, no el resultado; al aplicar ${m[2]} se obtiene ${sinPunto(m[3])}.`],
  [new RegExp(`^Ese proceso no es el que el experimento mide\\. Aquí el resultado se explica por ${Q}\\.?$`),
    (m) => `Ese proceso no es el que mide el experimento. Aquí el resultado se explica por ${cita(m[1])}.`],
  [new RegExp(`^Ese proceso energético no es el que el enunciado mide\\. Lo correcto es ${Q}\\.?$`),
    (m) => `Ese proceso energético no es el que mide el enunciado. Lo correcto es ${cita(m[1])}.`],
  // matemáticas
  [new RegExp(`^${Q} no cierra lo que pide el enunciado; el valor/relación correcta es ${Q}\\.?$`),
    (m, s) => pick(s, [
      `${cita(m[1])} no completa lo que pide el enunciado; el valor correcto es ${cita(m[2])}.`,
      `${cita(m[1])} se queda a medias: lo que pide el enunciado es ${cita(m[2])}.`
    ])],
  [new RegExp(`^${Q} no es el modelo/valor pedido; la relación correcta llega a ${Q}\\.?$`),
    (m) => `${cita(m[1])} no es el modelo ni el valor que se pide; la relación correcta llega a ${cita(m[2])}.`],
  [new RegExp(`^${Q} usa (.+?), que aparece en el enunciado, pero la respuesta completa es (.+)$`),
    (m) => `${cita(m[1])} toma ${m[2]}, un dato que ya aparece en el enunciado, pero la respuesta completa es ${sinPunto(m[3])}.`],
  // inglés
  [new RegExp(`^${Q} no forma la pasiva\\. La pasiva usa be \\+ past participle; aquí va ${Q}\\.?$`),
    (m, s) => pick(s, [
      `${cita(m[1])} no forma una oración pasiva, que necesita be + past participle. Aquí corresponde ${cita(m[2])}.`,
      `${cita(m[1])} no combina be + past participle, así que no es pasiva. La forma correcta es ${cita(m[2])}.`
    ])],
  [new RegExp(`^${Q} no expresa el sentido pedido; la oración usa ${Q}\\.?$`),
    (m, s) => pick(s, [
      `${cita(m[1])} no tiene el sentido que pide la oración; aquí encaja ${cita(m[2])}.`,
      `El sentido de ${cita(m[1])} no encaja en la oración; la que sí encaja es ${cita(m[2])}.`
    ])],
  [new RegExp(`^${Q} no es el propósito; el aviso apunta a ${Q}\\.?$`),
    (m) => `${cita(m[1])} no es el propósito del mensaje; el aviso busca ${cita(m[2])}.`],
  [new RegExp(`^${Q} no traduce la ventana del mensaje\\.\\s*${Q} significa ${Q} es el significado de esa ventana horaria\\.?$`),
    (m) => `${cita(m[1])} no traduce la franja horaria del mensaje; esa franja significa ${cita(m[3])}.`],
  [new RegExp(`^${Q} = que/cual \\(cosas\\); el sentido de la oración pide ${Q}\\.?$`),
    (m) => `${cita(m[1])} se usa para cosas; el sentido de la oración pide ${cita(m[2])}.`],
  [/^Ese phrasal no expresa el cambio de la oración: (.+)$/,
    (m) => `Ese phrasal verb no expresa el cambio que describe la oración: ${sinPunto(m[1])}.`]
];

const REGLAS_ATRAE = [
  [new RegExp(`^${Q} menciona otro hecho o institución cercana\\.?$`),
    (m) => `${cita(m[1])} nombra un hecho o una institución parecida, pero distinta de la que pide el caso.`],
  [new RegExp(`^${Q} parece del tema porque usa palabras del fragmento\\.?$`),
    (m) => `${cita(m[1])} reutiliza palabras del fragmento y por eso parece correcta, pero el texto no la sostiene.`],
  [new RegExp(`^${Q} parece un resultado intermedio o una fórmula vecina\\.?$`),
    (m) => `${cita(m[1])} parece un resultado intermedio o sale de una fórmula parecida.`],
  [new RegExp(`^${Q} parece una forma cercana a la pasiva\\.?$`),
    (m) => `${cita(m[1])} se parece a una forma pasiva, pero no combina be + past participle.`],
  [new RegExp(`^${Q} parece del mismo tema, pero mezcla otro mecanismo\\.?$`),
    (m) => `${cita(m[1])} es del mismo tema, pero explica otro mecanismo.`],
  [new RegExp(`^${Q} parece un significado cercano en la oración\\.?$`),
    (m) => `${cita(m[1])} tiene un significado cercano, pero no encaja en esta oración.`],
  [new RegExp(`^${Q} sale de otra operación con los mismos datos\\.?$`),
    (m) => `${cita(m[1])} sale de otra operación hecha con los mismos datos del enunciado.`],
  [new RegExp(`^${Q} invierte la tesis y suena como “lectura crítica”\\.?$`),
    (m) => `${cita(m[1])} invierte la tesis del texto, aunque suena a una conclusión razonada.`],
  [new RegExp(`^${Q} suena fuerte porque habla de destrucción/agotamiento total\\.?$`),
    (m) => `${cita(m[1])} suena convincente porque habla de destrucción o agotamiento total, algo que el caso no muestra.`],
  [new RegExp(`^${Q} señala un organelo/lugar celular conocido\\.?$`),
    (m) => `${cita(m[1])} nombra un organelo o lugar celular conocido, pero no es el que pide el caso.`],
  [new RegExp(`^${Q} nombra otra intención frecuente \\(saludo/venta…\\)\\.?$`),
    (m) => `${cita(m[1])} nombra otra intención común (saludar, vender), pero no la del mensaje.`],
  [new RegExp(`^${Q} es otro mecanismo de participación\\.?$`),
    (m) => `${cita(m[1])} corresponde a otro mecanismo de participación.`],
  [new RegExp(`^${Q} mezcla instituciones del Estado\\.?$`),
    (m) => `${cita(m[1])} confunde instituciones del Estado que tienen funciones distintas.`],
  [new RegExp(`^${Q} usa un término del tema \\(p\\. ej\\. simbiosis/clorofila\\) y parece plausible\\.?$`),
    (m) => `${cita(m[1])} usa un término del tema (por ejemplo, simbiosis o clorofila) y por eso parece plausible.`],
  [new RegExp(`^${Q} combina varios números del enunciado \\((.+?)\\) en otra estructura\\.?$`),
    (m) => `${cita(m[1])} combina varios números del enunciado (${m[2]}) en otra estructura.`]
];

function aplicarReglas(txt, reglas, seed) {
  const t = limpio(txt);
  for (const [re, fn] of reglas) {
    const m = t.match(re);
    if (m) return fn(m, seed);
  }
  return t;
}

/* ------------------------------------------------------------------ carga */

const bankRaw = JSON.parse(fs.readFileSync(BANK_PATH, 'utf8'));
const banco = Array.isArray(bankRaw) ? bankRaw : (bankRaw.preguntas || []);
const catRaw = JSON.parse(fs.readFileSync(CAT_PATH, 'utf8'));
const temas = catRaw.temas;
const porId = new Map(temas.map((t) => [t.id, t]));
const bancoPorCartilla = new Map();
banco.forEach((p) => { if (p && p.tema_refuerzo_id) bancoPorCartilla.set(String(p.tema_refuerzo_id), p); });

const MICRO_A_TEMA = {
  dialog_response: 'dialogo',
  vocab_context: 'vocabulario',
  grammar_form: 'grammar',
  infer_purpose: 'aviso',
  evaluacion: 'evaluacion_critica',
  literal: 'comprension_literal'
};
const TERMINOS_GENERICOS = new Set(['enunciado', 'distractor', 'distractores', 'justificación', 'justificacion']);
const DEF_GENERICA = /^(Opción correcta de este ítem\.|Distractor de este ítem|Aparece en el enunciado de tu pregunta; úsalo como ancla del concepto\.)$/;

/* ------------------------------------------------------------------ topics (cartillas por tema) */

const LISTA_ETC = [
  [/([A-Za-zÁ-úÑñ0-9²³])…(?=\s*[\)\.;,]|$)(?<=,[^,]{1,40}…)/g, '$1, etc.'],
  [/\(x, y…\)/g, '(x, y, z, etc.)'],
  [/\(0\/0, ∞\/∞…\)/g, '(0/0, ∞/∞, etc.)'],
  [/n×\(n−1\)×…×1/g, 'n×(n−1)×(n−2)×…×1']
];

/* ------------------------------------------------------------------ pulido de una cartilla por pregunta */

const estadisticas = { items: 0, topics: 0, fallaRehecha: 0, fallaNatural: 0, porqueNatural: 0, terminosLimpios: 0, sinBanco: 0 };

function opcionesDe(p) {
  return (p.opciones_respuesta || []).map((raw, i) => {
    const txt = limpio(raw);
    const m = txt.match(/^([A-Da-d])[\)\.\-:]\s*(.*)$/);
    return m ? { letra: m[1].toUpperCase(), texto: limpio(m[2]) } : { letra: 'ABCD'[i], texto: txt };
  });
}

function ultimaPregunta(enun) {
  const m = enun.match(/¿[^?]{6,200}\?/g);
  return m ? m[m.length - 1] : '';
}

function primeraOracion(enun) {
  const m = enun.match(/^.{20,140}?[.?!](\s|$)/);
  return m ? limpio(m[0]) : '';
}

function pulirItem(t, p) {
  const ex = t.explicacion;
  const ops = opcionesDe(p);
  const correcta = String(p.correcta || '').toUpperCase();
  const ok = ops.find((o) => o.letra === correcta) || { letra: correcta, texto: '' };
  const enun = limpio(p.pregunta_texto);
  const area = t.area;
  const seedBase = String(t.id);
  const fulls = [ok.texto, ...ops.map((o) => o.texto), enun].filter((s) => s && s.length >= 24);
  const pares = [];
  fulls.forEach((f) => pares.push([f, f]));
  const addPar = (o, n) => { const lo = limpio(o); if (o && n && lo && o !== n && n.split(lo).join('').replace(/[\s.]+/g, '') !== '') pares.push([lo, n]); };

  // ---------- distractores
  const concepto = t.conceptoPrincipal || ex.concepto || {};
  const nuevos = [];
  (ex.distractores || []).forEach((d) => {
    const mala = (ops.find((o) => o.letra === d.letra) || {}).texto || d.texto || '';
    const seed = seedBase + d.letra;
    const viejaFalla = limpio(d.falla);
    const viejaAtrae = limpio(d.atrae);
    const viejoSi = limpio(d.siElegiste);
    const viejaExp = limpio(d.explicacion);
    let falla = viejaFalla;
    const basura = /^Opción [A-D] \(|El hecho\/valor correcto es|suena…|parece del…/.test(falla);
    let rz = null;
    if (basura || /…/.test(falla)) {
      rz = razonamientoDeItem({
        enunciado: enun, okTexto: ok.texto, malaTexto: mala, area, microClave: t.microClave, concepto
      });
    }
    if (basura && rz && rz.falla) { falla = limpio(rz.falla); estadisticas.fallaRehecha++; }
    falla = aplicarPares(falla, pares);
    falla = falla.replace(/^«[^»]+»:\s+(?=«)/, '');
    const nat = aplicarReglas(falla, REGLAS_FALLA, seed);
    if (nat !== falla) estadisticas.fallaNatural++;
    falla = nat;

    let atrae = viejaAtrae;
    if (rz && rz.atrae && (/…/.test(atrae) || basura)) atrae = limpio(rz.atrae);
    atrae = aplicarPares(atrae, pares);
    // etiqueta «claim»: delante de una frase que ya empieza por «…»: se quita
    atrae = atrae.replace(/^«[^»]+»:\s+(?=«)/, '');
    atrae = aplicarReglas(atrae, REGLAS_ATRAE, seed);

    // ¿la frase ya nombra la opción?
    const etiqueta = falla.match(/^«([^»]+)»:\s+(.*)$/);
    let corpo = falla;
    let incluyeClaim = false;
    if (etiqueta) { corpo = etiqueta[2]; incluyeClaim = false; }
    else if (/^«/.test(falla)) { incluyeClaim = true; }
    const claim = cita(mala);
    const fallaFinal = incluyeClaim ? falla : `${claim}: ${corpo}`;
    const siElegiste = incluyeClaim
      ? `Si marcaste la opción ${d.letra}: ${corpo}`
      : `Si marcaste ${claim}: ${corpo}`;
    const atraeFinal = /^«/.test(atrae) ? atrae : `${claim}: ${atrae}`;
    const nd = {
      ...d,
      atrae: finFrase(atraeFinal),
      falla: finFrase(fallaFinal),
      explicacion: finFrase(fallaFinal),
      siElegiste: finFrase(siElegiste),
      _corpo: corpo,
      _incluyeClaim: incluyeClaim,
      _claim: claim
    };
    addPar(viejaFalla, nd.falla);
    addPar(viejaExp, nd.falla);
    addPar(viejoSi, nd.siElegiste);
    addPar(viejaAtrae, nd.atrae);
    nuevos.push(nd);
  });
  // etiquetas viejas con «claim»: delante (formas con prefijo)
  nuevos.forEach((nd) => {
    const d0 = (ex.distractores || []).find((x) => x.letra === nd.letra) || {};
    const viejaFalla = limpio(d0.falla);
    // “«X»: «X»: …” y variantes → forma final
    addPar(`«${sinPunto(nd.texto)}»: ${viejaFalla}`, nd.falla);
    addPar(`${nd._claim}: ${viejaFalla}`, nd.falla);
  });

  // ---------- ejemplo malo para frases concretas
  const malaCorta = (nuevos.map((d) => limpio(d.texto)).filter((x) => x.length <= 90)[0]) || '';
  const ej = malaCorta ? sinPunto(malaCorta) : '';

  // ---------- porqueCorrecta (y su regla rápida asociada)
  const viejoPorque = limpio(ex.porqueCorrecta || t.porqueCorrecta);
  let porque = aplicarPares(viejoPorque, pares);
  const preguntaOk = ultimaPregunta(enun);
  const okC = cita(ok.texto);
  const pp = preguntaOk && preguntaOk.length <= 150 ? `Para la pregunta ${cita(preguntaOk)}, ` : '';
  const trasPP = (txt) => (pp ? pp + txt : mayus(txt));
  let reglaDePorque = null;
  const reP = [
    [/^El enunciado pregunta por un hecho, norma o consecuencia concreta\. Lo que enseña la respuesta es: (.+)$/s,
      () => `${trasPP(`la respuesta correcta es ${okC}: es el hecho que plantea el caso.`)}`,
      () => `Idea para recordar: ${okC}.`],
    [/^«[^»]+» es el valor\/relación que resulta al aplicar el procedimiento completo a los datos del enunciado\.?$/,
      () => trasPP(`${okC} es la respuesta porque resulta de aplicar el procedimiento completo con todos los datos del enunciado.`),
      () => `Usa todos los datos del enunciado hasta llegar a ${okC}.`],
    [/^«[^»]+» es la relación que organiza correctamente todos los datos del enunciado\.?$/,
      () => trasPP(`${okC} es la relación que organiza correctamente todos los datos del enunciado.`),
      () => `Usa todos los datos del enunciado hasta llegar a ${okC}.`],
    [/^La respuesta correcta es «[^»]+» porque es la opción que cumple el concepto pedido en este enunciado\.?$/,
      () => trasPP(`${okC} es la respuesta porque es la opción que cumple lo que pide el caso.`),
      () => `La evidencia del caso apunta a ${okC}; descarta lo que el caso no mide.`],
    [/^La respuesta correcta es «[^»]+» porque ese es el proceso\/lugar que el caso de (.+?) realmente describe\.?$/s,
      (m) => `${okC} es la respuesta porque es lo que realmente describe el caso de ${m[1]}.`,
      () => `La evidencia del caso apunta a ${okC}; descarta lo que el caso no mide.`],
    [/^La respuesta correcta es «[^»]+» porque ubica correctamente el río\/región según la geografía de Colombia\.?$/,
      () => `${okC} es la respuesta porque ubica correctamente el río o la región según la geografía de Colombia.`,
      () => `Idea para recordar: ${okC}.`],
    [/^La respuesta correcta es «[^»]+» porque En este caso usa (.+?) hasta obtener (.+)$/s,
      (m) => `${okC} es la respuesta porque en este caso se usa ${m[1]} hasta obtener ${sinPunto(m[2])}.`,
      (m) => `El resultado es ${sinPunto(m[2])}.`],
    [/^«[^»]+» responde a lo que el enunciado pide porque es lo que el texto afirma o permite inferir en:.*$/s,
      () => trasPP(`${okC} es la respuesta porque es lo que el texto afirma o permite inferir.`),
      () => `Elige lo que el texto afirma o permite inferir: ${okC}.`],
    [/^«[^»]+» = be \+ past participle en:.*$/s,
      () => `${okC} es la forma correcta porque combina be + past participle, que es lo que pide la oración.`,
      () => `Pasiva = be + past participle. Aquí: ${okC}.`],
    [/^«[^»]+» es la intención del mensaje en:.*$/s,
      () => `${okC} es la opción que se deduce del mensaje.`,
      () => `Busca la intención del mensaje: ${okC}.`],
    [/^«[^»]+» es el significado\/forma que completa:.*$/s,
      () => `${okC} es la opción cuyo significado y forma completan correctamente la oración.`,
      () => `Elige la opción cuyo significado y forma completan la oración: ${okC}.`],
    [/^«([^»]+)» = (.+?); encaja en:.*$/s,
      (m) => `${cita(m[1])} significa ${sinPunto(m[2])}, y es la palabra que encaja en la oración.`,
      () => `Elige la palabra que encaja por sentido y forma en la oración: ${okC}.`],
    [/^«([^»]+)» significa (.+?)\.\s*En la oración \(.*$/s,
      (m) => `${cita(m[1])} significa ${m[2]}; es el cambio que describe la oración.`,
      (m) => `${mayus(sinPunto(m[1]))} significa ${m[2]}.`],
    [/^«([^»]+)» es el mecanismo que corresponde al caso porque:.*$/s,
      (m) => `${cita(m[1])} es el mecanismo que corresponde al caso: tiene una función propia dentro de la participación ciudadana.`,
      () => `Idea para recordar: ${okC}.`],
    [/^El enunciado pide ubicar el rasgo\/ciudad\/río en su región\.\s*(.+)$/s,
      (m) => `El enunciado pide ubicar el rasgo, la ciudad o el río en su región. ${m[1]}`,
      () => `Idea para recordar: ${okC}.`],
    [/^«([^»]+)»: (.+)$/s,
      (m) => `La respuesta es ${cita(m[1])}. ${mayus(finFrase(m[2]))}`,
      null]
  ];
  for (const [re, fn, fr] of reP) {
    const m = porque.match(re);
    if (m) { porque = fn(m); reglaDePorque = fr ? fr(m) : null; estadisticas.porqueNatural++; break; }
  }
  porque = finFrase(porque);
  addPar(viejoPorque, porque);
  addPar(limpio(t.porqueCorrecta), porque);

  // ---------- concepto
  const viejaDef = limpio(concepto.definicion);
  let def = aplicarPares(viejaDef, pares);
  const reD = [
    [/^Idea científica del caso: «(.+)»\.?$/s, (m) => `Lo que debes recordar de este caso: ${cita(m[1])}.`],
    [/^En este ítem debes reconocer este hecho\/norma: «(.+)»\.?$/s, (m) => `Lo que debes reconocer en este caso: ${cita(m[1])}.`],
    [/^En este ítem debes elegir lo que el texto afirma o permite inferir: «(.+)»\.?$/s, (m) => `Debes elegir lo que el texto afirma o permite inferir: ${cita(m[1])}.`],
    [/^En este caso usa (.+?) hasta obtener (.+)$/s, (m) => `En este caso se usa ${m[1]} hasta obtener ${sinPunto(m[2])}.`]
  ];
  for (const [re, fn] of reD) { const m = def.match(re); if (m) { def = fn(m); break; } }
  def = finFrase(def);
  addPar(viejaDef, def);
  const viejoEjemploC = limpio(concepto.ejemplo);
  let ejemploC = aplicarPares(viejoEjemploC, pares).replace(/^Respuesta ancla: /, 'Respuesta del caso: ');
  addPar(viejoEjemploC, ejemploC);

  // ---------- error típico
  const viejoError = limpio(ex.errorTipico || t.errorTipico);
  let error = aplicarPares(viejoError, pares);
  const conEj = (a, b) => (ej ? a : b);
  const reE = [
    [/^Elegir una idea extrema, inventada o “al revés” que el texto no afirma\.?$/,
      () => conEj(`Elegir una idea extrema o inventada, como ${cita(ej)}, que el texto no afirma.`, 'Elegir una idea extrema, inventada o contraria a lo que el texto afirma.')],
    [/^Quedarte con un dato intermedio, mezclar coeficientes o invertir la estructura de la relación\.?$/,
      () => conEj(`Quedarte con un dato intermedio (como ${cita(ej)}), mezclar coeficientes o invertir la estructura de la relación.`, 'Quedarte con un dato intermedio, mezclar coeficientes o invertir la estructura de la relación.')],
    [/^Elegir otro hecho “del mismo tema” aunque no sea el que el enunciado pregunta\.?$/,
      () => conEj(`Elegir un hecho del mismo tema, como ${cita(ej)}, que no es el que pregunta el enunciado.`, 'Elegir un hecho del mismo tema que no es el que pregunta el enunciado.')],
    [/^Inventar una causa absoluta o pegar un término “científico” que el caso no controla\.?$/,
      () => conEj(`Aceptar una explicación absoluta o un término científico, como ${cita(ej)}, que el caso no controla.`, 'Aceptar una explicación absoluta o un término científico que el caso no controla.')],
    [/^Usar un dato visible como respuesta, duplicar\/partir el resultado o invertir la operación\.?$/,
      () => conEj(`Dar como respuesta un dato visible o un resultado a medias (como ${cita(ej)}), duplicar o partir el resultado, o invertir la operación.`, 'Dar como respuesta un dato visible o un resultado a medias, duplicar o partir el resultado, o invertir la operación.')],
    [/^Usar activa o un “be” mal formado que solo parece pasiva\.?$/,
      () => conEj(`Elegir una forma como ${cita(ej)}, que parece pasiva pero no combina be + past participle.`, 'Elegir una forma que parece pasiva pero no combina be + past participle.')],
    [/^Elegir una palabra familiar sin traducir el sentido completo del mensaje\.?$/,
      () => conEj(`Elegir una palabra conocida, como ${cita(ej)}, sin traducir el sentido completo del mensaje.`, 'Elegir una palabra conocida sin traducir el sentido completo del mensaje.')],
    [/^Confundir avisar\/pedir con saludo, venta u otra función\.?$/,
      () => 'Confundir avisar o pedir con saludar, vender u otra función del mensaje.'],
    [/^Confundir participación democrática con sanción arbitraria, censura o decisión externa\.?$/,
      () => 'Confundir la participación democrática con una sanción arbitraria, la censura o una decisión impuesta desde afuera.']
  ];
  for (const [re, fn] of reE) { if (re.test(error)) { error = fn(); break; } }
  error = finFrase(error);
  addPar(viejoError, error);
  const viejaTrampa = limpio(ex.trampaClave || t.trampaClave);
  const trampa = viejaTrampa === viejoError || !viejaTrampa ? error : finFrase(aplicarPares(viejaTrampa, pares));
  addPar(viejaTrampa, trampa);

  // ---------- regla rápida
  const viejaRegla = limpio(ex.reglaRapida || t.reglaRapida);
  const numerico = (v) => /^[\d\s.,/%$()+\-−×÷=²³a-zA-Z]{1,18}$/.test(sinPunto(v)) && /\d/.test(v);
  const malasCitas = (n) => nuevos.map((d) => d.texto).filter((x) => x && x.replace(/[.\s]+$/, '').length <= 70).slice(0, n).map((x) => cita(x.replace(/[.\s]+$/, '')));
  const reR = [
    [/^Usa todos los datos con la operación o estructura correcta\.?$/,
      () => `Usa todos los datos del enunciado con la operación correcta hasta llegar a ${okC}.`],
    [/^Descarta opciones que inventan otro hecho del mismo periodo\.?$/,
      () => { const ml = malasCitas(1); return ml.length ? `Descarta ${ml[0]}: no es el hecho que pide el caso.` : 'Descarta las opciones que hablan de otro hecho del mismo periodo.'; }],
    [/^Descarta causas absolutas o procesos que el caso no mide\.?$/,
      () => {
        const malas = nuevos.map((d) => d.texto).filter((x) => x && x.replace(/[.\s]+$/, '').length <= 70).slice(0, 2).map((x) => cita(x.replace(/[.\s]+$/, '')));
        if (malas.length === 2) return `La evidencia del caso apunta a ${okC}. ${malas[0]} y ${malas[1]} no son lo que muestra el caso.`;
        if (malas.length === 1) return `La evidencia del caso apunta a ${okC}. ${malas[0]} no es lo que muestra el caso.`;
        return `La evidencia del caso apunta a ${okC}; lo que el caso no mide no sirve como explicación.`;
      }],
    [/^El enunciado pregunta por un hecho, norma o consecuencia concreta\. Lo que enseña la respuesta es: (.+)$/s,
      () => `Idea para recordar: ${okC}.`],
    [/^Llegar a (.+?)\.?$/, (m) => (numerico(m[1])
      ? `Sigue el procedimiento hasta el final: el resultado es ${sinPunto(m[1])}, no un paso intermedio.`
      : `Sigue el razonamiento hasta el final: la respuesta es ${cita(m[1])}, no un paso intermedio.`)],
    [/^Verifica que no mezclaste un tema vecino del mismo área\.?$/,
      () => 'Comprueba que tu respuesta contesta justo lo que se pregunta y no un tema parecido.']
  ];
  let regla = null;
  for (const [re, fn] of reR) { const m = viejaRegla.match(re); if (m) { regla = fn(m); break; } }
  if (regla == null) {
    // la regla antigua era un fragmento cortado del “por qué”: se reescribe según el caso
    const sinElipsis = viejaRegla.replace(/\s?…+\.?$/, '');
    const derivada = sinElipsis.length >= 20 && viejoPorque.startsWith(sinElipsis.slice(0, 60));
    if (derivada && reglaDePorque) regla = reglaDePorque;
    else if (derivada) regla = `Idea para recordar: ${okC}.`;
    else regla = aplicarPares(viejaRegla, pares);
  }
  regla = finFrase(regla);
  addPar(viejaRegla, regla);

  // ---------- pasos
  const pasosViejos = (ex.pasos || []).map(limpio);
  const pasosNuevos = pasosViejos.map((s0) => {
    let s = aplicarPares(s0, pares);
    const reS = [
      [/^Usa todos los datos con la operación o estructura correcta\.?$/,
        () => `Usa todos los datos del enunciado con la operación correcta hasta llegar a ${okC}.`],
      [/^Descarta opciones que inventan otro hecho del mismo periodo\.?$/,
        () => { const ml = malasCitas(1); return ml.length ? `Descarta ${ml[0]}: no es el hecho que pide el caso.` : 'Descarta las opciones que hablan de otro hecho del mismo periodo.'; }],
      [/^Descarta opciones que responden otro caso o cambian la magnitud\/norma\.$/,
        () => {
          const ml = malasCitas(2);
          const una = ml.length === 1;
          const lista = ml.join(' y ');
          if (area === 'lectura_critica') return ml.length ? `Compara cada opción con el texto: ${lista} ${una ? 'no tiene' : 'no tienen'} respaldo en él.` : 'Compara cada opción con el texto y descarta las que el texto no respalda.';
          if (area === 'ingles') return ml.length ? `Prueba cada opción en la oración: ${lista} ${una ? 'no encaja' : 'no encajan'} por forma o por sentido.` : 'Prueba cada opción en la oración y descarta las que no encajan por forma o por sentido.';
          if (area === 'sociales_ciudadanas') return ml.length ? `Compara cada opción con el hecho que pide el caso: ${lista} ${una ? 'habla' : 'hablan'} de otra cosa.` : 'Compara cada opción con el hecho que pide el caso y descarta las que hablan de otra cosa.';
          return ml.length ? `Compara cada opción con lo que pide el enunciado: ${lista} ${una ? 'responde' : 'responden'} otra cosa.` : 'Compara cada opción con lo que pide el enunciado y descarta las que responden otra cosa.';
        }],
      [/^Verifica que no mezclaste un tema vecino del mismo área\.$/,
        () => (preguntaOk && preguntaOk.length <= 150
          ? `Comprueba que tu respuesta contesta justo lo que se pregunta: ${cita(preguntaOk)}`
          : `Comprueba que ${okC} contesta justo lo que se pregunta y no un tema parecido.`)],
      [/^Conserva ([A-D]) \(«(.+)»\) y justifica cada descarte con el significado real\.$/s,
        (m) => `Quédate con la opción ${m[1]} (${cita(m[2])}) y explica por qué las demás no encajan.`],
      [/^Aplica la definición: (.+)$/s, (m) => `Ten presente la idea clave: ${m[1]}`],
      [/^Lee qué resultado o evidencia muestra el experimento\/caso\.$/,
        () => (preguntaOk && preguntaOk.length <= 150
          ? `Lee qué evidencia muestra el caso para poder responder ${cita(preguntaOk)}`
          : 'Lee con calma qué evidencia muestra el caso antes de mirar las opciones.')],
      [/^Descarta causas absolutas o procesos que el caso no mide\.$/,
        () => (ej ? `Descarta lo que el caso no muestra, como ${cita(ej)}.` : 'Descarta las explicaciones absolutas o ajenas al experimento.')],
      [/^Lee qué pide el enunciado \(consecuencia, causa, norma, institución…\)\.$/,
        () => (preguntaOk && preguntaOk.length <= 150
          ? `Lee qué pide el enunciado: ${cita(preguntaOk)}`
          : 'Lee qué pide el enunciado: una consecuencia, una causa, una norma o una institución.')],
      [/^Identifica la magnitud pedida y la relación: la relación del enunciado\.$/,
        () => 'Identifica la magnitud que pide el enunciado y la relación que la calcula.'],
      [/^Identifica la magnitud pedida y la relación: (.+)$/s,
        (m) => `Identifica la magnitud que se pide y la operación que la da: ${m[1]}`],
      [/^Si hay «by…», verifica que el agente tenga sentido\.$/,
        () => 'Si aparece «by + agente», verifica que el agente tenga sentido.'],
      [/^Quédate con el contenido de «(.+)»\.$/s, (m) => `Quédate con la idea de ${cita(m[1])}.`],
      [/^Ancla: «(.+)» = (.+)$/s, (m) => `Ancla: ${cita(m[1])} significa ${m[2]}`],
      [/^Identifica qué pide el enunciado \(valor, modelo, perímetro…\)\.$/,
        () => (preguntaOk && preguntaOk.length <= 150
          ? `Identifica qué pide el enunciado: ${cita(preguntaOk)}`
          : 'Identifica qué pide el enunciado: un valor, un modelo, un perímetro u otra medida.')]
    ];
    for (const [re, fn] of reS) { const m = s.match(re); if (m) { s = fn(m); break; } }
    return finFrase(s);
  });
  pasosViejos.forEach((o, i) => addPar(o, pasosNuevos[i]));

  // ---------- errores
  const errores = [`Modelo mental incorrecto: ${error}`];
  nuevos.forEach((d) => errores.push(d.falla));
  const erroresFinal = errores.slice(0, 5);
  (ex.errores || []).map(limpio).forEach((o, i) => { if (erroresFinal[i]) addPar(o, erroresFinal[i]); });

  // ---------- ejemplo resuelto
  const ejem = ex.ejemplo_resuelto || {};
  const pasosEj = (ejem.pasos || []).map(limpio);
  const nPasosProc = pasosNuevos.length;
  let kDescarta = 0;
  const pasosEjNuevos = pasosEj.map((s0, i) => {
    const m = s0.match(/^(\d+)\)\s*(.*)$/s);
    const num = m ? m[1] : String(i + 1);
    const cuerpoOld = m ? m[2] : s0;
    if (/^Descarta /.test(cuerpoOld)) {
      const d = nuevos[kDescarta++];
      if (d) {
        const frase = d._incluyeClaim ? `Descarta la opción ${d.letra}: ${d._corpo}` : `Descarta ${d._claim}: ${d._corpo}`;
        return `${num}) ${finFrase(frase)}`;
      }
    }
    // el resto coincide con los pasos (en el mismo orden)
    if (i < nPasosProc) return `${num}) ${pasosNuevos[i]}`;
    return `${num}) ${finFrase(aplicarPares(cuerpoOld, pares))}`;
  });
  const contrOld = ejem.contraste || ex.contraste;
  let contrNuevo = null;
  if (contrOld) {
    const d0 = nuevos[0];
    const invalido = d0 ? `Incorrecto: ${d0.falla}` : finFrase(aplicarPares(limpio(contrOld.invalido), pares));
    let valido = limpio(contrOld.valido);
    if (/^Correcto: «[^»]+»$/.test(valido) || / — /.test(valido) === false) {
      // sin razón: añade la regla rápida (si no repite la respuesta)
      valido = regla && regla.indexOf(sinPunto(ok.texto)) === -1
        ? `Correcto: ${okC} — ${regla}`
        : `Correcto: ${regla || okC}`;
    } else {
      const m = valido.match(/^Correcto: («[^»]+») — (.+)$/s);
      const razonVieja = m ? m[2] : valido;
      const razon = aplicarPares(razonVieja, pares);
      let razonN = razon;
      for (let i = 0; i < pasosViejos.length; i++) { if (razon === pasosViejos[i]) razonN = pasosNuevos[i]; }
      if (razon === viejaRegla) razonN = regla;
      valido = m ? `Correcto: ${m[1]} — ${finFrase(razonN)}` : `Correcto: ${finFrase(razonN)}`;
    }
    valido = valido.replace(/^(Correcto: )(«[^»]+») — (.*)$/s, (all, a, b, c) => (c.indexOf(sinPunto(ok.texto)) !== -1 ? `${a}${c}` : all));
    contrNuevo = { ...contrOld, invalido, valido: finFrase(valido) };
  }

  // ---------- checklist
  const checklist = [finFrase(def), `¿Puedo explicar por qué ${okC} es la respuesta y no una opción parecida?`];
  (ex.checklist || t.checklist || []).map(limpio).forEach((o, i) => addPar(o, checklist[i] || checklist[1]));

  // ---------- términos
  const topic = porId.get(MICRO_A_TEMA[t.microClave] || t.microClave);
  const terminosViejos = (ex.terminos || t.terminos || []);
  const terminos = [];
  const vistosT = new Set();
  const addT = (tm) => {
    const k = limpio(tm.termino).toLowerCase();
    if (!k || vistosT.has(k)) return;
    vistosT.add(k);
    terminos.push(tm);
  };
  const reales = [];
  terminosViejos.forEach((tm) => {
    if (TERMINOS_GENERICOS.has(limpio(tm.termino).toLowerCase())) return;
    if (DEF_GENERICA.test(limpio(tm.definicion))) {
      // opción correcta / distractor sin definición real: no es un concepto
      return;
    }
    let ejemplo = aplicarPares(limpio(tm.ejemplo), pares).replace(/^Respuesta ancla: /, 'Respuesta del caso: ');
    if (ejemplo === 'Distractor de este ítem') ejemplo = '';
    // ejemplos cortados a mitad de palabra (primeros N caracteres del enunciado)
    if (ejemplo && ejemplo.length >= 15 && enun.startsWith(ejemplo) && ejemplo.length < enun.length) {
      const o1 = primeraOracion(enun);
      ejemplo = o1 && o1.length <= 140 ? o1 : '';
    }
    let definicion = aplicarPares(limpio(tm.definicion), pares);
    const nuevo = { ...tm, definicion: retocar(finFrase(definicion)), ejemplo: retocar(ejemplo) };
    // el primer término suele ser el título de la cartilla (no un concepto)
    if (tm.desdePregunta && (/:\s/.test(tm.termino) || /^concepto del ítem$/i.test(tm.termino))) {
      nuevo.termino = 'idea clave del caso';
      nuevo.definicion = finFrase(def);
      nuevo.ejemplo = ejemploC;
    }
    reales.push(nuevo);
  });
  // 1) conceptos reales del tema, 2) lo específico de la pregunta
  const delTema = topic && Array.isArray(topic.terminos) ? topic.terminos : [];
  const especificos = reales.filter((x) => x.termino !== 'idea clave del caso');
  const idea = reales.find((x) => x.termino === 'idea clave del caso');
  especificos.forEach(addT);
  delTema.slice(0, Math.max(0, 4 - especificos.length)).forEach((tm) => addT({
    termino: tm.termino, definicion: tm.definicion, ejemplo: tm.ejemplo || '', desdePregunta: false
  }));
  if (idea) addT(idea);
  const terminosFinal = terminos.slice(0, 6);
  estadisticas.terminosLimpios++;

  // ---------- intro
  const intro = [def, porque, ...nuevos.map((d) => (d._incluyeClaim ? `${d.letra}) ${d._corpo}` : `${d.letra}) ${d._claim}: ${d._corpo}`))]
    .map(finFrase).join(' ');
  addPar(limpio(ex.intro), intro);

  // ---------- autoChequeo
  const aC = ex.autoChequeo || t.autoChequeo;
  const autoChequeo = aC ? { ...aC } : null;

  // ---------- asignaciones
  const conceptoNuevo = { ...concepto, definicion: def, ejemplo: ejemploC };
  const ejemploNuevo = { ...ejem, pasos: pasosEjNuevos, respuesta: aplicarPares(limpio(ejem.respuesta), pares), contraste: contrNuevo || ejem.contraste };
  const dFinal = nuevos.map(({ _corpo, _incluyeClaim, _claim, ...rest }) => rest);

  const set = (obj) => {
    obj.porqueCorrecta = porque;
    obj.errorTipico = error;
    obj.trampaClave = trampa;
    obj.reglaRapida = regla;
    obj.checklist = checklist;
    if (obj.terminos) obj.terminos = terminosFinal;
  };
  t.conceptoPrincipal = conceptoNuevo;
  t.porqueCorrecta = porque;
  t.errorTipico = error;
  t.trampaClave = trampa;
  t.reglaRapida = regla;
  t.checklist = checklist;
  t.terminos = terminosFinal;
  ex.intro = intro;
  ex.porqueCorrecta = porque;
  ex.errorTipico = error;
  ex.trampaClave = trampa;
  ex.reglaRapida = regla;
  ex.checklist = checklist;
  ex.distractores = dFinal;
  ex.pasos = pasosNuevos;
  ex.errores = erroresFinal;
  ex.ejemplo_resuelto = ejemploNuevo;
  ex.contraste = contrNuevo || ex.contraste;
  ex.terminos = terminosFinal;
  ex.concepto = conceptoNuevo;
  void set;

  // ---------- pasada general: pares + retoques (práctica, autoChequeo, resto)
  pares.sort((a, b) => b[0].length - a[0].length);
  const SALTAR = new Set(['diagrama_svg', 'diagrama_opciones_svg', 'fuentes']);
  const protegidos = new Set([ejemploNuevo]);
  const asignadas = new Set(['intro', 'porqueCorrecta', 'errorTipico', 'trampaClave', 'reglaRapida']);
  function recorrer(o, clave) {
    if (typeof o === 'string') {
      if (clave === 'enunciado' && o === limpio(ejem.enunciado)) return o;
      return retocar(aplicarPares(o, pares).replace(/([^.\s])\.{2,3}(?=\s|$)/g, '$1.'));
    }
    if (Array.isArray(o)) return o.map((x) => recorrer(x, clave));
    if (o && typeof o === 'object') {
      if (protegidos.has(o)) {
        // solo retocar pasos/respuesta/contraste (el enunciado real no se toca)
        const r = {};
        for (const k of Object.keys(o)) r[k] = k === 'enunciado' ? o[k] : recorrer(o[k], k);
        return r;
      }
      const r = {};
      for (const k of Object.keys(o)) {
        r[k] = SALTAR.has(k) ? o[k] : recorrer(o[k], k);
      }
      return r;
    }
    return o;
  }
  void asignadas;
  const cuerpo = recorrer({ practica: t.practica, autoChequeo: t.autoChequeo }, '');
  t.practica = cuerpo.practica;
  {
    const normOp = (s) => limpio(String(s || '')).replace(/^[A-D]\)\s*/, '').replace(/[«»"]/g, '').replace(/…/g, '').replace(/[.\s]+$/, '').trim().toLowerCase();
    const porTexto = new Map();
    dFinal.forEach((d) => { if (d.texto) porTexto.set(normOp(d.texto), d.falla); });
    for (const q of t.practica || []) {
      const ji = q.justificacion_incorrectas;
      if (!ji) continue;
      for (const op of q.opciones || []) {
        const m = /^([A-D])\)\s*/.exec(op);
        if (!m || !(m[1] in ji)) continue;
        const f = porTexto.get(normOp(op));
        if (f && /Opción [A-D] \(|hecho\/valor correcto|…|: «[^»]*»: /.test(ji[m[1]])) ji[m[1]] = retocar(f);
      }
    }
  }
  {
    const normOp = (s) => limpio(String(s || '')).replace(/^[A-D]\)\s*/, '').replace(/[«»"]/g, '').replace(/…/g, '').replace(/[.\s]+$/, '').trim().toLowerCase();
    const distr = dFinal.filter((d) => d.texto);
    const distDe = (txt) => {
      const m = /^«([^»]+)»/.exec(txt);
      if (m) { const n = normOp(m[1]); const r = distr.find((d) => normOp(d.texto) === n); if (r) return r; }
      const m2 = /^Opción [A-D] \((.+?)\):/.exec(txt);
      if (m2) {
        const n = normOp(m2[1]);
        if (n.length >= 8) return distr.find((d) => normOp(d.texto).startsWith(n) || n.startsWith(normOp(d.texto)));
      }
      return null;
    };
    const plantilla = (txt) => /^Opción [A-D] \(/.test(txt) || /…/.test(txt);
    for (const q of t.practica || []) {
      let nuevaCorrecta = null;
      q.opciones = (q.opciones || []).map((op) => {
        const m = /^([A-D])\)\s*(.*)$/s.exec(op);
        if (!m) return op;
        let cuerpoOp = m[2];
        if (cuerpoOp.length > 300 && / B\) /.test(cuerpoOp) && / C\) /.test(cuerpoOp)) cuerpoOp = porque;
        else {
          const d = distDe(cuerpoOp);
          if (d && (plantilla(cuerpoOp) || cuerpoOp.length > normOp(d.texto).length + 24) && cuerpoOp !== d.falla) cuerpoOp = d.falla;
        }
        if (m[1] === q.correcta) nuevaCorrecta = cuerpoOp;
        return m[1] + ') ' + retocar(cuerpoOp);
      });
      if (typeof q.explicacion_correcta === 'string') {
        const d = distDe(q.explicacion_correcta);
        if (d && plantilla(q.explicacion_correcta)) q.explicacion_correcta = retocar(d.falla);
        else if (/^Opción [A-D] \(/.test(q.explicacion_correcta) && nuevaCorrecta) q.explicacion_correcta = retocar(nuevaCorrecta);
      }
    }
  }
  if (t.autoChequeo) t.autoChequeo = cuerpo.autoChequeo;
  if (ex.autoChequeo) ex.autoChequeo = cuerpo.autoChequeo || ex.autoChequeo;
  void autoChequeo;
  // resto de campos textuales ya asignados: retoques de estilo
  const tratar = (o) => {
    if (typeof o === 'string') return retocar(o);
    if (Array.isArray(o)) return o.map(tratar);
    if (o && typeof o === 'object') {
      const r = {};
      for (const k of Object.keys(o)) r[k] = (SALTAR.has(k) || (o === ejemploNuevo && k === 'enunciado')) ? o[k] : tratar(o[k]);
      return r;
    }
    return o;
  };
  t.conceptoPrincipal = tratar(t.conceptoPrincipal);
  ex.concepto = t.conceptoPrincipal;
  for (const k of ['porqueCorrecta', 'errorTipico', 'trampaClave', 'reglaRapida']) { t[k] = retocar(t[k]); ex[k] = t[k]; }
  t.checklist = tratar(t.checklist); ex.checklist = t.checklist;
  t.terminos = tratar(t.terminos); ex.terminos = t.terminos;
  ex.intro = retocar(ex.intro);
  ex.distractores = tratar(ex.distractores);
  ex.pasos = tratar(ex.pasos);
  ex.errores = tratar(ex.errores);
  ex.ejemplo_resuelto = tratar(ex.ejemplo_resuelto);
  ex.contraste = ex.ejemplo_resuelto.contraste || ex.contraste;
  t.profundizar = retocar(t.profundizar);
  if (t.explicacion.profundizar) t.explicacion.profundizar = retocar(t.explicacion.profundizar);
  if (ejemploNuevo.titulo) ex.ejemplo_resuelto.titulo = retocar(ejemploNuevo.titulo);

  // ---------- banco (feedback del examen): mismo texto que la cartilla
  const just = {};
  const razones = {};
  ex.distractores.forEach((d) => {
    just[d.letra] = d.falla;
    if (d.texto) razones[d.texto] = d.falla;
  });
  p.explicacion_correcta = t.porqueCorrecta;
  p.frase_acierto = t.porqueCorrecta;
  p.justificacion_opciones = just;
  p.razonesPorTexto = { ...(p.razonesPorTexto || {}), ...razones };
  return true;
}

/* ------------------------------------------------------------------ retoques manuales de las cartillas por tema */

const DISTR_MANUAL = {
  algebra: {
    A: 'Con «10» el viaje costaría 3000 + 150·10 = 4500, no 6000.',
    C: '«40» sale de dividir 6000 entre 150 sin restar antes la tarifa base de 3000.',
    D: 'Con «2» el viaje costaría 3000 + 150·2 = 3300, no 6000.'
  },
  aritmetica: {
    A: '«14» sale de sumar 3 + 4 antes de multiplicar; la multiplicación va primero: 4×2 = 8 y luego 3 + 8.',
    C: '«10» no sale de aplicar el orden de las operaciones: 4×2 = 8 y 3 + 8 = 11.',
    D: '«24» sale de multiplicar todos los números; aquí solo se multiplica 4×2 y luego se suma 3.'
  },
  calculo_limites: {
    A: '«0» es solo el resultado de sustituir (0/0), que es una indeterminación; hay que factorizar para hallar el límite.',
    C: '«∞» no aplica: al simplificar, la función se acerca a 4 cuando x tiende a 2; no crece sin límite.',
    D: '«2» es el valor al que tiende x, no el límite de la función; el límite es x + 2 = 4.'
  },
  combinatoria: {
    B: '«12» es P(4,2), el caso en que el orden sí importa; aquí el orden no importa, así que se divide entre 2!.',
    C: '«8» no corresponde a C(4,2) = 4·3/2! = 6.'
  },
  probabilidad: {
    A: '«1/6» es la probabilidad de un solo resultado (por ejemplo, sacar un 2), no la de sacar un número par.',
    C: '«1/3» sale de contar solo 2 casos favorables; los pares son 2, 4 y 6, o sea 3 de 6.',
    D: '«2/3» supone 4 casos favorables de 6, pero los pares son solo 3 (2, 4 y 6).'
  },
  proporcionalidad: {
    A: '«4,5» sale de tratar la relación como directa; aquí es inversa: con menos obreros se necesitan más días.',
    C: '«12» no sale de la constante 4×6 = 24; con 3 obreros los días son 24 ÷ 3 = 8.',
    D: '«2» no es posible: con menos obreros el trabajo tarda más días, no menos.'
  },
  funciones: {
    C: '«6» es solo 2x con x = 3; falta sumar el +1 de la función.',
    D: '«1» es el intercepto (el valor de y cuando x = 0), no el valor de y cuando x = 3.'
  },
  geometria: {
    D: '«6x» no corresponde al perímetro: este se obtiene sumando los cuatro lados, 2 × (3x + x) = 8x.'
  },
  fracciones: {
    A: '«2/5» sale de sumar numeradores y denominadores por separado (1+1 y 2+3); primero hay que buscar un denominador común.',
    C: '«1/5» no sale de ningún paso correcto: con denominador común 6, 3/6 + 2/6 = 5/6.'
  },
  pensamiento_sistemico: {
    B: 'Mirar un solo tuit da una parte aislada; el pensamiento sistémico necesita varias causas, actores y efectos.'
  },
  semantica: {
    B: 'Tomar «helado» al pie de la letra, como un animal en la oficina, no tiene sentido; aquí es una expresión figurada de sorpresa.'
  },
  aptitud_pedagogica: {
    D: 'Falsificar la nota es deshonesto y no ayuda al estudiante a aprender.'
  },
  inferencia: {
    A: 'Contradecir el texto no es inferir; una inferencia debe seguirse de lo que el texto dice.',
    C: 'Una inferencia se apoya en el texto; ignorarlo la convierte en una suposición sin base.'
  },
  indagacion: {
    A: 'La variable que se mide como resultado es la dependiente, no la que se manipula.'
  },
  dialogo: {
    B: '«Yes, I am.» responde a una pregunta que empieza con «Are you», no a «How are you?».',
    C: '«I am student.» no responde al saludo «How are you?».',
    D: '«Open the door.» es una orden, no una respuesta al saludo.'
  }
};
DISTR_MANUAL.dialogues = DISTR_MANUAL.dialogo;

const TEXTOS_TEMA = [
  [/“Todos los humanos son mortales…”/g, '“Todos los humanos son mortales.”'],
  [/“…Sócrates es mortal\.”/g, '“Sócrates es mortal.”'],
  [/“Todos…” falla con un solo caso/g, 'Una afirmación con “todos” falla con un solo caso'],
  [/Si dice “afluente del…”/g, 'Si dice «afluente del»'],
  [/Si dice “desemboca en…”/g, 'Si dice «desemboca en»'],
  [/“Te felicito…” dicho tras un error grave puede ser:/g, '“Te felicito”, dicho tras un error grave, puede ser:'],
  [/1\) Espacio=\{1\.\.6\}\./g, '1) Espacio muestral: {1, 2, 3, 4, 5, 6}.'],
  [/Paneles solares cerca de un santuario marino para reducir impacto…/g, 'Paneles solares cerca de un santuario marino para reducir impacto: lo adecuado es ______.'],
  [/(Aunque )?Yes, I am responde a Are you…\?/g, '«Yes, I am.» responde a una pregunta que empieza con «Are you», no a «How are you?».'],
  [/Could you…\?/g, 'Could you open the door?'],
  [/Did she finish…\?/g, 'Did she finish?'],
  [/Did she went…\?/g, 'Did she went?'],
  [/“Would you like…\?”/g, '“Would you like some tea?”'],
  [/Who\/what\/when\/where\/how many…/g, 'Who, what, when, where, how many, etc.'],
  [/un distractor gramatical/g, 'una opción gramatical'],
  [/Responde a Do you…\?/g, 'Responde a una pregunta que empieza con «Do you».']
];

const FRASE_CORTA = {
  'Irrelevante.': 'no tiene relación con lo que pide la pregunta',
  'Es lo contrario.': 'dice lo contrario de lo que pide la pregunta',
  'Lo contrario.': 'dice lo contrario de lo que pide la pregunta',
  'Suma indebida.': 'suma datos que no se debían sumar',
  'Insuficiente.': 'es insuficiente para responder lo que se pide',
  'Otra acepción.': 'es otro significado de la palabra, no el que usa la oración',
  'Restaste mal.': 'sale de una resta mal planteada'
};

function mejorarTema(t) {
  const ex = t.explicacion || {};
  // 1) explicaciones de opciones incorrectas (a nivel de tema) con frases completas
  const man = DISTR_MANUAL[t.id] || {};
  const cambios = [];
  (ex.distractores || []).forEach((d) => {
    const nueva = man[d.letra];
    if (!nueva) return;
    cambios.push([d.falla, nueva]);
    d.falla = nueva;
    d.explicacion = nueva;
    d.siElegiste = 'Si marcaste ' + d.letra + ' («' + (d.texto || '') + '»): ' + nueva;
  });
  let s = JSON.stringify(t);
  for (const [o, n] of cambios) if (o && o.length >= 8) s = s.split(JSON.stringify(o).slice(1, -1)).join(JSON.stringify(n).slice(1, -1));
  const nuevoT = JSON.parse(s);
  Object.keys(nuevoT).forEach((k) => { t[k] = nuevoT[k]; });
  // 2) frases con puntos suspensivos y otros retoques de texto
  let s2 = JSON.stringify(t);
  for (const [re, rep] of TEXTOS_TEMA) s2 = s2.replace(re, rep);
  s2 = s2.replace(/("enunciado":"[^"]*?)…"/g, (m, a) => a + ' ______."');
  const n2 = JSON.parse(s2);
  Object.keys(n2).forEach((k) => { t[k] = n2[k]; });
  // 3) práctica del tema: justificaciones y explicaciones con datos de cada pregunta
  const regla0 = String((t.reglaRapida || (t.explicacion && t.explicacion.reglaRapida) || '')).split(' · ')[0].trim();
  for (const q of t.practica || []) {
    const opc = (q.opciones || []).map((o) => ({ l: o.slice(0, 1), tx: o.replace(/^[A-D]\)\s*/, '').replace(/[.\s]+$/, '') }));
    const corr = (opc.find((o) => o.l === q.correcta) || {}).tx;
    if (!q.justificacion_incorrectas || !corr) continue;
    for (const k of Object.keys(q.justificacion_incorrectas)) {
      const v = q.justificacion_incorrectas[k];
      const mala = (opc.find((o) => o.l === k) || {}).tx;
      if (!mala) continue;
      if (/^«[^»]*» no resuelve el enunciado\. La respuesta correcta es [A-D]\.$/.test(v)) {
        q.justificacion_incorrectas[k] = '«' + mala + '» no responde a lo que pide la pregunta; la respuesta correcta es «' + corr + '».';
      } else if (FRASE_CORTA[v]) {
        q.justificacion_incorrectas[k] = '«' + mala + '» ' + FRASE_CORTA[v] + '.';
      }
    }
    if (/^La opción [A-D] encaja con el concepto del tema: «.*»\.$/.test(q.explicacion_correcta || '')) {
      q.explicacion_correcta = '«' + corr + '» es la respuesta correcta porque aplica el concepto de este tema' + (regla0 ? '. Recuerda: ' + regla0.replace(/[.\s]+$/, '') + '.' : '.');
    }
  }
}
/* ------------------------------------------------------------------ cartillas por tema (hechas a mano) */

function pulirTema(t) {
  const SALTAR = new Set(['diagrama_svg', 'diagrama_opciones_svg']);
  const f = (o) => {
    if (typeof o === 'string') {
      let r = o;
      for (const [re, rep] of LISTA_ETC) r = r.replace(re, rep);
      return r;
    }
    if (Array.isArray(o)) return o.map(f);
    if (o && typeof o === 'object') {
      const r = {};
      for (const k of Object.keys(o)) r[k] = SALTAR.has(k) ? o[k] : f(o[k]);
      return r;
    }
    return o;
  };
  const nuevo = f(t);
  Object.keys(nuevo).forEach((k) => { t[k] = nuevo[k]; });
  mejorarTema(t);
  estadisticas.topics++;
}

/* ------------------------------------------------------------------ principal */

// 1) cartillas por tema primero (sus términos se reutilizan en las de pregunta)
temas.filter((t) => !/^q_/.test(t.id)).forEach(pulirTema);

// 2) cartillas por pregunta
for (const t of temas) {
  if (!/^q_/.test(t.id)) continue;
  const p = bancoPorCartilla.get(t.id);
  if (!p) { estadisticas.sinBanco++; continue; }
  pulirItem(t, p);
  estadisticas.items++;
}

// 3) restos de la plantilla «Opción X (…): … El hecho/valor correcto es …» en la práctica
{
  const RE_OPX = /^Opción [A-D] \((.+?)\):\s*(.*?)\s*El hecho\/valor correcto es (.*)$/s;
  const quitaPunto = (s) => String(s || '').replace(/[.\s…]+$/, '');
  for (const t of temas) {
    if (!/^q_/.test(t.id) || !Array.isArray(t.practica)) continue;
    const opcionesItem = [];
    t.practica.forEach((q) => (q.opciones || []).forEach((o) => opcionesItem.push(o.replace(/^[A-D]\)\s*/, ''))));
    const q0 = t.practica[0] || {};
    const correctaTxt = ((q0.opciones || []).find((o) => o.startsWith((q0.correcta || '?') + ')')) || '').replace(/^[A-D]\)\s*/, '');
    const completa = (frag) => {
      const f = quitaPunto(frag);
      if (!f) return '';
      if (!/…/.test(frag)) return f;
      const c = opcionesItem.find((o) => o.startsWith(f) && o.length > f.length);
      return c ? quitaPunto(c) : '';
    };
    const arreglar = (s) => {
      if (typeof s !== 'string') return s;
      const m = RE_OPX.exec(s);
      if (!m) return s;
      const tt = completa(m[1]) || quitaPunto(m[1]);
      let razon = quitaPunto(m[2]);
      if (/…/.test(m[2]) || !razon) razon = '';
      let v = quitaPunto(m[3]);
      if (/…/.test(m[3]) || (correctaTxt && correctaTxt.startsWith(v) && correctaTxt.length > v.length)) v = quitaPunto(correctaTxt) || v;
      const razonL = razon ? razon.charAt(0).toLowerCase() + razon.slice(1) : 'no es la respuesta que pide el enunciado';
      return '«' + tt + '» ' + razonL + '; la respuesta correcta es «' + v + '».';
    };
    for (const q of t.practica) {
      if (q.opciones) q.opciones = q.opciones.map((o) => { const m = /^([A-D]\)\s*)(.*)$/s.exec(o); return m ? m[1] + arreglar(m[2]) : o; });
      if (q.explicacion_correcta) q.explicacion_correcta = arreglar(q.explicacion_correcta);
      if (q.justificacion_incorrectas) for (const k of Object.keys(q.justificacion_incorrectas)) q.justificacion_incorrectas[k] = arreglar(q.justificacion_incorrectas[k]);
    }
    // frases de la práctica cortadas con «…»: se completan con la frase entera que ya existe en la cartilla
    const pool = [];
    const juntar = (o) => {
      if (typeof o === 'string') { if (o.length > 30 && !/…/.test(o)) pool.push(o); return; }
      if (Array.isArray(o)) return o.forEach(juntar);
      if (o && typeof o === 'object') for (const k of Object.keys(o)) if (!/svg|fuentes/.test(k)) juntar(o[k]);
    };
    juntar(t.explicacion);
    const poolPractica = [];
    t.practica.forEach((q) => { (q.opciones || []).forEach((o) => poolPractica.push(o.replace(/^[A-D]\)\s*/, ''))); poolPractica.push(q.explicacion_correcta || '', ...Object.values(q.justificacion_incorrectas || {})); });
    const completar = (s) => {
      if (typeof s !== 'string' || !/…\.?$/.test(s)) return s;
      const pref = s.replace(/\.?$/, '').replace(/\s?…$/, '').trimEnd();
      if (pref.length < 25) return s;
      const c = pool.find((x) => x.startsWith(pref) && x.length > pref.length) || poolPractica.find((x) => !/…/.test(x) && x.startsWith(pref) && x.length > pref.length);
      return c || s;
    };
    for (const q of t.practica) {
      if (q.opciones) q.opciones = q.opciones.map((o) => { const m = /^([A-D]\)\s*)(.*)$/s.exec(o); return m ? m[1] + completar(m[2]) : o; });
      if (q.explicacion_correcta) q.explicacion_correcta = completar(q.explicacion_correcta);
      if (q.justificacion_incorrectas) for (const k of Object.keys(q.justificacion_incorrectas)) q.justificacion_incorrectas[k] = completar(q.justificacion_incorrectas[k]);
    }
    for (const holder of [t, t.explicacion || {}]) {
      if (holder.autoChequeo && holder.autoChequeo.explicacion) holder.autoChequeo.explicacion = completar(holder.autoChequeo.explicacion);
    }
    for (const holder of [t, t.explicacion || {}]) {
      if (holder.autoChequeo && holder.autoChequeo.explicacion) holder.autoChequeo.explicacion = arreglar(holder.autoChequeo.explicacion);
    }
  }
}

// «ítem» es jerga de examen: en las cartillas se dice «pregunta»
function sinItem(s) {
  return s
    .replace(/\b(otro|Otro) ítem\b/g, (m) => (m[0] === 'O' ? 'Otra pregunta' : 'otra pregunta'))
    .replace(/\b(este|Este) ítem\b/g, (m) => (m[0] === 'E' ? 'Esta pregunta' : 'esta pregunta'))
    .replace(/\b(ese|Ese) ítem\b/g, (m) => (m[0] === 'E' ? 'Esa pregunta' : 'esa pregunta'))
    .replace(/\b(un|Un) ítem\b/g, (m) => (m[0] === 'U' ? 'Una pregunta' : 'una pregunta'))
    .replace(/\b(el|El) ítem\b/g, (m) => (m[0] === 'E' ? 'La pregunta' : 'la pregunta'))
    .replace(/\bdel ítem\b/g, 'de la pregunta')
    .replace(/\bal ítem\b/g, 'a la pregunta')
    .replace(/\b(los|Los) ítems\b/g, (m) => (m[0] === 'L' ? 'Las preguntas' : 'las preguntas'))
    .replace(/(?<![A-Za-zÁ-ú])ítems(?![A-Za-zÁ-ú])/g, 'preguntas')
    .replace(/(?<![A-Za-zÁ-ú])ítem(?![A-Za-zÁ-ú])/g, 'pregunta')
    .replace(/\bel mismo pregunta\b/g, 'la misma pregunta');
}

// 4) pasada final: ejemplos en inglés/otros textos compartidos entre cartillas
for (let i = 0; i < temas.length; i++) {
  let s = JSON.stringify(temas[i]);
  const antes = s;
  for (const [re, rep] of TEXTOS_TEMA) s = s.replace(re, rep);
  s = s.replace(/She doesn't never…/g, "She doesn't never go");
  s = s.replace(/ (m|x)\., /g, ' $1, ').replace(/(una|a)\., no (\d)/g, '$1, no $2');
  s = sinItem(s);
  if (s !== antes) temas[i] = JSON.parse(s);
}
for (const p of banco) {
  for (const k of ['explicacion_correcta', 'frase_acierto']) if (typeof p[k] === 'string') p[k] = sinItem(p[k]);
  if (p.justificacion_opciones) for (const k of Object.keys(p.justificacion_opciones)) p.justificacion_opciones[k] = sinItem(p.justificacion_opciones[k]);
  if (p.razonesPorTexto) for (const k of Object.keys(p.razonesPorTexto)) p.razonesPorTexto[k] = sinItem(p.razonesPorTexto[k]);
}

console.log(JSON.stringify(estadisticas));

if (!DRY) {
  catRaw.generatedAt = new Date().toISOString();
  fs.writeFileSync(OUT_CAT, JSON.stringify(catRaw), 'utf8');
  if (Array.isArray(bankRaw)) fs.writeFileSync(OUT_BANK, JSON.stringify(banco), 'utf8');
  else { bankRaw.preguntas = banco; fs.writeFileSync(OUT_BANK, JSON.stringify(bankRaw), 'utf8'); }
  console.log('escrito', OUT_CAT, OUT_BANK);
}
