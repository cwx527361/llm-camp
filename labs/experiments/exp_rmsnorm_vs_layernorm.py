"""CPU-only LayerNorm vs RMSNorm experiment (original code, pure standard library)."""

import json
import math


def mean(values: list[float]) -> float:
    return sum(values) / len(values)


def layernorm(
    values: list[float], gamma: list[float], beta: list[float], eps: float = 1e-5
) -> list[float]:
    mu = mean(values)
    var = mean([(value - mu) ** 2 for value in values])
    return [
        (value - mu) / math.sqrt(var + eps) * g + b
        for value, g, b in zip(values, gamma, beta, strict=True)
    ]


def rmsnorm(values: list[float], gamma: list[float], eps: float = 1e-5) -> list[float]:
    rms = math.sqrt(mean([value * value for value in values]) + eps)
    return [value / rms * g for value, g in zip(values, gamma, strict=True)]


def main() -> None:
    x = [1.0, -2.0, 3.0, 4.0]
    gamma = [1.0, 1.0, 1.0, 1.0]
    beta = [0.0, 0.0, 0.0, 0.0]
    ln = layernorm(x, gamma, beta)
    rn = rmsnorm(x, gamma)
    print(
        json.dumps(
            {
                "title": "LayerNorm vs RMSNorm（x=[1,-2,3,4], γ=1, β=0）",
                "columns": ["方法", "输出", "输出均值", "输出 RMS"],
                "rows": [
                    {
                        "方法": "LayerNorm",
                        "输出": [round(value, 4) for value in ln],
                        "输出均值": round(mean(ln), 4),
                        "输出 RMS": round(math.sqrt(mean([v * v for v in ln])), 4),
                    },
                    {
                        "方法": "RMSNorm",
                        "输出": [round(value, 4) for value in rn],
                        "输出均值": round(mean(rn), 4),
                        "输出 RMS": round(math.sqrt(mean([v * v for v in rn])), 4),
                    },
                ],
                "note": "LayerNorm 减均值再除以标准差；RMSNorm 不减均值，只除以均方根。",
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
