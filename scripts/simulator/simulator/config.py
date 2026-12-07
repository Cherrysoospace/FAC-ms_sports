"""Configuración del simulador, leída de variables de entorno."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Mapping, Optional
from urllib.parse import urlparse

from dotenv import load_dotenv

class ConfigError(Exception):
    """Falta o es inválida alguna variable de configuración."""


def default_env_path(module_file: str = __file__) -> Optional[Path]:
    """.env de la raíz de ms-sports cuando se ejecuta desde el repo.

    En el contenedor Docker el script vive en /app y no existe esa carpeta:
    allí la configuración llega solo por variables de entorno.
    """
    parents = Path(module_file).resolve().parents
    return parents[3] / ".env" if len(parents) > 3 else None


@dataclass(frozen=True)
class Settings:
    security_url: str
    sports_url: str
    email: str
    password: str

    @property
    def sports_origin(self) -> str:
        """Origen (esquema + host + puerto) de ms-sports, para el socket."""
        parts = urlparse(self.sports_url)
        return f"{parts.scheme}://{parts.netloc}"

    @classmethod
    def from_env(cls, environ: Optional[Mapping[str, str]] = None) -> "Settings":
        """Construye la configuración; valida las credenciales del simulador."""
        env = os.environ if environ is None else environ
        port = env.get("PORT", "3001")
        security = env.get("MS_SECURITY", "http://localhost:8181")
        sports = env.get("SPORTS_API_URL", f"http://localhost:{port}/gestion-deportiva")
        email = env.get("SIMULATOR_EMAIL", "")
        password = env.get("SIMULATOR_PASSWORD", "")
        if not email or not password:
            raise ConfigError(
                "Define SIMULATOR_EMAIL y SIMULATOR_PASSWORD "
                '(usuario con el rol "SIMULADOR DE POSICIONES")'
            )
        return cls(security.rstrip("/"), sports.rstrip("/"), email, password)


def load_settings() -> Settings:
    """Carga el .env de ms-sports (si existe) y devuelve la configuración."""
    env_path = default_env_path()
    if env_path is not None:
        load_dotenv(env_path, override=False)
    return Settings.from_env()
