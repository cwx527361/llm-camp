"""CPU-only softmax stability experiment (original code, pure standard library)."""

import json
import math


def naive_softmax(values: list[float]) -> list[float | None]:
    try:
        exps = [math.exp(value) for value in values]
    except OverflowError:
        return [None] * len(values)
    total = sum(exps)
    if not math.isfinite(total) or total == 0:
        return [None] * len(values)
    return [value / total for value in exps]


def stable_softmax(values: list[float]) -> list[float]:
    maximum = max(values)
    exps = [math.exp(value - maximum) for value in values]
    total = sum(exps)
    return [value / total for value in exps]


def main() -> None:
    values = [1000.0, 1001.0, 1002.0]
    naive = naive_softmax(values)
    stable = stable_softmax(values)
    print(
        json.dumps(
            {
                "title": "数值稳定 Softmax 对照",
                "input": values,
                "columns": ["方法", "输出", "是否有限"],
                "rows": [
                    {
                        "方法": "直接 exp(x)",
                        "输出": "OverflowError / 非有限" if naive[0] is None else naive,
                        "是否有限": "否" if naive[0] is None else "是",
                    },
                    {
                        "方法": "exp(x - max)",
                        "输出": [round(value, 6) for value in stable],
                        "是否有限": "是",
                    },
                ],
                "note": "最大项 exp(0)=1，其余项都在 (0, 1]，因此不会溢出。",
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
