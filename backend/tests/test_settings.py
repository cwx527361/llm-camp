def test_settings_defaults(client):
    response = client.get("/api/settings")
    assert response.status_code == 200
    body = response.json()
    assert body["llm_base_url"] == "http://localhost:1234/v1"
    assert body["llm_model"] == "auto"


def test_settings_persist(client):
    response = client.put("/api/settings", json={"llm_model": "qwen3-8b"})
    assert response.status_code == 200
    assert response.json()["llm_model"] == "qwen3-8b"

    response = client.get("/api/settings")
    assert response.json()["llm_model"] == "qwen3-8b"
