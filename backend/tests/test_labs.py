import json
from pathlib import Path

from app.services import labs as lab_service

REPO_ROOT = Path(__file__).resolve().parents[2]


def test_lab_registry_and_hints(client):
    response = client.get("/api/labs")
    assert response.status_code == 200
    data = response.json()
    assert data["total"] == 9
    by_id = {item["id"]: item for item in data["items"]}
    assert by_id["softmax-temperature"]["type"] == "visual"
    assert by_id["code-softmax"]["type"] == "code"
    assert by_id["code-softmax"]["passed"] is False

    detail = client.get("/api/labs/code-softmax")
    assert detail.status_code == 200
    body = detail.json()
    assert "def softmax" in body["starter"]
    assert "NotImplementedError" in body["starter"]
    assert body["hint_count"] == 3
    assert "reference" not in json.dumps(body, ensure_ascii=False)

    for level in (1, 2, 3):
        hint = client.get(f"/api/labs/code-softmax/hint?level={level}")
        assert hint.status_code == 200
        assert hint.json()["level"] == level
        assert hint.json()["hint"]

    assert client.get("/api/labs/no-such-lab").status_code == 404
    assert client.get("/api/labs/softmax-temperature/hint?level=1").status_code == 400


def test_visual_completion_persists_and_is_idempotent(client):
    first = client.post("/api/labs/softmax-temperature/complete")
    assert first.status_code == 200
    assert first.json()["passed"] is True
    run_id = first.json()["run"]["id"]

    second = client.post("/api/labs/softmax-temperature/complete")
    assert second.status_code == 200
    assert second.json()["run"]["id"] == run_id

    labs = {item["id"]: item for item in client.get("/api/labs").json()["items"]}
    assert labs["softmax-temperature"]["passed"] is True
    assert labs["attention-heatmap"]["passed"] is False

    detail = client.get("/api/labs/softmax-temperature").json()
    assert detail["passed"] is True
    assert detail["last_run"]["status"] == "passed"

    assert client.post("/api/labs/code-softmax/complete").status_code == 400


def test_code_lab_run_pass_fail_and_history(client):
    reference = (
        REPO_ROOT / "labs" / "code" / "code-softmax" / "reference.py"
    ).read_text(encoding="utf-8")
    passed = client.post("/api/labs/code-softmax/run", json={"code": reference})
    assert passed.status_code == 200
    body = passed.json()
    assert body["passed"] is True
    assert body["status"] == "passed"
    assert len(body["tests"]) == 4
    assert all(test["passed"] for test in body["tests"])
    assert len(body["code_md5"]) == 32

    wrong = client.post(
        "/api/labs/code-softmax/run",
        json={"code": "def softmax(x):\n    return [1.0 for _ in x]\n"},
    )
    assert wrong.status_code == 200
    wrong_body = wrong.json()
    assert wrong_body["passed"] is False
    assert wrong_body["status"] == "failed"
    assert any(not test["passed"] and test["message"] for test in wrong_body["tests"])

    detail = client.get("/api/labs/code-softmax").json()
    assert detail["passed"] is True  # once passed, stays passed
    assert detail["last_run"]["passed"] is False
    assert len(detail["recent_runs"]) == 2

    syntax_error = client.post(
        "/api/labs/code-softmax/run", json={"code": "def softmax(:\n    pass\n"}
    )
    assert syntax_error.status_code == 200
    assert syntax_error.json()["passed"] is False
    assert syntax_error.json()["status"] in {"failed", "error"}


def test_timeout_and_cwd_isolation(tmp_path):
    # Timeout: an infinite loop must be killed and reported as timeout.
    timed = lab_service.run_code_lab(
        REPO_ROOT / "labs", "code-softmax", "while True:\n    pass\n", timeout_override=0.4
    )
    assert timed["status"] == "timeout"
    assert timed["passed"] is False
    assert timed["tests"] == []
    assert timed["duration_ms"] < 5000

    # cwd isolation: a temporary lab runs from its own temp directory, so a
    # relative traversal cannot reach the repository's backend files.
    labs_dir = tmp_path / "labs"
    code_dir = labs_dir / "code" / "code-cwd"
    code_dir.mkdir(parents=True)
    (labs_dir / "registry.yaml").write_text(
        "labs:\n"
        "  - id: code-cwd\n"
        "    unit_id: attn-01-softmax\n"
        "    type: code\n"
        "    title: cwd\n"
        "    entry: code/code-cwd\n"
        "    tags: [test]\n"
        "    difficulty: 1\n"
        "    est_minutes: 1\n",
        encoding="utf-8",
    )
    (code_dir / "meta.yaml").write_text(
        "hints: ['one', 'two', 'three']\ntimeout_seconds: 5\n", encoding="utf-8"
    )
    (code_dir / "starter.py").write_text("def answer():\n    raise NotImplementedError\n")
    (code_dir / "tests.py").write_text(
        "from pathlib import Path\n"
        "import solution\n\n"
        "def test_cwd_isolated():\n"
        "    assert not Path('../../backend/pyproject.toml').exists()\n"
        "    assert solution.answer() == 42\n",
        encoding="utf-8",
    )
    isolated = lab_service.run_code_lab(labs_dir, "code-cwd", "def answer():\n    return 42\n")
    assert isolated["status"] == "passed"
    assert [test["name"] for test in isolated["tests"]] == ["test_cwd_isolated"]


def test_experiments_run_and_record(client):
    listing = client.get("/api/experiments")
    assert listing.status_code == 200
    assert listing.json()["total"] == 3
    ids = {item["id"] for item in listing.json()["items"]}
    assert {"exp-softmax-stability", "exp-rmsnorm-vs-layernorm", "exp-gqa-kv-cache"} <= ids

    response = client.post("/api/experiments/exp-softmax-stability/run")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "passed"
    assert body["exit_code"] == 0
    assert body["passed"] is True
    output = json.loads(body["stdout"])
    assert output["title"] == "数值稳定 Softmax 对照"
    assert len(output["rows"]) == 2

    after = {item["id"]: item for item in client.get("/api/experiments").json()["items"]}
    assert after["exp-softmax-stability"]["passed"] is True
    assert after["exp-softmax-stability"]["last_run"]["status"] == "passed"
    assert after["exp-softmax-stability"]["last_run"]["exit_code"] == 0
    assert client.post("/api/experiments/nope/run").status_code == 404
