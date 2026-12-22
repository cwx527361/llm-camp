import math

import solution


def _close(a: float, b: float, tol: float = 1e-8) -> bool:
    return math.isclose(a, b, rel_tol=tol, abs_tol=tol)


def _close_rows(got: list[list[float]], expected: list[list[float]]) -> None:
    assert len(got) == len(expected)
    for row_g, row_e in zip(got, expected, strict=True):
        assert len(row_g) == len(row_e), f"row shape mismatch: {got} vs {expected}"
        for g, e in zip(row_g, row_e, strict=True):
            assert _close(g, e), f"got {got}, expected {expected}"


def test_uniform_weights_average_values():
    q = [[0.0, 0.0], [0.0, 0.0]]
    k = [[0.0, 0.0], [0.0, 0.0]]
    v = [[1.0, 2.0], [3.0, 4.0]]
    output, weights = solution.scaled_dot_product_attention(q, k, v)
    _close_rows(weights, [[0.5, 0.5], [0.5, 0.5]])
    _close_rows(output, [[2.0, 3.0], [2.0, 3.0]])


def test_scaling_by_sqrt_dk():
    q = [[1.0, 0.0]]
    k = [[1.0, 0.0], [0.0, 1.0]]
    v = [[1.0], [3.0]]
    output, weights = solution.scaled_dot_product_attention(q, k, v)
    logits = [1.0 / math.sqrt(2.0), 0.0]
    m = max(logits)
    exps = [math.exp(x - m) for x in logits]
    total = sum(exps)
    expected_weights = [[e / total for e in exps]]
    expected_output = [[(exps[0] / total) * 1.0 + (exps[1] / total) * 3.0]]
    _close_rows(weights, expected_weights)
    _close_rows(output, expected_output)
    assert _close(sum(weights[0]), 1.0)


def test_two_queries_shapes():
    q = [[1.0, 0.0], [0.0, 1.0]]
    k = [[1.0, 0.0], [0.0, 1.0]]
    v = [[2.0, 0.0], [0.0, 4.0]]
    output, weights = solution.scaled_dot_product_attention(q, k, v)
    assert len(weights) == 2 and all(len(row) == 2 for row in weights)
    assert len(output) == 2 and all(len(row) == 2 for row in output)
    assert all(_close(sum(row), 1.0) for row in weights)
    assert weights[0][0] > weights[0][1]
    assert weights[1][1] > weights[1][0]
