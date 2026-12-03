#!/usr/bin/env python
"""Simulador de posiciones para la pizarra (HU-GC-09).

Envía a ms-sports coordenadas al azar de todos los jugadores y la pelota de un
partido en curso. Uso: python simulate_positions.py <matchId> [--interval-ms 1500]
"""
from __future__ import annotations

import argparse
import random
import sys
import time

from simulator.config import ConfigError, Settings, load_settings
from simulator.movement import initial_state, next_snapshot
from simulator.security_client import SecurityClient, SecurityError
from simulator.sports_client import (MAX_POSITIONS, MatchNotInProgressError,
                                     SportsClient, SportsError)

MIN_INTERVAL_MS = 500


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Simula posiciones de jugadores y pelota para la pizarra de un partido."
    )
    parser.add_argument("match_id", type=int, metavar="matchId", help="id del partido (IN_PROGRESS)")
    parser.add_argument("--interval-ms", type=int, default=1500,
                        help=f"intervalo entre fotos en ms (mínimo {MIN_INTERVAL_MS}, def. 1500)")
    args = parser.parse_args(argv)
    if args.match_id < 1:
        parser.error("matchId debe ser un entero positivo")
    if args.interval_ms < MIN_INTERVAL_MS:
        parser.error(f"el intervalo debe ser de al menos {MIN_INTERVAL_MS} ms")
    return args


def build_sports_client(settings: Settings) -> SportsClient:
    security = SecurityClient(settings.security_url)
    return SportsClient(settings.sports_url,
                        lambda: security.login(settings.email, settings.password))


def run(sports: SportsClient, match_id: int, interval_ms: int, rng: random.Random) -> int:
    """Ciclo principal. Devuelve el código de salida."""
    match = sports.get_match(match_id)
    home, away = match["homeTeam"], match["awayTeam"]
    home_players = sports.current_players(home["id"])
    away_players = sports.current_players(away["id"])
    total = len(home_players) + len(away_players)
    if total == 0:
        raise SportsError("Ninguno de los dos equipos tiene jugadores con contrato vigente")
    if total + 1 > MAX_POSITIONS:
        raise SportsError(
            f"Hay {total} jugadores + pelota y el máximo por foto es {MAX_POSITIONS}"
        )

    state = initial_state([p["id"] for p in home_players],
                          [p["id"] for p in away_players], rng)
    print(f"Simulando {home.get('name')} ({len(home_players)}) vs {away.get('name')} "
          f"({len(away_players)}) cada {interval_ms} ms. Ctrl+C para detener.")
    ticks = 0
    try:
        while True:
            snapshot = next_snapshot(state, rng)
            try:
                result = sports.record_snapshot(match_id, snapshot)
            except MatchNotInProgressError as error:
                print(f"\nSe detuvo la simulación: {error}")
                return 0
            ticks += 1
            ball = snapshot[-1]
            print(f"\r  {ticks} envíos · {result.get('recorded', len(snapshot))} posiciones · "
                  f"pelota ({ball['x']}, {ball['y']})   ", end="", flush=True)
            time.sleep(interval_ms / 1000)
    except KeyboardInterrupt:
        print(f"\nSimulación detenida: {ticks} envíos.")
        return 0


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    try:
        sports = build_sports_client(load_settings())
        return run(sports, args.match_id, args.interval_ms, random.Random())
    except (ConfigError, SecurityError, SportsError) as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
