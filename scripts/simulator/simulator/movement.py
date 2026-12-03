"""Movimiento simulado para la pizarra: funciones puras con azar inyectable."""
from __future__ import annotations

import random as _random
from dataclasses import dataclass, field
from typing import Any, Sequence

PASS_PROBABILITY = 0.25  # probabilidad de pase (cambio de dueño) por foto


@dataclass
class SimulatedPlayer:
    player_id: int
    x: float
    y: float
    side: str  # "HOME" | "AWAY"


@dataclass
class SimulationState:
    players: list[SimulatedPlayer]
    ball: dict[str, float] = field(default_factory=lambda: {"x": 50.0, "y": 50.0})
    carrier_index: int = 0


def _clamp(value: float, low: float, high: float) -> float:
    return min(high, max(low, value))


def _jitter(rng: _random.Random, amount: float) -> float:
    return (rng.random() - 0.5) * 2 * amount


def formation(player_ids: Sequence[int], side: str) -> list[SimulatedPlayer]:
    """Formación inicial: el local ataca hacia x=100 desde su mitad (x<50)."""
    players = []
    for index, player_id in enumerate(player_ids):
        column, row = divmod(index, 4)
        x = 10 + column * 12 if side == "HOME" else 90 - column * 12
        players.append(SimulatedPlayer(player_id, _clamp(x, 3, 97), 15 + row * 23, side))
    return players


def initial_state(home_ids: Sequence[int], away_ids: Sequence[int],
                  rng: _random.Random | None = None) -> SimulationState:
    rng = rng or _random.Random()
    players = formation(home_ids, "HOME") + formation(away_ids, "AWAY")
    return SimulationState(players=players, carrier_index=int(rng.random() * len(players)))


def next_snapshot(state: SimulationState,
                  rng: _random.Random | None = None) -> list[dict[str, Any]]:
    """Avanza un instante y devuelve la foto (jugadores + pelota) a registrar."""
    rng = rng or _random.Random()
    for point in state.players:
        zone = 30 if point.side == "HOME" else 70
        point.x = _clamp(point.x + _jitter(rng, 4) + (zone - point.x) * 0.03, 1, 99)
        point.y = _clamp(point.y + _jitter(rng, 4), 1, 99)

    if rng.random() < PASS_PROBABILITY:
        state.carrier_index = int(rng.random() * len(state.players))
    carrier = state.players[state.carrier_index]
    state.ball["x"] = _clamp(carrier.x + _jitter(rng, 2), 0, 100)
    state.ball["y"] = _clamp(carrier.y + _jitter(rng, 2), 0, 100)

    snapshot: list[dict[str, Any]] = [
        {"playerId": p.player_id, "x": round(p.x, 2), "y": round(p.y, 2)}
        for p in state.players
    ]
    snapshot.append({"ball": True, "x": round(state.ball["x"], 2),
                     "y": round(state.ball["y"], 2)})
    return snapshot
