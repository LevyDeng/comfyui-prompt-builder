# Design QA

- Source visual truth: `C:\Users\ROG\AppData\Local\Temp\codex-clipboard-2f4e1b94-d996-42f7-acee-8f65fddda632.png`
- Implementation screenshot: `D:\interests\comfyui-prompt-builder\implementation-round3.png`
- Focused implementation crop: `D:\interests\comfyui-prompt-builder\implementation-round3-node.png`
- Combined comparison: `D:\interests\comfyui-prompt-builder\qa-comparison-round3.png`
- Viewport: 1280 x 720 CSS pixels at 80% ComfyUI canvas zoom
- Source pixels: 826 x 1297
- Implementation pixels: 1280 x 720; focused node crop 350 x 570
- State: selected Prompt Builder workflow, two text entries, expanded text menu, second text selected

## Full-view comparison evidence

The annotated source and the rendered implementation are shown together in the combined comparison. The implementation keeps the existing ComfyUI visual language while applying all three requested changes: titles are editable in the expanded menu, the output area is labelled `Preview` with a `Refresh` action only, and the node ends immediately after the preview area without the previous blank region.

## Focused region comparison evidence

The focused node crop makes the compact title inputs, enable controls, weights, preview heading, refresh button, and bottom node boundary readable. No additional focused crop is required because all changed controls appear in this single node region.

## Required fidelity surfaces

- Fonts and typography: the ComfyUI system font, hierarchy, weights, and compact control sizing are preserved.
- Spacing and layout rhythm: text-title editing moved into the menu rows; the lower duplicate title field is gone; the node height resets to the fitted default and no longer leaves a large empty tail.
- Colors and visual tokens: existing ComfyUI dark backgrounds, borders, selected-row accent, and disabled states are preserved.
- Image quality and assets: the node uses no image assets or custom icon approximations.
- Copy and content: `Refresh and run` is replaced by `Preview` and `Refresh`; a persistent note states that workflow execution resamples random components.

## Findings

- [Fixed P1] Refreshing a preview also queued the workflow.
  - Fix: removed the `app.queuePrompt` call. Refresh now only advances the preview seed and rerenders the preview.
- [Fixed P2] Text titles had to be edited in a duplicate field below the prompt body.
  - Fix: every expanded text row now contains its own editable title input; the lower duplicate field was removed.
- [Fixed P2] The node retained a large saved height after the earlier dynamic sizing experiment.
  - Fix: node creation and workflow configuration reset the node to a fitted 660-unit height while preserving the minimum width.
- [Fixed P2] The node exposed an unused `selection_info` output beside `prompt`.
  - Fix: the backend now declares and returns only the `prompt` string output.

## Interaction verification

- Opened the text menu and confirmed both text rows expose editable title inputs.
- Changed `Text 2` to `Action` and confirmed the collapsed menu label updated immediately.
- Clicked `Refresh`; the ComfyUI queue remained at zero active tasks before and after the click.
- Confirmed the preview-only explanatory note remains visible after refresh.
- Confirmed the rendered node boundary ends with the preview region and does not retain the reported blank area.
- Checked browser logs; no Prompt Builder warnings or errors were present.
- JavaScript syntax validation passed and all six backend unit tests passed.
- Backend regression suite now passes seven tests, including the single-output contract.

## Comparison history

- Earlier state: title editing was duplicated below the text body, preview refresh also ran the workflow, and the node had a large empty bottom region.
- Fix pass: moved title editing into text rows, removed workflow queuing, added a preview-only explanation, and reset the fitted node height.
- Post-fix evidence: the final browser capture shows all three annotated issues resolved with no remaining P0, P1, or P2 findings.

final result: passed
