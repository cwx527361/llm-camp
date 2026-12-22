import math

import solution


def _reference(x: list[float], weight: list[float], eps: float = 1e-6) -> list[float]:
    rms = math.sqrt(sum(v * v for v in x) / len(x) + eps)
    return [v / rms * w for v, w in zip(x, weight, strict=True)]


def _assert_close(got: list[float], expected: list[float], tol: float = 1e-9) -> None:
    assert len(got) == len(expected)
    for g, e in zip(got, expected, strict=True):
        assert math.isclose(g, e, rel_tol=tol, abs_tol=tol), f"got {got}, expected {expected}"


def test_known_values():
    _assert_close(solution.rmsnorm([3.0, 4.0], [1.0, 1.0]), _reference([3.0, 4.0], [1.0, 1.0]))


def test_weight_scale():
    _assert_close(
        solution.rmsnorm([1.0, -2.0, 3.0], [2.0, 0.5, 1.5]),
        _reference([1.0, -2.0, 3.0], [2.0, 0.5, 1.5]),
    )


def test_eps_prevents_division_by_zero():
    got = solution.rmsnorm([0.0, 0.0], [1.0, 1.0])
    _assert_close(got, [0.0, 0.0])
    assert all(math.isfinite(v) for v in got)


def test_positive_scale_and_sign_preserved():
    got = solution.rmsnorm([-3.0, 4.0], [2.0, 2.0])
    assert got[0] < 0 < got[1]
    assert math.isclose(got[0] * -1 / got[1], 3.0 / 4.0, rel_tol=1e-7)
