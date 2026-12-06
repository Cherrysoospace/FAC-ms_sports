
---

## Fase 8 – Fotos de perfil en el chat

Rama `feat/chat-fotos` en los tres repos. Hazlo en este orden: ms_security, ms-sports y vistas.
**Avisa a Cristhian:** la fase toca ms_security (ruta interna nueva).

### 8.1 ms_security

Carpeta: `Proyecto-FAC-gestionDeportiva`.

```text
Necesito que ms-sports pueda obtener la foto de perfil de varios usuarios a la vez, para mostrarla en el
chat. Trabaja en la rama `feat/chat-fotos`.

Antes de escribir, lee y sigue exactamente el patrón de las rutas internas existentes:
`PermissionValidationController` (`/api/internal/security/permissions-validation`) y
`InternalNotificationController` (`/api/internal/notifications/email`), y cómo `SecurityConfig` las deja
como `.authenticated()` sin pasar por `dynamicAuthorizationManager`. Lee también `Profile` (`photo_url`),
`ProfileRepository`, `ProfilePhotoUrls` y `ProfilePhotoController` (las fotos ya son públicas en
`GET /api/profile/photos/*`).

QUÉ HACER
- `POST /api/internal/profiles/photos` con cuerpo `{ "userIds": [1, 2, 3] }`:
  * validación: lista obligatoria, entre 1 y 100 ids positivos (400 con mensaje en español si no);
  * respuesta 200: `[{ "userId": 1, "photoUrl": "/api/profile/photos/abc.jpg" }, ...]` solo para los
    usuarios que tienen foto (el `photoUrl` tal como está guardado: relativo si es archivo subido,
    absoluto si viene de Google o Discord);
  * UNA consulta (`findAllByUserIdIn`), sin consultas en ciclo.
- Regístrala en `SecurityConfig` junto a las otras rutas internas (`authenticated()`).
- SRP: controlador que solo delega, un servicio de consulta propio (no agregues esto a ProfileService si
  ya tiene muchas responsabilidades) y DTOs de entrada y salida.
- Pruebas: servicio (con y sin foto, ids repetidos, lista vacía) e integración del controlador (401 sin
  token, 200 con token de cualquier usuario, 400 con lista inválida).
- `./mvnw test` y `./mvnw -DskipTests package` en verde. No cambies otras rutas ni permisos.
```

### 8.2 ms-sports

Carpeta: `ms-sports`.

```text
Quiero que el chat devuelva la foto de perfil de cada participante. ms_security ya tiene
`POST /api/internal/profiles/photos` (cuerpo `{ userIds }`, respuesta `[{ userId, photoUrl }]`, solo con
token válido). Rama `feat/chat-fotos`. Carga la skill `principios-solid-backend` y lee AGENTS.md.

PASO 1 – EXPLORACIÓN EN PARALELO (subagentes Explore)
  a) Cómo llaman hoy a ms_security `src/security/permission-validation.client.ts` y
     `src/notifications/transports/security-mail.transport.ts`: URL base (`MS_SECURITY`), token
     reenviado (`request-token.context`), manejo de errores y tiempo de espera.
  b) Cómo está armado el puerto `CHAT_PARTICIPANT_LOOKUP_PORT` (`src/common/contracts/`), su adaptador
     en `src/person-identity/` y dónde se usa `ChatParticipant` en `src/chat/` (DTO, mapper, servicios)
     y en `src/gateways/chat/` (qué eventos llevan datos del participante).
Muéstrame el diseño y espera mi visto bueno.

DISEÑO ESPERADO
- Puerto nuevo `PROFILE_PHOTO_LOOKUP_PORT` en `src/common/contracts/`:
  `findPhotoUrls(userIds): Promise<Map<number, string>>`.
- Adaptador `SecurityProfilePhotoClient` en `src/security/` que llama a ms_security con el token de la
  petición actual. Si no hay token, ms_security falla, tarda más de ~2 s o responde algo inesperado:
  registra un warning y devuelve un mapa vacío. El chat NUNCA falla por las fotos (se ven iniciales).
- `ChatParticipant` gana `photoUrl: string | null`.
- Decorador `ParticipantPhotoDecorator` que implementa `IChatParticipantLookupPort`: envuelve el
  adaptador actual (que sigue consultando solo la base) y completa `photoUrl` con UNA llamada por lote.
  Se registra como el proveedor del puerto, de modo que `ConversationsService` y `MessagesService` no
  cambian (abierto/cerrado e inversión de dependencias).
- El DTO de respuesta del participante (lista, inicio, vista previa del destinatario) expone `photoUrl`.
  Si algún evento del socket lleva datos del participante, también.
- Pruebas: cliente (éxito, error HTTP, tiempo agotado, sin token → mapa vacío) y decorador (completa la
  foto, deja null si no hay, una sola llamada para varios ids, no llama si la lista está vacía).
- `tsc`, `lint` y `test` en verde. Actualiza Postman si cambia la respuesta de ejemplo.
- Al final, un subagente revisor independiente revisa SRP/DIP y que ningún servicio del chat importe el
  cliente HTTP.
```

### 8.3 Vistas

Carpeta: `FAC-gestionDeportiva-vistas`.

```text
El backend del chat ahora devuelve `photoUrl` (string o null) en cada participante. Quiero que el chat
muestre la foto de perfil en lugar de las iniciales. Rama `feat/chat-fotos`. Lee AGENTS.md.

- Copia el cambio del DTO a `types/sports.ts` (mira `../FAC-ms_sports/ms-sports/src/chat/dto/`).
- Reutiliza los componentes que ya existen: `components/ui/AvatarPhoto` y el `ProfileAvatar` que usa
  `app/(main)/perfil/components/ProfilePhotoCard.tsx` (revisa cómo convierten una URL relativa
  `/api/profile/photos/...` en absoluta con `NEXT_PUBLIC_API_URL`, y cómo caen a las iniciales si la
  imagen falla). No dupliques esa lógica.
- Cambia las iniciales por la foto en: la lista de conversaciones, el encabezado del panel de mensajes,
  los mensajes recibidos y la tarjeta de vista previa de "Iniciar conversación". Si no hay foto o no
  carga, se ven las iniciales como hoy.
- Pruebas de lo que cambie en `lib/` (por ejemplo, el reductor de `chat-state` si guarda la foto).
- `npx tsc --noEmit`, `npm run lint`, `npm run test` en verde.
- Prueba manual: un usuario con foto subida, otro con foto de Google y otro sin foto, en Chrome y
  Firefox; y con ms_security detenido unos segundos, el chat debe seguir funcionando con iniciales.
```

Al terminar, reconstruye las imágenes de Docker que cambiaron:
`docker compose up -d --build ms-security ms-sports frontend`.
