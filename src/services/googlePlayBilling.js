// Pago "sin anuncios": SOLO Google Play Billing.
// El servidor no acepta pagos por ninguna otra vía. El plan se activa únicamente
// después de que Google Play confirma la suscripción (Google Play Developer API).
import crypto from 'crypto';
import { GoogleAuth } from 'google-auth-library';
import { supabase } from '../../supabaseClient.js';
import { cargarProgresoSaber } from './expedienteEstudiante.js';

export const PLAY_PACKAGE = process.env.GOOGLE_PLAY_PACKAGE_NAME || 'com.danteos.app';
// Una suscripción en Play Console con dos planes base.
export const PLAY_PRODUCT_ID = process.env.GOOGLE_PLAY_PRODUCT_ID || 'dante_sin_anuncios';
export const PLAY_BASE_PLANS = {
  MENSUAL: process.env.GOOGLE_PLAY_BASE_PLAN_MENSUAL || 'mensual',
  TEMPORADA: process.env.GOOGLE_PLAY_BASE_PLAN_TEMPORADA || 'seis-meses'
};

const ESTADOS_CON_ACCESO = new Set([
  'SUBSCRIPTION_STATE_ACTIVE',
  'SUBSCRIPTION_STATE_IN_GRACE_PERIOD'
]);

/** Identificador opaco que viaja con la compra (no es un dato personal). */
export function tokenCuentaPlay(alias) {
  return crypto.createHash('sha256').update(`dante-play:${String(alias || '')}`).digest('hex');
}

function huellaToken(purchaseToken) {
  return crypto.createHash('sha256').update(String(purchaseToken || '')).digest('hex').slice(0, 24);
}

function leerCredenciales() {
  const crudo = String(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON || '').trim();
  if (!crudo) return null;
  const texto = crudo.startsWith('{') ? crudo : Buffer.from(crudo, 'base64').toString('utf8');
  return JSON.parse(texto);
}

export function billingConfigurado() {
  return Boolean(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON || process.env.GOOGLE_APPLICATION_CREDENTIALS);
}

async function tokenDeAcceso() {
  const credentials = leerCredenciales();
  const auth = new GoogleAuth({
    ...(credentials ? { credentials } : {}),
    scopes: ['https://www.googleapis.com/auth/androidpublisher']
  });
  const cliente = await auth.getClient();
  const { token } = await cliente.getAccessToken();
  if (!token) throw new Error('sin_token_google');
  return token;
}

/** Consulta la suscripción en Google Play. */
export async function consultarSuscripcionPlay(purchaseToken) {
  const token = await tokenDeAcceso();
  const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(PLAY_PACKAGE)}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`;
  const resp = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!resp.ok) {
    const err = new Error(`play_api_${resp.status}`);
    err.status = resp.status;
    throw err;
  }
  return resp.json();
}

/**
 * Decide si la respuesta de Google Play da derecho a "sin anuncios".
 * Pura (sin red) para poder probarla.
 */
export function evaluarSuscripcion(data, ahoraMs = Date.now()) {
  const fuente = data && typeof data === 'object' ? data : {};
  const lineas = Array.isArray(fuente.lineItems) ? fuente.lineItems : [];
  const linea = lineas.find((li) => li && li.productId === PLAY_PRODUCT_ID);
  if (!linea) return { ok: false, motivo: 'producto_invalido' };

  const expira = Date.parse(linea.expiryTime || '');
  const estado = String(fuente.subscriptionState || '');
  const vigente = Number.isFinite(expira) && expira > ahoraMs && (
    ESTADOS_CON_ACCESO.has(estado) || estado === 'SUBSCRIPTION_STATE_CANCELED'
  );
  return {
    ok: vigente,
    motivo: vigente ? null : (estado === 'SUBSCRIPTION_STATE_PENDING' ? 'pago_pendiente' : 'suscripcion_no_vigente'),
    estado,
    expiraEn: Number.isFinite(expira) ? new Date(expira).toISOString() : null,
    basePlanId: (linea.offerDetails && linea.offerDetails.basePlanId) || null,
    cuenta: (fuente.externalAccountIdentifiers && fuente.externalAccountIdentifiers.obfuscatedExternalAccountId) || null,
    compraDePrueba: Boolean(fuente.testPurchase)
  };
}

/** Guarda el plan pagado en el expediente (progreso_estudiantes · saber_11). */
export async function activarPlanPagado(alias, evaluacion, purchaseToken) {
  const previo = await cargarProgresoSaber(alias);
  if (previo.error) return { ok: false, error: previo.error.message };
  const fila = previo.data;
  const misionPrev = fila && fila.mision_activa && typeof fila.mision_activa === 'object' ? fila.mision_activa : {};
  const ahora = new Date().toISOString();
  const mision = {
    ...misionPrev,
    plan_vencimiento: evaluacion.expiraEn,
    play_billing: {
      productId: PLAY_PRODUCT_ID,
      basePlanId: evaluacion.basePlanId,
      estado: evaluacion.estado,
      expiraEn: evaluacion.expiraEn,
      tokenHuella: huellaToken(purchaseToken),
      verificadoEn: ahora
    }
  };

  if (fila && fila.id) {
    const up = await supabase
      .from('progreso_estudiantes')
      .update({ plan: 'PRO', mision_activa: mision, updated_at: ahora })
      .eq('id', fila.id);
    if (up.error) return { ok: false, error: up.error.message };
  } else {
    const ins = await supabase.from('progreso_estudiantes').insert({
      id: crypto.randomUUID(),
      estudiante: alias,
      estudiante_id: alias,
      materia: 'saber_11',
      email: `${alias}@danteos.edu.co`,
      plan: 'PRO',
      mision_activa: mision,
      preguntas_respondidas: 0,
      items_respondidos: [],
      historial_theta: [],
      historial_sesiones: [],
      simulacro_oficial: null,
      historial_simulacros: [],
      institution_id: 'colegio_sandbox_default',
      updated_at: ahora,
      ultima_actualizacion: ahora
    });
    if (ins.error) return { ok: false, error: ins.error.message };
  }
  return { ok: true };
}

/** Quita el plan de pago si la compra que Google ya no reconoce es la que lo activó. */
export async function revocarPlanPagado(alias, purchaseToken, estado) {
  try {
    const previo = await cargarProgresoSaber(alias);
    const fila = previo && previo.data;
    const mision = fila && fila.mision_activa && typeof fila.mision_activa === 'object' ? fila.mision_activa : null;
    if (!fila || !fila.id || !mision || !mision.play_billing) return false;
    if (mision.play_billing.tokenHuella !== huellaToken(purchaseToken)) return false;
    const ahora = new Date().toISOString();
    const nueva = {
      ...mision,
      plan_vencimiento: null,
      play_billing: { ...mision.play_billing, estado: estado || 'NO_VIGENTE', verificadoEn: ahora }
    };
    const up = await supabase
      .from('progreso_estudiantes')
      .update({ plan: 'EXPLORADOR', mision_activa: nueva, updated_at: ahora })
      .eq('id', fila.id);
    return !up.error;
  } catch (e) {
    return false;
  }
}

/** ¿Esa compra ya está ligada a otro estudiante? */
async function compraLigadaAOtro(alias, purchaseToken) {
  try {
    const { data } = await supabase
      .from('progreso_estudiantes')
      .select('estudiante')
      .filter('mision_activa->play_billing->>tokenHuella', 'eq', huellaToken(purchaseToken))
      .limit(5);
    return Array.isArray(data) && data.some((r) => r && r.estudiante && r.estudiante !== alias);
  } catch (e) {
    return false;
  }
}

/**
 * Verifica una compra de Google Play y, si es válida, activa el plan.
 * Devuelve { status, body } listo para responder.
 */
export async function verificarYActivar(alias, productId, purchaseToken) {
  if (!alias) return { status: 400, body: { success: false, error: 'Falta el estudiante.' } };
  if (!purchaseToken || typeof purchaseToken !== 'string' || purchaseToken.length > 4096) {
    return { status: 400, body: { success: false, error: 'Compra de Google Play inválida.' } };
  }
  if (productId && productId !== PLAY_PRODUCT_ID) {
    return { status: 400, body: { success: false, error: 'Producto no reconocido.' } };
  }
  if (!billingConfigurado()) {
    return { status: 503, body: { success: false, error: 'La verificación con Google Play aún no está disponible. Intenta más tarde.' } };
  }

  let data;
  try {
    data = await consultarSuscripcionPlay(purchaseToken);
  } catch (e) {
    const status = e && (e.status === 404 || e.status === 400 || e.status === 410) ? 400 : 502;
    return {
      status,
      body: {
        success: false,
        error: status === 400
          ? 'Google Play no reconoce esa compra.'
          : 'No pudimos hablar con Google Play. Tu compra no se pierde: reintenta en unos minutos.'
      }
    };
  }

  const ev = evaluarSuscripcion(data);
  if (!ev.ok) {
    // Si esta misma compra era la que daba el plan y Google ya no la reconoce vigente
    // (vencida, reembolsada, en espera), el plan vuelve a gratis y regresan los anuncios.
    const revocado = ev.motivo === 'pago_pendiente' ? false : await revocarPlanPagado(alias, purchaseToken, ev.estado);
    return {
      status: ev.motivo === 'pago_pendiente' ? 202 : 402,
      body: {
        success: false,
        revocado,
        pendiente: ev.motivo === 'pago_pendiente',
        error: ev.motivo === 'pago_pendiente'
          ? 'Google Play aún está confirmando el pago. El plan se activa solo cuando se confirme.'
          : 'La suscripción de Google Play no está vigente.'
      }
    };
  }
  if (ev.cuenta && ev.cuenta !== tokenCuentaPlay(alias)) {
    return { status: 403, body: { success: false, error: 'Esa compra pertenece a otra cuenta de Dante OS.' } };
  }
  if (await compraLigadaAOtro(alias, purchaseToken)) {
    return { status: 403, body: { success: false, error: 'Esa compra ya está en uso en otra cuenta.' } };
  }

  const guardado = await activarPlanPagado(alias, ev, purchaseToken);
  if (!guardado.ok) {
    return { status: 500, body: { success: false, error: 'Pago confirmado, pero no pudimos guardar el plan. Reintenta.' } };
  }
  return {
    status: 200,
    body: {
      success: true,
      userPlan: 'PRO',
      plan: 'PRO',
      fechaVencimiento: ev.expiraEn,
      basePlanId: ev.basePlanId,
      mensaje: 'Pago confirmado por Google Play. Ya no verás anuncios entre bloques.'
    }
  };
}
