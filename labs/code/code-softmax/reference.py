import math


def softmax(x: list[float]) -> list[float]:
    m = max(x)
    exps = [math.exp(v - m) for v in x]
    total = sum(exps)
    return [v / total for v in exps]
