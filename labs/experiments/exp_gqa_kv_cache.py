"""CPU-only KV Cache sizing experiment (original code, pure standard library)."""

import json


def cache_bytes(batch: int, seq: int, layers: int, kv_heads: int, head_dim: int, bpe: int) -> int:
    return 2 * batch * seq * layers * kv_heads * head_dim * bpe


def main() -> None:
    config = {
        "batch": 1,
        "seq_len": 2048,
        "num_layers": 24,
        "num_q_heads": 8,
        "head_dim": 128,
        "bytes_per_value": 2,
    }
    rows = []
    for name, kv_heads in (("MHA", 8), ("GQA (4 KV heads)", 4), ("MQA (1 KV head)", 1)):
        total = cache_bytes(
            config["batch"],
            config["seq_len"],
            config["num_layers"],
            kv_heads,
            config["head_dim"],
            config["bytes_per_value"],
        )
        rows.append(
            {
                "方法": name,
                "KV 头数": kv_heads,
                "KV Cache (MB)": round(total / 1024 / 1024, 2),
            }
        )
    print(
        json.dumps(
            {
                "title": "KV Cache 显存对照（batch=1, seq=2048, layers=24, heads=8, d=128, fp16）",
                "columns": ["方法", "KV 头数", "KV Cache (MB)"],
                "rows": rows,
                "formula": "2 · batch · seq · layers · kv_heads · head_dim · bytes",
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
