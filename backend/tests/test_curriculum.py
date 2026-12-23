from app.db.models import UnitProgress


def test_curriculum_map_resources_and_plans(client):
    response = client.get("/api/curriculum")
    assert response.status_code == 200
    body = response.json()

    assert body["title"] == "从 Transformer 到大模型训练"
    assert body["default_plan"] == "10-week"
    assert body["totals"]["units"] == 10
    assert body["totals"]["completed_units"] == 0
    assert body["totals"]["lessons"] == 8
    assert body["totals"]["completed_lessons"] == 0
    assert body["totals"]["items"] == 18
    assert body["totals"]["completed_items"] == 0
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
    assert stages[0]["progress"]["total_lessons"] == 1
    assert stages[0]["progress"]["total_items"] == 4
    assert stages[2]["progress"]["total_units"] == 1
    assert stages[2]["progress"]["total_lessons"] == 1
    assert stages[2]["progress"]["total_items"] == 2
    assert stages[3]["progress"]["total_units"] == 2
    assert stages[3]["progress"]["total_lessons"] == 1
    assert stages[5]["progress"]["total_units"] == 0
    assert stages[5]["progress"]["total_lessons"] == 3
    assert stages[5]["progress"]["total_items"] == 3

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
    assert practice_module["learning_mode"] == "lesson"
    assert practice_module["units"] == []
    assert practice_module["resources"]
    assert practice_module["practice"]["acceptance"]
    assert practice_module["outcomes"]
    assert practice_module["lesson"]["id"] == "m10-pretrain-practice"
    assert practice_module["lesson"]["progress"]["status"] == "not_started"
    assert "content_md" not in practice_module["lesson"]

    # Every resource-only module has an in-platform lesson.
    lesson_modules = [
        module["id"]
        for stage in stages
        for module in stage["modules"]
        if module["learning_mode"] == "lesson"
    ]
    assert set(lesson_modules) == {
        "m01-pytorch-basics",
        "m08-block-swiglu",
        "m10-pretrain-practice",
        "m13-posttrain-capstone",
        "m15-evaluation-deployment",
        "m16-frontier-models",
        "m17-agent-engineering",
        "m18-interview-capstone",
    }
    assert all(
        module["learning_mode"] == "deep-unit"
        for stage in stages
        for module in stage["modules"]
        if module["units"] and module["id"] not in {"m01-pytorch-basics"}
    )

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
    assert first_week["lessons"][0]["id"] == "m01-pytorch-basics"
    assert first_week["lessons"][0]["progress"]["status"] == "not_started"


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
    assert foundation["progress"]["total_items"] == 4
    assert foundation["progress"]["completed_items"] == 1
    assert foundation["progress"]["percent"] == 25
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


def test_lesson_detail_completion_and_undo_sync_curriculum(client):
    response = client.get("/api/lessons/m01-pytorch-basics")
    assert response.status_code == 200
    lesson = response.json()
    assert lesson["id"] == "m01-pytorch-basics"
    assert lesson["module_id"] == "m01-pytorch-basics"
    assert "## 核心概念" in lesson["content_md"]
    assert "## 自测与参考答案" in lesson["content_md"]
    assert lesson["progress"]["status"] == "not_started"
    assert lesson["stage"]["id"] == "foundation"
    assert lesson["module"]["id"] == "m01-pytorch-basics"
    assert lesson["resources"]
    assert lesson["prev_lesson"] is None
    assert lesson["next_lesson"]["id"] == "m08-block-swiglu"
    assert client.get("/api/lessons/no-such-lesson").status_code == 404

    completed = client.post("/api/lessons/m01-pytorch-basics/complete")
    assert completed.status_code == 200
    assert completed.json()["progress"]["status"] == "done"

    detail = client.get("/api/lessons/m01-pytorch-basics").json()
    assert detail["progress"]["status"] == "done"
    curriculum = client.get("/api/curriculum").json()
    foundation = curriculum["stages"][0]
    assert foundation["progress"]["completed_units"] == 0
    assert foundation["progress"]["completed_lessons"] == 1
    assert foundation["progress"]["completed_items"] == 1
    assert foundation["progress"]["total_items"] == 4
    assert foundation["progress"]["percent"] == 25
    assert foundation["progress"]["state"] == "in_progress"
    pytorch_module = next(
        module for module in foundation["modules"] if module["id"] == "m01-pytorch-basics"
    )
    assert pytorch_module["progress"]["state"] == "done"
    assert pytorch_module["lesson"]["progress"]["status"] == "done"
    assert curriculum["totals"]["completed_lessons"] == 1
    assert curriculum["totals"]["completed_items"] == 1

    # Week plan resolves the completed lesson with its progress.
    first_week = next(
        plan for plan in curriculum["plans"] if plan["id"] == "10-week"
    )["weeks"][0]
    assert first_week["lessons"][0]["progress"]["status"] == "done"

    # Unexpected lesson ids on plan week are ignored gracefully by the service;
    # deleting progress flips everything back to not_started.
    undone = client.delete("/api/lessons/m01-pytorch-basics/complete")
    assert undone.status_code == 200
    assert undone.json()["progress"]["status"] == "not_started"
    after = client.get("/api/curriculum").json()
    assert after["totals"]["completed_lessons"] == 0
    assert after["stages"][0]["progress"]["completed_lessons"] == 0

    # Compose unit + lesson completion in the same stage.
    client.post("/api/lessons/m01-pytorch-basics/complete")
    client.post("/api/units/token-01-tokenizer/complete", json={"confidence": 4})
    composed = client.get("/api/curriculum").json()
    foundation = composed["stages"][0]
    assert foundation["progress"]["completed_units"] == 1
    assert foundation["progress"]["completed_lessons"] == 1
    assert foundation["progress"]["completed_items"] == 2
    assert foundation["progress"]["percent"] == 50
