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

## Docker (para docker-compose)

Ejemplo de imagen (contexto: `scripts/simulator`):

```dockerfile
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
ENTRYPOINT ["python", "simulate_positions.py"]
```

Servicio de compose (el matchId se pasa como comando; dentro de la red usar los
nombres de servicio, no `localhost`):

```yaml
simulator:
  build: ./scripts/simulator
  command: ["3", "--interval-ms", "1500"]
  environment:
    MS_SECURITY: http://ms_security:8181
    SPORTS_API_URL: http://ms_sports:3001/gestion-deportiva
    SIMULATOR_EMAIL: simulador@uc.edu.co
    SIMULATOR_PASSWORD: ${SIMULATOR_PASSWORD}
  depends_on: [ms_sports]
```

Con `docker run`: `docker run --rm --network host -e SIMULATOR_EMAIL=... -e SIMULATOR_PASSWORD=... simulator 3`.
