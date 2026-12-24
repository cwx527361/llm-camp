def test_spaces_registry_lists_all_spaces_with_lanes_and_frameworks(client):
    response = client.get("/api/spaces")
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 7
    assert set(body["lanes"]) == {"theory", "lab", "engineering"}
    assert body["framework_lane"]["code"] == "F"
    assert len(body["mastery_levels"]) == 5
    assert body["newbie_mode"]
    assert body["frameworks_total"] == 32

    items = body["items"]
    assert [item["id"] for item in items] == [
        "starter",
        "llm-core",
        "agent-engineering",
        "knowledge-engineering",
        "data-engineering",
        "project-management",
        "architecture",
    ]
    by_id = {item["id"]: item for item in items}
    assert by_id["starter"]["kind"] == "bridge"
    assert by_id["starter"]["status"] == "planned"
    assert by_id["llm-core"]["status"] == "active"
    assert by_id["llm-core"]["progress"]["curriculum_available"] is True
    assert by_id["llm-core"]["progress"]["items"] == 18
    assert by_id["llm-core"]["progress"]["percent"] == 0
    assert len(by_id["llm-core"]["lane_summaries"]) == 3
    assert all(by_id["llm-core"]["lane_summaries"].values())

    agent = by_id["agent-engineering"]
    assert "llm-core" in agent["prerequisites"]
    assert any(info["id"] == "llm-core" for info in agent["prerequisites_info"])
    framework_ids = {framework["id"] for framework in agent["frameworks"]}
    assert {"mcp-sdk", "a2a-sdk", "langgraph", "openai-agents-sdk"} <= framework_ids
    assert agent["framework_count"] == len(agent["frameworks"])
    assert agent["progress"]["curriculum_available"] is False
    assert agent["kind"] == "domain"

    architecture = by_id["architecture"]
    assert {"mermaid", "c4-structurizr", "openapi-spec"} <= {
        framework["id"] for framework in architecture["frameworks"]
    }
    assert architecture["status"] == "planned"


def test_space_detail_and_llm_core_progress(client):
    agent = client.get("/api/spaces/agent-engineering")
    assert agent.status_code == 200
    detail = agent.json()
    assert detail["id"] == "agent-engineering"
    assert detail["prerequisites_info"][0]["id"] == "llm-core"
    assert len(detail["lanes"]) == 3
    assert detail["lanes"]["theory"]["outcomes"]
    assert detail["lanes"]["lab"]["summary"]
    assert detail["curriculum_meta"] is None
    assert detail["mastery_levels"]
    assert detail["newbie_mode"]

    core = client.get("/api/spaces/llm-core")
    assert core.status_code == 200
    core_detail = core.json()
    assert core_detail["progress"]["curriculum_available"] is True
    assert core_detail["progress"]["items"] == 18
    assert core_detail["progress"]["completed_items"] == 0
    assert core_detail["curriculum_meta"]["totals"]["units"] == 10
    assert core_detail["curriculum_meta"]["stage_count"] == 6

    # Completing a unit and a lesson inside LLM Core updates the space progress.
    assert client.post(
        "/api/units/token-01-tokenizer/complete", json={"confidence": 4}
    ).status_code == 200
    assert client.post("/api/lessons/m01-pytorch-basics/complete").status_code == 200

    updated = client.get("/api/spaces/llm-core").json()
    assert updated["progress"]["completed_units"] == 1
    assert updated["progress"]["completed_lessons"] == 1
    assert updated["progress"]["completed_items"] == 2
    assert updated["progress"]["percent"] == round(2 / 18 * 100)

    listed = {item["id"]: item for item in client.get("/api/spaces").json()["items"]}
    assert listed["llm-core"]["progress"]["completed_items"] == 2

    assert client.get("/api/spaces/no-such-space").status_code == 404
