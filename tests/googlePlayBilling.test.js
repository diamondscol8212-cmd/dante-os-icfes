import assert from 'node:assert';
import { evaluarSuscripcion, tokenCuentaPlay, PLAY_PRODUCT_ID } from '../src/services/googlePlayBilling.js';
import { planDesdeFila } from '../src/services/planService.js';

const ahora = Date.parse('2026-12-01T00:00:00Z');
const futuro = '2027-01-01T00:00:00Z';
const pasado = '2026-11-01T00:00:00Z';
const respuesta = (estado, expiry, productId = PLAY_PRODUCT_ID, extra = {}) => ({
  subscriptionState: estado,
  lineItems: [{ productId, expiryTime: expiry, offerDetails: { basePlanId: 'mensual' } }],
  ...extra
});

// Activa y vigente: da derecho a quitar anuncios.
assert.strictEqual(evaluarSuscripcion(respuesta('SUBSCRIPTION_STATE_ACTIVE', futuro), ahora).ok, true);
// Periodo de gracia: sigue vigente.
assert.strictEqual(evaluarSuscripcion(respuesta('SUBSCRIPTION_STATE_IN_GRACE_PERIOD', futuro), ahora).ok, true);
// Cancelada pero paga hasta la fecha: vigente hasta que venza.
assert.strictEqual(evaluarSuscripcion(respuesta('SUBSCRIPTION_STATE_CANCELED', futuro), ahora).ok, true);
assert.strictEqual(evaluarSuscripcion(respuesta('SUBSCRIPTION_STATE_CANCELED', pasado), ahora).ok, false);
// Vencida, en pausa o retenida: no.
assert.strictEqual(evaluarSuscripcion(respuesta('SUBSCRIPTION_STATE_EXPIRED', pasado), ahora).ok, false);
assert.strictEqual(evaluarSuscripcion(respuesta('SUBSCRIPTION_STATE_ON_HOLD', futuro), ahora).ok, false);
assert.strictEqual(evaluarSuscripcion(respuesta('SUBSCRIPTION_STATE_PAUSED', futuro), ahora).ok, false);
// Pago pendiente: no activa, pero se informa como pendiente.
assert.strictEqual(evaluarSuscripcion(respuesta('SUBSCRIPTION_STATE_PENDING', futuro), ahora).motivo, 'pago_pendiente');
// Otro producto, o respuesta vacía: no.
assert.strictEqual(evaluarSuscripcion(respuesta('SUBSCRIPTION_STATE_ACTIVE', futuro, 'otro_producto'), ahora).ok, false);
assert.strictEqual(evaluarSuscripcion({}, ahora).ok, false);
assert.strictEqual(evaluarSuscripcion(null, ahora).ok, false);

// El token de cuenta es opaco, estable y cabe en los 64 caracteres de Google Play.
assert.strictEqual(tokenCuentaPlay('ana'), tokenCuentaPlay('ana'));
assert.notStrictEqual(tokenCuentaPlay('ana'), tokenCuentaPlay('luis'));
assert.ok(tokenCuentaPlay('ana').length <= 64);
assert.ok(!tokenCuentaPlay('ana').includes('ana@'));

// El plan guardado respeta el vencimiento.
assert.strictEqual(planDesdeFila({ plan: 'PRO', mision_activa: { plan_vencimiento: '2999-01-01T00:00:00Z' } }).esPro, true);
const vencido = planDesdeFila({ plan: 'PRO', mision_activa: { plan_vencimiento: '2000-01-01T00:00:00Z' } });
assert.strictEqual(vencido.esPro, false);
assert.strictEqual(vencido.plan, 'EXPLORADOR');
assert.strictEqual(planDesdeFila({ plan: 'EXPLORADOR' }).esPro, false);
assert.strictEqual(planDesdeFila(null).plan, 'EXPLORADOR');

console.log('googlePlayBilling OK');
process.exit(0);
