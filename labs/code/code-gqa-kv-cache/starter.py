def kv_cache_bytes(
    batch_size: int,
    seq_len: int,
    num_kv_heads: int,
    head_dim: int,
    bytes_per_value: int = 2,
    num_layers: int = 1,
) -> int:
    """Return bytes needed to cache K and V for one forward pass."""
    raise NotImplementedError
