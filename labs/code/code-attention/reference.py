import math


def _softmax(row: list[float]) -> list[float]:
    m = max(row)
    exps = [math.exp(v - m) for v in row]
    total = sum(exps)
    return [v / total for v in exps]


def scaled_dot_product_attention(
    q: list[list[float]],
    k: list[list[float]],
    v: list[list[float]],
) -> tuple[list[list[float]], list[list[float]]]:
    d_k = len(q[0])
    weights: list[list[float]] = []
    for q_row in q:
        scores = [
            sum(a * b for a, b in zip(q_row, k_row, strict=True)) / math.sqrt(d_k)
            for k_row in k
        ]
        weights.append(_softmax(scores))

    v_dim = len(v[0])
    output: list[list[float]] = []
    for weight_row in weights:
        output.append(
            [
                sum(weight_row[j] * v[j][d] for j in range(len(v)))
                for d in range(v_dim)
            ]
        )
    return output, weights
