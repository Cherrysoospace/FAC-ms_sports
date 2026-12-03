# Imagen del simulador de posiciones (HU-GC-09). Contexto de build: scripts/simulator/
# Se lanza a demanda con el id del partido, no como servicio permanente:
#   docker run --rm fac-simulator <matchId> [--interval-ms 1500]
#   docker compose run --rm simulator <matchId>
# Para el listener de la pizarra:
#   docker run --rm --entrypoint python fac-simulator board_listener.py <matchId>
# Las credenciales (SIMULATOR_EMAIL, SIMULATOR_PASSWORD) llegan en runtime vía
# -e / --env-file / docker-compose; nunca se copian a la imagen.

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# Valores por defecto NO sensibles pensados para docker-compose (nombres de servicio).
# Se sobrescriben en runtime (p. ej. host.docker.internal si corre fuera de compose).
ENV MS_SECURITY=http://ms-security:8181 \
    SPORTS_API_URL=http://ms-sports:3001/gestion-deportiva

WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

RUN useradd --system --no-create-home --uid 10001 simulator
COPY --chown=simulator:simulator . .

USER simulator

ENTRYPOINT ["python", "simulate_positions.py"]
