/**
 * SIMTELE-RISK
 * Persistencia local de simulaciones.
 *
 * Almacenamiento real: localStorage.
 * El esquema SQL se proporciona como estructura relacional
 * para una futura conexión con una base de datos.
 */

const DBStore = (() => {
    "use strict";

    const KEY = "SIMTELE_RISK_DB_V4";
    const KEYS_ANTERIORES = ["SIMTELE_RISK_DB_V3", "SIMTELE_RISK_DB_V2"];
    const MAX_REGISTROS = 100;

    const SQL_DDL = `-- SIMTELE-RISK
-- Esquema relacional de referencia
-- Compatible con SQLite

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS caso_estudio (
    id VARCHAR(32) PRIMARY KEY,
    nombre VARCHAR(120) NOT NULL,
    modelo_version VARCHAR(20) NOT NULL
);

CREATE TABLE IF NOT EXISTS escenario (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    caso_id VARCHAR(32) NOT NULL,
    tipo VARCHAR(30) NOT NULL
        CHECK (tipo IN ('NORMAL', 'ESTRES', 'MAL_CONDICIONADO')),
    parametros_json TEXT NOT NULL,
    fuente_datos TEXT NOT NULL,
    FOREIGN KEY (caso_id) REFERENCES caso_estudio(id)
);

CREATE TABLE IF NOT EXISTS simulacion (
    id VARCHAR(40) PRIMARY KEY,
    escenario_id INTEGER,
    fecha TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    equipo VARCHAR(80),
    estado VARCHAR(30) NOT NULL,
    modulo_id VARCHAR(32),
    escenario_tipo VARCHAR(30),
    parametros_json TEXT,
    resultados_json TEXT,
    FOREIGN KEY (escenario_id) REFERENCES escenario(id)
);

CREATE TABLE IF NOT EXISTS ejecucion_metodo (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    simulacion_id VARCHAR(40) NOT NULL,
    metodo VARCHAR(80) NOT NULL,
    tolerancia DOUBLE,
    paso DOUBLE,
    max_iter INTEGER,
    convergio BOOLEAN NOT NULL,
    tiempo_ms DOUBLE,
    FOREIGN KEY (simulacion_id) REFERENCES simulacion(id)
);

CREATE TABLE IF NOT EXISTS iteracion_resultado (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ejecucion_id INTEGER NOT NULL,
    numero INTEGER NOT NULL,
    aproximacion_json TEXT NOT NULL,
    residual DOUBLE,
    error_abs DOUBLE,
    error_rel DOUBLE,
    FOREIGN KEY (ejecucion_id) REFERENCES ejecucion_metodo(id)
);

CREATE TABLE IF NOT EXISTS resultado_resumen (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ejecucion_id INTEGER NOT NULL,
    referencia DOUBLE,
    valor_json TEXT NOT NULL,
    metrica_error_json TEXT NOT NULL,
    interpretacion TEXT NOT NULL,
    FOREIGN KEY (ejecucion_id) REFERENCES ejecucion_metodo(id)
);

INSERT OR IGNORE INTO caso_estudio
(id, nombre, modelo_version) VALUES
('detencion', 'Detención de emergencia de cabinas', 'v3.0'),
('deterioro', 'Deterioro mecánico y mantenimiento', 'v3.0'),
('oscilaciones', 'Oscilaciones por viento en vano', 'v3.0'),
('sensores', 'Reconstrucción de señales de sensores', 'v3.0');
`;

    // ---------------------------------------------------------
    // UTILIDADES INTERNAS
    // ---------------------------------------------------------

    function clonar(objeto) {
        if (objeto === undefined || objeto === null) {
            return objeto;
        }

        return JSON.parse(JSON.stringify(objeto));
    }

    function generarId() {
        const fecha = Date.now().toString(36).toUpperCase();
        const aleatorio = Math.random().toString(36).slice(2, 7).toUpperCase();

        return "SIM-" + fecha + "-" + aleatorio;
    }

    function fechaLegible(fecha) {
        return new Date(fecha).toLocaleString("es-BO");
    }

    function estructuraVacia() {
        return {
            version: 4,
            simulaciones: []
        };
    }

    // ---------------------------------------------------------
    // CARGA Y MIGRACIÓN
    // ---------------------------------------------------------

    function load() {
        try {
            let raw = localStorage.getItem(KEY);

            // Migración progresiva: V3 o V2 se conservan y pasan a V4.
            if (!raw) {
                for (const claveAnterior of KEYS_ANTERIORES) {
                    raw = localStorage.getItem(claveAnterior);
                    if (raw) break;
                }
            }

            if (!raw) return estructuraVacia();

            const datos = JSON.parse(raw);

            if (!datos || !Array.isArray(datos.simulaciones)) {
                return estructuraVacia();
            }

            const migrado = {
                version: 4,
                simulaciones: datos.simulaciones.map(registro => ({
                    ...registro,
                    versionRegistro: registro.versionRegistro || 3,
                    iterHeaders: Array.isArray(registro.iterHeaders) ? registro.iterHeaders : [],
                    iterRows: Array.isArray(registro.iterRows) ? registro.iterRows : [],
                    chart1: registro.chart1 || null,
                    chart2: registro.chart2 || null
                }))
            };

            // Escribe la versión nueva solo cuando todavía no existe.
            if (!localStorage.getItem(KEY)) {
                localStorage.setItem(KEY, JSON.stringify(migrado));
            }

            return migrado;

        } catch (error) {
            console.error("Error al cargar el historial:", error);

            // No se elimina el dato dañado; la aplicación puede seguir abriendo.
            return estructuraVacia();
        }
    }

    function save(db) {
        try {
            localStorage.setItem(KEY, JSON.stringify(db));
            return true;

        } catch (error) {
            console.error("Error al guardar el historial:", error);

            if (error.name === "QuotaExceededError") {
                throw new Error(
                    "El almacenamiento del navegador está lleno. " +
                    "Exporta el historial y elimina registros antiguos."
                );
            }

            throw new Error("No se pudo guardar la simulación.");
        }
    }

    // ---------------------------------------------------------
    // GUARDAR SIMULACIÓN
    // ---------------------------------------------------------

    function guardarSimulacion(registro) {
        if (!registro || typeof registro !== "object") {
            throw new Error("El registro de simulación no es válido.");
        }

        const db = load();
        const ahora = new Date();

        const entrada = clonar(registro);

        const nuevaSimulacion = {
            id: generarId(),

            fecha: fechaLegible(ahora),
            fechaISO: ahora.toISOString(),

            moduloId: entrada.moduloId || "sin_modulo",
            moduloTitulo: entrada.moduloTitulo || "Módulo sin identificar",

            escenario: entrada.escenario || "NORMAL",

            params: entrada.params || {},

            filas: Array.isArray(entrada.filas)
                ? entrada.filas
                : [],

            resumenPrincipal: entrada.resumenPrincipal || "Sin resumen",

            valorVerificacion:
                entrada.valorVerificacion !== undefined
                    ? entrada.valorVerificacion
                    : null,

            conclusiones: entrada.conclusiones || {},

            // Se conserva el experimento completo para recuperarlo sin
            // depender exclusivamente de volver a ejecutar los métodos.
            iterHeaders: Array.isArray(entrada.iterHeaders)
                ? entrada.iterHeaders
                : [],

            iterRows: Array.isArray(entrada.iterRows)
                ? entrada.iterRows
                : [],

            chart1: entrada.chart1 || null,
            chart2: entrada.chart2 || null,

            estado: entrada.estado || "COMPLETADA",

            versionRegistro: 4
        };

        db.simulaciones.unshift(nuevaSimulacion);

        // Evitar que el historial crezca indefinidamente.
        if (db.simulaciones.length > MAX_REGISTROS) {
            db.simulaciones = db.simulaciones.slice(0, MAX_REGISTROS);
        }

        save(db);

        return clonar(nuevaSimulacion);
    }

    // ---------------------------------------------------------
    // CONSULTAR HISTORIAL
    // ---------------------------------------------------------

    function listarSimulaciones() {
        const db = load();

        return clonar(db.simulaciones);
    }

    function obtenerPorId(id) {
        if (!id) {
            return null;
        }

        const db = load();

        const registro = db.simulaciones.find(
            simulacion => simulacion.id === id
        );

        return registro ? clonar(registro) : null;
    }

    function buscarSimulaciones(texto) {
        const consulta = String(texto || "")
            .trim()
            .toLowerCase();

        if (!consulta) {
            return listarSimulaciones();
        }

        return listarSimulaciones().filter(simulacion => {
            const contenido = [
                simulacion.id,
                simulacion.moduloId,
                simulacion.moduloTitulo,
                simulacion.escenario,
                simulacion.resumenPrincipal
            ].join(" ").toLowerCase();

            return contenido.includes(consulta);
        });
    }

    // ---------------------------------------------------------
    // ELIMINAR REGISTROS
    // ---------------------------------------------------------

    function eliminarPorId(id) {
        if (!id) {
            return false;
        }

        const db = load();
        const cantidadAnterior = db.simulaciones.length;

        db.simulaciones = db.simulaciones.filter(
            simulacion => simulacion.id !== id
        );

        if (db.simulaciones.length === cantidadAnterior) {
            return false;
        }

        save(db);
        return true;
    }

    function eliminarTodo() {
        save(estructuraVacia());
        return true;
    }

    // ---------------------------------------------------------
    // EXPORTAR HISTORIAL JSON
    // ---------------------------------------------------------

    function exportarJSON() {
        const db = load();

        const contenido = JSON.stringify(db, null, 2);

        descargarArchivo(
            contenido,
            "historial_simtele_risk.json",
            "application/json;charset=utf-8"
        );
    }

    // ---------------------------------------------------------
    // DESCARGAR ESQUEMA SQL
    // ---------------------------------------------------------

    function descargarSQL() {
        descargarArchivo(
            SQL_DDL,
            "schema_simtele_risk.sql",
            "text/sql;charset=utf-8"
        );
    }

    // ---------------------------------------------------------
    // DESCARGA GENERAL
    // ---------------------------------------------------------

    function descargarArchivo(contenido, nombre, tipo) {
        const blob = new Blob([contenido], { type: tipo });
        const url = URL.createObjectURL(blob);

        const enlace = document.createElement("a");

        enlace.href = url;
        enlace.download = nombre;

        document.body.appendChild(enlace);
        enlace.click();
        document.body.removeChild(enlace);

        // Da tiempo al navegador para iniciar la descarga antes de liberar URL.
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    // ---------------------------------------------------------
    // INFORMACIÓN DEL ALMACENAMIENTO
    // ---------------------------------------------------------

    function obtenerEstadisticas() {
        const db = load();

        const cantidad = db.simulaciones.length;

        const porModulo = {};

        db.simulaciones.forEach(simulacion => {
            const modulo = simulacion.moduloId || "sin_modulo";

            if (!porModulo[modulo]) {
                porModulo[modulo] = 0;
            }

            porModulo[modulo]++;
        });

        return {
            total: cantidad,
            porModulo: porModulo,
            version: db.version
        };
    }

    // ---------------------------------------------------------
    // API PÚBLICA
    // Se conservan los nombres que utiliza app.js.
    // ---------------------------------------------------------

    return {
        SQL_DDL,

        guardarSimulacion,
        listarSimulaciones,
        obtenerPorId,
        buscarSimulaciones,

        eliminarPorId,
        eliminarTodo,

        descargarSQL,
        exportarJSON,

        obtenerEstadisticas
    };

})();
