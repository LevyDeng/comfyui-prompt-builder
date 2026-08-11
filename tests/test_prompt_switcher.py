import json
import pathlib
import sys
import unittest


ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from prompt_switcher import PromptSwitcher, compose_library, default_library  # noqa: E402


class PromptSwitcherTests(unittest.TestCase):
    def test_manual_composition_uses_component_separators(self):
        library = default_library()
        scheme = library["schemes"]["Default"]
        first = scheme["components"][0]
        first["separator"] = "newline"
        first["texts"] = [{"id": "a", "label": "A", "text": "red", "enabled": True, "weight": 1}]
        first["selected_text_id"] = "a"
        second = {
            "id": "component-2",
            "name": "Second",
            "mode": "manual",
            "selected_text_id": "b",
            "separator": "space",
            "custom_separator": "",
            "texts": [{"id": "b", "label": "B", "text": "blue", "enabled": True, "weight": 1}],
        }
        scheme["components"].append(second)

        output, info = compose_library(library, "Default", 0)

        self.assertEqual(output, "red\nblue")
        self.assertEqual(json.loads(info)["selections"][1]["text"], "B")

    def test_weighted_random_ignores_disabled_texts(self):
        library = default_library()
        component = library["schemes"]["Default"]["components"][0]
        component["mode"] = "random"
        component["texts"] = [
            {"id": "disabled", "label": "Disabled", "text": "wrong", "enabled": False, "weight": 100},
            {"id": "enabled", "label": "Enabled", "text": "right", "enabled": True, "weight": 1},
        ]

        output, _ = compose_library(library, "Default", 123)

        self.assertEqual(output, "right")

    def test_seed_makes_random_choice_reproducible(self):
        library = default_library()
        component = library["schemes"]["Default"]["components"][0]
        component["mode"] = "random"
        component["texts"] = [
            {"id": "one", "label": "One", "text": "one", "enabled": True, "weight": 1},
            {"id": "two", "label": "Two", "text": "two", "enabled": True, "weight": 1},
        ]

        first, _ = compose_library(library, "Default", 999)
        second, _ = compose_library(library, "Default", 999)

        self.assertEqual(first, second)

    def test_random_component_disables_output_caching(self):
        library = default_library()
        library["schemes"]["Default"]["components"][0]["mode"] = "random"

        result = PromptSwitcher.IS_CHANGED(json.dumps(library), "Default")

        self.assertNotEqual(result, result)

    def test_node_has_no_seed_input(self):
        required = PromptSwitcher.INPUT_TYPES()["required"]

        self.assertNotIn("seed", required)

    def test_node_exposes_only_prompt_output(self):
        self.assertEqual(PromptSwitcher.RETURN_TYPES, ("STRING",))
        self.assertEqual(PromptSwitcher.RETURN_NAMES, ("prompt",))

        library = default_library()
        component = library["schemes"]["Default"]["components"][0]
        component["texts"] = [{"id": "a", "label": "A", "text": "hello", "enabled": True, "weight": 1}]
        component["selected_text_id"] = "a"

        self.assertEqual(PromptSwitcher().compose(json.dumps(library), "Default"), ("hello",))

    def test_each_random_component_uses_its_own_text_pool(self):
        library = default_library()
        first = library["schemes"]["Default"]["components"][0]
        first["mode"] = "random"
        first["texts"] = [
            {"id": "a", "label": "A", "text": "alpha", "enabled": True, "weight": 1},
        ]
        second = {
            "id": "component-2",
            "name": "Second",
            "mode": "random",
            "selected_text_id": "b",
            "separator": "space",
            "custom_separator": "",
            "texts": [
                {"id": "b", "label": "B", "text": "beta", "enabled": True, "weight": 10},
            ],
        }
        library["schemes"]["Default"]["components"].append(second)

        output, info = compose_library(library, "Default")

        self.assertEqual(output, "alpha beta")
        self.assertEqual([row["mode"] for row in json.loads(info)["selections"]], ["random", "random"])


if __name__ == "__main__":
    unittest.main()
