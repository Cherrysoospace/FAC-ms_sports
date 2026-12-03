"""Cliente de ms_security: inicio de sesión del usuario simulador."""
from __future__ import annotations

import requests


class SecurityError(Exception):
    """No fue posible autenticarse en ms_security."""


class SecurityClient:
    def __init__(self, base_url: str, session: requests.Session | None = None,
                 timeout: float = 10) -> None:
        self._base_url = base_url.rstrip("/")
        self._session = session or requests.Session()
        self._timeout = timeout

    def login(self, email: str, password: str) -> str:
        """Devuelve el accessToken; falla con SecurityError si no se puede."""
        try:
            response = self._session.post(
                f"{self._base_url}/api/auth/login",
                json={"email": email, "password": password},
                timeout=self._timeout,
            )
        except requests.RequestException as error:
            raise SecurityError(f"No se pudo contactar a ms_security: {error}") from error
        try:
            body = response.json()
        except ValueError:
            body = {}
        if not isinstance(body, dict):
            body = {}
        if body.get("twoFactorRequired"):
            raise SecurityError(
                "El usuario de servicio tiene 2FA activo: usa uno sin doble factor"
            )
        if not response.ok or not body.get("accessToken"):
            raise SecurityError(
                f"No se pudo iniciar sesión en ms_security ({response.status_code}): "
                f"{body.get('message', 'sin detalle')}"
            )
        return body["accessToken"]
