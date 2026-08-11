from .prompt_switcher import PromptSwitcher

WEB_DIRECTORY = "./web"

NODE_CLASS_MAPPINGS = {
    "PromptSwitcher": PromptSwitcher,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "PromptSwitcher": "Prompt Builder",
}

__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "WEB_DIRECTORY"]
