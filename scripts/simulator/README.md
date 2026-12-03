# Simulador de posiciones (HU-GC-09)

Script de Python que envía coordenadas al azar (jugadores y pelota) a la pizarra
de un partido en curso. Usa el endpoint HTTP `POST /match-positions` de ms-sports
(se aplican sus validaciones); el frontend ve los cambios por socket.
Reemplaza al antiguo simulador en Node.

## Requisitos

- Python 3.10 o superior.
- ms_security y ms-sports en ejecución.
- Un usuario de ms_security con el rol "SIMULADOR DE POSICIONES" y **sin 2FA**.
- Un partido en estado `IN_PROGRESS`.

## Instalación

```bash
cd scripts/simulator
python -m venv .venv
# Windows (PowerShell):  .venv\Scripts\Activate.ps1
# Linux/macOS/Git Bash:  source .venv/bin/activate   (Git Bash Windows: source .venv/Scripts/activate)
pip install -r requirements.txt
pip install -r requirements-dev.txt   # solo para pruebas
```

## Uso

```bash
python simulate_positions.py <matchId> [--interval-ms 1500]
python board_listener.py <matchId>      # cliente de prueba por socket
python -m pytest                        # pruebas
```

- `--interval-ms`: intervalo entre fotos (mínimo 500, por defecto 1500).
- Termina con código 0 con Ctrl+C o cuando ms-sports responde 400 y el partido ya no
  está en curso. Si responde 400 pero el partido sigue en curso (foto rechazada por
  validación, p. ej. un jugador fuera de la plantilla vigente), termina con código 1
  mostrando el motivo; cualquier otro error también termina con código 1.
- Máximo 60 posiciones por foto (jugadores + pelota); se valida antes de enviar.
- `board_listener.py` se conecta a `<origen de SPORTS_API_URL>` namespace
  `/match-positions` con el token del usuario simulador, hace `join_match` e imprime
  un resumen de cada `board_updated`.

## Variables de entorno

Se leen del entorno y, si existe, del `.env` de la raíz de ms-sports (sin
sobrescribir las ya definidas).

| Variable | Por defecto |
|---|---|
| `MS_SECURITY` | `http://localhost:8181` |
| `SPORTS_API_URL` | `http://localhost:${PORT:-3001}/gestion-deportiva` |
| `SIMULATOR_EMAIL` | (obligatoria) |
| `SIMULATOR_PASSWORD` | (obligatoria) |

## Docker

Imagen basada en `python:3.12-slim`, usuario no root, sin credenciales dentro. El
`ENTRYPOINT` es `simulate_positions.py`: los argumentos del `run` son el `matchId` y
las opciones. Por defecto trae `MS_SECURITY=http://ms-security:8181` y
`SPORTS_API_URL=http://ms-sports:3001/gestion-deportiva` (nombres de servicio de
compose); se sobrescriben con `-e`/`environment`.

```bash
docker build -t fac-simulator ./scripts/simulator
```

Ejecución suelta (ms_security y ms-sports corriendo en el host). En Docker Desktop de
Windows `--network host` no sirve; se usa `host.docker.internal`:

```bash
docker run --rm   -e MS_SECURITY=http://host.docker.internal:8181   -e SPORTS_API_URL=http://host.docker.internal:3001/gestion-deportiva   -e SIMULATOR_EMAIL=simulador@uc.edu.co   -e SIMULATOR_PASSWORD=...   fac-simulator 44 --interval-ms 1500
```

Listener de la pizarra (cambiando el entrypoint; en Git Bash anteponer
`MSYS_NO_PATHCONV=1` si se pasan rutas absolutas):

```bash
docker run --rm --entrypoint python <mismas -e> fac-simulator board_listener.py 44
```

### Servicio sugerido para docker-compose

No debe arrancar con `up`; se lanza a demanda con el id del partido:

```yaml
simulator:
  build: ./scripts/simulator
  profiles: ["tools"]
  depends_on:
    - ms-sports
    - ms-security
  environment:
    MS_SECURITY: http://ms-security:8181
    SPORTS_API_URL: http://ms-sports:3001/gestion-deportiva
    SIMULATOR_EMAIL: ${SIMULATOR_EMAIL}
    SIMULATOR_PASSWORD: ${SIMULATOR_PASSWORD}
```

```bash
docker compose run --rm simulator 44
docker compose run --rm simulator 44 --interval-ms 1000
docker compose run --rm --entrypoint python simulator board_listener.py 44
```

`SIMULATOR_EMAIL` y `SIMULATOR_PASSWORD` se toman del `.env` del compose.
