import math


def rmsnorm(x: list[float], weight: list[float], eps: float = 1e-6) -> list[float]:
    rms = math.sqrt(sum(v * v for v in x) / len(x) + eps)
    return [v / rms * w for v, w in zip(x, weight, strict=True)]
