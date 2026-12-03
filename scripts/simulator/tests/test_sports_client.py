from unittest.mock import MagicMock

import pytest

from simulator.sports_client import (MatchNotInProgressError, SportsClient,
                                     SportsError, TooManyPositionsError)


def response(status, body=None):
    r = MagicMock()
    r.status_code = status
    r.ok = status < 400
    r.json.return_value = body if body is not None else {}
    return r


def make_client(*responses):
    session = MagicMock()
    session.request.side_effect = list(responses)
    login = MagicMock(side_effect=["t1", "t2", "t3"])
    return SportsClient("http://x/api/", login, session), session, login


def test_relogin_una_sola_vez_ante_401_y_reintenta():
    client, session, login = make_client(response(401), response(200, {"status": "IN_PROGRESS"}))
    assert client.get_match(1)["status"] == "IN_PROGRESS"
    assert login.call_count == 2
    assert session.request.call_count == 2


def test_dos_401_seguidos_no_entran_en_bucle():
    client, session, login = make_client(response(401), response(401, {"message": "no"}))
    with pytest.raises(SportsError):
        client.get_match(1)
    assert login.call_count == 2
    assert session.request.call_count == 2


def test_400_con_partido_finalizado_lanza_match_not_in_progress():
    client, _, _ = make_client(response(400, {"message": "terminó"}),
                               response(200, {"status": "FINISHED"}))
    with pytest.raises(MatchNotInProgressError):
        client.record_snapshot(1, [{"ball": True, "x": 1, "y": 1}])


def test_partido_no_en_curso_error_claro():
    client, _, _ = make_client(response(200, {"status": "SCHEDULED"}))
    with pytest.raises(MatchNotInProgressError, match="SCHEDULED"):
        client.get_match(5)


def test_mas_de_60_posiciones_se_rechaza_antes_de_enviar():
    client, session, _ = make_client()
    with pytest.raises(TooManyPositionsError):
        client.record_snapshot(1, [{"x": 1, "y": 1}] * 61)
    session.request.assert_not_called()


def test_current_players_extrae_player():
    client, _, _ = make_client(response(200, [{"player": {"id": 9}}]))
    assert client.current_players(3) == [{"id": 9}]


def test_400_con_partido_en_curso_es_error_de_validacion():
    client, _, _ = make_client(response(400, {"message": "jugador no vigente"}),
                               response(200, {"status": "IN_PROGRESS"}))
    with pytest.raises(SportsError, match="jugador no vigente") as info:
        client.record_snapshot(1, [{"ball": True, "x": 1, "y": 1}])
    assert not isinstance(info.value, MatchNotInProgressError)
    assert info.value.status == 400
