/**
 * SIMTELE-RISK
 * Controlador principal (versión corregida del Módulo 4).
 *
 * Módulos:
 * 1. Detención de emergencia.
 * 2. Deterioro mecánico.
 * 3. Oscilaciones por viento.
 * 4. Reconstrucción de señales (autocontenido: interpolación y bisección locales).
 *
 * Requiere:
 * datos.js, errores.js, metodos.js,
 * metodos_avanzados.js y database.js.
 */

const App = (() => {
    "use strict";

    let moduloActual = "detencion";
    let escenarioActual = "NORMAL";
    let paramsActuales = {};

    let ultimaEjecucion = null;

    let chart1Instance = null;
    let chart2Instance = null;

    const ESCENARIOS = ["NORMAL", "ESTRES", "MAL_CONDICIONADO"];

    const MODULOS = () => SIMTELE_DATA.modulos;

    // =========================================================
    // UTILIDADES
    // =========================================================

    function elemento(id) {
        return document.getElementById(id);
    }

    function limitar(valor, minimo, maximo) {
        return Math.max(minimo, Math.min(maximo, valor));
    }

    function copiar(objeto) {
        return JSON.parse(JSON.stringify(objeto));
    }

    function fmt(valor, decimales = 6) {
        return ErrorEngine.fmt(valor, decimales);
    }

    function moduloPorId(id) {
        return MODULOS().find(m => m.id === id);
    }

    function mostrarAlerta(mensaje, tipo = "warning") {
        const banner = elemento("validation-banner");
        if (!banner) return;

        banner.textContent = mensaje;
        banner.className = tipo === "ok"
            ? "alert-banner ok"
            : "alert-banner";
    }

    function ocultarAlerta() {
        const banner = elemento("validation-banner");
        if (banner) {
            banner.textContent = "";
            banner.className = "alert-banner hidden";
        }
    }

    function esFinito(v) {
        return v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
    }

    function crearFila(nombre, aprox, referencia, residual, iteraciones, convergio) {
        let ev = null;

        if (esFinito(aprox) && esFinito(referencia)) {
            try {
                ev = ErrorEngine.evaluarEscalar(
                    Number(aprox),
                    Number(referencia),
                    residual
                );
            } catch (e) {
                ev = null;
            }
        }

        return {
            nombre: nombre,

            aprox: esFinito(aprox) ? fmt(Number(aprox)) : "—",
            ref: esFinito(referencia) ? fmt(Number(referencia)) : "—",

            e_abs: ev ? fmt(ev.e_abs) : "—",
            e_rel: ev ? ev.e_rel_str : "—",
            e_pct: ev ? ev.e_pct_str : "—",

            residual: esFinito(residual) ? fmt(Number(residual)) : "—",

            iterStr: String(iteraciones),

            ok: Boolean(convergio) && esFinito(aprox) && esFinito(referencia)
        };
    }

    function crearFilaVector(nombre, solucion, referencia, A, b, iteraciones, convergio) {
        const ev = ErrorEngine.evaluarVector(solucion, referencia, A, b);

        return {
            nombre,

            aprox: solucion.map((v, i) => `x${i + 1}=${fmt(v, 4)}`).join(", "),
            ref: referencia.map((v, i) => `x${i + 1}=${fmt(v, 4)}`).join(", "),

            e_abs: fmt(ev.e_abs),
            e_rel: ev.e_rel_str,
            e_pct: ev.e_pct_str,
            residual: fmt(ev.residual),

            iterStr: String(iteraciones),

            ok: Boolean(convergio) && solucion.every(Number.isFinite)
        };
    }

    function encontrarIntervaloRaiz(f, a, b, divisiones = 500) {
        const paso = (b - a) / divisiones;
        const tolerancia = 1e-12;

        let xAnterior = a;
        let fAnterior = f(a);

        for (let i = 1; i <= divisiones; i++) {
            const x = a + paso * i;
            const fx = f(x);

            if (!Number.isFinite(fx)) {
                xAnterior = x;
                fAnterior = fx;
                continue;
            }

            // Raíz interior que coincide con un punto de muestreo.
            if (i < divisiones && Math.abs(fx) <= tolerancia) {
                const izquierda = x - paso / 2;
                const derecha = x + paso / 2;

                const fIzquierda = f(izquierda);
                const fDerecha = f(derecha);

                if (
                    Number.isFinite(fIzquierda) &&
                    Number.isFinite(fDerecha) &&
                    fIzquierda * fDerecha < 0
                ) {
                    return [izquierda, derecha];
                }
            }

            // Cambio de signo real.
            if (Number.isFinite(fAnterior) && fAnterior * fx < 0) {
                return [xAnterior, x];
            }

            xAnterior = x;
            fAnterior = fx;
        }

        return null;
    }

    function crearGraficoData(labels, datasets, title, logY = false) {
        return { title, labels, datasets, logY };
    }

    // =========================================================
    // MÉTODOS LOCALES DEL MÓDULO 4 (sin dependencias externas)
    // =========================================================

    function lagrangeLocal(xs, ys, x) {
        const n = xs.length;
        let suma = 0;

        for (let i = 0; i < n; i++) {
            let termino = ys[i];
            for (let j = 0; j < n; j++) {
                if (j !== i) {
                    termino *= (x - xs[j]) / (xs[i] - xs[j]);
                }
            }
            suma += termino;
        }

        return suma;
    }

    function diferenciasDivididasLocal(xs, ys) {
        const n = xs.length;
        const coef = ys.slice();

        for (let j = 1; j < n; j++) {
            for (let i = n - 1; i >= j; i--) {
                coef[i] = (coef[i] - coef[i - 1]) / (xs[i] - xs[i - j]);
            }
        }

        return coef;
    }

    function newtonEvalLocal(xs, coef, x) {
        const n = xs.length;
        let resultado = coef[n - 1];

        for (let i = n - 2; i >= 0; i--) {
            resultado = resultado * (x - xs[i]) + coef[i];
        }

        return resultado;
    }

    function splineNaturalLocal(xs, ys) {
        const n = xs.length;
        const h = [];

        for (let i = 0; i < n - 1; i++) {
            h.push(xs[i + 1] - xs[i]);
        }

        // Segundas derivadas M (spline natural: M0 = Mn-1 = 0).
        const M = new Array(n).fill(0);

        if (n > 2) {
            const m = n - 2;
            const diagInf = new Array(m).fill(0);
            const diagPrin = new Array(m).fill(0);
            const diagSup = new Array(m).fill(0);
            const rhs = new Array(m).fill(0);

            for (let i = 1; i <= n - 2; i++) {
                const k = i - 1;
                diagInf[k] = h[i - 1];
                diagPrin[k] = 2 * (h[i - 1] + h[i]);
                diagSup[k] = h[i];
                rhs[k] = 6 * (
                    (ys[i + 1] - ys[i]) / h[i] -
                    (ys[i] - ys[i - 1]) / h[i - 1]
                );
            }

            // Algoritmo de Thomas.
            for (let k = 1; k < m; k++) {
                const w = diagInf[k] / diagPrin[k - 1];
                diagPrin[k] -= w * diagSup[k - 1];
                rhs[k] -= w * rhs[k - 1];
            }

            const sol = new Array(m).fill(0);
            sol[m - 1] = rhs[m - 1] / diagPrin[m - 1];

            for (let k = m - 2; k >= 0; k--) {
                sol[k] = (rhs[k] - diagSup[k] * sol[k + 1]) / diagPrin[k];
            }

            for (let k = 0; k < m; k++) {
                M[k + 1] = sol[k];
            }
        }

        return function (x) {
            let i = 0;

            if (x >= xs[n - 1]) {
                i = n - 2;
            } else if (x > xs[0]) {
                while (i < n - 2 && x > xs[i + 1]) i++;
            }

            const hi = h[i];
            const A = xs[i + 1] - x;
            const B = x - xs[i];

            return (
                M[i] * A * A * A / (6 * hi) +
                M[i + 1] * B * B * B / (6 * hi) +
                (ys[i] / hi - M[i] * hi / 6) * A +
                (ys[i + 1] / hi - M[i + 1] * hi / 6) * B
            );
        };
    }

    function biseccionLocal(f, a, b, tol, maxIter) {
        let fa = f(a);
        const fb = f(b);

        const vacio = {
            raiz: NaN,
            residual: NaN,
            iteraciones: 0,
            convergio: false,
            historial: []
        };

        if (!Number.isFinite(fa) || !Number.isFinite(fb) || fa * fb > 0) {
            return vacio;
        }

        const historial = [];
        let c = (a + b) / 2;
        let fc = f(c);
        let convergio = false;
        let iter = 0;

        for (iter = 1; iter <= maxIter; iter++) {
            c = (a + b) / 2;
            fc = f(c);

            historial.push({
                iter,
                a,
                b,
                raiz: c,
                residual: Math.abs(fc),
                delta: (b - a) / 2
            });

            if (Math.abs(fc) < tol || (b - a) / 2 < tol) {
                convergio = true;
                break;
            }

            if (fa * fc < 0) {
                b = c;
            } else {
                a = c;
                fa = fc;
            }
        }

        return {
            raiz: c,
            residual: Math.abs(fc),
            iteraciones: Math.min(iter, maxIter),
            convergio,
            historial
        };
    }

    // =========================================================
    // INICIALIZACIÓN
    // =========================================================

    function init() {
        if (!elemento("module-cards-container")) return;

        renderDashboardCards();

        if (elemento("sql-code-preview")) {
            elemento("sql-code-preview").textContent = DBStore.SQL_DDL;
        }

        actualizarContadorHistorial();

        if (elemento("sel-modulo")) {
            elemento("sel-modulo").value = moduloActual;
        }

        onSelectModulo();
        renderHistorial();
    }

    function switchView(viewName) {
        document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
        document.querySelectorAll(".nav-item").forEach(b => b.classList.remove("active"));

        const vista = elemento(`view-${viewName}`);
        if (!vista) return;

        vista.classList.add("active");

        const nav = document.querySelector(`.nav-item[data-view="${viewName}"]`);
        if (nav) nav.classList.add("active");

        const titulos = {
            dashboard: [
                "Panel General de Casos de Estudio",
                "Cuatro módulos y tres escenarios experimentales por módulo"
            ],
            lab: [
                "Laboratorio de Simulación Numérica",
                "Ejecución, tablas de error, gráficos y conclusiones"
            ],
            matriz: [
                "Matriz Consolidada 3 × 4",
                "Comparación de los doce escenarios experimentales"
            ],
            historial: [
                "Historial y Persistencia",
                "Recuperación y verificación de simulaciones guardadas"
            ],
            der: [
                "Modelo Entidad–Relación y SQL",
                "Estructura relacional de SIMTELE-RISK"
            ]
        };

        if (titulos[viewName]) {
            elemento("page-title").textContent = titulos[viewName][0];
            elemento("page-subtitle").textContent = titulos[viewName][1];
        }

        if (viewName === "historial") renderHistorial();
        if (viewName === "matriz") ejecutarTodos12(false);
    }

    function renderDashboardCards() {
        const cont = elemento("module-cards-container");
        if (!cont) return;

        cont.innerHTML = MODULOS().map(m => `
            <article class="mod-card" onclick="App.openModule('${m.id}')">
                <div class="mod-card-top">
                    <span class="mod-badge"
                        style="background:${m.color}22;color:${m.color}">
                        ${m.codigo}
                    </span>

                    <i class="fa-solid ${m.icono}"
                       style="color:${m.color};font-size:1.25rem">
                    </i>
                </div>

                <h3>${m.titulo}</h3>
                <p>${m.pregunta}</p>

                <div class="mod-eq">${m.ecuaciones[0]}</div>

                <div class="mod-tags">
                    ${m.familias.map(f => `<span class="mini-tag">${f}</span>`).join("")}
                </div>
            </article>
        `).join("");
    }

    function openModule(id) {
        if (!moduloPorId(id)) return;

        moduloActual = id;

        if (elemento("sel-modulo")) {
            elemento("sel-modulo").value = id;
        }

        switchView("lab");
        onSelectModulo();
    }

    // =========================================================
    // SELECCIÓN DE MÓDULO Y ESCENARIO
    // =========================================================

    function onSelectModulo() {
        moduloActual = elemento("sel-modulo").value;
        onSelectEscenario(escenarioActual);
    }

    function onSelectEscenario(escenario) {
        if (!ESCENARIOS.includes(escenario)) return;

        escenarioActual = escenario;

        const modulo = moduloPorId(moduloActual);
        if (!modulo) return;

        const configuracion = modulo.escenarios[escenario];

        paramsActuales = copiar(configuracion.params);

        document.querySelectorAll(".scen-btn").forEach(b => {
            b.classList.toggle("active", b.dataset.scen === escenario);
        });

        elemento("lab-model-info").innerHTML = `
            <strong>${modulo.codigo} — ${modulo.titulo}
            [${configuracion.nombre}]:</strong>

            ${configuracion.descripcion}

            <br>

            <span style="color:#94a3b8;font-size:0.8rem">
                <strong>Ecuaciones:</strong>
                ${modulo.ecuaciones.join(" || ")}

                <br>

                <strong>Fuente:</strong>
                ${configuracion.fuente}
            </span>
        `;

        renderParamInputs();
        ejecutarSimulacion();
    }

    function resetParams() {
        onSelectEscenario(escenarioActual);
    }

    function renderParamInputs() {
        const cont = elemento("params-container");
        if (!cont) return;

        cont.innerHTML = Object.entries(paramsActuales).map(([clave, valor]) => {

            // Selector de la función matemática del M04.
            if (clave === "funcion") {
                return `
                    <div class="param-field">
                        <label>${clave}</label>

                        <select
                            class="param-input"
                            id="inp-${clave}"
                            onchange="App.updateParam('${clave}', this.value)"
                        >
                            <option value="sin" ${valor === "sin" ? "selected" : ""}>Seno</option>
                            <option value="exp" ${valor === "exp" ? "selected" : ""}>Exponencial</option>
                        </select>
                    </div>
                `;
            }

            // Selector para parámetros booleanos.
            if (typeof valor === "boolean") {
                return `
                    <div class="param-field">
                        <label>${clave}</label>

                        <select
                            class="param-input"
                            id="inp-${clave}"
                            onchange="App.updateParam('${clave}', this.value)"
                        >
                            <option value="true" ${valor ? "selected" : ""}>Verdadero</option>
                            <option value="false" ${!valor ? "selected" : ""}>Falso</option>
                        </select>
                    </div>
                `;
            }

            // Parámetros de texto.
            if (typeof valor === "string") {
                return `
                    <div class="param-field">
                        <label>${clave}</label>

                        <input
                            type="text"
                            class="param-input"
                            id="inp-${clave}"
                            value="${valor}"
                            onchange="App.updateParam('${clave}', this.value)"
                        />
                    </div>
                `;
            }

            // Parámetros numéricos.
            return `
                <div class="param-field">
                    <label>${clave}</label>

                    <input
                        type="number"
                        step="any"
                        class="param-input"
                        id="inp-${clave}"
                        value="${valor}"
                        onchange="App.updateParam('${clave}', this.value)"
                    />
                </div>
            `;
        }).join("");
    }

    function updateParam(clave, valor) {
        if (!(clave in paramsActuales)) return;

        const anterior = paramsActuales[clave];

        if (typeof anterior === "number") {
            if (String(valor).trim() === "") {
                mostrarAlerta(`El parámetro ${clave} no puede estar vacío.`);
                return;
            }

            const n = Number(valor);

            if (!Number.isFinite(n)) {
                mostrarAlerta(`El parámetro ${clave} debe ser numérico.`);
                return;
            }

            paramsActuales[clave] = n;

        } else if (typeof anterior === "boolean") {
            if (valor !== "true" && valor !== "false") {
                mostrarAlerta(`El parámetro ${clave} debe ser verdadero o falso.`);
                return;
            }

            paramsActuales[clave] = valor === "true";

        } else {
            paramsActuales[clave] = String(valor);
        }

        ocultarAlerta();
        ejecutarSimulacion();
    }

    // =========================================================
    // EJECUCIÓN GENERAL
    // =========================================================

    function ejecutarSimulacion() {
        ultimaEjecucion = null;

        try {
            ocultarAlerta();
            validarParametros();

            let resultado;

            if (moduloActual === "detencion") {
                resultado = simularModulo1(paramsActuales);
            } else if (moduloActual === "deterioro") {
                resultado = simularModulo2(paramsActuales, escenarioActual);
            } else if (moduloActual === "oscilaciones") {
                resultado = simularModulo3(paramsActuales);
            } else if (moduloActual === "sensores") {
                resultado = simularModulo4(paramsActuales);
            }

            if (!resultado) {
                throw new Error("No se pudo ejecutar el módulo seleccionado.");
            }

            const modulo = moduloPorId(moduloActual);

            ultimaEjecucion = {
                moduloId: moduloActual,
                moduloTitulo: modulo.titulo,
                escenario: escenarioActual,

                params: copiar(paramsActuales),

                filas: resultado.filas,
                resumenPrincipal: resultado.resumenPrincipal,
                valorVerificacion: resultado.valorVerificacion,

                conclusiones: resultado.conclusiones,

                iterHeaders: resultado.iterHeaders,
                iterRows: resultado.iterRows,

                chart1: resultado.chart1,
                chart2: resultado.chart2
            };

            if (resultado.alerta) {
                mostrarAlerta(resultado.alerta);
            }

            renderizarEjecucion(ultimaEjecucion);

        } catch (error) {
            console.error(error);
            mostrarAlerta("No se pudo completar la simulación: " + error.message);
        }
    }

    function renderizarEjecucion(ejecucion) {
        if (!ejecucion) return;

        renderTablaResultados(ejecucion.filas || []);
        renderTablaIteraciones(
            ejecucion.iterHeaders || [],
            ejecucion.iterRows || []
        );

        if (ejecucion.chart1 && ejecucion.chart2) {
            renderCharts(ejecucion.chart1, ejecucion.chart2);
        }

        elemento("conclusion-numerica").textContent =
            ejecucion.conclusiones?.numerica || "Sin conclusión numérica.";

        elemento("conclusion-problema").textContent =
            ejecucion.conclusiones?.problema || "Sin conclusión aplicada.";
    }

    function validarParametros() {
        Object.entries(paramsActuales).forEach(([clave, valor]) => {
            if (typeof valor === "number" && !Number.isFinite(valor)) {
                throw new Error(`El parámetro ${clave} no es válido.`);
            }
        });

        if (moduloActual === "detencion") {
            const { v0, a, paso_h, n_sub, tol } = paramsActuales;
            if (v0 <= 0 || a <= 0) {
                throw new Error("La velocidad inicial y la desaceleración deben ser positivas.");
            }
            if (paso_h !== undefined && paso_h <= 0) {
                throw new Error("El paso de integración debe ser positivo.");
            }
            if (n_sub !== undefined && n_sub < 2) {
                throw new Error("La integración requiere al menos dos subintervalos.");
            }
            if (tol !== undefined && tol <= 0) {
                throw new Error("La tolerancia debe ser positiva.");
            }
        }

        if (moduloActual === "deterioro") {
            const { D0, alpha, beta, D_umbral, tol } = paramsActuales;
            if (D0 < 0 || D_umbral <= D0) {
                throw new Error("El umbral debe ser mayor que el deterioro inicial, y ambos no negativos.");
            }
            if (beta < 0 || (alpha <= 0 && beta === 0)) {
                throw new Error("El coeficiente beta no puede ser negativo y el modelo debe representar un deterioro creciente.");
            }
            if (tol !== undefined && tol <= 0) {
                throw new Error("La tolerancia debe ser positiva.");
            }
        }

        if (moduloActual === "oscilaciones") {
            const { m, c, k, h, T } = paramsActuales;
            if (m <= 0 || k <= 0 || h <= 0 || T <= 0) {
                throw new Error("Masa, rigidez, paso y tiempo deben ser positivos.");
            }
            if (c < 0) {
                throw new Error("El amortiguamiento no puede ser negativo.");
            }
        }

        if (moduloActual === "sensores") {
            const n = Number(paramsActuales.n_nodos);
            const ruido = Number(paramsActuales.ruido ?? 0);
            const perturbacion = Number(paramsActuales.perturb_central ?? 0);
            const tEval = Number(paramsActuales.t_eval);
            const tol = Number(paramsActuales.tol ?? 1e-8);
            const maxIter = Number(paramsActuales.max_iter ?? 200);
            const funcion = paramsActuales.funcion;

            if (!Number.isInteger(n) || n < 4 || n > 25) {
                throw new Error("La cantidad de nodos debe ser un entero entre 4 y 25.");
            }
            if (!Number.isFinite(ruido) || ruido < 0) {
                throw new Error("El ruido debe ser un número mayor o igual a cero.");
            }
            if (!Number.isFinite(perturbacion)) {
                throw new Error("La perturbación central debe ser un número válido.");
            }
            if (!["sin", "exp"].includes(funcion)) {
                throw new Error("La función debe ser seno o exponencial.");
            }
            if (!Number.isFinite(tEval) || tEval < 0 || tEval > 2 * Math.PI) {
                throw new Error("El punto de evaluación debe estar entre 0 y 2π.");
            }
            if (!Number.isFinite(tol) || tol <= 0) {
                throw new Error("La tolerancia debe ser positiva.");
            }
            if (!Number.isInteger(maxIter) || maxIter < 1 || maxIter > 10000) {
                throw new Error("El máximo de iteraciones debe ser un entero entre 1 y 10000.");
            }
        }
    }

    // =========================================================
    // MÓDULO 1: DETENCIÓN DE EMERGENCIA
    // =========================================================

    function simularModulo1(p) {
        const v0 = Number(p.v0);
        const a = Number(p.a);
        const gamma = Number(p.gamma ?? 0);
        const tol = limitar(Number(p.tol ?? 1e-6), 1e-12, 0.01);

        const nSub = limitar(Math.round(Number(p.n_sub ?? 20)), 4, 10000);
        const h = limitar(Number(p.paso_h ?? 0.05), 0.001, 2);
        const tReaccion = Math.max(0, Number(p.t_reaccion ?? 0));

        const velocidad = t => v0 - a * (t + 0.5 * gamma * t * t);
        const derivada = t => -a * (1 + gamma * t);

        // Referencia analítica del instante de detención.
        let tRef;

        if (Math.abs(gamma) < 1e-14) {
            tRef = v0 / a;
        } else {
            const discriminante = 1 + 2 * gamma * v0 / a;

            if (discriminante < 0) {
                throw new Error("No existe una raíz real para el modelo.");
            }

            tRef = (2 * v0 / a) / (1 + Math.sqrt(discriminante));
        }

        const distanciaFrenado = t =>
            v0 * t - 0.5 * a * t * t - (a * gamma * t * t * t) / 6;

        const dRef = distanciaFrenado(tRef);

        if (Math.ceil(tRef / h) > 100000) {
            throw new Error("El paso elegido genera más de 100000 pasos de integración. Aumenta paso_h.");
        }

        const rBis = AdvancedMethods.biseccion(velocidad, 0, tRef * 1.5 + 1, tol, 200);
        const rNew = AdvancedMethods.newtonRaphson(velocidad, derivada, tRef * 0.5, tol, 200);
        const rSec = AdvancedMethods.secante(velocidad, tRef * 0.3, tRef * 0.8, tol, 200);

        const trap = AdvancedMethods.trapecioCompuesto(velocidad, 0, tRef, nSub);
        const simp = AdvancedMethods.simpson13Compuesto(velocidad, 0, tRef, nSub);
        const rom = AdvancedMethods.romberg(velocidad, 0, tRef, 7, tol);

        // EDO: x' = v, v' = -a(1 + gamma*t).
        const sistema = (t, y) => [y[1], -a * (1 + gamma * t)];

        const rk2 = AdvancedMethods.rk2PuntoMedio(sistema, [0, v0], 0, tRef, h);
        const rk4 = AdvancedMethods.rk4Clasico(sistema, [0, v0], 0, tRef, h);

        const filas = [
            crearFila("Raíces · Bisección", rBis.raiz, tRef, rBis.residual, rBis.iteraciones, rBis.convergio),
            crearFila("Raíces · Newton-Raphson", rNew.raiz, tRef, rNew.residual, rNew.iteraciones, rNew.convergio),
            crearFila("Raíces · Secante", rSec.raiz, tRef, rSec.residual, rSec.iteraciones, rSec.convergio),
            crearFila("Integración · Trapecio", trap.valor, dRef, null, trap.subintervalos, true),
            crearFila("Integración · Simpson 1/3", simp.valor, dRef, null, simp.subintervalos, true),
            crearFila("Integración · Romberg", rom.valor, dRef, null, rom.subintervalos, rom.convergio),
            crearFila("EDO · RK2 Punto Medio", rk2.y[rk2.y.length - 1][0], dRef, null, rk2.pasos, true),
            crearFila("EDO · RK4 Clásico", rk4.y[rk4.y.length - 1][0], dRef, null, rk4.pasos, true)
        ];

        const labels = rk4.t.map(t => fmt(t, 3));

        const posicionesExactas = rk4.t.map(t => distanciaFrenado(t));

        const erroresRK2 = rk4.t.map((t, i) => {
            const x2 = rk2.y[i] ? rk2.y[i][0] : null;
            return x2 === null
                ? null
                : Math.abs(posicionesExactas[i] - x2) + 1e-16;
        });

        const erroresRK4 = rk4.t.map((t, i) =>
            Math.abs(posicionesExactas[i] - rk4.y[i][0]) + 1e-16
        );

        const iterRows = rkBisRows(rBis);

        const xRK4 = rk4.y[rk4.y.length - 1][0];

        return {
            filas,

            resumenPrincipal:
                `Tiempo de detención = ${fmt(tRef, 5)} s | ` +
                `Distancia de frenado = ${fmt(dRef, 5)} m`,

            valorVerificacion: dRef,

            iterHeaders: [
                "Iteración",
                "Extremo a",
                "Extremo b",
                "Aproximación",
                "Residual",
                "Error de intervalo"
            ],

            iterRows,

            chart1: crearGraficoData(
                labels,
                [
                    {
                        label: "Velocidad v(t)",
                        data: rk4.y.map(y => y[1]),
                        borderColor: "#0ea5e9",
                        pointRadius: 0
                    },
                    {
                        label: "Posición x(t)",
                        data: rk4.y.map(y => y[0]),
                        borderColor: "#10b981",
                        pointRadius: 0
                    }
                ],
                "Velocidad y posición durante el frenado"
            ),

            chart2: crearGraficoData(
                labels,
                [
                    {
                        label: "Error RK2",
                        data: erroresRK2,
                        borderColor: "#f59e0b",
                        pointRadius: 0
                    },
                    {
                        label: "Error RK4",
                        data: erroresRK4,
                        borderColor: "#10b981",
                        pointRadius: 0
                    }
                ],
                "Error absoluto de posición",
                true
            ),

            conclusiones: {
                numerica:
                    `La raíz analítica de referencia es ${fmt(tRef, 6)} s. ` +
                    `Bisección, Newton-Raphson y secante se comparan mediante ` +
                    `sus residuales e iteraciones. La integral de Simpson ` +
                    `presenta un error absoluto de ${fmt(Math.abs(simp.valor - dRef))} m, ` +
                    `mientras que RK4 aproxima la posición final con ` +
                    `${fmt(Math.abs(xRK4 - dRef))} m de diferencia. ` +
                    `La precisión observada depende del paso y de la tolerancia.`,

                problema:
                    `En el modelo hipotético, una velocidad inicial de ${v0} m/s ` +
                    `y una desaceleración de ${a} m/s² producen un tiempo de ` +
                    `frenado de ${fmt(tRef, 4)} s y una distancia de ` +
                    `${fmt(dRef, 4)} m. El tiempo de reacción agrega ` +
                    `${fmt(v0 * tReaccion, 4)} m antes del frenado. ` +
                    `Desde Ingeniería de Sistemas, este módulo demuestra ` +
                    `cómo integrar modelos, algoritmos, validación de datos ` +
                    `y visualización para apoyar el análisis de un sistema complejo.`
            }
        };
    }

    function rkBisRows(resultado) {
        return resultado.historial.slice(0, 100).map(f => [
            f.iter,
            fmt(f.a),
            fmt(f.b),
            fmt(f.raiz),
            fmt(f.residual),
            fmt(f.delta)
        ]);
    }

    // =========================================================
    // MÓDULO 2: DETERIORO MECÁNICO
    // =========================================================

    function simularModulo2(p, escenario) {
        const D0 = Number(p.D0);
        const alpha = Number(p.alpha);
        const beta = Number(p.beta);
        const umbral = Number(p.D_umbral);

        const tol = limitar(Number(p.tol ?? 1e-6), 1e-12, 0.01);

        const f = t => D0 + alpha * t + beta * t * t - umbral;
        const df = t => alpha + 2 * beta * t;

        // Cálculo de la raíz positiva.
        let tRef = NaN;

        if (Math.abs(beta) < 1e-14) {
            if (Math.abs(alpha) > 1e-14) {
                tRef = (umbral - D0) / alpha;
            }
        } else {
            const disc = alpha * alpha + 4 * beta * (umbral - D0);

            if (disc >= 0) {
                const raiz = Math.sqrt(disc);

                const r1 = (-alpha + raiz) / (2 * beta);
                const r2 = (-alpha - raiz) / (2 * beta);

                const candidatas = [r1, r2].filter(x => Number.isFinite(x) && x >= 0);

                if (candidatas.length) {
                    tRef = Math.min(...candidatas);
                }
            }
        }

        if (!Number.isFinite(tRef)) {
            throw new Error("No existe un tiempo positivo de cruce del umbral.");
        }

        const limite = Math.max(1, tRef * 1.5 + 1);

        const intervalo = encontrarIntervaloRaiz(f, 0, limite);

        if (!intervalo) {
            throw new Error("No se encontró un intervalo con cambio de signo.");
        }

        const rBis = AdvancedMethods.biseccion(f, intervalo[0], intervalo[1], tol, 300);
        const rNew = AdvancedMethods.newtonRaphson(f, df, Math.max(0.001, tRef * 0.7), tol, 200);
        const rSec = AdvancedMethods.secante(f, Math.max(0, tRef * 0.5), tRef * 1.2 + 0.1, tol, 200);

        // Sistema auxiliar de calibración A*x=b.
        const matrizConfig =
            escenario === "MAL_CONDICIONADO"
                ? SIMTELE_DATA.matricesSPD.MAL_CONDICIONADO
                : SIMTELE_DATA.matricesSPD.NORMAL;

        const A = copiar(matrizConfig.A);
        const xExacta = [...matrizConfig.xExacta];

        const b = A.map(fila => {
            let suma = 0;
            for (let j = 0; j < fila.length; j++) {
                suma += fila[j] * xExacta[j];
            }
            return suma;
        });

        const lu = LinearSolvers.factorizacionLU(A, b);
        const jac = LinearSolvers.jacobi(A, b, tol, 2000);
        const gs = LinearSolvers.gaussSeidel(A, b, tol, 2000);
        const cg = LinearSolvers.gradienteConjugado(A, b, tol, 2000);

        const filas = [
            crearFila("Raíces · Bisección", rBis.raiz, tRef, rBis.residual, rBis.iteraciones, rBis.convergio),
            crearFila("Raíces · Newton-Raphson", rNew.raiz, tRef, rNew.residual, rNew.iteraciones, rNew.convergio),
            crearFila("Raíces · Secante", rSec.raiz, tRef, rSec.residual, rSec.iteraciones, rSec.convergio),
            crearFilaVector("Sistemas · LU con pivoteo", lu.x, xExacta, A, b, lu.iteraciones, lu.convergio),
            crearFilaVector("Sistemas · Jacobi", jac.x, xExacta, A, b, jac.iteraciones, jac.convergio),
            crearFilaVector("Sistemas · Gauss-Seidel", gs.x, xExacta, A, b, gs.iteraciones, gs.convergio),
            crearFilaVector("Sistemas · Gradiente conjugado", cg.x, xExacta, A, b, cg.iteraciones, cg.convergio)
        ];

        const tiempos = Array.from({ length: 101 }, (_, i) => limite * i / 100);

        const deterioro = tiempos.map(t => D0 + alpha * t + beta * t * t);

        const erroresRaiz = [
            Math.max(Math.abs(rBis.raiz - tRef), 1e-16),
            Math.max(Math.abs(rNew.raiz - tRef), 1e-16),
            Math.max(Math.abs(rSec.raiz - tRef), 1e-16)
        ];

        const condicion = ErrorEngine.numeroCondicionInf(A);

        return {
            filas,

            resumenPrincipal:
                `Cruce del umbral = ${fmt(tRef, 5)} unidades de tiempo | ` +
                `Condición de A = ${fmt(condicion, 3)}`,

            valorVerificacion: tRef,

            iterHeaders: [
                "Método",
                "Iteraciones",
                "Aproximación",
                "Residual",
                "Convergencia"
            ],

            iterRows: [
                ["Bisección", rBis.iteraciones, fmt(rBis.raiz), fmt(rBis.residual), rBis.convergio ? "Sí" : "No"],
                ["Newton-Raphson", rNew.iteraciones, fmt(rNew.raiz), fmt(rNew.residual), rNew.convergio ? "Sí" : "No"],
                ["Secante", rSec.iteraciones, fmt(rSec.raiz), fmt(rSec.residual), rSec.convergio ? "Sí" : "No"],
                ["LU", lu.iteraciones, lu.x.map(v => fmt(v, 4)).join(", "), fmt(lu.residual), lu.convergio ? "Sí" : "No"],
                ["Jacobi", jac.iteraciones, jac.x.map(v => fmt(v, 4)).join(", "), fmt(jac.residual), jac.convergio ? "Sí" : "No"],
                ["Gauss-Seidel", gs.iteraciones, gs.x.map(v => fmt(v, 4)).join(", "), fmt(gs.residual), gs.convergio ? "Sí" : "No"],
                ["Gradiente conjugado", cg.iteraciones, cg.x.map(v => fmt(v, 4)).join(", "), fmt(cg.residual), cg.convergio ? "Sí" : "No"]
            ],

            chart1: crearGraficoData(
                tiempos.map(t => fmt(t, 2)),
                [
                    {
                        label: "Deterioro D(t)",
                        data: deterioro,
                        borderColor: "#f59e0b",
                        pointRadius: 0
                    },
                    {
                        label: "Umbral",
                        data: tiempos.map(() => umbral),
                        borderColor: "#ef4444",
                        borderDash: [6, 4],
                        pointRadius: 0
                    }
                ],
                "Evolución del indicador de deterioro"
            ),

            chart2: crearGraficoData(
                ["Bisección", "Newton", "Secante"],
                [
                    {
                        label: "Error absoluto de la raíz",
                        data: erroresRaiz,
                        borderColor: "#8b5cf6",
                        backgroundColor: "#8b5cf6",
                        pointRadius: 5
                    }
                ],
                "Comparación del error de los métodos de raíces",
                true
            ),

            conclusiones: {
                numerica:
                    `El cruce del umbral ocurre en t=${fmt(tRef, 6)}. ` +
                    `Los métodos de raíces se comparan mediante su error ` +
                    `absoluto y residual. El sistema auxiliar tiene un ` +
                    `número de condición infinito aproximado de ` +
                    `${fmt(condicion, 4)}; este indicador ayuda a evaluar ` +
                    `la sensibilidad de la solución lineal. La convergencia ` +
                    `de Jacobi y Gauss-Seidel se informa según los resultados ` +
                    `reales, sin asumir que siempre convergen.`,

                problema:
                    `El modelo cuadrático alcanza el umbral ${umbral} ` +
                    `en ${fmt(tRef, 4)} unidades de tiempo. Este instante ` +
                    `puede interpretarse como una referencia hipotética ` +
                    `para programar una inspección. Desde Ingeniería de ` +
                    `Sistemas, la integración de modelos, métodos de ` +
                    `estimación y análisis de condición permite construir ` +
                    `herramientas de apoyo a decisiones de mantenimiento.`
            }
        };
    }

    // =========================================================
    // MÓDULO 3: OSCILACIONES POR VIENTO
    // =========================================================

    function simularModulo3(p) {
        const m = Number(p.m);
        const c = Number(p.c);
        const k = Number(p.k);

        const F0 = Number(p.F0);
        const wf = Number(p.wf);

        const x0 = Number(p.x0);
        const v0 = Number(p.v0);

        const hSolicitado = Number(p.h);
        const T = Number(p.T);

        // Se ajusta el paso para que T tenga subintervalos uniformes.
        const cantidadPasos = Math.max(1, Math.ceil(T / hSolicitado));

        if (cantidadPasos > 5000) {
            throw new Error("La simulación requiere demasiados pasos. Aumenta el paso h.");
        }

        const h = T / cantidadPasos;

        const sistema = (t, y) => [
            y[1],
            (F0 * Math.sin(wf * t) - c * y[1] - k * y[0]) / m
        ];

        const rk2 = AdvancedMethods.rk2PuntoMedio(sistema, [x0, v0], 0, T, h);
        const rk4 = AdvancedMethods.rk4Clasico(sistema, [x0, v0], 0, T, h);

        // Referencia independiente con paso fino.
        const pasoFino = h / 20;
        const ref = AdvancedMethods.rk4Clasico(sistema, [x0, v0], 0, T, pasoFino);

        // Interpolación lineal de la referencia fina en los tiempos de RK4.
        function interpolarReferencia(t) {
            const posicion = t / pasoFino;
            const i = Math.floor(posicion);

            if (i >= ref.y.length - 1) {
                return ref.y[ref.y.length - 1][0];
            }

            const fraccion = posicion - i;

            return ref.y[i][0] * (1 - fraccion) + ref.y[i + 1][0] * fraccion;
        }

        const xRef = rk4.t.map(interpolarReferencia);

        const xFinalRef = xRef[xRef.length - 1];
        const xFinalRK2 = rk2.y[rk2.y.length - 1][0];
        const xFinalRK4 = rk4.y[rk4.y.length - 1][0];

        const errorRK2 = Math.abs(xFinalRK2 - xFinalRef);
        const errorRK4 = Math.abs(xFinalRK4 - xFinalRef);

        const valoresCuadrados = rk4.y.map(y => y[0] * y[0]);

        const intTrap = AdvancedMethods.integrarDiscretoTrapecio(valoresCuadrados, h);
        const intSimp = AdvancedMethods.integrarDiscretoSimpson(valoresCuadrados, h);

        const cuadradosRef = ref.y.map(y => y[0] * y[0]);
        const intRef = AdvancedMethods.integrarDiscretoSimpson(cuadradosRef, pasoFino);

        const w0 = Math.sqrt(k / m);
        const zeta = c / (2 * Math.sqrt(m * k));

        const filas = [
            crearFila("EDO · RK2 Punto Medio", xFinalRK2, xFinalRef, null, rk2.pasos, true),
            crearFila("EDO · RK4 Clásico", xFinalRK4, xFinalRef, null, rk4.pasos, true),
            crearFila("Integración · Trapecio ∫x²dt", intTrap, intRef, null, rk4.pasos, true),
            crearFila("Integración · Simpson 1/3 ∫x²dt", intSimp, intRef, null, rk4.pasos, true)
        ];

        const labels = rk4.t.map(t => fmt(t, 2));

        const errorTemporalRK2 = rk4.t.map((t, i) =>
            Math.abs(rk2.y[i][0] - xRef[i]) + 1e-16
        );

        const errorTemporalRK4 = rk4.t.map((t, i) =>
            Math.abs(rk4.y[i][0] - xRef[i]) + 1e-16
        );

        return {
            filas,

            resumenPrincipal:
                `Desplazamiento final RK4 = ${fmt(xFinalRK4, 6)} m | ` +
                `Integral ∫x²dt = ${fmt(intSimp, 6)} m²·s`,

            valorVerificacion: xFinalRK4,

            iterHeaders: [
                "Paso",
                "Tiempo",
                "x RK2",
                "x RK4",
                "Referencia fina",
                "Error RK4"
            ],

            iterRows: rk4.t.slice(0, 100).map((t, i) => [
                i,
                fmt(t, 4),
                fmt(rk2.y[i][0]),
                fmt(rk4.y[i][0]),
                fmt(xRef[i]),
                fmt(errorTemporalRK4[i])
            ]),

            chart1: crearGraficoData(
                labels,
                [
                    {
                        label: "Referencia RK4 paso fino",
                        data: xRef,
                        borderColor: "#94a3b8",
                        borderDash: [5, 4],
                        pointRadius: 0
                    },
                    {
                        label: "RK4",
                        data: rk4.y.map(y => y[0]),
                        borderColor: "#10b981",
                        pointRadius: 0
                    },
                    {
                        label: "RK2 Punto Medio",
                        data: rk2.y.map(y => y[0]),
                        borderColor: "#0ea5e9",
                        pointRadius: 0
                    }
                ],
                "Desplazamiento lateral frente al tiempo"
            ),

            chart2: crearGraficoData(
                labels,
                [
                    {
                        label: "Error RK2",
                        data: errorTemporalRK2,
                        borderColor: "#f59e0b",
                        pointRadius: 0
                    },
                    {
                        label: "Error RK4",
                        data: errorTemporalRK4,
                        borderColor: "#10b981",
                        pointRadius: 0
                    }
                ],
                "Error de los métodos de Runge-Kutta",
                true
            ),

            conclusiones: {
                numerica:
                    `La referencia se obtuvo con RK4 y paso h/20, ` +
                    `comparándola en los mismos tiempos de evaluación. ` +
                    `El error final de RK2 es ${fmt(errorRK2)} m y el de ` +
                    `RK4 es ${fmt(errorRK4)} m. La integral de Simpson ` +
                    `presenta una diferencia de ${fmt(Math.abs(intSimp - intRef))} ` +
                    `respecto de la referencia fina. Estos valores permiten ` +
                    `evaluar el efecto del paso de integración.`,

                problema:
                    `La frecuencia natural calculada es ${fmt(w0, 5)} rad/s ` +
                    `y la razón de amortiguamiento es ${fmt(zeta, 5)}. ` +
                    `El comportamiento temporal depende de la masa, rigidez, ` +
                    `amortiguamiento y fuerza periódica. Desde Ingeniería ` +
                    `de Sistemas, el módulo permite estudiar la simulación ` +
                    `de sistemas dinámicos, comparar algoritmos y visualizar ` +
                    `la respuesta ante distintas condiciones de entrada.`
            }
        };
    }

    // =========================================================
    // MÓDULO 4: RECONSTRUCCIÓN DE SEÑALES
    // (usa métodos locales: no depende de AdvancedMethods)
    // =========================================================

    function simularModulo4(p) {
        const n = Math.round(Number(p.n_nodos ?? 7));
        const ruido = Number(p.ruido ?? 0);
        const perturbacion = Number(p.perturb_central ?? 0);
        const tEval = Number(p.t_eval ?? 1.5);

        const tol = limitar(Number(p.tol ?? 1e-8), 1e-12, 0.01);
        const maxIter = limitar(Math.round(Number(p.max_iter ?? 200)), 1, 10000);

        const funcion = p.funcion ?? "sin";

        const fReal = t => {
            if (funcion === "exp") {
                return Math.exp(-0.4 * t) * Math.cos(2 * t);
            }
            return Math.sin(t);
        };

        const inicio = 0;
        const fin = 2 * Math.PI;

        // Nodos equiespaciados.
        const xs = Array.from(
            { length: n },
            (_, i) => inicio + (fin - inicio) * i / (n - 1)
        );

        // Lecturas con ruido alternado y perturbación en el nodo central.
        const ys = xs.map((x, i) => {
            let valor = fReal(x);

            if (ruido > 0 && i > 0 && i < n - 1) {
                valor += i % 2 === 0 ? ruido : -ruido;
            }

            if (i === Math.floor(n / 2)) {
                valor += perturbacion;
            }

            return valor;
        });

        const valorReal = fReal(tEval);

        const lagrange = x => lagrangeLocal(xs, ys, x);

        const coefNewton = diferenciasDivididasLocal(xs, ys);
        const newton = x => newtonEvalLocal(xs, coefNewton, x);

        const spline = splineNaturalLocal(xs, ys);

        const yLag = lagrange(tEval);
        const yNew = newton(tEval);
        const ySpl = spline(tEval);

        // Error RMS en puntos intermedios (no nodos).
        const puntosPrueba = [];

        for (let i = 0; i < n - 1; i++) {
            puntosPrueba.push((xs[i] + xs[i + 1]) / 2);
        }

        let errorLag = 0;
        let errorNew = 0;
        let errorSpl = 0;

        puntosPrueba.forEach(t => {
            errorLag += Math.pow(fReal(t) - lagrange(t), 2);
            errorNew += Math.pow(fReal(t) - newton(t), 2);
            errorSpl += Math.pow(fReal(t) - spline(t), 2);
        });

        errorLag = Math.sqrt(errorLag / puntosPrueba.length);
        errorNew = Math.sqrt(errorNew / puntosPrueba.length);
        errorSpl = Math.sqrt(errorSpl / puntosPrueba.length);

        // Primera raíz de la señal reconstruida (spline).
        const intervalo = encontrarIntervaloRaiz(spline, inicio, fin, 1000);

        let raizSpline = {
            raiz: NaN,
            residual: NaN,
            iteraciones: 0,
            convergio: false,
            historial: []
        };

        let raizReal = NaN;

        if (intervalo) {
            raizSpline = biseccionLocal(spline, intervalo[0], intervalo[1], tol, maxIter);

            // La raíz real de referencia es la más cercana a la raíz del spline.
            if (Number.isFinite(raizSpline.raiz)) {
                const radio = Math.max(0.5, (fin - inicio) / (n - 1));

                let intervaloReal = encontrarIntervaloRaiz(
                    fReal,
                    Math.max(inicio, raizSpline.raiz - radio),
                    Math.min(fin, raizSpline.raiz + radio),
                    1000
                );

                if (!intervaloReal) {
                    intervaloReal = encontrarIntervaloRaiz(fReal, inicio, fin, 1000);
                }

                if (intervaloReal) {
                    const raizRef = biseccionLocal(
                        fReal,
                        intervaloReal[0],
                        intervaloReal[1],
                        1e-12,
                        200
                    );

                    raizReal = raizRef.raiz;
                }
            }
        }

        const filas = [
            crearFila("Interpolación · Lagrange", yLag, valorReal, null, `${n} nodos`, true),
            crearFila("Interpolación · Newton", yNew, valorReal, null, `${n} nodos`, true),
            crearFila("Interpolación · Splines cúbicos", ySpl, valorReal, null, `${n - 1} tramos`, true),
            crearFila(
                "Raíces · Bisección sobre spline",
                raizSpline.raiz,
                raizReal,
                raizSpline.residual,
                raizSpline.iteraciones,
                raizSpline.convergio && Number.isFinite(raizReal)
            )
        ];

        const grid = Array.from(
            { length: 100 },
            (_, i) => inicio + (fin - inicio) * i / 99
        );

        const datosReal = grid.map(fReal);
        const datosLag = grid.map(lagrange);
        const datosSpline = grid.map(spline);

        const errorLagrange = grid.map((t, i) =>
            Math.abs(datosReal[i] - datosLag[i]) + 1e-16
        );

        const errorSpline = grid.map((t, i) =>
            Math.abs(datosReal[i] - datosSpline[i]) + 1e-16
        );

        const textoRaiz = Number.isFinite(raizSpline.raiz)
            ? `La primera raíz de la señal reconstruida es ${fmt(raizSpline.raiz, 6)}` +
              (Number.isFinite(raizReal)
                  ? ` frente a ${fmt(raizReal, 6)} de la señal real.`
                  : `.`)
            : `La señal reconstruida no presenta cambio de signo en el intervalo.`;

        return {
            filas,

            resumenPrincipal:
                `Spline(${fmt(tEval, 3)}) = ${fmt(ySpl)} | ` +
                `Error RMS spline = ${fmt(errorSpl)}`,

            valorVerificacion: ySpl,

            iterHeaders: [
                "Nodo",
                "Tiempo t",
                "Lectura observada",
                "Valor real",
                "Coeficiente Newton"
            ],

            iterRows: xs.map((x, i) => [
                i + 1,
                fmt(x, 5),
                fmt(ys[i]),
                fmt(fReal(x)),
                fmt(coefNewton[i])
            ]),

            chart1: crearGraficoData(
                grid.map(t => fmt(t, 2)),
                [
                    {
                        label: "Señal real",
                        data: datosReal,
                        borderColor: "#94a3b8",
                        borderDash: [5, 4],
                        pointRadius: 0
                    },
                    {
                        label: "Lagrange",
                        data: datosLag,
                        borderColor: "#ef4444",
                        pointRadius: 0
                    },
                    {
                        label: "Spline cúbico",
                        data: datosSpline,
                        borderColor: "#10b981",
                        pointRadius: 0
                    }
                ],
                "Reconstrucción de la señal"
            ),

            chart2: crearGraficoData(
                grid.map(t => fmt(t, 2)),
                [
                    {
                        label: "Error Lagrange",
                        data: errorLagrange,
                        borderColor: "#ef4444",
                        pointRadius: 0
                    },
                    {
                        label: "Error spline",
                        data: errorSpline,
                        borderColor: "#10b981",
                        pointRadius: 0
                    }
                ],
                "Error absoluto de reconstrucción",
                true
            ),

            conclusiones: {
                numerica:
                    `El error RMS en puntos intermedios es ${fmt(errorLag)} ` +
                    `para Lagrange, ${fmt(errorNew)} para Newton y ` +
                    `${fmt(errorSpl)} para splines cúbicos. Lagrange y ` +
                    `Newton representan el mismo polinomio interpolador ` +
                    `en aritmética exacta; las pequeñas diferencias ` +
                    `computacionales se deben al redondeo. ${textoRaiz} ` +
                    `El error depende del número de nodos, su distribución y ` +
                    `las perturbaciones aplicadas.`,

                problema:
                    `La reconstrucción permite estimar lecturas de sensores ` +
                    `en puntos donde no existen mediciones directas. ` +
                    `La perturbación de los datos modifica la curva ` +
                    `interpolada y puede afectar la ubicación de sus raíces. ` +
                    `Desde Ingeniería de Sistemas, este módulo muestra ` +
                    `cómo el procesamiento numérico de datos contribuye ` +
                    `a la recuperación, validación y análisis de información ` +
                    `en sistemas de monitoreo.`
            }
        };
    }

    // =========================================================
    // TABLAS DE RESULTADOS
    // =========================================================

    function renderTablaResultados(filas) {
        elemento("tbody-resultados").innerHTML = filas.map(r => `
            <tr>
                <td><strong>${r.nombre}</strong></td>
                <td>${r.aprox}</td>
                <td>${r.ref}</td>
                <td>${r.e_abs}</td>
                <td>${r.e_rel}</td>
                <td>${r.e_pct}</td>
                <td>${r.residual}</td>
                <td>${r.iterStr}</td>
                <td>
                    <span class="status-pill ${r.ok ? "st-ok" : "st-err"}">
                        ${r.ok ? "VERIFICADO" : "REVISAR"}
                    </span>
                </td>
            </tr>
        `).join("");
    }

    function renderTablaIteraciones(headers, rows) {
        elemento("thead-iteraciones").innerHTML = `
            <tr>
                ${headers.map(h => `<th>${h}</th>`).join("")}
            </tr>
        `;

        elemento("tbody-iteraciones").innerHTML = rows.map(row => `
            <tr>
                ${row.map(c => `<td>${c}</td>`).join("")}
            </tr>
        `).join("");
    }

    // =========================================================
    // GRÁFICOS
    // =========================================================

    function renderCharts(c1, c2) {
        if (chart1Instance) chart1Instance.destroy();
        if (chart2Instance) chart2Instance.destroy();

        elemento("chart1-title").innerHTML =
            `<i class="fa-solid fa-chart-line"></i> ${c1.title}`;

        elemento("chart2-title").innerHTML =
            `<i class="fa-solid fa-chart-area"></i> ${c2.title}`;

        function opciones(logY) {
            return {
                responsive: true,
                maintainAspectRatio: false,

                interaction: {
                    mode: "index",
                    intersect: false
                },

                plugins: {
                    legend: {
                        labels: {
                            color: "#cbd5e1",
                            font: { size: 11 }
                        }
                    }
                },

                scales: {
                    x: {
                        ticks: {
                            color: "#94a3b8",
                            maxTicksLimit: 12
                        },
                        grid: {
                            color: "rgba(148,163,184,0.08)"
                        }
                    },

                    y: {
                        type: logY ? "logarithmic" : "linear",
                        ticks: { color: "#94a3b8" },
                        grid: { color: "rgba(148,163,184,0.08)" }
                    }
                }
            };
        }

        chart1Instance = new Chart(elemento("canvas-chart-1"), {
            type: "line",
            data: { labels: c1.labels, datasets: c1.datasets },
            options: opciones(false)
        });

        chart2Instance = new Chart(elemento("canvas-chart-2"), {
            type: "line",
            data: { labels: c2.labels, datasets: c2.datasets },
            options: opciones(Boolean(c2.logY))
        });
    }

    // =========================================================
    // MATRIZ DE LOS 12 ESCENARIOS
    // =========================================================

    function ejecutarTodos12(irAMatriz = true) {
        const cuerpo = elemento("tbody-matriz-12");
        if (!cuerpo) return;

        const filasHTML = [];

        MODULOS().forEach(modulo => {
            ESCENARIOS.forEach(escenario => {
                const parametros = copiar(modulo.escenarios[escenario].params);

                let resultado;

                try {
                    if (modulo.id === "detencion") {
                        resultado = simularModulo1(parametros);
                    } else if (modulo.id === "deterioro") {
                        resultado = simularModulo2(parametros, escenario);
                    } else if (modulo.id === "oscilaciones") {
                        resultado = simularModulo3(parametros);
                    } else {
                        resultado = simularModulo4(parametros);
                    }

                    const principal = resultado.filas[0];

                    filasHTML.push(`
                        <tr>
                            <td>
                                <strong>${modulo.codigo}</strong>
                                · ${escenario}
                            </td>

                            <td>${principal.nombre}</td>

                            <td>
                                ${Object.entries(parametros)
                                    .slice(0, 3)
                                    .map(([k, v]) => `${k}=${v}`)
                                    .join(", ")}
                            </td>

                            <td>${resultado.resumenPrincipal}</td>

                            <td>
                                E_abs=${principal.e_abs}
                                | Residual=${principal.residual}
                            </td>

                            <td>
                                <span class="status-pill ${principal.ok ? "st-ok" : "st-warn"}">
                                    ${principal.ok ? "VERIFICADO" : "REVISAR"}
                                </span>
                            </td>

                            <td>
                                <button
                                    class="btn btn-sm btn-outline"
                                    onclick="App.cargarEnLab('${modulo.id}','${escenario}')">
                                    Abrir
                                </button>
                            </td>
                        </tr>
                    `);

                } catch (error) {
                    filasHTML.push(`
                        <tr>
                            <td><strong>${modulo.codigo}</strong> · ${escenario}</td>
                            <td colspan="5">Error: ${error.message}</td>
                            <td>
                                <button class="btn btn-sm btn-outline"
                                    onclick="App.cargarEnLab('${modulo.id}','${escenario}')">
                                    Abrir
                                </button>
                            </td>
                        </tr>
                    `);
                }
            });
        });

        cuerpo.innerHTML = filasHTML.join("");

        if (irAMatriz) {
            switchView("matriz");
        }
    }

    function cargarEnLab(id, escenario) {
        if (!moduloPorId(id)) return;

        moduloActual = id;

        elemento("sel-modulo").value = id;

        switchView("lab");

        onSelectEscenario(escenario);
    }

    // =========================================================
    // PERSISTENCIA
    // =========================================================

    function guardarSimulacionActual() {
        if (!ultimaEjecucion) {
            ejecutarSimulacion();
        }

        if (!ultimaEjecucion) return;

        try {
            const guardada = DBStore.guardarSimulacion(ultimaEjecucion);

            actualizarContadorHistorial();

            mostrarAlerta(
                `Simulación guardada correctamente. ID: ${guardada.id}. ` +
                `Puedes recargar la página y recuperarla desde el historial.`,
                "ok"
            );

        } catch (error) {
            mostrarAlerta(error.message);
        }
    }

    function actualizarContadorHistorial() {
        const contador = elemento("hist-count");

        if (contador) {
            contador.textContent = DBStore.listarSimulaciones().length;
        }
    }

    function renderHistorial() {
        const tbody = elemento("tbody-historial");
        if (!tbody) return;

        const busqueda = (
            elemento("search-historial")?.value || ""
        ).trim().toLowerCase();

        const lista = DBStore.listarSimulaciones().filter(s => {
            const contenido = [
                s.id,
                s.moduloTitulo,
                s.escenario,
                s.resumenPrincipal
            ].join(" ").toLowerCase();

            return contenido.includes(busqueda);
        });

        if (!lista.length) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7" style="text-align:center;color:#94a3b8">
                        No existen registros que coincidan con la búsqueda.
                    </td>
                </tr>
            `;

            actualizarContadorHistorial();
            return;
        }

        tbody.innerHTML = lista.map(s => `
            <tr>
                <td><strong>${s.id}</strong></td>
                <td>${s.fecha}</td>
                <td>${s.moduloTitulo}</td>
                <td>${s.escenario}</td>
                <td>${s.resumenPrincipal}</td>

                <td>
                    <span class="status-pill st-ok">GUARDADO</span>
                </td>

                <td>
                    <button
                        class="btn btn-sm btn-primary"
                        onclick="App.recuperarYVerificar('${s.id}')">
                        <i class="fa-solid fa-rotate"></i>
                        Recuperar
                    </button>

                    <button
                        class="btn btn-sm btn-outline"
                        onclick="App.borrarSim('${s.id}')">
                        <i class="fa-solid fa-trash"></i>
                        Eliminar
                    </button>
                </td>
            </tr>
        `).join("");

        actualizarContadorHistorial();
    }

    function recuperarYVerificar(id) {
        const registro = DBStore.obtenerPorId(id);

        if (!registro) {
            mostrarAlerta("No se encontró la simulación solicitada.");
            return;
        }

        moduloActual = registro.moduloId;
        escenarioActual = registro.escenario;
        paramsActuales = copiar(registro.params);

        elemento("sel-modulo").value = moduloActual;

        switchView("lab");

        document.querySelectorAll(".scen-btn").forEach(b => {
            b.classList.toggle("active", b.dataset.scen === escenarioActual);
        });

        const modulo = moduloPorId(moduloActual);
        const escenario = modulo.escenarios[escenarioActual];

        elemento("lab-model-info").innerHTML = `
            <strong>${modulo.codigo} — ${modulo.titulo}
            [${escenario.nombre}]:</strong>
            ${escenario.descripcion}
        `;

        renderParamInputs();

        // Se recalcula con los parámetros guardados para verificar.
        ejecutarSimulacion();

        if (!ultimaEjecucion) return;

        const ejecucionRecalculada = copiar(ultimaEjecucion);
        const valorOriginal = Number(registro.valorVerificacion);
        const valorNuevo = Number(ejecucionRecalculada.valorVerificacion);

        const diferencia = Math.abs(valorOriginal - valorNuevo);

        const tolerancia = Math.max(
            1e-8,
            Number(registro.params.tol || 1e-6) * 10
        );

        const coincide =
            Number.isFinite(diferencia) && diferencia <= tolerancia;

        mostrarAlerta(
            `Verificación del registro ${registro.id}: ` +
            `diferencia = ${fmt(diferencia, 10)}. ` +
            `Tolerancia = ${fmt(tolerancia, 10)}. ` +
            (coincide
                ? "Los resultados coinciden dentro de la tolerancia."
                : "La diferencia supera la tolerancia definida."),
            coincide ? "ok" : "warning"
        );

        // Se muestra el experimento original guardado (tablas y gráficos).
        if (
            registro.filas && registro.iterHeaders && registro.iterRows &&
            registro.chart1 && registro.chart2
        ) {
            ultimaEjecucion = copiar(registro);
            renderizarEjecucion(ultimaEjecucion);
        }
    }

    function borrarSim(id) {
        const eliminado = DBStore.eliminarPorId(id);

        if (!eliminado) {
            alert("No se encontró el registro.");
            return;
        }

        renderHistorial();
        actualizarContadorHistorial();
    }

    // =========================================================
    // INICIO Y API PÚBLICA
    // =========================================================

    window.addEventListener("DOMContentLoaded", init);

    return {
        switchView,
        openModule,

        onSelectModulo,
        onSelectEscenario,

        resetParams,
        updateParam,

        ejecutarSimulacion,
        ejecutarTodos12,

        cargarEnLab,

        guardarSimulacionActual,
        renderHistorial,

        recuperarYVerificar,
        borrarSim
    };

})();
