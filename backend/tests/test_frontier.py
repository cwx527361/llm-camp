def test_frontier_list_filters_and_hides_drafts(client):
    response = client.get("/api/frontier")
    assert response.status_code == 200
    body = response.json()
    assert body["total"] >= 20
    assert all(item["status"] == "verified" for item in body["items"])
    assert not any(item["id"] == "mamba-2-draft" for item in body["items"])
    assert body["stats"]["verified"] >= 20
    assert body["stats"]["draft"] >= 1
    assert {cat["id"] for cat in body["categories"]} >= {
        "architecture",
        "training",
        "inference",
        "agent",
        "eval",
        "safety",
        "data",
    }

    filtered = client.get(
        "/api/frontier", params={"category": "agent", "min_relevance": 4}
    ).json()
    assert filtered["total"] > 0
    assert all(
        item["category"] == "agent" and item["interview_relevance"] >= 4
        for item in filtered["items"]
    )
    assert {item["id"] for item in filtered["items"]} >= {
        "react-agent",
        "mcp-spec-2025",
    }

    search = client.get("/api/frontier", params={"q": "MLA"}).json()
    assert any(item["id"] == "deepseek-v2-mla" for item in search["items"])
    tag = client.get("/api/frontier", params={"tag": "mcp"}).json()
    assert [item["id"] for item in tag["items"]] == ["mcp-spec-2025"]

    drafts = client.get("/api/frontier", params={"status": "draft"}).json()
    assert [item["id"] for item in drafts["items"]] == ["mamba-2-draft"]
    all_items = client.get("/api/frontier", params={"status": "all"}).json()
    assert any(item["id"] == "mamba-2-draft" for item in all_items["items"])
    unknown = client.get("/api/frontier", params={"status": "bad"})
    assert unknown.status_code == 422


def test_frontier_detail_progress_and_unit_relation(client):
    detail = client.get("/api/frontier/deepseek-v2-mla")
    assert detail.status_code == 200
    entry = detail.json()
    assert entry["source_url"] == "https://arxiv.org/abs/2405.04434"
    assert entry["interview_angle"]
    linked = {unit["id"] for unit in entry["linked_units_info"]}
    assert linked == {"attn-02-multihead", "infer-01-kv-sampling"}
    assert entry["read"] is False and entry["saved"] is False
    assert entry["related"]

    read = client.post("/api/frontier/deepseek-v2-mla/read", json={"read": True})
    assert read.status_code == 200
    assert read.json()["read"] is True
    saved = client.post("/api/frontier/deepseek-v2-mla/read", json={"saved": True})
    assert saved.status_code == 200
    payload = saved.json()
    assert payload["read"] is True and payload["saved"] is True

    listed = client.get("/api/frontier").json()["items"]
    item = next(item for item in listed if item["id"] == "deepseek-v2-mla")
    assert item["read"] is True and item["saved"] is True
    assert client.get("/api/frontier/deepseek-v2-mla").json()["saved"] is True

    unread = client.post("/api/frontier/deepseek-v2-mla/read", json={"saved": False})
    assert unread.json()["saved"] is False
    assert unread.json()["read"] is True

    assert client.post("/api/frontier/no-such-entry/read", json={"read": True}).status_code == 404
    assert client.get("/api/frontier/no-such-entry").status_code == 404

    unit = client.get("/api/units/attn-02-multihead")
    assert unit.status_code == 200
    related = unit.json()["related_frontier"]
    assert related
    assert any(item["id"] == "deepseek-v2-mla" for item in related)
    assert not any(item["id"] == "mamba-2-draft" for item in related)
