-- ============================================================
-- SIMTELE-RISK
-- Esquema relacional de referencia
-- Proyecto Integrador COM-254
-- Universidad Mayor de San Andrés
-- Ingeniería de Sistemas
--
-- Motor de referencia: SQLite
-- ============================================================

PRAGMA foreign_keys = ON;

-- ============================================================
-- 1. CASO DE ESTUDIO
-- ============================================================

CREATE TABLE IF NOT EXISTS caso_estudio (
    id VARCHAR(32) PRIMARY KEY,
    nombre VARCHAR(120) NOT NULL,
    modelo_version VARCHAR(20) NOT NULL
);

-- ============================================================
-- 2. ESCENARIO EXPERIMENTAL
-- ============================================================

CREATE TABLE IF NOT EXISTS escenario (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    caso_id VARCHAR(32) NOT NULL,

    tipo VARCHAR(30) NOT NULL
        CHECK (
            tipo IN (
                'NORMAL',
                'ESTRES',
                'MAL_CONDICIONADO'
            )
        ),

    parametros_json TEXT NOT NULL,
    fuente_datos TEXT NOT NULL,

    FOREIGN KEY (caso_id)
        REFERENCES caso_estudio(id)
);

-- ============================================================
-- 3. SIMULACIÓN
-- ============================================================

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

    FOREIGN KEY (escenario_id)
        REFERENCES escenario(id)
);

-- ============================================================
-- 4. EJECUCIÓN DE MÉTODOS
-- ============================================================

CREATE TABLE IF NOT EXISTS ejecucion_metodo (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    simulacion_id VARCHAR(40) NOT NULL,

    metodo VARCHAR(80) NOT NULL,

    tolerancia DOUBLE,
    paso DOUBLE,
    max_iter INTEGER,

    convergio BOOLEAN NOT NULL,
    tiempo_ms DOUBLE,

    FOREIGN KEY (simulacion_id)
        REFERENCES simulacion(id)
);

-- ============================================================
-- 5. RESULTADOS DE ITERACIONES
-- ============================================================

CREATE TABLE IF NOT EXISTS iteracion_resultado (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    ejecucion_id INTEGER NOT NULL,

    numero INTEGER NOT NULL,

    aproximacion_json TEXT NOT NULL,

    residual DOUBLE,
    error_abs DOUBLE,
    error_rel DOUBLE,

    FOREIGN KEY (ejecucion_id)
        REFERENCES ejecucion_metodo(id)
);

-- ============================================================
-- 6. RESUMEN DE RESULTADOS
-- ============================================================

CREATE TABLE IF NOT EXISTS resultado_resumen (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    ejecucion_id INTEGER NOT NULL,

    referencia DOUBLE,

    valor_json TEXT NOT NULL,
    metrica_error_json TEXT NOT NULL,

    interpretacion TEXT NOT NULL,

    FOREIGN KEY (ejecucion_id)
        REFERENCES ejecucion_metodo(id)
);

-- ============================================================
-- DATOS INICIALES: LOS CUATRO MÓDULOS
-- ============================================================

INSERT OR IGNORE INTO caso_estudio
(id, nombre, modelo_version)
VALUES
(
    'detencion',
    'Detención de emergencia de cabinas',
    'v3.0'
),
(
    'deterioro',
    'Deterioro mecánico y mantenimiento',
    'v3.0'
),
(
    'oscilaciones',
    'Oscilaciones por viento en vano',
    'v3.0'
),
(
    'sensores',
    'Reconstrucción de señales de sensores',
    'v3.0'
);

-- ============================================================
-- CONSULTAS DE COMPROBACIÓN
-- ============================================================

-- Ver los cuatro módulos registrados.
SELECT *
FROM caso_estudio;

-- Consultar los escenarios existentes.
SELECT *
FROM escenario;

-- Consultar las simulaciones guardadas.
SELECT *
FROM simulacion;

-- Consultar los métodos ejecutados.
SELECT *
FROM ejecucion_metodo;

-- Consultar los resultados de iteraciones.
SELECT *
FROM iteracion_resultado;

-- Consultar los resúmenes.
SELECT *
FROM resultado_resumen;
