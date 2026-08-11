import { app } from "../../../scripts/app.js";

const NODE_NAME = "PromptSwitcher";
const MIN_NODE_WIDTH = 420;
const MIN_EDITOR_WIDTH = 360;
const DEFAULT_NODE_HEIGHT = 660;

function makeId(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function newText(index = 0) {
    return { id: makeId("text"), label: `Text ${index + 1}`, text: "", enabled: true, weight: 1 };
}

function newComponent(index = 0) {
    return {
        id: makeId("component"),
        name: `Component ${index + 1}`,
        mode: "manual",
        selected_text_id: "",
        separator: "space",
        custom_separator: "",
        texts: [],
    };
}

function newScheme() {
    return { components: [newComponent(0)] };
}

function defaultLibrary() {
    return { version: 1, active_scheme: "Default", schemes: { Default: newScheme() } };
}

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function getWidget(node, name) {
    return node.widgets?.find((widget) => widget.name === name);
}

function normalizeState(raw) {
    if (!raw || typeof raw !== "object" || !raw.schemes || typeof raw.schemes !== "object") {
        return defaultLibrary();
    }
    const state = clone(raw);
    const schemeNames = Object.keys(state.schemes);
    if (!schemeNames.length) return defaultLibrary();
    if (!state.active_scheme || !state.schemes[state.active_scheme]) state.active_scheme = schemeNames[0];

    for (const [schemeName, scheme] of Object.entries(state.schemes)) {
        if (!scheme || typeof scheme !== "object") {
            state.schemes[schemeName] = newScheme();
            continue;
        }
        if (!Array.isArray(scheme.components) || !scheme.components.length) {
            scheme.components = [newComponent(0)];
        }
        for (const [componentIndex, component] of scheme.components.entries()) {
            component.id ||= makeId("component");
            component.name ||= `Component ${componentIndex + 1}`;
            component.mode = component.mode === "random" ? "random" : "manual";
            component.separator = ["space", "newline", "custom", "none"].includes(component.separator)
                ? component.separator
                : "space";
            component.custom_separator ||= "";
            component.texts = Array.isArray(component.texts) ? component.texts : [];
            for (const [textIndex, text] of component.texts.entries()) {
                text.id ||= makeId("text");
                text.label ||= `Text ${textIndex + 1}`;
                text.text ||= "";
                text.enabled = text.enabled !== false;
                text.weight = Number.isFinite(Number(text.weight)) ? Math.max(0, Number(text.weight)) : 1;
            }
            if (!component.texts.some((text) => text.id === component.selected_text_id)) {
                component.selected_text_id = component.texts[0]?.id || "";
            }
        }
    }
    return state;
}

function uniqueName(schemes, requested) {
    const base = requested.trim() || "New scheme";
    if (!schemes[base]) return base;
    let index = 2;
    while (schemes[`${base} ${index}`]) index += 1;
    return `${base} ${index}`;
}

function cloneScheme(source) {
    const result = clone(source);
    result.components = result.components.map((component, index) => ({
        ...component,
        id: makeId("component"),
        name: component.name || `Component ${index + 1}`,
        texts: (component.texts || []).map((text) => ({ ...text, id: makeId("text") })),
    }));
    return result;
}

function separatorValue(component) {
    if (component.separator === "newline") return "\n";
    if (component.separator === "custom") return component.custom_separator || "";
    if (component.separator === "none") return "";
    return " ";
}

function seededRandom(seed) {
    let value = (Number(seed) >>> 0) || 1;
    return () => {
        value += 0x6D2B79F5;
        let result = value;
        result = Math.imul(result ^ (result >>> 15), result | 1);
        result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
        return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
    };
}

function previewText(state, seed) {
    const scheme = state.schemes[state.active_scheme];
    if (!scheme) return "";
    const random = Number(seed) < 0 ? Math.random : seededRandom(seed);
    const parts = [];
    let previousComponent = null;

    for (const component of scheme.components) {
        let selected = null;
        if (component.mode === "random") {
            const eligible = component.texts.filter((text) => text.enabled !== false && Number(text.weight) > 0);
            const total = eligible.reduce((sum, text) => sum + Number(text.weight), 0);
            if (total > 0) {
                let cursor = random() * total;
                selected = eligible.find((text) => {
                    cursor -= Number(text.weight);
                    return cursor <= 0;
                }) || eligible[eligible.length - 1];
            }
        } else {
            selected = component.texts.find((text) => text.id === component.selected_text_id) || component.texts[0];
        }
        const value = selected?.text || "";
        if (!value) continue;
        if (parts.length && previousComponent) parts.push(separatorValue(previousComponent));
        parts.push(value);
        previousComponent = component;
    }
    return parts.join("");
}

function addStyles() {
    if (document.getElementById("prompt-builder-styles-v2")) return;
    const style = document.createElement("style");
    style.id = "prompt-builder-styles-v2";
    style.textContent = `
        .prompt-builder-editor {
            box-sizing: border-box; width: 100%; min-width: ${MIN_EDITOR_WIDTH}px; padding: 4px 0;
            color: #e5e5e5; font: 12px Inter, ui-sans-serif, system-ui, sans-serif;
        }
        .prompt-builder-editor *, .prompt-builder-editor *::before, .prompt-builder-editor *::after { box-sizing: border-box; }
        .prompt-builder-editor button, .prompt-builder-editor select,
        .prompt-builder-editor input, .prompt-builder-editor textarea {
            min-width: 0; max-width: 100%; border: 1px solid #565656; border-radius: 3px;
            background: #272727; color: #ededed; font: inherit;
        }
        .prompt-builder-editor button { padding: 5px 8px; cursor: pointer; }
        .prompt-builder-editor button:hover { background: #373737; border-color: #777; }
        .prompt-builder-editor button:disabled { cursor: default; opacity: .35; }
        .prompt-builder-editor input, .prompt-builder-editor select, .prompt-builder-editor textarea { padding: 5px 6px; }
        .prompt-builder-frame {
            width: 100%; min-width: ${MIN_EDITOR_WIDTH}px; overflow: hidden; border: 2px solid #595959; background: #191919;
        }
        .prompt-builder-toolbar {
            display: grid; grid-template-columns: minmax(0, 1fr); gap: 7px; min-width: 0; padding: 9px;
            border-bottom: 1px solid #3d3d3d; background: #202020;
        }
        .prompt-builder-scheme { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 6px; width: 100%; }
        .prompt-builder-scheme span { color: #a9a9a9; }
        .prompt-builder-scheme select { flex: 1; width: 150px; }
        .prompt-builder-toolbar-actions { display: grid; grid-template-columns: repeat(4, minmax(0, auto)); gap: 5px; justify-content: start; }
        .prompt-builder-components-viewport {
            width: 100%; min-width: 0; max-width: 100%; height: 360px; overflow-x: hidden; overflow-y: auto;
            padding: 12px; scrollbar-gutter: stable;
        }
        .prompt-builder-components {
            display: flex; flex-direction: column; align-items: stretch; gap: 12px; width: 100%; min-width: 0;
        }
        .prompt-builder-component {
            width: 100%; min-width: 0; display: flex; flex-direction: column;
            gap: 8px; padding: 10px; border: 2px solid #555; background: #222;
        }
        .prompt-builder-component:focus-within { border-color: #c99c48; }
        .prompt-builder-component-header {
            display: grid; grid-template-columns: 24px minmax(0, 1fr) auto; gap: 5px; align-items: center;
        }
        .prompt-builder-component-index { color: #c9a65f; text-align: center; font-weight: 700; }
        .prompt-builder-component-name { width: 100%; font-weight: 650; }
        .prompt-builder-text-picker { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 5px; }
        .prompt-builder-text-menu-trigger {
            display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; text-align: left;
        }
        .prompt-builder-text-menu-trigger small { color: #8d8d8d; white-space: nowrap; }
        .prompt-builder-text-menu {
            grid-column: 1 / -1; display: flex; flex-direction: column; gap: 4px; max-height: 220px;
            overflow-y: auto; padding: 6px; border: 1px solid #565656; background: #171717;
        }
        .prompt-builder-text-menu-row {
            display: grid; grid-template-columns: 20px 20px minmax(80px, 1fr) auto; gap: 6px;
            align-items: center; padding: 5px; border: 1px solid transparent;
        }
        .prompt-builder-text-menu-row.is-selected { border-color: #9f7a39; background: #292317; }
        .prompt-builder-text-menu-row input[type=checkbox] { margin: 0; }
        .prompt-builder-text-title { width: 100%; }
        .prompt-builder-weight { display: flex; align-items: center; gap: 5px; color: #aaa; white-space: nowrap; }
        .prompt-builder-weight input { width: 62px; }
        .prompt-builder-mode-row {
            display: flex; align-items: center; justify-content: space-between; gap: 8px;
            min-height: 25px; color: #aaa;
        }
        .prompt-builder-mode-row label { display: flex; align-items: center; gap: 5px; }
        .prompt-builder-pool-count { color: #777; font-size: 10px; }
        .prompt-builder-textarea {
            display: block; width: 100%; min-height: 150px; resize: vertical;
            line-height: 1.45; background: #151515 !important;
        }
        .prompt-builder-text-meta {
            display: flex; justify-content: flex-end; align-items: center;
        }
        .prompt-builder-component-footer {
            display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 5px;
            align-items: center; margin-top: auto; padding-top: 8px; border-top: 1px solid #3b3b3b;
        }
        .prompt-builder-custom-separator { grid-column: 1 / -1; width: 100%; }
        .prompt-builder-output {
            display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px;
            min-width: 0; padding: 10px; border-top: 2px solid #595959; background: #0f0f0f;
        }
        .prompt-builder-output-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .prompt-builder-output-title { color: #d8d8d8; font-weight: 700; }
        .prompt-builder-output textarea {
            width: 100%; min-height: 72px; resize: vertical; background: #090909; line-height: 1.4;
        }
        .prompt-builder-status { color: #8f8f8f; font-size: 10px; line-height: 1.35; }
        .prompt-builder-empty {
            display: flex; align-items: center; justify-content: center; min-height: 150px;
            border: 1px dashed #444; color: #7f7f7f; text-align: center;
        }
    `;
    document.head.appendChild(style);
}

function setupNode(node) {
    if (node.__promptBuilderSetup) return;
    node.__promptBuilderSetup = true;
    addStyles();

    const stateWidget = getWidget(node, "library_json");
    const schemeWidget = getWidget(node, "scheme_name");
    if (!stateWidget || !schemeWidget) return;

    let previewSeed = Math.floor(Math.random() * 2_147_483_647);
    const openTextMenus = new Set();

    const hideWidget = (widget) => {
        widget.computeSize = () => [0, -4];
        widget.hidden = true;
    };
    for (const widget of [...(node.widgets || [])]) hideWidget(widget);

    const enforceNodeSize = (resetHeight = false) => {
        if (!node.setSize) return;
        const width = Math.max(Number(node.size?.[0]) || 0, MIN_NODE_WIDTH);
        const height = resetHeight ? DEFAULT_NODE_HEIGHT : Math.max(Number(node.size?.[1]) || 0, DEFAULT_NODE_HEIGHT);
        if (width !== node.size?.[0] || height !== node.size?.[1]) node.setSize([width, height]);
    };

    const editor = document.createElement("div");
    editor.className = "prompt-builder-editor";
    node.addDOMWidget("prompt_builder_editor", "CUSTOM", editor, {
        getMinHeight: () => 500,
        afterResize: () => enforceNodeSize(),
        selectOn: ["input", "textarea", "select", "button"],
    });

    enforceNodeSize(true);

    const readState = () => {
        try {
            return normalizeState(JSON.parse(stateWidget.value || "{}"));
        } catch {
            return defaultLibrary();
        }
    };
    const getActiveScheme = (state) => state.schemes[state.active_scheme];
    const updatePreview = () => {
        const preview = editor.querySelector('[data-role="preview"]');
        if (preview) preview.value = previewText(readState(), previewSeed);
    };
    const writeState = (state, rerender = true) => {
        const normalized = normalizeState(state);
        stateWidget.value = JSON.stringify(normalized);
        stateWidget.callback?.(stateWidget.value);
        schemeWidget.value = normalized.active_scheme;
        schemeWidget.callback?.(schemeWidget.value);
        node.graph?.setDirtyCanvas(true, true);
        if (rerender) render();
        else updatePreview();
    };

    const renderComponent = (component, componentIndex, componentCount) => {
        const selectedTextIndex = component.texts.findIndex((text) => text.id === component.selected_text_id);
        const selectedText = component.texts[selectedTextIndex] || null;
        const enabledCount = component.texts.filter((text) => text.enabled !== false && Number(text.weight) > 0).length;
        return `
            <article class="prompt-builder-component" data-ci="${componentIndex}">
                <div class="prompt-builder-component-header">
                    <span class="prompt-builder-component-index">${componentIndex + 1}</span>
                    <input class="prompt-builder-component-name" type="text" data-action="component-name" data-ci="${componentIndex}"
                        value="${escapeHtml(component.name)}" aria-label="Component name">
                    <button data-action="delete-component" data-ci="${componentIndex}" title="Remove component">Remove</button>
                </div>
                <div class="prompt-builder-text-picker">
                    <button class="prompt-builder-text-menu-trigger" data-action="toggle-text-menu" data-ci="${componentIndex}" ${component.texts.length ? "" : "disabled"}>
                        <span>${escapeHtml(selectedText?.label || "No saved texts")}</span>
                        <small>${component.texts.length} text${component.texts.length === 1 ? "" : "s"} &#9662;</small>
                    </button>
                    <button data-action="add-text" data-ci="${componentIndex}" title="Add text">+ Text</button>
                    ${openTextMenus.has(component.id) ? `<div class="prompt-builder-text-menu">
                        ${component.texts.map((entry, textIndex) => `
                            <div class="prompt-builder-text-menu-row ${entry.id === component.selected_text_id ? "is-selected" : ""}">
                                <input type="radio" name="prompt-builder-selected-${escapeHtml(component.id)}" data-action="text-select"
                                    data-ci="${componentIndex}" data-ti="${textIndex}" ${entry.id === component.selected_text_id ? "checked" : ""}
                                    aria-label="Select ${escapeHtml(entry.label)} for editing">
                                <input type="checkbox" data-action="text-enabled" data-ci="${componentIndex}" data-ti="${textIndex}"
                                    ${entry.enabled !== false ? "checked" : ""} aria-label="Enable ${escapeHtml(entry.label)} for random selection">
                                <input class="prompt-builder-text-title" type="text" data-action="text-label" data-ci="${componentIndex}"
                                    data-ti="${textIndex}" value="${escapeHtml(entry.label)}" aria-label="Text title ${textIndex + 1}">
                                <label class="prompt-builder-weight"><span>Weight</span><input type="number" min="0" step="0.1"
                                    data-action="text-weight" data-ci="${componentIndex}" data-ti="${textIndex}"
                                    value="${escapeHtml(entry.weight ?? 1)}" aria-label="Random weight for ${escapeHtml(entry.label)}"></label>
                            </div>
                        `).join("") || '<div class="prompt-builder-empty-select">No saved texts</div>'}
                    </div>` : ""}
                </div>
                <div class="prompt-builder-mode-row">
                    <label><input type="checkbox" data-action="random-toggle" data-ci="${componentIndex}"
                        ${component.mode === "random" ? "checked" : ""}> Random</label>
                    <span class="prompt-builder-pool-count">${enabledCount}/${component.texts.length} available</span>
                </div>
                ${selectedText ? `
                    <textarea class="prompt-builder-textarea" data-action="text-value" data-ci="${componentIndex}" data-ti="${selectedTextIndex}"
                        placeholder="Prompt text">${escapeHtml(selectedText.text)}</textarea>
                    <div class="prompt-builder-text-meta">
                        <button data-action="delete-text" data-ci="${componentIndex}" data-ti="${selectedTextIndex}">Delete text</button>
                    </div>
                ` : '<div class="prompt-builder-empty">Add a text entry to start this component.</div>'}
                <div class="prompt-builder-component-footer">
                    <select data-action="separator" data-ci="${componentIndex}" aria-label="Separator after component">
                        <option value="space" ${component.separator === "space" ? "selected" : ""}>Separator: Space</option>
                        <option value="newline" ${component.separator === "newline" ? "selected" : ""}>Separator: New line</option>
                        <option value="custom" ${component.separator === "custom" ? "selected" : ""}>Separator: Custom</option>
                        <option value="none" ${component.separator === "none" ? "selected" : ""}>Separator: None</option>
                    </select>
                    <button data-action="move-component-up" data-ci="${componentIndex}" ${componentIndex === 0 ? "disabled" : ""}>Up</button>
                    <button data-action="move-component-down" data-ci="${componentIndex}" ${componentIndex === componentCount - 1 ? "disabled" : ""}>Down</button>
                    ${component.separator === "custom" ? `<input class="prompt-builder-custom-separator" type="text"
                        data-action="custom-separator" data-ci="${componentIndex}" value="${escapeHtml(component.custom_separator)}"
                        placeholder="Custom separator">` : ""}
                </div>
            </article>
        `;
    };

    const render = () => {
        const state = readState();
        const scheme = getActiveScheme(state);
        const schemeOptions = Object.keys(state.schemes)
            .map((name) => `<option value="${escapeHtml(name)}" ${name === state.active_scheme ? "selected" : ""}>${escapeHtml(name)}</option>`)
            .join("");
        editor.innerHTML = `
            <section class="prompt-builder-frame">
                <div class="prompt-builder-toolbar">
                    <label class="prompt-builder-scheme"><span>Scheme</span><select data-action="scheme">${schemeOptions}</select></label>
                    <div class="prompt-builder-toolbar-actions">
                        <button data-action="new-scheme">New</button>
                        <button data-action="clone-scheme">Clone</button>
                        <button data-action="delete-scheme" ${Object.keys(state.schemes).length <= 1 ? "disabled" : ""}>Delete</button>
                        <button data-action="add-component">+ Component</button>
                    </div>
                </div>
                <div class="prompt-builder-components-viewport">
                    <div class="prompt-builder-components">
                        ${scheme.components.map((component, index) => renderComponent(component, index, scheme.components.length)).join("")}
                    </div>
                </div>
                <div class="prompt-builder-output">
                    <div class="prompt-builder-output-header">
                        <span class="prompt-builder-output-title">Preview</span>
                        <button data-action="refresh-preview">Refresh</button>
                    </div>
                    <textarea data-role="preview" readonly aria-label="Final prompt preview">${escapeHtml(previewText(state, previewSeed))}</textarea>
                    <span class="prompt-builder-status">Preview only. Workflow runs resample random components.</span>
                </div>
            </section>
        `;
    };

    const refreshPreview = () => {
        const state = readState();
        const scheme = getActiveScheme(state);
        const hasRandom = scheme.components.some((component) => component.mode === "random");
        if (hasRandom) previewSeed = Math.floor(Math.random() * 2_147_483_647);
        node.graph?.setDirtyCanvas(true, true);
        render();
    };

    const askForName = async (title, message, fallbackValue) => {
        if (typeof app.extensionManager?.dialog?.prompt === "function") {
            return await app.extensionManager.dialog.prompt({ title, message });
        }
        return window.prompt(message, fallbackValue);
    };

    const askForConfirmation = async (title, message) => {
        if (typeof app.extensionManager?.dialog?.confirm === "function") {
            return await app.extensionManager.dialog.confirm({ title, message });
        }
        return window.confirm(message);
    };

    const updateAt = async (event) => {
        event.stopPropagation();
        const target = event.target;
        const action = target.dataset.action;
        if (!action) return;

        const liveInputActions = new Set(["component-name", "custom-separator", "text-label", "text-value", "text-weight"]);
        if (event.type === "click" && target.tagName !== "BUTTON") return;
        if (event.type === "input" && !liveInputActions.has(action)) return;
        if (event.type === "change" && liveInputActions.has(action)) return;

        const state = readState();
        const scheme = getActiveScheme(state);
        const componentIndex = Number(target.dataset.ci);
        const component = Number.isInteger(componentIndex) ? scheme.components[componentIndex] : null;
        const textIndex = Number(target.dataset.ti);
        const text = component && Number.isInteger(textIndex) ? component.texts[textIndex] : null;

        if (action === "scheme") {
            state.active_scheme = target.value;
            writeState(state);
        } else if (action === "component-name" && component) {
            component.name = target.value;
            writeState(state, false);
        } else if (action === "random-toggle" && component) {
            component.mode = target.checked ? "random" : "manual";
            writeState(state);
        } else if (action === "separator" && component) {
            component.separator = target.value;
            writeState(state);
        } else if (action === "custom-separator" && component) {
            component.custom_separator = target.value;
            writeState(state, false);
        } else if (action === "toggle-text-menu" && component) {
            if (openTextMenus.has(component.id)) openTextMenus.delete(component.id);
            else openTextMenus.add(component.id);
            render();
        } else if (action === "text-select" && component && text) {
            component.selected_text_id = text.id;
            writeState(state);
        } else if (action === "text-label" && text) {
            text.label = target.value;
            writeState(state, false);
            if (text.id === component.selected_text_id) {
                const triggerLabel = target.closest(".prompt-builder-component")?.querySelector(".prompt-builder-text-menu-trigger span");
                if (triggerLabel) triggerLabel.textContent = target.value;
            }
        } else if (action === "text-value" && text) {
            text.text = target.value;
            writeState(state, false);
        } else if (action === "text-enabled" && text) {
            text.enabled = target.checked;
            writeState(state, false);
        } else if (action === "text-weight" && text) {
            text.weight = Math.max(0, Number(target.value) || 0);
            writeState(state, false);
        } else if (action === "new-scheme") {
            const requested = await askForName("New scheme", "Enter a name for the new scheme.", "New scheme");
            if (typeof requested !== "string") return;
            const name = uniqueName(state.schemes, requested);
            state.schemes[name] = newScheme();
            state.active_scheme = name;
            writeState(state);
        } else if (action === "clone-scheme") {
            const requested = await askForName("Clone scheme", "Enter a name for the cloned scheme.", `${state.active_scheme} copy`);
            if (typeof requested !== "string") return;
            const name = uniqueName(state.schemes, requested);
            state.schemes[name] = cloneScheme(scheme);
            state.active_scheme = name;
            writeState(state);
        } else if (action === "delete-scheme") {
            if (Object.keys(state.schemes).length <= 1) return;
            if (!await askForConfirmation("Delete scheme", `Delete scheme "${state.active_scheme}"?`)) return;
            delete state.schemes[state.active_scheme];
            state.active_scheme = Object.keys(state.schemes)[0];
            writeState(state);
        } else if (action === "add-component") {
            scheme.components.push(newComponent(scheme.components.length));
            writeState(state);
        } else if (action === "delete-component" && component) {
            if (scheme.components.length === 1) scheme.components[0] = newComponent(0);
            else scheme.components.splice(componentIndex, 1);
            writeState(state);
        } else if (action === "move-component-up" && componentIndex > 0) {
            [scheme.components[componentIndex - 1], scheme.components[componentIndex]] = [scheme.components[componentIndex], scheme.components[componentIndex - 1]];
            writeState(state);
        } else if (action === "move-component-down" && componentIndex < scheme.components.length - 1) {
            [scheme.components[componentIndex + 1], scheme.components[componentIndex]] = [scheme.components[componentIndex], scheme.components[componentIndex + 1]];
            writeState(state);
        } else if (action === "add-text" && component) {
            const added = newText(component.texts.length);
            component.texts.push(added);
            component.selected_text_id = added.id;
            openTextMenus.add(component.id);
            writeState(state);
        } else if (action === "delete-text" && component && text) {
            component.texts.splice(textIndex, 1);
            if (component.selected_text_id === text.id) {
                component.selected_text_id = component.texts[Math.min(textIndex, component.texts.length - 1)]?.id || "";
            }
            writeState(state);
        } else if (action === "refresh-preview") {
            refreshPreview();
        }
    };

    for (const eventName of ["pointerdown", "mousedown", "mouseup", "touchstart", "touchmove", "contextmenu"]) {
        editor.addEventListener(eventName, (event) => event.stopPropagation());
    }
    editor.addEventListener("click", updateAt);
    editor.addEventListener("change", updateAt);
    editor.addEventListener("input", updateAt);
    render();

    const originalConfigure = node.onConfigure;
    node.onConfigure = function () {
        const result = originalConfigure?.apply(this, arguments);
        setTimeout(() => {
            enforceNodeSize(true);
            render();
        }, 0);
        return result;
    };

    const originalResize = node.onResize;
    node.onResize = function (size) {
        if (Array.isArray(size) && size[0] < MIN_NODE_WIDTH) size[0] = MIN_NODE_WIDTH;
        const result = originalResize?.apply(this, arguments);
        enforceNodeSize();
        return result;
    };
}

app.registerExtension({
    name: "comfyui.prompt-builder",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== NODE_NAME) return;
        const originalCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const result = originalCreated?.apply(this, arguments);
            setupNode(this);
            return result;
        };
    },
});
