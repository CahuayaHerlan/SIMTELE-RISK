/**
 * SIMTELE-RISK
 * Métodos avanzados:
 * raíces, integración, EDO e interpolación.
 */

const AdvancedMethods = (() => {
    "use strict";

    // =========================================================
    // MÉTODOS DE RAÍCES
    // =========================================================

    function biseccion(f, a, b, tol = 1e-8, maxIter = 200) {
        const historial = [];
        a = Number(a);
        b = Number(b);
        tol = Number(tol);
        maxIter = Math.max(1, Math.floor(Number(maxIter)));

        if (!Number.isFinite(a) || !Number.isFinite(b) || a >= b ||
            !Number.isFinite(tol) || tol <= 0 || !Number.isFinite(maxIter)) {
            throw new Error("Parámetros inválidos para bisección.");
        }

        let fa = f(a);
        let fb = f(b);

        if (!Number.isFinite(fa) || !Number.isFinite(fb)) {
            throw new Error("La función no es finita en los extremos del intervalo.");
        }

        if (Math.abs(fa) <= tol) {
            return { raiz: a, residual: Math.abs(fa), iteraciones: 0, convergio: true, historial };
        }
        if (Math.abs(fb) <= tol) {
            return { raiz: b, residual: Math.abs(fb), iteraciones: 0, convergio: true, historial };
        }
        if (fa * fb > 0) {
            return { raiz: NaN, residual: NaN, iteraciones: 0, convergio: false, historial };
        }

        let anterior = NaN;

        for (let k = 1; k <= maxIter; k++) {
            const m = (a + b) / 2;
            const fm = f(m);

            const delta = Number.isFinite(anterior)
                ? Math.abs(m - anterior)
                : Math.abs(b - a) / 2;

            historial.push({
                iter: k,
                a,
                b,
                raiz: m,
                residual: Math.abs(fm),
                delta
            });

            if (Math.abs(fm) < tol || Math.abs(b - a) / 2 < tol) {
                return {
                    raiz: m,
                    residual: Math.abs(fm),
                    iteraciones: k,
                    convergio: true,
                    historial
                };
            }

            if (fa * fm < 0) {
                b = m;
                fb = fm;
            } else {
                a = m;
                fa = fm;
            }

            anterior = m;
        }

        const raiz = (a + b) / 2;

        return {
            raiz,
            residual: Math.abs(f(raiz)),
            iteraciones: maxIter,
            convergio: false,
            historial
        };
    }

    function newtonRaphson(f, df, x0, tol = 1e-8, maxIter = 100) {
        let x = Number(x0);

        const historial = [];

        for (let k = 1; k <= maxIter; k++) {
            const fx = f(x);
            const dfx = df(x);

            if (!Number.isFinite(fx) || !Number.isFinite(dfx) || Math.abs(dfx) < 1e-14) {
                break;
            }

            const nuevo = x - fx / dfx;

            if (!Number.isFinite(nuevo)) break;

            const delta = Math.abs(nuevo - x);
            const residual = Math.abs(f(nuevo));

            historial.push({
                iter: k,
                raiz: nuevo,
                residual,
                delta
            });

            x = nuevo;

            if (delta < tol && residual < tol * 10) {
                return {
                    raiz: x,
                    residual,
                    iteraciones: k,
                    convergio: true,
                    historial
                };
            }
        }

        return {
            raiz: x,
            residual: Number.isFinite(f(x)) ? Math.abs(f(x)) : NaN,
            iteraciones: historial.length,
            convergio: false,
            historial
        };
    }

    function secante(f, x0, x1, tol = 1e-8, maxIter = 100) {
        let anterior = Number(x0);
        let actual = Number(x1);

        const historial = [];

        for (let k = 1; k <= maxIter; k++) {
            const f0 = f(anterior);
            const f1 = f(actual);

            const denominador = f1 - f0;

            if (!Number.isFinite(denominador) || Math.abs(denominador) < 1e-14) {
                break;
            }

            const nuevo = actual - f1 * (actual - anterior) / denominador;

            if (!Number.isFinite(nuevo)) break;

            const delta = Math.abs(nuevo - actual);
            const residual = Math.abs(f(nuevo));

            historial.push({
                iter: k,
                raiz: nuevo,
                residual,
                delta
            });

            anterior = actual;
            actual = nuevo;

            if (delta < tol && residual < tol * 10) {
                return {
                    raiz: actual,
                    residual,
                    iteraciones: k,
                    convergio: true,
                    historial
                };
            }
        }

        return {
            raiz: actual,
            residual: Number.isFinite(f(actual)) ? Math.abs(f(actual)) : NaN,
            iteraciones: historial.length,
            convergio: false,
            historial
        };
    }

    // =========================================================
    // INTEGRACIÓN NUMÉRICA
    // =========================================================

    function trapecioCompuesto(f, a, b, n) {
        a = Number(a);
        b = Number(b);
        n = Math.floor(Number(n));

        if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a ||
            !Number.isFinite(n) || n < 1) {
            throw new Error("Parámetros inválidos para el trapecio compuesto.");
        }

        const h = (b - a) / n;

        let suma = (f(a) + f(b)) / 2;

        for (let i = 1; i < n; i++) {
            suma += f(a + i * h);
        }

        return {
            valor: suma * h,
            subintervalos: n
        };
    }

    function simpson13Compuesto(f, a, b, n) {
        a = Number(a);
        b = Number(b);
        n = Math.floor(Number(n));

        if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a ||
            !Number.isFinite(n) || n < 2) {
            throw new Error("Parámetros inválidos para Simpson 1/3 compuesto.");
        }

        if (n % 2 !== 0) n++;

        const h = (b - a) / n;

        let suma = f(a) + f(b);

        for (let i = 1; i < n; i++) {
            suma += (i % 2 === 0 ? 2 : 4) * f(a + i * h);
        }

        return {
            valor: (h / 3) * suma,
            subintervalos: n
        };
    }

    function romberg(f, a, b, niveles = 5, tol = 1e-10) {
        a = Number(a);
        b = Number(b);
        niveles = Math.floor(Number(niveles));
        tol = Number(tol);

        if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a ||
            !Number.isFinite(niveles) || niveles < 1 ||
            !Number.isFinite(tol) || tol <= 0) {
            throw new Error("Parámetros inválidos para Romberg.");
        }

        niveles = Math.min(10, niveles);

        const R = Array.from({ length: niveles }, () =>
            Array(niveles).fill(0)
        );

        R[0][0] = (b - a) * (f(a) + f(b)) / 2;

        let convergio = false;
        let usados = 1;

        for (let i = 1; i < niveles; i++) {
            const n = Math.pow(2, i);
            const h = (b - a) / n;

            let suma = 0;

            for (let k = 1; k < n; k += 2) {
                suma += f(a + k * h);
            }

            R[i][0] = 0.5 * R[i - 1][0] + h * suma;

            for (let j = 1; j <= i; j++) {
                const factor = Math.pow(4, j);

                R[i][j] =
                    R[i][j - 1] +
                    (R[i][j - 1] - R[i - 1][j - 1]) /
                    (factor - 1);
            }

            usados = i + 1;

            if (Math.abs(R[i][i] - R[i - 1][i - 1]) < tol) {
                convergio = true;
                break;
            }
        }

        return {
            valor: R[usados - 1][usados - 1],
            subintervalos: Math.pow(2, usados - 1),
            convergio,
            historial: R.slice(0, usados).map((fila, i) => ({
                nivel: i,
                valor: fila[i]
            }))
        };
    }

    function integrarDiscretoTrapecio(valores, h) {
        h = Number(h);

        if (!Array.isArray(valores) || valores.length < 2 ||
            !Number.isFinite(h) || h <= 0 ||
            !valores.every(v => Number.isFinite(Number(v)))) {
            throw new Error("Datos inválidos para integración discreta por trapecio.");
        }

        let suma = (valores[0] + valores[valores.length - 1]) / 2;

        for (let i = 1; i < valores.length - 1; i++) {
            suma += valores[i];
        }

        return suma * h;
    }

    function integrarDiscretoSimpson(valores, h) {
        h = Number(h);

        if (!Array.isArray(valores) || valores.length < 2 ||
            !Number.isFinite(h) || h <= 0 ||
            !valores.every(v => Number.isFinite(Number(v)))) {
            throw new Error("Datos inválidos para integración discreta por Simpson.");
        }

        if (valores.length < 3) {
            return integrarDiscretoTrapecio(valores, h);
        }

        const n = valores.length - 1;
        const nPar = n % 2 === 0 ? n : n - 1;

        let suma = valores[0] + valores[nPar];

        for (let i = 1; i < nPar; i++) {
            suma += (i % 2 === 0 ? 2 : 4) * valores[i];
        }

        let resultado = h * suma / 3;

        // Si queda un intervalo final, integrarlo por trapecio.
        if (nPar < n) {
            resultado += h * (valores[nPar] + valores[nPar + 1]) / 2;
        }

        return resultado;
    }

    // =========================================================
    // ECUACIONES DIFERENCIALES ORDINARIAS
    // =========================================================

    function rk2PuntoMedio(f, y0, t0, tf, h) {
        h = Math.abs(Number(h));

        if (!Number.isFinite(h) || h <= 0 || tf < t0) {
            throw new Error("Parámetros inválidos para RK2.");
        }

        let t = t0;
        let y = [...y0];

        const tiempos = [t];
        const soluciones = [[...y]];

        let pasos = 0;

        while (t < tf - 1e-12 && pasos < 100000) {
            const paso = Math.min(h, tf - t);

            const k1 = f(t, y);

            const mitad = y.map((v, i) =>
                v + paso * k1[i] / 2
            );

            const k2 = f(t + paso / 2, mitad);

            y = y.map((v, i) =>
                v + paso * k2[i]
            );

            t += paso;
            pasos++;

            tiempos.push(t);
            soluciones.push([...y]);
        }

        if (t < tf - 1e-12) {
            throw new Error("RK2 superó el límite de 100000 pasos.");
        }

        return {
            t: tiempos,
            y: soluciones,
            pasos,
            paso: h
        };
    }

    function rk4Clasico(f, y0, t0, tf, h) {
        h = Math.abs(Number(h));

        if (!Number.isFinite(h) || h <= 0 || tf < t0) {
            throw new Error("Parámetros inválidos para RK4.");
        }

        let t = t0;
        let y = [...y0];

        const tiempos = [t];
        const soluciones = [[...y]];

        let pasos = 0;

        while (t < tf - 1e-12 && pasos < 100000) {
            const paso = Math.min(h, tf - t);

            const k1 = f(t, y);

            const y2 = y.map((v, i) =>
                v + paso * k1[i] / 2
            );

            const k2 = f(t + paso / 2, y2);

            const y3 = y.map((v, i) =>
                v + paso * k2[i] / 2
            );

            const k3 = f(t + paso / 2, y3);

            const y4 = y.map((v, i) =>
                v + paso * k3[i]
            );

            const k4 = f(t + paso, y4);

            y = y.map((v, i) =>
                v + (paso / 6) *
                (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])
            );

            t += paso;
            pasos++;

            tiempos.push(t);
            soluciones.push([...y]);
        }

        if (t < tf - 1e-12) {
            throw new Error("RK4 superó el límite de 100000 pasos.");
        }

        return {
            t: tiempos,
            y: soluciones,
            pasos,
            paso: h
        };
    }

    // =========================================================
    // INTERPOLACIÓN DE LAGRANGE
    // =========================================================

    function lagrangeEval(xs, ys, x) {
        if (!Array.isArray(xs) || !Array.isArray(ys) ||
            xs.length < 2 || xs.length !== ys.length ||
            !Number.isFinite(Number(x)) ||
            !xs.every(v => Number.isFinite(Number(v))) ||
            !ys.every(v => Number.isFinite(Number(v)))) {
            throw new Error("Datos inválidos para interpolación de Lagrange.");
        }

        let resultado = 0;

        for (let i = 0; i < xs.length; i++) {
            let termino = ys[i];

            for (let j = 0; j < xs.length; j++) {
                if (i !== j) {
                    const denominador = xs[i] - xs[j];

                    if (Math.abs(denominador) < 1e-14) {
                        throw new Error("Existen nodos repetidos.");
                    }

                    termino *= (x - xs[j]) / denominador;
                }
            }

            resultado += termino;
        }

        return resultado;
    }

    // =========================================================
    // NEWTON POR DIFERENCIAS DIVIDIDAS
    // =========================================================

    function newtonTablaDifDiv(xs, ys) {
        if (!Array.isArray(xs) || !Array.isArray(ys) ||
            xs.length < 2 || xs.length !== ys.length ||
            !xs.every(v => Number.isFinite(Number(v))) ||
            !ys.every(v => Number.isFinite(Number(v)))) {
            throw new Error("Datos inválidos para diferencias divididas de Newton.");
        }

        const n = xs.length;

        const tabla = Array.from({ length: n }, () =>
            Array(n).fill(0)
        );

        for (let i = 0; i < n; i++) {
            tabla[i][0] = ys[i];
        }

        for (let j = 1; j < n; j++) {
            for (let i = 0; i < n - j; i++) {
                const denominador = xs[i + j] - xs[i];

                if (Math.abs(denominador) < 1e-14) {
                    throw new Error("Existen nodos repetidos.");
                }

                tabla[i][j] =
                    (tabla[i + 1][j - 1] - tabla[i][j - 1]) /
                    denominador;
            }
        }

        return Array.from({ length: n }, (_, i) => tabla[0][i]);
    }

    function newtonEval(xs, coeficientes, x) {
        if (!Array.isArray(xs) || !Array.isArray(coeficientes) ||
            xs.length === 0 || xs.length !== coeficientes.length ||
            !Number.isFinite(Number(x)) ||
            !xs.every(v => Number.isFinite(Number(v))) ||
            !coeficientes.every(v => Number.isFinite(Number(v)))) {
            throw new Error("Datos inválidos para evaluar el polinomio de Newton.");
        }

        let resultado = coeficientes[coeficientes.length - 1];

        for (let i = coeficientes.length - 2; i >= 0; i--) {
            resultado =
                coeficientes[i] +
                (x - xs[i]) * resultado;
        }

        return resultado;
    }

    // =========================================================
    // SPLINES CÚBICOS NATURALES
    // =========================================================

    function splineCubicoNatural(xs, ys) {
        if (!Array.isArray(xs) || !Array.isArray(ys)) {
            throw new Error("Los nodos y valores deben ser arreglos.");
        }

        const n = xs.length;

        if (n < 3 || ys.length !== n ||
            !xs.every(v => Number.isFinite(Number(v))) ||
            !ys.every(v => Number.isFinite(Number(v)))) {
            throw new Error("Se necesitan al menos tres nodos finitos y vectores de igual longitud.");
        }

        const h = [];

        for (let i = 0; i < n - 1; i++) {
            const distancia = xs[i + 1] - xs[i];

            if (distancia <= 0) {
                throw new Error("Los nodos deben estar ordenados.");
            }

            h.push(distancia);
        }

        const alpha = Array(n).fill(0);

        for (let i = 1; i < n - 1; i++) {
            alpha[i] =
                3 * (ys[i + 1] - ys[i]) / h[i] -
                3 * (ys[i] - ys[i - 1]) / h[i - 1];
        }

        const l = Array(n).fill(0);
        const mu = Array(n).fill(0);
        const z = Array(n).fill(0);

        const c = Array(n).fill(0);
        const b = Array(n - 1).fill(0);
        const d = Array(n - 1).fill(0);

        l[0] = 1;

        for (let i = 1; i < n - 1; i++) {
            l[i] =
                2 * (xs[i + 1] - xs[i - 1]) -
                h[i - 1] * mu[i - 1];

            if (Math.abs(l[i]) < 1e-14) {
                throw new Error("Sistema singular en spline.");
            }

            mu[i] = h[i] / l[i];

            z[i] =
                (alpha[i] - h[i - 1] * z[i - 1]) /
                l[i];
        }

        l[n - 1] = 1;
        c[n - 1] = 0;

        for (let j = n - 2; j >= 0; j--) {
            c[j] = z[j] - mu[j] * c[j + 1];

            b[j] =
                (ys[j + 1] - ys[j]) / h[j] -
                h[j] * (c[j + 1] + 2 * c[j]) / 3;

            d[j] = (c[j + 1] - c[j]) / (3 * h[j]);
        }

        return function (x) {
            x = Number(x);

            if (!Number.isFinite(x) || x < xs[0] || x > xs[n - 1]) {
                throw new Error("El punto de evaluación está fuera del intervalo de interpolación.");
            }

            let i = n - 2;

            for (let j = 0; j < n - 1; j++) {
                if (x >= xs[j] && x <= xs[j + 1]) {
                    i = j;
                    break;
                }
            }

            const dx = x - xs[i];

            return (
                ys[i] +
                b[i] * dx +
                c[i] * dx * dx +
                d[i] * dx * dx * dx
            );
        };
    }

    return {
        biseccion,
        newtonRaphson,
        secante,

        trapecioCompuesto,
        simpson13Compuesto,
        romberg,

        integrarDiscretoTrapecio,
        integrarDiscretoSimpson,

        rk2PuntoMedio,
        rk4Clasico,

        lagrangeEval,
        newtonTablaDifDiv,
        newtonEval,
        splineCubicoNatural
    };

})();
