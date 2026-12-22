"""Answer grading for the five question types.

Only deterministic objective types are graded here.  Code questions belong to
the sandboxed lab runner (spec 004) and oral questions are self-assessed by the
learner (0-5) in the learning loop.
"""

from __future__ import annotations

from typing import Any

from app.db.models import Question


class UnsupportedQuestionType(ValueError):
    pass


def _normalize_text(value: Any) -> str:
    return str(value).strip().casefold()


def _choice_letter(value: Any, option_count: int) -> str:
    if isinstance(value, int):
        if 0 <= value < option_count:
            return chr(ord("A") + value)
        raise ValueError("choice index out of range")
    text = str(value).strip()
    if len(text) == 1 and text.upper().isalpha():
        return text.upper()
    if text.isdigit() and 0 <= int(text) < option_count:
        return chr(ord("A") + int(text))
    return text.upper()


def _choice_lookup(options: list[str]) -> dict[str, str]:
    return {
        _normalize_text(option): chr(ord("A") + index)
        for index, option in enumerate(options)
    }


def _choice_letters(value: Any, options: list[str]) -> set[str]:
    if isinstance(value, str):
        stripped = value.strip()
        if "," in stripped or "，" in stripped:
            raw_items = [part.strip() for part in stripped.replace("，", ",").split(",")]
        else:
            raw_items = list(stripped)
    elif isinstance(value, (list, tuple, set)):
        raw_items = list(value)
    else:
        raw_items = [value]

    letters: set[str] = set()
    lookup = _choice_lookup(options)
    for item in raw_items:
        if isinstance(item, str) and _normalize_text(item) in lookup:
            letters.add(lookup[_normalize_text(item)])
        else:
            letters.add(_choice_letter(item, len(options)))
    return letters


def _grade_single(question: Question, response: Any) -> bool:
    if response is None or not question.options:
        return False
    lookup = _choice_lookup(question.options)
    if isinstance(response, str) and _normalize_text(response) in lookup:
        given = lookup[_normalize_text(response)]
    else:
        given = _choice_letter(response, len(question.options))
    return given == str(question.answer).strip().upper()


def _grade_multi(question: Question, response: Any) -> bool:
    if response is None or not question.options or not isinstance(question.answer, list):
        return False
    expected = {str(item).strip().upper() for item in question.answer}
    try:
        given = _choice_letters(response, question.options)
    except ValueError:
        return False
    return given == expected


def _grade_cloze(question: Question, response: Any) -> bool:
    answers = (question.payload or {}).get("answers")
    if response is None or not isinstance(answers, list) or not answers:
        return False
    provided = [response] if isinstance(response, (str, int, float)) else list(response)
    expected = [str(item) for item in answers]
    if len(provided) != len(expected):
        return False
    return all(
        _normalize_text(a) == _normalize_text(b)
        for a, b in zip(provided, expected, strict=True)
    )


def grade_question(question: Question, response: Any) -> bool:
    """Grade an answer for single, multi, or cloze questions."""
    if question.type == "single":
        return _grade_single(question, response)
    if question.type == "multi":
        return _grade_multi(question, response)
    if question.type == "cloze":
        return _grade_cloze(question, response)
    if question.type in {"oral", "code"}:
        raise UnsupportedQuestionType(
            f"question type '{question.type}' cannot be auto-graded by the objective grader"
        )
    raise UnsupportedQuestionType(f"unknown question type: {question.type}")
