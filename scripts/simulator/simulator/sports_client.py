"""Cliente HTTP de ms-sports con relogin único ante 401."""
from __future__ import annotations

from typing import Any, Callable

import requests

MAX_POSITIONS = 60


class SportsError(Exception):
    """Error genérico al hablar con ms-sports."""

    def __init__(self, message: str, status: int | None = None) -> None:
        super().__init__(message)
        self.status = status


class MatchNotInProgressError(SportsError):
    """El partido no está (o ya no está) en curso."""


class TooManyPositionsError(SportsError):
    """La foto supera el máximo de posiciones permitido."""


class SportsClient:
    def __init__(self, base_url: str, login: Callable[[], str],
                 session: requests.Session | None = None, timeout: float = 10) -> None:
        self._base_url = base_url.rstrip("/")
        self._login = login
        self._session = session or requests.Session()
        self._timeout = timeout
        self._token: str | None = None

    def _request(self, method: str, path: str, payload: Any = None,
                 params: dict | None = None) -> requests.Response:
        """Envía la petición; ante 401 inicia sesión y reintenta una sola vez."""
        for attempt in (1, 2):
            if self._token is None:
                self._token = self._login()
            try:
                response = self._session.request(
                    method, f"{self._base_url}{path}", json=payload, params=params,
                    headers={"Authorization": f"Bearer {self._token}"},
                    timeout=self._timeout,
                )
            except requests.RequestException as error:
                raise SportsError(f"No se pudo contactar a ms-sports: {error}") from error
            if response.status_code == 401 and attempt == 1:
                self._token = None
                continue
            return response
        raise SportsError("No autorizado", 401)  # pragma: no cover

    @staticmethod
    def _message(response: requests.Response) -> str:
        try:
            body = response.json()
            if isinstance(body, dict) and body.get("message"):
                return str(body["message"])
        except ValueError:
            pass
        return "sin detalle"

    def _fetch_match(self, match_id: int) -> dict:
        """Lee el partido tal cual lo devuelve ms-sports."""
        response = self._request("GET", f"/matches/{match_id}")
        if response.status_code != 200:
            raise SportsError(
                f"No se pudo leer el partido #{match_id} "
                f"({response.status_code}): {self._message(response)}",
                response.status_code,
            )
        return response.json()

    def get_match(self, match_id: int) -> dict:
        """Lee el partido; exige que esté IN_PROGRESS."""
        match = self._fetch_match(match_id)
        if match.get("status") != "IN_PROGRESS":
            raise MatchNotInProgressError(
                f"El partido #{match_id} está {match.get('status')}: inícialo "
                '(PATCH { "status": "IN_PROGRESS" }) antes de simular'
            )
        return match

    def current_players(self, team_id: int) -> list[dict]:
        """Jugadores con contrato vigente del equipo."""
        response = self._request(
            "GET", "/team-players", params={"teamId": team_id, "stage": "CURRENT"}
        )
        if response.status_code != 200:
            raise SportsError(
                f"No se pudo leer la plantilla del equipo #{team_id} "
                f"({response.status_code}): {self._message(response)}",
                response.status_code,
            )
        return [contract["player"] for contract in response.json()]

    def record_snapshot(self, match_id: int, positions: list[dict]) -> dict:
        """Registra una foto de posiciones; 400 = partido ya no en curso."""
        if len(positions) > MAX_POSITIONS:
            raise TooManyPositionsError(
                f"La foto tiene {len(positions)} posiciones y el máximo es "
                f"{MAX_POSITIONS} (jugadores + pelota)"
            )
        response = self._request(
            "POST", "/match-positions", {"matchId": match_id, "positions": positions}
        )
        if response.status_code == 201:
            return response.json()
        if response.status_code == 400:
            reason = self._message(response)
            status = self._fetch_match(match_id).get("status")
            if status != "IN_PROGRESS":
                raise MatchNotInProgressError(
                    f"El partido ya no está en curso (estado {status}): {reason}", 400
                )
            raise SportsError(f"Foto rechazada por ms-sports (400): {reason}", 400)
        raise SportsError(
            f"Error al registrar posiciones ({response.status_code}): "
            f"{self._message(response)}",
            response.status_code,
        )
