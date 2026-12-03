// src/services/planService.js - Centralized Security & Plan Verification Service (Dante OS Enterprise)
import { supabase } from '../../supabaseClient.js';

/**
 * Plan efectivo a partir de una fila de progreso_estudiantes ({ plan, mision_activa }).
 * Aplica la fecha de vencimiento (plan_vencimiento) guardada al confirmar Google Play.
 * @returns {{ plan: string, esPro: boolean, expirado: boolean, fechaVencimiento: string|null }}
 */
export function planDesdeFila(fila) {
    const cand = String((fila && fila.plan) || 'EXPLORADOR').toUpperCase().trim();
    const esPro = cand.includes('PRO') || cand.includes('SUPER') || cand.includes('MASTER') || cand.includes('SIN_ADS') || cand.includes('NO_ADS');
    if (!esPro) return { plan: 'EXPLORADOR', esPro: false, expirado: false, fechaVencimiento: null };
    const venc = (fila && fila.mision_activa && fila.mision_activa.plan_vencimiento) || null;
    if (venc) {
        const t = new Date(venc).getTime();
        if (!isNaN(t) && Date.now() > t) return { plan: 'EXPLORADOR', esPro: false, expirado: true, fechaVencimiento: venc };
    }
    return {
        plan: cand.includes('SUPER') ? 'SUPER_PRO' : (cand.includes('SIN_ADS') || cand.includes('NO_ADS') ? cand : 'PRO'),
        esPro: true,
        expirado: false,
        fechaVencimiento: venc
    };
}

/**
 * Verfica y retorna el plan validado y seguro del estudiante.
 * Comprueba tanto el token JWT / BD como la fecha de vencimiento.
 * 
 * @param {Object} req - Objeto Express Request
 * @param {string} studentIdClean - Identificador saneado del estudiante
 * @returns {Promise<{ plan: string, esPro: boolean, expirado: boolean, fechaVencimiento: string|null }>}
 */
export async function verificarPlanEstudianteSeguro(req, studentIdClean = null) {
    let planCandidato = 'EXPLORADOR';
    let fechaVencimiento = null;

    // 1. Extraer identificador del estudiante si no viene provisto
    const student = studentIdClean || req.user?.id || req.user?.email || req.body?.studentId || req.body?.student_id || 'estudiante_invitado';
    const cleanId = String(student).toLowerCase().trim().split('@')[0].replace(/[^a-z0-9_-]/g, '').slice(0, 80);

    // 2. Si el usuario viene autenticado en JWT req.user
    let planEnJwt = false;
    if (req.user) {
        if (req.user.user_plan || req.user.plan) {
            planCandidato = String(req.user.user_plan || req.user.plan).toUpperCase().trim();
            planEnJwt = true;
        }
        if (req.user.plan_vencimiento) {
            fechaVencimiento = req.user.plan_vencimiento;
        }
    }

    // 3. Consultar la base de datos Supabase si no se determinó en el JWT
    if (!planEnJwt && cleanId !== 'estudiante_invitado' && cleanId !== 'estudiante_demo') {
        try {
            let timer;
            const dbPromise = Promise.all([
                supabase
                    .from('progreso_estudiantes')
                    .select('plan, mision_activa')
                    .eq('estudiante', cleanId)
                    .eq('materia', 'saber_11')
                    .maybeSingle(),
                supabase
                    .from('usuarios')
                    .select('arquetipo')
                    .eq('document_id', cleanId)
                    .maybeSingle()
            ]);

            const timeoutPromise = new Promise(resolve => {
                timer = setTimeout(() => resolve([null, null]), 800);
                if (timer && typeof timer.unref === 'function') timer.unref();
            });

            const [progRes, usrRes] = await Promise.race([
                dbPromise.then(res => { clearTimeout(timer); return res; }).catch(() => [null, null]),
                timeoutPromise
            ]);

            const progData = progRes && progRes.data;
            const usrData = usrRes && usrRes.data;
            if (progData && progData.plan) {
                planCandidato = String(progData.plan).toUpperCase().trim();
                const venc = progData.mision_activa && progData.mision_activa.plan_vencimiento;
                if (venc) fechaVencimiento = venc;
            } else if (usrData && usrData.arquetipo && usrData.arquetipo.startsWith('PLAN_')) {
                planCandidato = usrData.arquetipo.includes('SUPER') ? 'SUPER_PRO' : 'PRO';
            }
        } catch (e) {
            console.warn("⚠️ [PLAN SERVICE]: No se pudo consultar plan en DB para:", cleanId, e.message);
        }
    }

    // 4. El plan solo sale de la base. No elevar por headers/body del cliente.

    // 5. Sanitizar candidato
    const candUpper = String(planCandidato).toUpperCase().trim();
    const esProCandidato = candUpper.includes('PRO') || candUpper.includes('SUPER') || candUpper.includes('MASTER') || candUpper.includes('SIN_ADS') || candUpper.includes('NO_ADS');

    if (!esProCandidato) {
        return { plan: 'EXPLORADOR', esPro: false, expirado: false, fechaVencimiento: null };
    }

    // 6. Validar vigencia por fecha de vencimiento si existe
    if (fechaVencimiento) {
        const expTime = new Date(fechaVencimiento).getTime();
        if (!isNaN(expTime) && Date.now() > expTime) {
            // Plan VENCIDO -> Revertir automáticamente a FREE / EXPLORADOR
            return {
                plan: 'EXPLORADOR',
                esPro: false,
                expirado: true,
                fechaVencimiento
            };
        }
    }

    return {
        plan: candUpper.includes('SUPER') ? 'SUPER_PRO' : (candUpper.includes('SIN_ADS') || candUpper.includes('NO_ADS') ? candUpper : 'PRO'),
        esPro: true,
        expirado: false,
        fechaVencimiento
    };
}
