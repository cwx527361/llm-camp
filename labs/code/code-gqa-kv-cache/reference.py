def kv_cache_bytes(
    batch_size: int,
    seq_len: int,
    num_kv_heads: int,
    head_dim: int,
    bytes_per_value: int = 2,
    num_layers: int = 1,
) -> int:
    return 2 * batch_size * seq_len * num_layers * num_kv_heads * head_dim * bytes_per_value
