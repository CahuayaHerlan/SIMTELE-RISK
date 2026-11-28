/**
 * SIMTELE-RISK
 * Métodos para sistemas de ecuaciones lineales.
 */

const LinearSolvers = (() => {
    "use strict";

    function copiarMatriz(A) {
        return A.map(fila => [...fila]);
    }

    function normaVector(v) {
        let suma = 0;

        for (let i = 0; i < v.length; i++) {
            suma += v[i] * v[i];
        }

        return Math.sqrt(suma);
    }

    function residuo(A, x, b) {
        const r = [];

        for (let i = 0; i < A.length; i++) {
            let suma = 0;

            for (let j = 0; j < x.length; j++) {
                suma += A[i][j] * x[j];
            }

            r.push(b[i] - suma);
        }

        return normaVector(r);
    }

    function productoPunto(a, b) {
        let suma = 0;

        for (let i = 0; i < a.length; i++) {
            suma += a[i] * b[i];
        }

        return suma;
    }

    function productoMatrizVector(A, x) {
        return A.map(fila => productoPunto(fila, x));
    }

    // ---------------------------------------------------------
    // FACTORIZACIÓN LU CON PIVOTEO PARCIAL
    // ---------------------------------------------------------

    function factorizacionLU(A, b) {
        const n = A.length;

        const M = copiarMatriz(A);
        const L = Array.from({ length: n }, (_, i) =>
            Array.from({ length: n }, (_, j) => i === j ? 1 : 0)
        );

        const P = Array.from({ length: n }, (_, i) => i);

        for (let k = 0; k < n; k++) {
            let pivote = k;

            for (let i = k + 1; i < n; i++) {
                if (Math.abs(M[i][k]) > Math.abs(M[pivote][k])) {
                    pivote = i;
                }
            }

            if (Math.abs(M[pivote][k]) < 1e-14) {
                return {
                    x: Array(n).fill(NaN),
                    convergio: false,
                    historial: []
                };
            }

            if (pivote !== k) {
                [M[k], M[pivote]] = [M[pivote], M[k]];
                [P[k], P[pivote]] = [P[pivote], P[k]];

                for (let j = 0; j < k; j++) {
                    [L[k][j], L[pivote][j]] =
                        [L[pivote][j], L[k][j]];
                }
            }

            for (let i = k + 1; i < n; i++) {
                const factor = M[i][k] / M[k][k];

                L[i][k] = factor;

                for (let j = k; j < n; j++) {
                    M[i][j] -= factor * M[k][j];
                }
            }
        }

        const y = Array(n).fill(0);
        const x = Array(n).fill(0);

        // Sustitución hacia adelante: Ly = Pb.
        for (let i = 0; i < n; i++) {
            let suma = b[P[i]];

            for (let j = 0; j < i; j++) {
                suma -= L[i][j] * y[j];
            }

            y[i] = suma;
        }

        // Sustitución hacia atrás: Ux = y.
        for (let i = n - 1; i >= 0; i--) {
            let suma = y[i];

            for (let j = i + 1; j < n; j++) {
                suma -= M[i][j] * x[j];
            }

            x[i] = suma / M[i][i];
        }

        return {
            x,
            convergio: x.every(Number.isFinite),
            iteraciones: n,
            residual: residuo(A, x, b),
            historial: []
        };
    }

    // ---------------------------------------------------------
    // JACOBI
    // ---------------------------------------------------------

    function jacobi(A, b, tol = 1e-8, maxIter = 500) {
        const n = A.length;

        let x = Array(n).fill(0);
        const historial = [];

        for (let k = 1; k <= maxIter; k++) {
            const nuevo = Array(n).fill(0);

            for (let i = 0; i < n; i++) {
                if (Math.abs(A[i][i]) < 1e-14) {
                    return {
                        x,
                        iteraciones: k,
                        convergio: false,
                        historial
                    };
                }

                let suma = b[i];

                for (let j = 0; j < n; j++) {
                    if (j !== i) {
                        suma -= A[i][j] * x[j];
                    }
                }

                nuevo[i] = suma / A[i][i];
            }

            const diferencia = normaVector(
                nuevo.map((v, i) => v - x[i])
            );

            const res = residuo(A, nuevo, b);

            historial.push({
                iter: k,
                residual: res,
                diferencia
            });

            x = nuevo;

            if (diferencia < tol && res < tol * 10) {
                return {
                    x,
                    iteraciones: k,
                    convergio: true,
                    residual: res,
                    historial
                };
            }

            if (!x.every(Number.isFinite)) break;
        }

        return {
            x,
            iteraciones: historial.length,
            convergio: false,
            residual: residuo(A, x, b),
            historial
        };
    }

    // ---------------------------------------------------------
    // GAUSS-SEIDEL
    // ---------------------------------------------------------

    function gaussSeidel(A, b, tol = 1e-8, maxIter = 500) {
        const n = A.length;

        let x = Array(n).fill(0);
        const historial = [];

        for (let k = 1; k <= maxIter; k++) {
            const anterior = [...x];

            for (let i = 0; i < n; i++) {
                if (Math.abs(A[i][i]) < 1e-14) {
                    return {
                        x,
                        iteraciones: k,
                        convergio: false,
                        historial
                    };
                }

                let suma = b[i];

                for (let j = 0; j < n; j++) {
                    if (j !== i) {
                        suma -= A[i][j] * x[j];
                    }
                }

                x[i] = suma / A[i][i];
            }

            const diferencia = normaVector(
                x.map((v, i) => v - anterior[i])
            );

            const res = residuo(A, x, b);

            historial.push({
                iter: k,
                residual: res,
                diferencia
            });

            if (diferencia < tol && res < tol * 10) {
                return {
                    x,
                    iteraciones: k,
                    convergio: true,
                    residual: res,
                    historial
                };
            }

            if (!x.every(Number.isFinite)) break;
        }

        return {
            x,
            iteraciones: historial.length,
            convergio: false,
            residual: residuo(A, x, b),
            historial
        };
    }

    // ---------------------------------------------------------
    // GRADIENTE CONJUGADO
    // Requiere matriz simétrica definida positiva.
    // ---------------------------------------------------------

    function gradienteConjugado(A, b, tol = 1e-8, maxIter = 500) {
        const n = A.length;

        let x = Array(n).fill(0);

        let r = b.map((v, i) =>
            v - productoMatrizVector(A, x)[i]
        );

        let p = [...r];

        let rr = productoPunto(r, r);

        const historial = [];

        for (let k = 1; k <= Math.min(maxIter, n * 20); k++) {
            const Ap = productoMatrizVector(A, p);

            const denominador = productoPunto(p, Ap);

            if (denominador <= 1e-20) {
                break;
            }

            const alpha = rr / denominador;

            x = x.map((v, i) => v + alpha * p[i]);

            const nuevoR = r.map((v, i) => v - alpha * Ap[i]);

            const nuevoRR = productoPunto(nuevoR, nuevoR);

            const res = Math.sqrt(nuevoRR);

            historial.push({
                iter: k,
                residual: res
            });

            if (res < tol) {
                return {
                    x,
                    iteraciones: k,
                    convergio: true,
                    residual: res,
                    historial
                };
            }

            const beta = nuevoRR / rr;

            p = nuevoR.map((v, i) => v + beta * p[i]);

            r = nuevoR;
            rr = nuevoRR;
        }

        return {
            x,
            iteraciones: historial.length,
            convergio: false,
            residual: residuo(A, x, b),
            historial
        };
    }

    return {
        factorizacionLU,
        jacobi,
        gaussSeidel,
        gradienteConjugado
    };

})();
