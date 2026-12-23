from app.db.models import UnitProgress


def test_curriculum_map_resources_and_plans(client):
    response = client.get("/api/curriculum")
    assert response.status_code == 200
    body = response.json()

    assert body["title"] == "从 Transformer 到大模型训练"
    assert body["default_plan"] == "10-week"
    assert body["totals"]["units"] == 10
    assert body["totals"]["completed_units"] == 0
    assert body["totals"]["stages"] == 6
    assert body["totals"]["modules"] == 18
    assert body["totals"]["resources"] == 27

    stages = body["stages"]
    assert [stage["order"] for stage in stages] == [1, 2, 3, 4, 5, 6]
    assert [stage["id"] for stage in stages] == [
        "foundation",
        "modern-llm",
        "pretrain",
        "posttrain",
        "inference",
        "frontier",
    ]
    assert stages[0]["title"] == "基础与 Transformer 直觉"
    assert stages[0]["progress"]["total_units"] == 3
    assert stages[2]["progress"]["total_units"] == 1
    assert stages[3]["progress"]["total_units"] == 2
    assert stages[5]["progress"]["total_units"] == 0

    # Every local unit is mapped exactly once across all modules.
    mapped_ids = [
        unit["id"]
        for stage in stages
        for module in stage["modules"]
        for unit in module["units"]
    ]
    assert len(mapped_ids) == len(set(mapped_ids)) == 10
    assert {
        "token-01-tokenizer",
        "attn-01-softmax",
        "attn-02-multihead",
        "norm-01-rmsnorm",
        "pos-01-rope",
        "arch-01-gqa",
        "train-01-pretrain",
        "train-02-sft-lora",
        "train-03-dpo-grpo",
        "infer-01-kv-sampling",
    } == set(mapped_ids)

    # Resource-only modules carry practice steps, outcomes and resources.
    pretrain_stage = stages[2]
    practice_module = pretrain_stage["modules"][1]
    assert practice_module["id"] == "m10-pretrain-practice"
    assert practice_module["learning_mode"] == "resource-practice"
    assert practice_module["units"] == []
    assert practice_module["resources"]
    assert practice_module["practice"]["acceptance"]
    assert practice_module["outcomes"]

    # Resources are deduplicated and carry stage/module back-references.
    resources = body["resources"]
    assert len(resources) == len({item["id"] for item in resources})
    assert all(item["url"].startswith("https://") for item in resources)
    minimind = next(item for item in resources if item["id"] == "minimind-repo")
    assert minimind["license"] == "Apache-2.0"
    assert len({stage["id"] for stage in minimind["stages"]}) >= 3

    plans = {plan["id"]: plan for plan in body["plans"]}
    assert set(plans) == {"10-week", "8-week"}
    assert len(plans["10-week"]["weeks"]) == 10
    assert len(plans["8-week"]["weeks"]) == 8
    first_week = plans["10-week"]["weeks"][0]
    assert first_week["stage"]["id"] == "foundation"
    assert first_week["units"][0]["id"] == "token-01-tokenizer"
    assert first_week["resources"]


def test_curriculum_progress_follows_unit_completion(client):
    initial = client.get("/api/curriculum").json()
    tokenizer = next(
        module
        for stage in initial["stages"]
        for module in stage["modules"]
        if module["id"] == "m02-tokenizer"
    )
    assert tokenizer["units"][0]["state"] == "available"
    assert tokenizer["progress"]["state"] == "not_started"
    softmax = next(
        unit
        for stage in initial["stages"]
        for module in stage["modules"]
        for unit in module["units"]
        if unit["id"] == "attn-01-softmax"
    )
    assert softmax["state"] == "available"

    completed = client.post(
        "/api/units/token-01-tokenizer/complete", json={"confidence": 4}
    )
    assert completed.status_code == 200
    after = client.get("/api/curriculum").json()
    foundation = after["stages"][0]
    assert foundation["progress"]["completed_units"] == 1
    assert foundation["progress"]["percent"] == 33
    assert foundation["progress"]["state"] == "in_progress"
    tokenizer = next(
        module
        for module in foundation["modules"]
        if module["id"] == "m02-tokenizer"
    )
    assert tokenizer["progress"]["state"] == "done"
    assert tokenizer["units"][0]["progress"]["status"] == "done"
    assert after["totals"]["completed_units"] == 1
    first_week = next(
        plan for plan in after["plans"] if plan["id"] == "10-week"
    )["weeks"][0]
    assert first_week["units"][0]["state"] == "done"

    with client.app.state.session_factory() as session:
        progress = session.get(UnitProgress, "token-01-tokenizer")
        assert progress is not None
        assert progress.status == "done"
