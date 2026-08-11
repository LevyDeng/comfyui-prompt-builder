# ComfyUI Prompt Builder

A prompt library and composition node for ComfyUI.

## Features

- Save different prompt compositions in multiple schemes.
- Build each scheme from multiple components arranged from top to bottom.
- Store multiple text entries in every component and manage them from an expandable menu.
- Edit text titles, text content, enabled state, and weights directly in the component UI.
- Choose between two component selection modes:
  - **Manual**: select one text entry explicitly.
  - **Random**: select one enabled entry using weighted random selection.
- Random components are independent; each one draws from its own enabled, weighted text pool on every workflow run.
- Join components with a space, newline, custom separator, or no separator.
- Create, clone, and delete schemes.
- Add, remove, rename, and move components up or down.
- Store the complete prompt library in the workflow node data so configurations travel with the workflow.

## Preview and execution

The **Preview** area at the bottom of the node is only an example of the current configuration.

Clicking **Refresh** updates the preview without running the workflow. When the workflow actually runs, Random components make a fresh selection, so the Preview is not guaranteed to match the final output.

The node exposes one output named `prompt`, which can be connected directly to a text prompt input.

## Installation

Copy the entire plugin folder into the `custom_nodes` directory of the ComfyUI environment that runs your workflow. Then restart ComfyUI and refresh the browser.

The node is available under `utils/prompt` as **Prompt Builder**.

This plugin has no third-party Python dependencies.

## Usage

1. Add a **Prompt Builder** node.
2. Create a new scheme or clone an existing one.
3. Add components and text entries.
4. Set each component to **Manual** or **Random** mode.
5. In Random mode, enable the entries that may be selected and adjust their weights.
6. Configure the separator after each component as needed.
7. Connect the `prompt` output to a text prompt input in the workflow.

The separator belongs to the component before the next non-empty component. Empty components do not create stray separators.

## Development checks

```powershell
python -m py_compile prompt_switcher.py __init__.py tests\test_prompt_switcher.py
python -m unittest discover -s tests -v
```
