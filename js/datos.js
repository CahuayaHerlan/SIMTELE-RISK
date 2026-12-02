/**
 * SIMTELE-RISK
 * Datos de los cuatro módulos y sus escenarios experimentales.
 */

const SIMTELE_DATA = {
    modulos: [
        {
            id: "detencion",
            codigo: "M01",
            titulo: "Detención de emergencia de cabinas",
            pregunta: "¿Cómo varían el tiempo y la distancia de detención cuando cambian la velocidad inicial y la desaceleración?",
            icono: "fa-train",
            color: "#0ea5e9",
            ecuaciones: [
                "v(t) = v0 - a(t + 0.5γt²)",
                "x'(t) = v(t)"
            ],
            familias: ["Raíces", "Integración", "EDO"],
            escenarios: {
                NORMAL: {
                    nombre: "Normal",
                    descripcion: "Parámetros nominales de velocidad y frenado.",
                    fuente: "Datos sintéticos de referencia.",
                    params: {
                        v0: 20,
                        a: 2,
                        gamma: 0,
                        x0: 0,
                        t_reaccion: 1.2,
                        tol: 0.000001,
                        n_sub: 20,
                        paso_h: 0.05
                    }
                },
                ESTRES: {
                    nombre: "Estrés",
                    descripcion: "Mayor velocidad inicial y menor desaceleración.",
                    fuente: "Perturbación experimental sintética.",
                    params: {
                        v0: 30,
                        a: 1.2,
                        gamma: 0.01,
                        x0: 0,
                        t_reaccion: 1.5,
                        tol: 0.000001,
                        n_sub: 40,
                        paso_h: 0.1
                    }
                },
                MAL_CONDICIONADO: {
                    nombre: "Mal condicionado",
                    descripcion: "Desaceleración pequeña para observar la sensibilidad del tiempo de detención.",
                    fuente: "Prueba de sensibilidad de parámetros.",
                    params: {
                        v0: 25,
                        a: 0.25,
                        gamma: 0.001,
                        x0: 0,
                        t_reaccion: 2,
                        tol: 0.0000001,
                        n_sub: 80,
                        paso_h: 0.1
                    }
                }
            }
        },

        {
            id: "deterioro",
            codigo: "M02",
            titulo: "Deterioro mecánico y mantenimiento",
            pregunta: "¿En qué instante un indicador hipotético de deterioro alcanza el umbral de inspección?",
            icono: "fa-gears",
            color: "#f59e0b",
            ecuaciones: [
                "D(t) = D0 + αt + βt²",
                "D(t) - Dumbral = 0"
            ],
            familias: ["Raíces", "Sistemas lineales"],
            escenarios: {
                NORMAL: {
                    nombre: "Normal",
                    descripcion: "Crecimiento moderado del indicador de deterioro.",
                    fuente: "Modelo cuadrático sintético.",
                    params: {
                        D0: 10,
                        alpha: 1.5,
                        beta: 0.08,
                        D_umbral: 40,
                        tol: 0.000001
                    }
                },
                ESTRES: {
                    nombre: "Estrés",
                    descripcion: "Incremento de las tasas de deterioro.",
                    fuente: "Perturbación de coeficientes.",
                    params: {
                        D0: 15,
                        alpha: 2.5,
                        beta: 0.16,
                        D_umbral: 55,
                        tol: 0.000001
                    }
                },
                MAL_CONDICIONADO: {
                    nombre: "Mal condicionado",
                    descripcion: "Coeficientes que producen una raíz sensible ante perturbaciones.",
                    fuente: "Prueba de sensibilidad numérica.",
                    params: {
                        D0: 20,
                        alpha: 0.02,
                        beta: 0.002,
                        D_umbral: 20.1,
                        tol: 0.0000001,
                        cond_alta: true
                    }
                }
            }
        },

        {
            id: "oscilaciones",
            codigo: "M03",
            titulo: "Oscilaciones por viento en vano",
            pregunta: "¿Cómo cambia la oscilación al modificar la fuerza externa, el amortiguamiento y los parámetros del modelo?",
            icono: "fa-wind",
            color: "#10b981",
            ecuaciones: [
                "x' = v",
                "v' = (F(t) - cv - kx)/m"
            ],
            familias: ["EDO", "Integración"],
            escenarios: {
                NORMAL: {
                    nombre: "Normal",
                    descripcion: "Respuesta dinámica con fuerza externa moderada.",
                    fuente: "Modelo masa-resorte-amortiguador.",
                    params: {
                        m: 1000,
                        c: 300,
                        k: 12000,
                        F0: 500,
                        wf: 2,
                        x0: 0.02,
                        v0: 0,
                        h: 0.05,
                        T: 10
                    }
                },
                ESTRES: {
                    nombre: "Estrés",
                    descripcion: "Mayor fuerza externa y menor amortiguamiento.",
                    fuente: "Perturbación de la fuerza y amortiguamiento.",
                    params: {
                        m: 1000,
                        c: 100,
                        k: 12000,
                        F0: 1800,
                        wf: 3,
                        x0: 0.05,
                        v0: 0,
                        h: 0.05,
                        T: 15
                    }
                },
                MAL_CONDICIONADO: {
                    nombre: "Mal condicionado",
                    descripcion: "Paso de integración amplio para examinar la sensibilidad numérica.",
                    fuente: "Prueba de paso temporal.",
                    params: {
                        m: 500,
                        c: 20,
                        k: 30000,
                        F0: 2500,
                        wf: 7,
                        x0: 0.1,
                        v0: 0,
                        h: 0.2,
                        T: 12
                    }
                }
            }
        },

        {
            id: "sensores",
            codigo: "M04",
            titulo: "Reconstrucción de señales de sensores",
            pregunta: "¿Cómo reconstruir datos faltantes y medir la distorsión causada por el ruido?",
            icono: "fa-wave-square",
            color: "#8b5cf6",
            ecuaciones: [
                "y(t) = sen(t)",
                "y(t) = e^(-0.4t) cos(2t)"
            ],
            familias: ["Interpolación", "Raíces"],
            escenarios: {
                NORMAL: {
                    nombre: "Normal",
                    descripcion: "Reconstrucción de una señal con nodos regulares y sin ruido.",
                    fuente: "Función analítica sintética.",
                    params: {
                        n_nodos: 7,
                        ruido: 0,
                        perturb_central: 0,
                        t_eval: 1.5,
                        funcion: "sin",
                        tol: 0.00000001,
                        max_iter: 200
                    }
                },
                ESTRES: {
                    nombre: "Estrés",
                    descripcion: "Reconstrucción con perturbaciones en las lecturas.",
                    fuente: "Ruido sintético.",
                    params: {
                        n_nodos: 9,
                        ruido: 0.04,
                        perturb_central: 0.08,
                        t_eval: 2,
                        funcion: "sin",
                        tol: 0.00000001,
                        max_iter: 300
                    }
                },
                MAL_CONDICIONADO: {
                    nombre: "Mal condicionado",
                    descripcion: "Mayor número de nodos y perturbación central para analizar sensibilidad.",
                    fuente: "Prueba de sensibilidad interpolatoria.",
                    params: {
                        n_nodos: 15,
                        ruido: 0.02,
                        perturb_central: 0.15,
                        t_eval: 5.8,
                        funcion: "exp",
                        tol: 0.0000000001,
                        max_iter: 500
                    }
                }
            }
        }
    ],

    matricesSPD: {
        NORMAL: {
            A: [
                [10, 2, 1, 1],
                [2, 9, 1, 1],
                [1, 1, 8, 2],
                [1, 1, 2, 7]
            ],
            xExacta: [1, 2, 3, 4]
        },

        MAL_CONDICIONADO: {
            // Matriz de Hilbert: simétrica y definida positiva.
            A: [
                [1, 1 / 2, 1 / 3, 1 / 4],
                [1 / 2, 1 / 3, 1 / 4, 1 / 5],
                [1 / 3, 1 / 4, 1 / 5, 1 / 6],
                [1 / 4, 1 / 5, 1 / 6, 1 / 7]
            ],
            xExacta: [1, 2, 3, 4]
        }
    }
};
