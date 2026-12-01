# Pendientes – Tercera entrega (Competencias, Escenarios y Chat)

Nov 30, 2026 · @Alexander

Sustentación: **9 de diciembre de 2026**, por equipos e individual.

La segunda entrega ya dejó con backend y vista las historias HU-GC-08 a HU-GC-11 y HU-GE-01 a HU-GE-05: desarrollo del torneo, pizarra, métodos de pago, apuestas, escenarios, localidades, boletos y equipos favoritos. El módulo de IA generativa (Anexo 5) salió del alcance. Lo que sigue son las correcciones nuevas del profesor y el módulo de chat, con su responsable.

**Anexos de esta entrega (1 de diciembre):** el texto del Anexo 3 no cambió. El Anexo 4 (Gestión de escenarios) quedó copiado en `docs/historias/anexo-4-gestion-escenarios.md`; frente a lo que ya está construido, lo único nuevo es el criterio 18 de HU-GE-04 (pago electrónico con ePayco **según el método de pago seleccionado por el aficionado**). Los escenarios dentro de otros escenarios (HU-GE-01 #11) ya están implementados.

**Ojo:** la auditoría de la entrega 2 (`tutoriales/0_4_Auditoria_entrega_2.md`) solo cubrió hasta HU-GC-08. Las historias HU-GC-09 a HU-GC-11 y HU-GE-01 a HU-GE-05 están construidas pero **nunca se revisaron criterio por criterio**. Cada uno audita las que construyó.

**Decisión del equipo:** todo lo nuevo (chat, sockets, pagos y herencia) va en `ms-sports`. No se crea otro microservicio.

## Lo que revisa el profesor

| Historia o requisito | Interfaz | Qué revisa |
| --- | --- | --- |
| HU-GC-08 – Desarrollo del torneo | Sí | Ya está hecha en la entrega 2 |
| HU-GC-09 – Seguimiento del partido | Sí | Un script de **Python** manda coordenadas al azar y el front las ve **obligatoriamente por socket**. Si todo se hace en el frontend, no se acepta |
| HU-GC-10 – Métodos de pago | No | |
| HU-GC-11 – Apuestas | Sí | |
| HU-GE-01 a HU-GE-03 – Escenarios, asignación y localidades | No | |
| HU-GE-04 – Venta de entradas | Sí | ePayco: se envía el valor, el usuario paga con una tarjeta de prueba, ePayco manda el correo de pago exitoso y en nuestra base queda registrado que ePayco confirmó el pago |
| HU-GE-05 – Equipos de interés | Sí | |
| Chat entre usuarios (HU-GH-01) | Sí | **Obligatorio con WebSockets** |
| Herencia hincha/jugador | Sí | Registro con correo donde el usuario completa su perfil como hincha, como jugador o como ambos (ej.: Dairo Moreno, jugador e hincha del Once Caldas) |
| Docker | — | Todos los microservicios, las bases de datos y el frontend en contenedores |
| Videos | — | Video en inglés sobre la arquitectura y video tutorial para "vender" el sistema; aparecen todos los miembros |

## Estado actual (revisado el 30 de noviembre)

| Requisito | Estado |
| --- | --- |
| Chat | No existe. No hay gateway ni `socket.io` en ningún repo |
| Pizarra (HU-GC-09) | El simulador es Node (`scripts/simulate-positions.mjs`) y la vista consulta con `setInterval` (`useBoard.ts`). No cumple: falta Python y socket |
| ePayco (HU-GE-04) | No hay integración. El boleto se compra sin pago |
| Herencia hincha/jugador | `Fan` tiene `security_user_id`. `Player` no lo tiene y tampoco tiene correo |
| Docker | No hay ningún Dockerfile ni `docker-compose` |

## Fechas límite

| Hito | Fecha |
| --- | --- |
| Acuerdo entre Cristhian y Alejandra sobre cómo buscar un usuario por correo (hincha o jugador) | Dic 2, 2026 |
| Prueba de ePayco con URL pública (ngrok) funcionando | Dic 3, 2026 |
| Funcionalidades terminadas, backend y frontend | Dic 6, 2026 |
| Todo corriendo en Docker | Dic 7, 2026 |
| Videos grabados y ensayo de la sustentación | Dic 8, 2026 |

## Dependencias entre tareas

Casi todo se puede trabajar en paralelo. Estos son los únicos puntos donde una tarea depende de otra, y cómo evitar quedarse esperando.

| Dependencia | Quién espera a quién | Cómo no frenarse |
| --- | --- | --- |
| Validar que el destinatario del chat sea hincha o jugador | Alejandra espera a Cristhian (hoy solo `Fan` tiene correo y usuario; `Player` no) | Alejandra programa la validación contra una interfaz (por ejemplo `UserProfileLookup`) que al inicio solo busca en `Fan`. Cuando `Player` quede ligado al usuario, se agrega esa búsqueda sin tocar el chat. Acuerdo antes del 2 de diciembre |
| Permisos en `ms_security` | Alejandra y Fercho esperan a Cristhian para ver sus vistas en el menú y probar con un hincha | Cada uno le pasa a Cristhian sus rutas apenas existan, o las registra él mismo |
| `docker-compose` | Alejandra necesita lo de todos al final | Alejandra lo arma desde ya con el código actual. Fercho avisa las variables de ePayco y Cristhian cómo se ejecuta el script de Python |

### Riesgo de conflictos (no bloquean, pero chocan en el merge)

- **Sockets:** el chat y la pizarra usan WebSockets en el mismo microservicio. Alejandra deja primero la base (`@nestjs/websockets` y la validación del token al conectar) y Cristhian la reutiliza con otro *namespace*: `/chat` y `/match-positions`.
- **Entidad `Fan`:** si la herencia la cambia (por ejemplo, con una clase base), choca con boletos y pagos de Fercho. Cristhian avisa antes de tocarla.
- **Archivos compartidos:** `app.module.ts`, migraciones y el menú de las vistas. Ramas cortas y merges frecuentes.

## Alejandra

- [ ] **Backend** · Chat en `ms-sports`: entidades Conversación y Mensaje, gateway de socket, envío y recepción en tiempo real, historial y lista de conversaciones del usuario.
- [ ] **Backend** · Reglas del chat: iniciar con el correo del destinatario, que debe ser hincha o jugador registrado; conversaciones de solo dos personas; continuar la existente en vez de crear otra; no permitir mensajes vacíos; solo los participantes leen los mensajes; avisar si el destinatario no está disponible. Depende del acuerdo con Cristhian.
- [ ] **Frontend** · Vista de chat según el mockup: lista de conversaciones con búsqueda, panel de mensajes con fecha y hora, y panel "Iniciar conversación" por correo.
- [ ] **Auditoría** · HU-GE-01, HU-GE-02 y HU-GE-03 contra el Anexo 4, criterio por criterio (backend y vista).
- [ ] **Docker** · `docker-compose` con `ms_security`, `ms-sports`, las bases de datos y el frontend, más el `.env` de ejemplo para levantarlo.

## Cristhian

- [ ] **Confirmar** · Cómo explicó el profesor la herencia en clase (por ejemplo, una clase base común para Hincha y Jugador) antes de tocar las entidades.
- [ ] **Backend** · Herencia hincha/jugador: `Player` queda ligado al usuario de `ms_security`, y un mismo usuario puede ser hincha y jugador a la vez.
- [ ] **Frontend** · Registro: a partir del correo, el usuario completa su perfil como hincha, como jugador o como ambos.
- [ ] **Integración** · Permisos en `ms_security` para todas las rutas nuevas (chat, pagos, perfil de jugador) y roles correspondientes.
- [ ] **Backend** · Pizarra: script en **Python** que manda coordenadas al azar, y emisión por socket desde `/match-positions`.
- [ ] **Frontend** · Pizarra: la vista recibe las posiciones por socket en lugar del `setInterval`.
- [ ] **Auditoría** · HU-GC-09 contra el Anexo 3, criterio por criterio, ya con el script de Python y el socket.

## Fercho

- [ ] **Backend** · ePayco en la venta de boletos: enviar el valor, recibir la confirmación de ePayco y dejarla registrada en la base de datos. El boleto solo queda pagado cuando ePayco confirma. Hoy `Ticket` no tiene relación con el método de pago y el criterio 18 pide pagar "según el método de pago seleccionado por el aficionado": agregar el método de pago, el estado y la referencia de ePayco como datos del boleto, **sin crear clases nuevas** (el diagrama no se cambia).
- [ ] **Frontend** · Flujo de pago del boleto con la pasarela de ePayco y estado del pago (pendiente, aprobado o rechazado).
- [ ] **Auditoría** · HU-GC-10, HU-GC-11, HU-GE-04 y HU-GE-05 contra los anexos, criterio por criterio (backend y vista), y comparar las vistas con el mockup.
- [ ] **Calidad** · Arreglar la prueba inestable de `src/security/request-token.interceptor.spec.ts` (falla por timeout con carga).

## Todos

- [ ] El Dockerfile de lo que cada uno toca, y verificar que su parte funciona dentro de Docker.
- [ ] Pruebas cruzadas: Alejandra prueba lo de Cristhian, Cristhian lo de Fercho y Fercho lo de Alejandra.
- [ ] Probar con un usuario Aficionado que las rutas de administración respondan 403.
- [ ] Video en inglés de la arquitectura del sistema, con los conceptos vistos en clase.
- [ ] Video tutorial de "venta" para un cliente sin conocimientos técnicos, con los tres.
- [ ] README actualizado y ensayo de la sustentación.

Cada ruta nueva se agrega al catálogo de rutas y a la colección Postman en el mismo pull request.
