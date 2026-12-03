/**
 * Anuncios de tienda (AdMob / Play · App Store).
 * En nativo muestra interstitial de Google; en web usa el modal de pausa.
 * Producción: configurado con los IDs reales de AdMob (Android).
 * El plan de pago (DantePlanSala.esPago) omite por completo estos avisos.
 */
(function () {
  const REAL_APP_ID = 'ca-app-pub-3597677114933435~8597453850';
  const REAL_INTERSTITIAL_ID = 'ca-app-pub-3597677114933435/3780241448';

  let listo = false;
  let iniciando = null;

  function esNativo() {
    try {
      return !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
    } catch (e) {
      return false;
    }
  }

  function idInterstitial() {
    return String(window.DANTE_ADMOB_INTERSTITIAL || REAL_INTERSTITIAL_ID);
  }

  function idApp() {
    return String(window.DANTE_ADMOB_APP_ID || REAL_APP_ID);
  }

  function usandoPrueba() {
    const app = idApp();
    const interstitial = idInterstitial();
    if (!app || !interstitial) return false;
    return app.indexOf('3940256099942544') >= 0 || interstitial.indexOf('3940256099942544') >= 0;
  }

  async function plugin() {
    try {
      const mod = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AdMob;
      if (mod) return mod;
    } catch (e) {}
    try {
      const m = await import('@capacitor-community/admob');
      return m && (m.AdMob || m.default);
    } catch (e) {
      return null;
    }
  }

  async function inicializar() {
    if (listo) return true;
    if (!esNativo()) return false;
    if (iniciando) return iniciando;
    iniciando = (async () => {
      const admob = await plugin();
      if (!admob || typeof admob.initialize !== 'function') return false;
      // Con IDs reales: initializeForTesting pasa a false solo.
      await admob.initialize({
        requestTrackingAuthorization: true,
        testingDevices: [],
        initializeForTesting: usandoPrueba()
      });
      listo = true;
      return true;
    })().catch(() => false);
    return iniciando;
  }

  function modalWeb(seguir, rotulo) {
    const modal = document.getElementById('modalAnuncioEntreTests');
    const btn = document.getElementById('btnCerrarAnuncioEntreTests');
    if (!modal || !btn) {
      if (typeof seguir === 'function') seguir();
      return;
    }
    let cerrado = false;
    const cerrar = () => {
      if (cerrado) return;
      cerrado = true;
      modal.style.display = 'none';
      if (typeof seguir === 'function') seguir();
    };
    btn.disabled = true;
    btn.textContent = 'Cargando anuncio de la tienda…';
    const sub = document.getElementById('txtAnuncioEntreTests');
    if (sub) {
      sub.textContent = 'Entre bloques aparece un aviso breve de la tienda. El plan de pago solo quita estos avisos.';
    }
    modal.style.display = 'flex';
    window.setTimeout(() => {
      btn.disabled = false;
      btn.textContent = rotulo || 'Continuar al bloque';
      btn.onclick = cerrar;
    }, 2500);
  }

  function esPagoFallback() {
    try {
      if (window.DantePlanSala && typeof window.DantePlanSala.esPago === 'function') {
        return window.DantePlanSala.esPago();
      }
      const p = String(localStorage.getItem('dante_plan') || localStorage.getItem('dante_user_plan') || localStorage.getItem('dante_plan_tier') || '').toUpperCase();
      return p.includes('PRO') || p.includes('SUPER') || p.includes('MASTER') || p.includes('SIN_ADS') || p.includes('NO_ADS');
    } catch (e) {
      return false;
    }
  }

  async function mostrarInterstitial(seguir, rotulo) {
    if (typeof seguir !== 'function') return;
    // Plan de pago: nunca mostrar anuncio (doble seguro; DantePlanSala también omite).
    if (esPagoFallback()) {
      seguir();
      return;
    }
    const ok = await inicializar();
    if (!ok) {
      modalWeb(seguir, rotulo);
      return;
    }
    const admob = await plugin();
    try {
      await admob.prepareInterstitial({
        adId: idInterstitial(),
        isTesting: usandoPrueba()
      });
      await admob.showInterstitial();
      seguir();
    } catch (e) {
      modalWeb(seguir, rotulo);
    }
  }

  window.DanteAds = {
    esNativo: esNativo,
    inicializar: inicializar,
    mostrarEntreBloques: mostrarInterstitial,
    appId: idApp,
    interstitialId: idInterstitial,
    usandoIdsDePrueba: usandoPrueba
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { inicializar(); });
  } else {
    inicializar();
  }
})();
