# ComfyUI Prompt Builder

一个用于 ComfyUI 的提示词库与组合节点。

[English version](README.en.md)

![Prompt Builder 界面参考](docs/prompt-builder-preview.png)

## 功能特点

- 在多个方案（Scheme）中保存不同的提示词组合。
- 每个方案可以包含多个组件（Component），组件按从上到下的顺序组合输出。
- 每个组件可以保存多条文本，并通过展开菜单快速切换和编辑。
- 支持直接编辑文本标题、文本内容、启用状态和权重。
- 组件支持两种选择模式：
  - **Manual**：手动选择一条文本。
  - **Random**：按照启用状态和权重随机选择一条文本。
- 每个组件独立随机；一次执行时，各个随机组件分别从自己的文本池中抽取。
- 组件之间支持空格、换行、自定义分隔符或无分隔符。
- 支持新建方案、克隆方案和删除方案。
- 支持添加、删除、重命名和上下移动组件。
- 完整提示词库会保存在工作流中的节点数据里，切换工作流时无需额外导入配置。

## Preview 与实际执行

节点底部的 **Preview** 区域只用于查看当前配置生成的示例文本。

点击 **Refresh** 只会刷新预览，不会运行工作流。真正执行工作流时，Random 组件会重新随机选择，因此 Preview 不保证与最终实际输出完全相同。

节点只提供一个 `prompt` 字符串输出，可直接连接到文本提示词输入节点。

## 安装

将整个插件文件夹复制到实际运行工作流的 ComfyUI 环境的 `custom_nodes` 目录，然后重启 ComfyUI 并刷新浏览器。

节点分类为 `utils/prompt`，名称为 **Prompt Builder**。

本插件没有第三方 Python 依赖。

## 使用方法

1. 添加一个 **Prompt Builder** 节点。
2. 新建一个方案，或克隆已有方案。
3. 添加组件和文本条目。
4. 为每个组件选择 **Manual** 或 **Random** 模式。
5. 在 Random 模式下，勾选可参与随机的文本，并设置各条文本的权重。
6. 根据需要设置组件后的分隔符。
7. 将 `prompt` 输出连接到工作流中的文本提示词输入。

分隔符属于它前面的组件，并且只会应用于后面实际有内容的组件。空组件不会产生多余分隔符。

## 开发检查

```powershell
python -m py_compile prompt_switcher.py __init__.py tests\test_prompt_switcher.py
python -m unittest discover -s tests -v
```
