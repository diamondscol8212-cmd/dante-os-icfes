/**
 * Pago de "Quitar anuncios": SOLO Google Play Billing.
 * No existe ningún otro medio de pago en la app.
 *
 * Flujo: la app abre la compra de Google Play -> Google confirma -> el servidor
 * verifica el token con Google Play -> recién ahí se activa el plan PRO y
 * DantePlanSala.esPago() deja de mostrar anuncios.
 */
(function () {
  const PLAN_KEYS = ['dante_plan', 'dante_user_plan', 'dante_plan_tier'];
  let enCurso = false;

  function esNativo() {
    try {
      return !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
    } catch (e) {
      return false;
    }
  }

  function plugin() {
    return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NativePurchases;
  }

  function estudiante() {
    const crudo = localStorage.getItem('dante_active_student') || localStorage.getItem('dante_student_id') || '';
    return String(crudo).toLowerCase().trim().split('@')[0].replace(/[^a-z0-9_-]/g, '').slice(0, 80);
  }

  function esPago() {
    return !!(window.DantePlanSala && typeof window.DantePlanSala.esPago === 'function' && window.DantePlanSala.esPago());
  }

  function aplicarPlan(plan, vencimiento) {
    PLAN_KEYS.forEach((k) => { try { localStorage.setItem(k, plan); } catch (e) {} });
    try {
      if (vencimiento) localStorage.setItem('dante_plan_vencimiento', vencimiento);
      else localStorage.removeItem('dante_plan_vencimiento');
    } catch (e) {}
    try {
      const u = JSON.parse(localStorage.getItem('dante_user') || 'null');
      if (u && typeof u === 'object') {
        u.plan = plan;
        localStorage.setItem('dante_user', JSON.stringify(u));
      }
    } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('dante:plan-changed', { detail: { plan: plan } })); } catch (e) {}
  }

  async function pedirJson(url, opciones) {
    const resp = await fetch(url, Object.assign({ credentials: 'include' }, opciones || {}));
    let cuerpo = null;
    try { cuerpo = await resp.json(); } catch (e) {}
    return { status: resp.status, ok: resp.ok, cuerpo: cuerpo || {} };
  }

  async function configuracion(alumno) {
    const r = await pedirJson('/api/v1/pagos/google-play/config?estudiante=' + encodeURIComponent(alumno));
    if (!r.ok || !r.cuerpo.productId) throw new Error('Google Play no está disponible en este momento.');
    return r.cuerpo;
  }

  /** Envía la compra al servidor y activa el plan si Google Play la confirma. */
  async function verificar(alumno, compra) {
    const r = await pedirJson('/api/v1/pagos/google-play/verificar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        estudiante: alumno,
        productId: compra.productIdentifier,
        purchaseToken: compra.transactionId
      })
    });
    if (!r.cuerpo.success) {
      // Google Play ya no reconoce la compra que daba el plan: vuelven los anuncios.
      if (r.cuerpo.revocado) aplicarPlan('EXPLORADOR', null);
      const err = new Error(r.cuerpo.error || 'No se pudo confirmar la compra con Google Play.');
      err.pendiente = !!r.cuerpo.pendiente;
      throw err;
    }
    aplicarPlan(String(r.cuerpo.userPlan || 'PRO').toUpperCase(), r.cuerpo.fechaVencimiento || null);
    try {
      // Con el plan ya guardado en el servidor, se confirma la compra ante Google Play.
      await plugin().acknowledgePurchase({ purchaseToken: compra.transactionId });
    } catch (e) { /* si ya estaba reconocida, no pasa nada */ }
    return r.cuerpo;
  }

  /**
   * Abre la compra de Google Play.
   * @param {'MENSUAL'|'TEMPORADA'} ciclo
   */
  async function comprar(ciclo) {
    if (enCurso) return { ok: false, mensaje: 'Ya hay una compra en curso con Google Play.' };
    if (!esNativo() || !plugin()) {
      return { ok: false, mensaje: 'El pago se hace solo con Google Play. Abre Dante OS desde la app instalada en tu celular Android.' };
    }
    const alumno = estudiante();
    if (!alumno) return { ok: false, mensaje: 'Inicia sesión para comprar con Google Play.' };

    enCurso = true;
    try {
      const cfg = await configuracion(alumno);
      const clave = ciclo === 'TEMPORADA' ? 'TEMPORADA' : 'MENSUAL';
      const compra = await plugin().purchaseProduct({
        productIdentifier: cfg.productId,
        planIdentifier: (cfg.basePlans && cfg.basePlans[clave]) || undefined,
        productType: 'subs',
        appAccountToken: cfg.accountToken || undefined,
        autoAcknowledgePurchases: false
      });
      const res = await verificar(alumno, compra);
      return { ok: true, mensaje: res.mensaje || 'Pago confirmado por Google Play. Ya no verás anuncios.', plan: res.userPlan };
    } catch (e) {
      const texto = String((e && e.message) || e || '');
      if (/cancel/i.test(texto)) return { ok: false, cancelado: true, mensaje: 'Cancelaste la compra en Google Play. No se cobró nada.' };
      if (e && e.pendiente) return { ok: false, pendiente: true, mensaje: e.message };
      return { ok: false, mensaje: texto || 'No se pudo completar la compra con Google Play.' };
    } finally {
      enCurso = false;
    }
  }

  /** Recupera una compra ya hecha en Google Play (reinstalación, otro celular, pago pendiente). */
  async function restaurar(silencioso) {
    if (!esNativo() || !plugin()) {
      return { ok: false, mensaje: 'Solo disponible en la app de Android.' };
    }
    const alumno = estudiante();
    if (!alumno) return { ok: false, mensaje: 'Inicia sesión para restaurar tu compra.' };
    try {
      const cfg = await configuracion(alumno);
      const lista = await plugin().getPurchases({ productType: 'subs', appAccountToken: cfg.accountToken || undefined });
      const compras = (lista && lista.purchases) || [];
      const compra = compras.find((c) => c && c.productIdentifier === cfg.productId && c.transactionId);
      if (!compra) return { ok: false, mensaje: 'No encontramos una compra de Google Play para esta cuenta.' };
      const res = await verificar(alumno, compra);
      return { ok: true, mensaje: res.mensaje || 'Compra restaurada desde Google Play.' };
    } catch (e) {
      return { ok: false, mensaje: silencioso ? '' : String((e && e.message) || 'No se pudo restaurar la compra.') };
    }
  }

  function restaurarAlArrancar() {
    // Siempre se consulta a Google Play al abrir la app: confirma el plan vigente o lo retira si ya no es válido.
    if (!esNativo() || !estudiante()) return;
    restaurar(true);
  }

  window.DanteGooglePlay = { comprar: comprar, restaurar: restaurar };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => window.setTimeout(restaurarAlArrancar, 4000));
  } else {
    window.setTimeout(restaurarAlArrancar, 4000);
  }
})();
