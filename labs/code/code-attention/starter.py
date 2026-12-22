import math


def scaled_dot_product_attention(
    q: list[list[float]],
    k: list[list[float]],
    v: list[list[float]],
) -> tuple[list[list[float]], list[list[float]]]:
    """Return (attention_output, attention_weights) for one batch, no mask."""
    raise NotImplementedError
