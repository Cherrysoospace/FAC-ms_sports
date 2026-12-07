from pathlib import Path

from simulator.config import default_env_path


def test_env_path_points_to_ms_sports_root_inside_the_repo():
    module = Path("/repo/ms-sports/scripts/simulator/simulator/config.py")
    assert default_env_path(str(module)) == Path("/repo/ms-sports/.env").resolve()


def test_env_path_is_none_when_running_in_the_container():
    assert default_env_path("/app/simulator/config.py") is None
