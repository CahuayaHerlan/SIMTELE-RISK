/**
 * SIMTELE-RISK
 * Teoría de errores y análisis numérico.
 */

const ErrorEngine = (() => {
    "use strict";

    function fmt(valor, decimales = 6) {
        const n = Number(valor);

        if (!Number.isFinite(n)) {
            return "No definido";
        }

        if (Math.abs(n) !== 0 && (Math.abs(n) >= 1e7 || Math.abs(n) < 1e-5)) {
            return n.toExponential(4);
        }

        return n.toFixed(decimales);
    }

    function evaluarEscalar(aprox, referencia, residual = null) {
        const a = Number(aprox);
        const r = Number(referencia);

        if (!Number.isFinite(a) || !Number.isFinite(r)) {
            return {
                e_abs: NaN,
                e_rel: NaN,
                e_pct: NaN,
                e_rel_str: "No definido",
                e_pct_str: "No definido",
                residual: residual
            };
        }

        const eAbs = Math.abs(r - a);

        // No dividir entre cero.
        const eRel = Math.abs(r) > 1e-14
            ? eAbs / Math.abs(r)
            : null;

        const ePct = eRel === null ? null : eRel * 100;

        return {
            e_abs: eAbs,
            e_rel: eRel,
            e_pct: ePct,

            e_rel_str: eRel === null ? "No definido" : fmt(eRel),
            e_pct_str: ePct === null ? "No definido" : fmt(ePct) + "%",

            residual: residual === null ? null : Math.abs(Number(residual))
        };
    }

    function evaluarVector(aprox, referencia, A = null, b = null) {
        let suma = 0;
        let sumaRef = 0;

        for (let i = 0; i < referencia.length; i++) {
            const diferencia = Number(referencia[i]) - Number(aprox[i]);

            suma += diferencia * diferencia;
            sumaRef += Number(referencia[i]) * Number(referencia[i]);
        }

        const eAbs = Math.sqrt(suma);
        const normaRef = Math.sqrt(sumaRef);

        const eRel = normaRef > 1e-14
            ? eAbs / normaRef
            : null;

        let residual = null;

        if (A && b) {
            residual = 0;

            for (let i = 0; i < A.length; i++) {
                let ax = 0;

                for (let j = 0; j < aprox.length; j++) {
                    ax += A[i][j] * aprox[j];
                }

                residual += Math.pow(b[i] - ax, 2);
            }

            residual = Math.sqrt(residual);
        }

        return {
            e_abs: eAbs,
            e_rel: eRel,
            e_pct: eRel === null ? null : eRel * 100,

            e_rel_str: eRel === null ? "No definido" : fmt(eRel),
            e_pct_str: eRel === null ? "No definido" : fmt(eRel * 100) + "%",

            residual
        };
    }

    function normaInfMatriz(A) {
        let mayor = 0;

        for (let i = 0; i < A.length; i++) {
            let suma = 0;

            for (let j = 0; j < A[i].length; j++) {
                suma += Math.abs(A[i][j]);
            }

            mayor = Math.max(mayor, suma);
        }

        return mayor;
    }

    function inversaMatriz(A) {
        const n = A.length;

        const M = A.map((fila, i) => [
            ...fila,
            ...Array.from({ length: n }, (_, j) => i === j ? 1 : 0)
        ]);

        for (let i = 0; i < n; i++) {
            let pivote = i;

            for (let j = i + 1; j < n; j++) {
                if (Math.abs(M[j][i]) > Math.abs(M[pivote][i])) {
                    pivote = j;
                }
            }

            if (Math.abs(M[pivote][i]) < 1e-14) {
                return null;
            }

            [M[i], M[pivote]] = [M[pivote], M[i]];

            const divisor = M[i][i];

            for (let j = 0; j < 2 * n; j++) {
                M[i][j] /= divisor;
            }

            for (let k = 0; k < n; k++) {
                if (k === i) continue;

                const factor = M[k][i];

                for (let j = 0; j < 2 * n; j++) {
                    M[k][j] -= factor * M[i][j];
                }
            }
        }

        return M.map(fila => fila.slice(n));
    }

    function numeroCondicionInf(A) {
        const inv = inversaMatriz(A);

        if (!inv) {
            return Infinity;
        }

        return normaInfMatriz(A) * normaInfMatriz(inv);
    }

    function analizarSensibilidad(salidaOriginal, salidaPerturbada, perturbacionRelativa) {
        const cambioSalidaAbs = Math.abs(
            salidaPerturbada - salidaOriginal
        );

        const cambioSalidaRel = Math.abs(salidaOriginal) > 1e-14
            ? cambioSalidaAbs / Math.abs(salidaOriginal)
            : null;

        const factorAmplificacion = perturbacionRelativa > 0 && cambioSalidaRel !== null
            ? cambioSalidaRel / perturbacionRelativa
            : null;

        return {
            cambioSalidaAbs,
            cambioSalidaRel,
            factorAmplificacion
        };
    }

    return {
        fmt,
        evaluarEscalar,
        evaluarVector,
        numeroCondicionInf,
        analizarSensibilidad
    };

})();
