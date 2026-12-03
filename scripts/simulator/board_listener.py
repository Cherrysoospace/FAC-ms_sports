#!/usr/bin/env python
"""Cliente de prueba por socket: imprime las actualizaciones de la pizarra.

Uso: python board_listener.py <matchId>
"""
from __future__ import annotations

import argparse
import sys
from datetime import datetime

import socketio

from simulator.config import ConfigError, Settings, load_settings
from simulator.security_client import SecurityClient, SecurityError

NAMESPACE = "/match-positions"


def summarize(board: dict) -> str:
    """Resumen legible de una pizarra completa."""
    ball = (board.get("ball") or {}).get("location")
    ball_text = f"({ball['x']}, {ball['y']})" if ball else "sin ubicación"
    players = board.get("players") or []
    located = sum(1 for p in players if p.get("location"))
    return (f"[{datetime.now():%H:%M:%S}] partido #{board.get('matchId')} "
            f"({board.get('status')}) · pelota {ball_text} · "
            f"jugadores con ubicación: {located}/{len(players)}")


def build_client(match_id: int) -> socketio.Client:
    sio = socketio.Client()

    def on_joined(response: dict | None) -> None:
        if response and response.get("ok"):
            print(f"Unido a la pizarra del partido #{match_id}. Esperando datos...")
        else:
            print(f"No se pudo unir al partido: {(response or {}).get('message', 'sin detalle')}")

    @sio.on("connect", namespace=NAMESPACE)
    def on_connect() -> None:
        print("Conectado al servidor")
        sio.emit("join_match", {"matchId": match_id}, namespace=NAMESPACE, callback=on_joined)

    @sio.on("disconnect", namespace=NAMESPACE)
    def on_disconnect() -> None:
        print("Desconectado del servidor")

    @sio.on("board_updated", namespace=NAMESPACE)
    def on_board_updated(data: dict) -> None:
        print(summarize(data))

    @sio.on("auth_error", namespace=NAMESPACE)
    def on_auth_error(data: object) -> None:
        message = data.get("message") if isinstance(data, dict) else data
        print(f"Error de autenticación: {message}")

    return sio


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Escucha la pizarra de un partido por socket.")
    parser.add_argument("match_id", type=int, metavar="matchId", help="id del partido")
    args = parser.parse_args(argv)
    try:
        settings: Settings = load_settings()
        token = SecurityClient(settings.security_url).login(settings.email, settings.password)
    except (ConfigError, SecurityError) as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1

    sio = build_client(args.match_id)
    try:
        sio.connect(settings.sports_origin, auth={"token": token},
                    transports=["websocket"], namespaces=[NAMESPACE])
        sio.wait()
    except socketio.exceptions.ConnectionError as error:
        print(f"Error: no se pudo conectar al socket: {error}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        sio.disconnect()
        print("\nEscucha detenida.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
