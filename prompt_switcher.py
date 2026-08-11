from __future__ import annotations

import json
import random
from typing import Any


def _new_text(text_id: str = "text-1") -> dict[str, Any]:
    return {
        "id": text_id,
        "label": "New text",
        "text": "",
        "enabled": True,
        "weight": 1.0,
    }


def _new_component(component_id: str = "component-1") -> dict[str, Any]:
    return {
        "id": component_id,
        "name": "Component 1",
        "mode": "manual",
        "selected_text_id": "",
        "separator": "space",
        "custom_separator": "",
        "texts": [],
    }


def default_library() -> dict[str, Any]:
    return {
        "version": 1,
        "active_scheme": "Default",
        "schemes": {
            "Default": {
                "components": [_new_component()],
            }
        },
    }


def _as_bool(value: Any, fallback: bool = True) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        return value.strip().lower() not in {"", "0", "false", "no", "off"}
    if value is None:
        return fallback
    return bool(value)


def _as_weight(value: Any) -> float:
    try:
        return max(0.0, float(value))
    except (TypeError, ValueError):
        return 1.0


def _normalize_text(raw: Any, index: int) -> dict[str, Any]:
    raw = raw if isinstance(raw, dict) else {}
    text_id = str(raw.get("id") or f"text-{index + 1}")
    return {
        "id": text_id,
        "label": str(raw.get("label") or f"Text {index + 1}"),
        "text": str(raw.get("text") or ""),
        "enabled": _as_bool(raw.get("enabled"), True),
        "weight": _as_weight(raw.get("weight")),
    }


def _normalize_component(raw: Any, index: int) -> dict[str, Any]:
    raw = raw if isinstance(raw, dict) else {}
    mode = str(raw.get("mode") or "manual")
    if mode not in {"manual", "random"}:
        mode = "manual"

    separator = str(raw.get("separator") or "space")
    if separator not in {"space", "newline", "custom", "none"}:
        separator = "space"

    raw_texts = raw.get("texts")
    texts = raw_texts if isinstance(raw_texts, list) else []
    return {
        "id": str(raw.get("id") or f"component-{index + 1}"),
        "name": str(raw.get("name") or f"Component {index + 1}"),
        "mode": mode,
        "selected_text_id": str(raw.get("selected_text_id") or ""),
        "separator": separator,
        "custom_separator": str(raw.get("custom_separator") or ""),
        "texts": [_normalize_text(item, text_index) for text_index, item in enumerate(texts)],
    }


def normalize_library(raw: Any) -> dict[str, Any]:
    if not isinstance(raw, dict):
        return default_library()

    raw_schemes = raw.get("schemes")
    if not isinstance(raw_schemes, dict) or not raw_schemes:
        return default_library()

    schemes: dict[str, dict[str, Any]] = {}
    for raw_name, raw_scheme in raw_schemes.items():
        name = str(raw_name).strip() or f"Scheme {len(schemes) + 1}"
        raw_scheme = raw_scheme if isinstance(raw_scheme, dict) else {}
        raw_components = raw_scheme.get("components")
        components = raw_components if isinstance(raw_components, list) else []
        if not components:
            components = [_new_component()]
        schemes[name] = {
            "components": [
                _normalize_component(component, component_index)
                for component_index, component in enumerate(components)
            ]
        }

    active_scheme = str(raw.get("active_scheme") or "")
    if active_scheme not in schemes:
        active_scheme = next(iter(schemes))

    return {
        "version": 1,
        "active_scheme": active_scheme,
        "schemes": schemes,
    }


def _separator_value(component: dict[str, Any]) -> str:
    separator = component.get("separator", "space")
    if separator == "newline":
        return "\n"
    if separator == "custom":
        return str(component.get("custom_separator") or "")
    if separator == "none":
        return ""
    return " "


def _weighted_choice(items: list[dict[str, Any]], rng: random.Random | random.SystemRandom) -> dict[str, Any] | None:
    eligible = [item for item in items if item.get("enabled", True) and _as_weight(item.get("weight")) > 0]
    if not eligible:
        return None
    weights = [_as_weight(item.get("weight")) for item in eligible]
    return rng.choices(eligible, weights=weights, k=1)[0]


def compose_library(raw_library: Any, scheme_name: str, seed: int | None = None) -> tuple[str, str]:
    library = normalize_library(raw_library)
    requested_scheme = str(scheme_name or "").strip()
    active_scheme = requested_scheme if requested_scheme in library["schemes"] else library["active_scheme"]
    scheme = library["schemes"][active_scheme]

    rng: random.Random | random.SystemRandom
    if seed is None or int(seed) < 0:
        rng = random.SystemRandom()
    else:
        rng = random.Random(int(seed))

    selected_parts: list[tuple[dict[str, Any], str, str]] = []
    selection_rows: list[dict[str, Any]] = []

    for component in scheme["components"]:
        texts = component["texts"]
        selected: dict[str, Any] | None = None
        mode = component["mode"]

        if mode == "random":
            selected = _weighted_choice(texts, rng)
        else:
            selected_id = component.get("selected_text_id")
            selected = next((item for item in texts if item["id"] == selected_id), None)
            if selected is None and texts:
                selected = texts[0]

        selected_text = selected["text"] if selected else ""
        selected_label = selected["label"] if selected else "(empty)"
        selected_parts.append((component, selected_text, selected_label))
        selection_rows.append(
            {
                "component": component["name"],
                "mode": mode,
                "text": selected_label,
                "text_id": selected["id"] if selected else None,
            }
        )

    output = ""
    previous_component: dict[str, Any] | None = None
    for component, selected_text, _ in selected_parts:
        if not selected_text:
            continue
        if output and previous_component is not None:
            output += _separator_value(previous_component)
        output += selected_text
        previous_component = component

    info = {
        "scheme": active_scheme,
        "selections": selection_rows,
    }
    return output, json.dumps(info, ensure_ascii=False)


class PromptSwitcher:
    CATEGORY = "utils/prompt"
    RETURN_TYPES = ("STRING",)
    RETURN_NAMES = ("prompt",)
    FUNCTION = "compose"

    @classmethod
    def INPUT_TYPES(cls) -> dict[str, Any]:
        initial = json.dumps(default_library(), ensure_ascii=False, separators=(",", ":"))
        return {
            "required": {
                "library_json": (
                    "STRING",
                    {
                        "default": initial,
                        "multiline": True,
                    },
                ),
                "scheme_name": ("STRING", {"default": "Default"}),
            }
        }

    @classmethod
    def IS_CHANGED(cls, library_json: str, scheme_name: str) -> str | float:
        try:
            raw_library = json.loads(library_json or "{}")
        except json.JSONDecodeError:
            raw_library = default_library()
        library = normalize_library(raw_library)
        active_scheme = scheme_name if scheme_name in library["schemes"] else library["active_scheme"]
        components = library["schemes"][active_scheme]["components"]
        if any(component["mode"] == "random" for component in components):
            return float("nan")
        return f"{active_scheme}\0{library_json}"

    def compose(self, library_json: str, scheme_name: str) -> tuple[str]:
        try:
            raw_library = json.loads(library_json or "{}")
        except json.JSONDecodeError:
            raw_library = default_library()
        prompt, _selection_info = compose_library(raw_library, scheme_name)
        return (prompt,)
