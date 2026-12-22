"""Lab registry loading and sandboxed subprocess runners (spec 004)."""

from __future__ import annotations

import hashlib
import os
import signal
import subprocess
import sys
import tempfile
import threading
import time
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

# One code/experiment subprocess at a time (spec 004, NFR-A02).
_RUN_LOCK = threading.Lock()

MAX_OUTPUT_CHARS = 20_000


class LabNotFoundError(LookupError):
    pass


class LabValidationError(ValueError):
    pass


@dataclass
class CommandResult:
    returncode: int
    stdout: str
    stderr: str
    duration_ms: int
    timed_out: bool


def _read_yaml(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {}
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    return data if isinstance(data, dict) else {}


def load_lab_registry(labs_dir: Path) -> list[dict[str, Any]]:
    data = _read_yaml(labs_dir / "registry.yaml")
    labs = data.get("labs", [])
    return [lab for lab in labs if isinstance(lab, dict)]


def load_experiment_registry(labs_dir: Path) -> list[dict[str, Any]]:
    data = _read_yaml(labs_dir / "experiments" / "registry.yaml")
    experiments = data.get("experiments", [])
    return [item for item in experiments if isinstance(item, dict)]


def find_lab(labs_dir: Path, lab_id: str) -> dict[str, Any]:
    for lab in load_lab_registry(labs_dir):
        if lab.get("id") == lab_id:
            return lab
    raise LabNotFoundError(f"lab not found: {lab_id}")


def find_experiment(labs_dir: Path, exp_id: str) -> dict[str, Any]:
    for exp in load_experiment_registry(labs_dir):
        if exp.get("id") == exp_id:
            return exp
    raise LabNotFoundError(f"experiment not found: {exp_id}")


def load_code_meta(labs_dir: Path, lab_id: str) -> dict[str, Any]:
    return _read_yaml(labs_dir / "code" / lab_id / "meta.yaml")


def load_code_starter(labs_dir: Path, lab_id: str) -> str:
    starter = labs_dir / "code" / lab_id / "starter.py"
    if not starter.exists():
        raise LabNotFoundError(f"starter code not found for lab: {lab_id}")
    return starter.read_text(encoding="utf-8")


def load_code_tests(labs_dir: Path, lab_id: str) -> str:
    tests = labs_dir / "code" / lab_id / "tests.py"
    if not tests.exists():
        raise LabNotFoundError(f"tests not found for lab: {lab_id}")
    return tests.read_text(encoding="utf-8")


def load_hints(labs_dir: Path, lab_id: str) -> list[str]:
    meta = load_code_meta(labs_dir, lab_id)
    hints = meta.get("hints") or []
    return [str(hint) for hint in hints]


def _trim(value: str) -> str:
    return value if len(value) <= MAX_OUTPUT_CHARS else value[:MAX_OUTPUT_CHARS] + "\n…[truncated]"


def _sandbox_env(temp_dir: str) -> dict[str, str]:
    # Do not inherit API keys, tokens or proxy configuration from the host.
    return {
        "PATH": "/usr/bin:/bin",
        "HOME": temp_dir,
        "TMPDIR": temp_dir,
        "PYTHONDONTWRITEBYTECODE": "1",
        "PYTHONHASHSEED": "0",
        "LANG": "C.UTF-8",
        "LC_ALL": "C.UTF-8",
    }


def run_command(
    command: list[str],
    cwd: Path,
    timeout: float,
    env: dict[str, str],
) -> CommandResult:
    """Execute a fixed argument array in a dedicated process group with a hard timeout."""
    started = time.monotonic()
    try:
        process = subprocess.Popen(
            command,
            cwd=str(cwd),
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            start_new_session=True,
        )
    except OSError as exc:
        return CommandResult(
            returncode=127,
            stdout="",
            stderr=str(exc),
            duration_ms=round((time.monotonic() - started) * 1000),
            timed_out=False,
        )

    timed_out = False
    try:
        stdout, stderr = process.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        timed_out = True
        try:
            os.killpg(process.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        try:
            stdout, stderr = process.communicate(timeout=3)
        except subprocess.TimeoutExpired:
            process.kill()
            stdout, stderr = process.communicate()
    finally:
        # Ensure no child in the isolated process group survives the run.
        try:
            os.killpg(process.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass

    duration_ms = round((time.monotonic() - started) * 1000)
    return CommandResult(
        returncode=process.returncode if process.returncode is not None else -9,
        stdout=_trim(stdout or ""),
        stderr=_trim(stderr or ""),
        duration_ms=duration_ms,
        timed_out=timed_out,
    )


def _parse_junit(xml_path: Path) -> list[dict[str, Any]]:
    if not xml_path.exists():
        return []
    try:
        root = ET.parse(xml_path).getroot()
    except ET.ParseError:
        return []
    tests: list[dict[str, Any]] = []
    for testcase in root.iter("testcase"):
        name = testcase.attrib.get("name", "test")
        passed = True
        message = ""
        for child in testcase:
            if child.tag in {"failure", "error"}:
                passed = False
                message = child.attrib.get("message") or (child.text or "").strip()
                break
        if len(message) > 800:
            message = message[:800] + "…"
        tests.append({"name": name, "passed": passed, "message": message})
    return tests


def _pytest_command() -> list[str]:
    return [
        sys.executable,
        "-I",
        "-m",
        "pytest",
        "-q",
        "--no-header",
        "-p",
        "no:cacheprovider",
        "--tb=short",
        "--junitxml=result.xml",
        "test_solution.py",
    ]


def run_code_lab(
    labs_dir: Path,
    lab_id: str,
    code: str,
    timeout_override: float | None = None,
) -> dict[str, Any]:
    """Run user code against a lab's pytest suite inside a fresh temp directory."""
    lab = find_lab(labs_dir, lab_id)
    if lab.get("type") != "code":
        raise LabValidationError(f"lab is not a code lab: {lab_id}")
    meta = load_code_meta(labs_dir, lab_id)
    timeout = float(timeout_override or meta.get("timeout_seconds", 10))
    tests_source = load_code_tests(labs_dir, lab_id)
    code_md5 = hashlib.md5(code.encode("utf-8")).hexdigest()

    with tempfile.TemporaryDirectory(prefix="llmc-lab-") as tmp:
        temp_path = Path(tmp)
        (temp_path / "solution.py").write_text(code, encoding="utf-8")
        (temp_path / "test_solution.py").write_text(tests_source, encoding="utf-8")
        env = _sandbox_env(tmp)
        with _RUN_LOCK:
            result = run_command(_pytest_command(), temp_path, timeout, env)
        tests = _parse_junit(temp_path / "result.xml")

    if result.timed_out:
        status = "timeout"
    elif tests:
        status = "passed" if all(test["passed"] for test in tests) else "failed"
    elif result.returncode == 0:
        status = "passed"
    else:
        status = "error"

    return {
        "passed": status == "passed",
        "status": status,
        "tests": tests,
        "stdout": result.stdout,
        "stderr": result.stderr,
        "duration_ms": result.duration_ms,
        "code_md5": code_md5,
    }


def _resolve_experiment_command(command: Any) -> list[str]:
    valid_strings = isinstance(command, list) and all(isinstance(arg, str) for arg in command)
    if not valid_strings or not command:
        raise LabValidationError("experiment command must be a non-empty string array")
    executable = command[0]
    if executable not in {"python", "python3"}:
        raise LabValidationError("only whitelisted python commands are allowed")
    return [sys.executable, *command[1:]]


def run_experiment(labs_dir: Path, exp_id: str) -> dict[str, Any]:
    experiment = find_experiment(labs_dir, exp_id)
    command = _resolve_experiment_command(experiment.get("command"))
    repo_root = labs_dir.parent.resolve()
    cwd = (repo_root / str(experiment.get("cwd") or ".")).resolve()
    if not cwd.is_relative_to(repo_root):
        raise LabValidationError("experiment cwd must remain inside the repository")
    timeout = float(experiment.get("timeout", 10))

    with tempfile.TemporaryDirectory(prefix="llmc-exp-") as tmp:
        env = _sandbox_env(tmp)
        with _RUN_LOCK:
            result = run_command(command, cwd, timeout, env)

    if result.timed_out:
        status = "timeout"
    elif result.returncode == 0:
        status = "passed"
    else:
        status = "failed"
    return {
        "passed": status == "passed",
        "status": status,
        "exit_code": result.returncode,
        "stdout": result.stdout,
        "stderr": result.stderr,
        "duration_ms": result.duration_ms,
    }
