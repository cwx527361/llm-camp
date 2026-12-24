import asyncio
from datetime import timedelta

from app.db.models import FrontierSubscription, utcnow
from app.services import frontier as frontier_service
from app.services import frontier_search


def _item(source: str, external_id: str, title: str) -> dict:
    return {
        "id": f"{source}:{external_id}",
        "source": source,
        "external_id": external_id,
        "title": title,
        "url": f"https://example.com/{source}/{external_id}",
        "summary": f"{title} 的自动摘要：解决推理延迟问题。",
        "authors": ["Researcher A", "Researcher B"],
        "published_date": "2026-12-20",
        "category": "inference",
        "source_type": "paper" if source == "arxiv" else "blog",
        "tags": ["speculative decoding", source],
        "raw": {"points": 120},
    }


def test_subscription_crud_and_refresh_flow(client, monkeypatch):
    calls: list[dict] = []
    responses = [
        (
            [
                _item("arxiv", "9999.12345", "Fast Speculative Decoding"),
                _item("hackernews", "42", "Speculative Decoding in Practice"),
            ],
            [],
        ),
        (
            [
                _item("arxiv", "9999.12345", "Fast Speculative Decoding"),
                _item("arxiv", "9999.99999", "Draft Models for Faster Decoding"),
            ],
            [],
        ),
    ]

    async def fake_search(keyword, sources, max_results=6, timeout=15.0):
        calls.append(
            {
                "keyword": keyword,
                "sources": list(sources),
                "max_results": max_results,
                "timeout": timeout,
            }
        )
        return responses.pop(0) if responses else ([], [])

    monkeypatch.setattr(frontier_search, "search_external", fake_search)

    initial = client.get("/api/frontier/subscriptions")
    assert initial.status_code == 200
    assert initial.json()["total"] == 0
    assert initial.json()["scheduler_enabled"] is False

    created = client.post(
        "/api/frontier/subscriptions",
        json={
            "keyword": "speculative decoding",
            "sources": ["arxiv", "hackernews"],
            "interval_minutes": 60,
            "max_results": 5,
        },
    )
    assert created.status_code == 201, created.text
    sub = created.json()
    sub_id = sub["id"]
    assert sub["keyword"] == "speculative decoding"
    assert sub["sources"] == ["arxiv", "hackernews"]
    assert sub["enabled"] is True
    assert sub["interval_minutes"] == 60
    assert sub["last_run_at"] is None
    assert sub["next_run_at"] is not None

    invalid = client.post(
        "/api/frontier/subscriptions",
        json={"keyword": "x", "sources": ["unknown-source"]},
    )
    assert invalid.status_code == 422
    empty_keyword = client.post("/api/frontier/subscriptions", json={"keyword": "   "})
    assert empty_keyword.status_code == 422

    listed = client.get("/api/frontier/subscriptions").json()
    assert listed["total"] == 1
    assert listed["items"][0]["id"] == sub_id

    # 手动刷新：抓取 2 条，写入动态条目并生成卡片摘要字段。
    refreshed = client.post(f"/api/frontier/subscriptions/{sub_id}/refresh")
    assert refreshed.status_code == 200, refreshed.text
    result = refreshed.json()
    assert result["fetched_count"] == 2
    assert result["new_count"] == 2
    assert result["errors"] == []
    assert result["subscription"]["last_status"] == "ok"
    assert result["subscription"]["last_run_at"] is not None
    assert calls[-1] == {
        "keyword": "speculative decoding",
        "sources": ["arxiv", "hackernews"],
        "max_results": 5,
        "timeout": 15.0,
    }

    active = client.get("/api/frontier").json()
    dynamic = [item for item in active["items"] if item["origin"] == "discovered"]
    assert {item["id"] for item in dynamic} == {
        "arxiv:9999.12345",
        "hackernews:42",
    }
    arxiv_item = next(item for item in dynamic if item["id"] == "arxiv:9999.12345")
    assert arxiv_item["status"] == "live"
    assert arxiv_item["source_url"] == "https://example.com/arxiv/9999.12345"
    assert arxiv_item["keyword"] == "speculative decoding"
    assert arxiv_item["authors"] == ["Researcher A", "Researcher B"]
    assert "自动检索" in arxiv_item["why_it_matters"]
    assert arxiv_item["summary"].startswith("Fast Speculative Decoding")
    assert arxiv_item["date"] == "2026-12-20"
    assert active["stats"]["live"] == 2
    assert any(cat["id"] == "inference" for cat in active["categories"])

    filtered = client.get("/api/frontier", params={"category": "inference"}).json()
    assert {item["id"] for item in filtered["items"]} >= {"arxiv:9999.12345", "hackernews:42"}
    searched = client.get("/api/frontier", params={"q": "speculative"}).json()
    assert {item["id"] for item in searched["items"]} >= {"arxiv:9999.12345"}

    detail = client.get("/api/frontier/arxiv:9999.12345")
    assert detail.status_code == 200
    detail_body = detail.json()
    assert detail_body["origin"] == "discovered"
    assert detail_body["interview_angle"].count("speculative decoding") == 1
    assert detail_body["read"] is False and detail_body["saved"] is False
    read = client.post("/api/frontier/arxiv:9999.12345/read", json={"read": True})
    assert read.status_code == 200
    assert read.json()["read"] is True
    saved = client.post("/api/frontier/arxiv:9999.12345/read", json={"saved": True})
    assert saved.json()["saved"] is True

    # 第二次刷新：重复条目更新、不重复计数；新增 1 条。
    second = client.post(f"/api/frontier/subscriptions/{sub_id}/refresh").json()
    assert second["fetched_count"] == 2
    assert second["new_count"] == 1
    assert second["subscription"]["last_status"] == "ok"
    after = client.get("/api/frontier").json()
    assert after["stats"]["live"] == 3
    assert len([item for item in after["items"] if item["origin"] == "discovered"]) == 3
    # 已读/收藏状态不因再次刷新丢失
    again = client.get("/api/frontier/arxiv:9999.12345").json()
    assert again["read"] is True and again["saved"] is True

    # 更新订阅：关闭、调整间隔和关键词
    patched = client.patch(
        f"/api/frontier/subscriptions/{sub_id}",
        json={"enabled": False, "interval_minutes": 1440},
    )
    assert patched.status_code == 200
    assert patched.json()["enabled"] is False
    assert patched.json()["interval_minutes"] == 1440
    assert patched.json()["due"] is False

    deleted = client.delete(f"/api/frontier/subscriptions/{sub_id}")
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True
    assert client.get("/api/frontier/subscriptions").json()["total"] == 0
    assert client.get("/api/frontier").json()["stats"]["live"] == 0
    assert client.get("/api/frontier/arxiv:9999.12345").status_code == 404


def test_refresh_reports_errors_gracefully(client, monkeypatch):
    async def failing_search(keyword, sources, max_results=6, timeout=15.0):
        return [], ["arXiv 检索失败：timeout"]

    monkeypatch.setattr(frontier_search, "search_external", failing_search)
    created = client.post(
        "/api/frontier/subscriptions",
        json={"keyword": "agent memory", "sources": ["arxiv"]},
    ).json()
    result = client.post(f"/api/frontier/subscriptions/{created['id']}/refresh")
    assert result.status_code == 200
    body = result.json()
    assert body["fetched_count"] == 0
    assert body["new_count"] == 0
    assert body["errors"] == ["arXiv 检索失败：timeout"]
    assert body["subscription"]["last_status"] == "error"
    assert "timeout" in body["subscription"]["last_error"]
    # 刷新失败不会清除已有个性化订阅
    assert client.get("/api/frontier/subscriptions").json()["total"] == 1


def test_refresh_due_subscriptions_respects_interval(client, monkeypatch):
    calls: list[str] = []

    async def fake_search(keyword, sources, max_results=6, timeout=15.0):
        calls.append(keyword)
        return [_item("arxiv", "8888.00001", f"New paper for {keyword}")], []

    monkeypatch.setattr(frontier_search, "search_external", fake_search)
    created = client.post(
        "/api/frontier/subscriptions",
        json={"keyword": "agent loop", "sources": ["arxiv"], "interval_minutes": 15},
    ).json()

    session = client.app.state.session_factory()
    try:
        results = asyncio.run(
            frontier_service.refresh_due_subscriptions(session, timeout=5.0)
        )
        assert len(results) == 1
        assert calls == ["agent loop"]
        assert results[0]["new_count"] == 1

        sub = session.get(FrontierSubscription, created["id"])
        assert sub is not None
        # 刚刷新后未到间隔：不应再次抓取
        fresh_results = asyncio.run(
            frontier_service.refresh_due_subscriptions(
                session, timeout=5.0, now=utcnow() + timedelta(minutes=1)
            )
        )
        assert fresh_results == []
        assert calls == ["agent loop"]

        # 超过间隔后应当到期
        due_results = asyncio.run(
            frontier_service.refresh_due_subscriptions(
                session, timeout=5.0, now=utcnow() + timedelta(minutes=20)
            )
        )
        assert len(due_results) == 1
        assert calls == ["agent loop", "agent loop"]
    finally:
        session.close()
