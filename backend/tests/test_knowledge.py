from pathlib import Path


def _create(client, **payload):
    response = client.post("/api/knowledge/notes", json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def test_create_note_writes_markdown_file_and_links(client):
    empty = client.get("/api/knowledge/notes").json()
    assert empty == {"items": [], "total": 0, "tags": []}

    target = _create(
        client,
        title="注意力机制",
        content_md="QKV 与缩放点积注意力。",
        tags=["attention"],
    )
    source = _create(
        client,
        title="Softmax 数值稳定性",
        content_md="参考 [[注意力机制]] 与 [[尚未存在的笔记]]。",
        tags=["softmax", "attention"],
        source_refs=["unit:attn-01-softmax"],
    )
    assert source["id"].startswith("k-")
    assert source["tags"] == ["softmax", "attention"]
    assert source["source_refs"] == ["unit:attn-01-softmax"]

    links = source["links"]
    assert len(links) == 2
    assert links[0] == {
        "raw_title": "注意力机制",
        "to_note_id": target["id"],
        "resolved": True,
    }
    assert links[1] == {
        "raw_title": "尚未存在的笔记",
        "to_note_id": None,
        "resolved": False,
    }

    target_detail = client.get(f"/api/knowledge/notes/{target['id']}").json()
    assert target_detail["backlinks"] == [
        {"id": source["id"], "title": "Softmax 数值稳定性"}
    ]

    vault_dir: Path = client.app.state.settings.vault_dir
    note_file = vault_dir / "notes" / f"{source['id']}.md"
    assert note_file.exists()
    text = note_file.read_text(encoding="utf-8")
    assert "title: Softmax 数值稳定性" in text
    assert "[[注意力机制]]" in text
    assert "source_refs:" in text


def test_search_tags_update_and_backlinks(client):
    first = _create(client, title="Softmax 数值稳定性", content_md="数值稳定版", tags=["attention"])
    second = _create(client, title="注意力机制", content_md="QKV", tags=["attention"])

    search = client.get("/api/knowledge/notes", params={"q": "softmax"}).json()
    assert [item["id"] for item in search["items"]] == [first["id"]]
    assert search["tags"] == ["attention"]

    by_tag = client.get("/api/knowledge/notes", params={"tag": "attention"}).json()
    assert {item["id"] for item in by_tag["items"]} == {first["id"], second["id"]}
    assert client.get("/api/knowledge/notes", params={"tag": "missing"}).json()["total"] == 0

    updated = client.put(
        f"/api/knowledge/notes/{first['id']}",
        json={
            "title": "Softmax 与温度",
            "content_md": "参见 [[注意力机制|attention]]。",
            "tags": ["softmax"],
        },
    )
    assert updated.status_code == 200
    body = updated.json()
    assert body["title"] == "Softmax 与温度"
    assert body["tags"] == ["softmax"]
    assert body["source_refs"] == []
    assert body["links"] == [
        {"raw_title": "注意力机制", "to_note_id": second["id"], "resolved": True}
    ]

    target = client.get(f"/api/knowledge/notes/{second['id']}").json()
    assert target["backlinks"] == [{"id": first["id"], "title": "Softmax 与温度"}]

    updated_second = client.put(
        f"/api/knowledge/notes/{second['id']}",
        json={"content_md": "回到 [[Softmax 与温度#数值稳定]]"},
    )
    assert updated_second.status_code == 200
    assert updated_second.json()["links"] == [
        {"raw_title": "Softmax 与温度", "to_note_id": first["id"], "resolved": True}
    ]
    backlinks = client.get(f"/api/knowledge/notes/{first['id']}").json()["backlinks"]
    assert {item["id"] for item in backlinks} == {second["id"]}

    bad = client.post("/api/knowledge/notes", json={"title": "   "})
    assert bad.status_code == 422


def test_delete_note_removes_file_links_and_index(client):
    target = _create(client, title="知识工程")
    source = _create(client, title="个人经验", content_md="关联 [[知识工程]]")
    vault_dir: Path = client.app.state.settings.vault_dir
    source_file = vault_dir / "notes" / f"{source['id']}.md"
    assert source_file.exists()

    deleted = client.delete(f"/api/knowledge/notes/{source['id']}")
    assert deleted.status_code == 200
    assert deleted.json() == {"deleted": True, "id": source["id"]}
    assert not source_file.exists()
    assert client.get(f"/api/knowledge/notes/{source['id']}").status_code == 404

    target_detail = client.get(f"/api/knowledge/notes/{target['id']}").json()
    assert target_detail["backlinks"] == []
    assert client.delete("/api/knowledge/notes/missing").status_code == 404


def test_reindex_rebuilds_from_markdown_files(client):
    target = _create(client, title="RAG", content_md="检索增强生成")
    vault_dir: Path = client.app.state.settings.vault_dir
    notes_dir = vault_dir / "notes"
    manual_file = notes_dir / "k-manual123456.md"
    manual_file.write_text(
        "---\n"
        "id: k-manual123456\n"
        "title: 手工笔记\n"
        "tags: [manual]\n"
        "source_refs: []\n"
        "created_at: '2026-12-24T08:00:00+00:00'\n"
        "updated_at: '2026-12-24T08:00:00+00:00'\n"
        "---\n\n"
        "外部编辑内容，引用 [[RAG]]。\n",
        encoding="utf-8",
    )

    reindex = client.post("/api/knowledge/reindex")
    assert reindex.status_code == 200
    assert reindex.json() == {"notes": 2, "links": 1}

    manual = client.get("/api/knowledge/notes/k-manual123456").json()
    assert manual["title"] == "手工笔记"
    assert manual["links"][0]["to_note_id"] == target["id"]
    target_detail = client.get(f"/api/knowledge/notes/{target['id']}").json()
    assert any(item["id"] == "k-manual123456" for item in target_detail["backlinks"])

    manual_file.unlink()
    removed = client.post("/api/knowledge/reindex")
    assert removed.json() == {"notes": 1, "links": 0}
    assert client.get("/api/knowledge/notes/k-manual123456").status_code == 404


def test_knowledge_graph_connects_notes_and_all_platform_knowledge(client):
    source = _create(
        client,
        title="Softmax 笔记",
        content_md="数值稳定写法，关联 [[注意力机制]] 和 [[待补全概念]]。",
        tags=["attention", "softmax"],
        source_refs=["unit:attn-01-softmax", "resource:minimind-repo"],
    )
    target = _create(
        client,
        title="注意力机制",
        content_md="QKV 与缩放点积注意力。",
        tags=["attention"],
    )

    graph = client.get("/api/knowledge/graph").json()
    nodes = {node["id"]: node for node in graph["nodes"]}
    edges = {(edge["source"], edge["target"], edge["relation"]) for edge in graph["edges"]}

    # Every knowledge type is represented in the same graph.
    assert graph["stats"]["by_type"] == {
        "note": 2,
        "unit": 10,
        "lesson": 8,
        "question": 31,
        "frontier": 27,
        "resource": 27,
        "tag": 58,
        "unresolved": 1,
    }
    assert graph["stats"]["nodes"] == len(graph["nodes"])
    assert graph["stats"]["edges"] == len(graph["edges"])
    assert graph["stats"]["isolated"] == 0
    assert {
        "unit:attn-01-softmax",
        "lesson:m01-pytorch-basics",
        "resource:minimind-repo",
    } <= set(nodes)
    assert any(node_id.startswith("question:") for node_id in nodes)
    assert any(node_id.startswith("frontier:") for node_id in nodes)

    source_node = f"note:{source['id']}"
    target_node = f"note:{target['id']}"
    assert nodes[source_node]["type"] == "note"
    assert nodes[source_node]["route"] == f"/knowledge?note={source['id']}"
    assert nodes["unit:attn-01-softmax"]["route"] == "/units/attention-01-softmax"
    assert nodes["lesson:m01-pytorch-basics"]["route"] == "/lessons/m01-pytorch-basics"

    # Explicit note relationships: wiki link, source reference, unresolved link.
    assert (source_node, target_node, "wiki_link") in edges
    assert (source_node, "unit:attn-01-softmax", "reference") in edges
    assert (source_node, "resource:minimind-repo", "reference") in edges
    assert (source_node, "unresolved:待补全概念", "unresolved_link") in edges
    assert nodes["unresolved:待补全概念"]["type"] == "unresolved"

    # Shared tags become hub nodes that connect notes with platform knowledge.
    tag_neighbors = {
        edge["source"] if edge["target"] == "tag:attention" else edge["target"]
        for edge in graph["edges"]
        if "tag:attention" in (edge["source"], edge["target"])
    }
    assert {source_node, target_node, "unit:attn-01-softmax"} <= tag_neighbors

    # Curriculum and curated relationships are present as edges.
    assert ("lesson:m01-pytorch-basics", "resource:pytorch-tutorials", "uses_resource") in edges
    assert ("resource:pytorch-tutorials", "unit:attn-01-softmax", "prerequisite") not in edges
    assert any(relation == "prerequisite" for _, _, relation in edges)
    assert any(relation == "has_question" for _, _, relation in edges)
    assert any(relation == "linked_unit" for _, _, relation in edges)
    assert any(relation == "supports_unit" for _, _, relation in edges)

    # Adding the missing note resolves the ghost node on the next graph read.
    _create(client, title="待补全概念", content_md="补全后的概念。", tags=["attention"])
    refreshed = client.get("/api/knowledge/graph").json()
    refreshed_edges = {
        (edge["source"], edge["target"], edge["relation"])
        for edge in refreshed["edges"]
    }
    refreshed_nodes = {node["id"] for node in refreshed["nodes"]}
    assert "unresolved:待补全概念" not in refreshed_nodes
    assert any(
        source == source_node
        and relation == "wiki_link"
        and target.startswith("note:")
        and target != target_node
        for source, target, relation in refreshed_edges
    )
