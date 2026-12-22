import math

import solution


def _reference(x: list[float]) -> list[float]:
    m = max(x)
    exps = [math.exp(v - m) for v in x]
    total = sum(exps)
    return [v / total for v in exps]


def _assert_close(got: list[float], expected: list[float], tol: float = 1e-9) -> None:
    assert len(got) == len(expected), f"length mismatch: {got} vs {expected}"
    for g, e in zip(got, expected, strict=True):
        assert math.isclose(g, e, rel_tol=tol, abs_tol=tol), f"got {got}, expected {expected}"


def test_uniform_distribution():
    _assert_close(solution.softmax([0.0, 0.0, 0.0]), [1 / 3, 1 / 3, 1 / 3])


def test_numerically_stable_large_values():
    got = solution.softmax([1000.0, 1001.0, 1002.0])
    _assert_close(got, _reference([1000.0, 1001.0, 1002.0]))
    assert all(math.isfinite(v) for v in got)


def test_shift_invariance():
    base = solution.softmax([1.0, 2.0, 3.0])
    shifted = solution.softmax([101.0, 102.0, 103.0])
    _assert_close(base, shifted)
    assert math.isclose(sum(base), 1.0, abs_tol=1e-9)
    assert all(v > 0 for v in base)


def test_single_element():
    _assert_close(solution.softmax([5.0]), [1.0])
