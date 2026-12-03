// Rutas de Google Play Billing (único medio de pago de la app).
import express from 'express';
import { optionalToken } from '../middleware.js';
import { estudianteDesdeRequest } from '../services/expedienteEstudiante.js';
import {
  PLAY_PRODUCT_ID,
  PLAY_BASE_PLANS,
  tokenCuentaPlay,
  verificarYActivar
} from '../services/googlePlayBilling.js';

const router = express.Router();

// Producto y plan base que debe comprar la app, más el identificador opaco de la cuenta.
router.get('/google-play/config', optionalToken, (req, res) => {
  const alias = estudianteDesdeRequest(req, {
    studentId: req.query.estudiante || req.query.studentId
  });
  return res.json({
    success: true,
    productId: PLAY_PRODUCT_ID,
    basePlans: PLAY_BASE_PLANS,
    accountToken: alias ? tokenCuentaPlay(alias) : null
  });
});

// La app envía el token de compra; el servidor lo confirma con Google y activa el plan.
router.post('/google-play/verificar', optionalToken, async (req, res) => {
  try {
    const cuerpo = req.body || {};
    const alias = estudianteDesdeRequest(req, cuerpo);
    const { status, body } = await verificarYActivar(alias, cuerpo.productId, cuerpo.purchaseToken);
    return res.status(status).json(body);
  } catch (err) {
    return res.status(500).json({ success: false, error: 'No se pudo verificar la compra.' });
  }
});

export default router;
