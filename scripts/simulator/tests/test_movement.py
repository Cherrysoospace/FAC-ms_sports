import random

from simulator.movement import formation, initial_state, next_snapshot


def make_state(seed=1, home=(1, 2, 3, 4, 5, 6), away=(11, 12, 13, 14, 15)):
    rng = random.Random(seed)
    return initial_state(list(home), list(away), rng), rng


def test_formacion_local_izquierda_visitante_derecha():
    assert all(p.x < 50 for p in formation([1, 2, 3, 4, 5, 6], "HOME"))
    assert all(p.x > 50 for p in formation([1, 2, 3, 4, 5, 6], "AWAY"))


def test_una_entrada_por_jugador_mas_pelota():
    state, rng = make_state()
    snap = next_snapshot(state, rng)
    assert len(snap) == 11 + 1
    assert snap[-1].get("ball") is True
    assert [s["playerId"] for s in snap[:-1]] == [1, 2, 3, 4, 5, 6, 11, 12, 13, 14, 15]


def test_coordenadas_dentro_de_limites():
    state, rng = make_state(seed=7)
    for _ in range(500):
        snap = next_snapshot(state, rng)
        for item in snap[:-1]:
            assert 1 <= item["x"] <= 99 and 1 <= item["y"] <= 99
        assert 0 <= snap[-1]["x"] <= 100 and 0 <= snap[-1]["y"] <= 100


def test_determinismo_con_semilla():
    a, ra = make_state(seed=42)
    b, rb = make_state(seed=42)
    assert [next_snapshot(a, ra) for _ in range(5)] == [next_snapshot(b, rb) for _ in range(5)]
