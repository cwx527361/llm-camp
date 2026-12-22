import solution


def test_single_layer_single_head():
    assert solution.kv_cache_bytes(1, 10, 1, 8, 2, 1) == 2 * 1 * 10 * 1 * 8 * 2


def test_mha_multi_layer():
    got = solution.kv_cache_bytes(
        batch_size=2,
        seq_len=1024,
        num_kv_heads=8,
        head_dim=64,
        bytes_per_value=2,
        num_layers=12,
    )
    assert got == 2 * 2 * 1024 * 12 * 8 * 64 * 2


def test_gqa_quarter_of_mha():
    mha = solution.kv_cache_bytes(1, 2048, 8, 128, 2, 24)
    gqa = solution.kv_cache_bytes(1, 2048, 2, 128, 2, 24)
    assert gqa * 4 == mha


def test_fp16_vs_fp32():
    fp16 = solution.kv_cache_bytes(1, 512, 4, 64, 2, 8)
    fp32 = solution.kv_cache_bytes(1, 512, 4, 64, 4, 8)
    assert fp32 == fp16 * 2
