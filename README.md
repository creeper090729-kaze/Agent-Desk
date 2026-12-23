# Agent Desk

在 Windows 上用浏览器管理 Codex、Grok Build 和 Claude Code 的本地交互终端。

## 启动

1. 使用 Windows 10 1809 或更新版本、Python 3.10 或更新版本。安装和登录你要用的 CLI。应用运行时只依赖 Python 标准库。
2. 双击 `start.cmd`。也可以在本目录执行 `python server.py --open`。默认地址为 [http://127.0.0.1:5178](http://127.0.0.1:5178)。可通过环境变量 `DESK_PORT` 更换端口。
3. 点击顶部文件夹，选择可信任的项目目录。选择工具和模型，输入任务后按 Enter。也可以点「打开终端」先完成登录或项目授权。

保持启动窗口运行。关闭浏览器后任务继续运行，重新打开页面可从侧栏接回。退出服务会中断其管理的终端。重复启动遇到端口占用时，请返回已打开的实例或更改端口。

## 界面语言

打开左下角「设置」中的「语言」，可选简体中文（默认）、繁體中文、English、Français 或日本語。切换立即生效，当前浏览器会记住选择。界面、快捷键说明和新插入的提示模板会随语言切换。草稿、历史对话、CLI 原生菜单与终端输出保留原文。

## 推理强度

在输入框下方拖动「推理强度」滑块，也可以按 `Alt + E` 后用方向键调整。拖动时预览档位，松开时提交一次。

- **新任务**按工具和模型分别记住选择。「默认」表示启动时沿用 CLI 设置。恢复历史对话时可单独选择，不会覆盖新任务的偏好。
- **运行中的终端**会收到一条指令。请在 CLI 等待普通对话输入时调整。当前标签显示上次请求的档位，是否生效请查看终端。手动在 CLI 里更换模型或调整强度后，滑块不会自动读取新设置。
- 优先采用本机模型缓存列出的可识别档位。缓存缺失时提供常用档位，部分模型或旧版 CLI 可能拒绝某些档位。Claude Code 的会话内命令可能改变 CLI 自身的偏好。

| 工具 | 启动或恢复时选择高强度 | 运行时选择高强度 |
| --- | --- | --- |
| [Codex](https://github.com/openai/codex/blob/rust-v0.179.0/codex-rs/tui/src/chatwidget/model_command.rs) | `-c model_reasoning_effort="high"` | `/model --reasoning=high` |
| [Grok Build](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/src/slash/commands/effort.rs) | `--reasoning-effort high` | `/effort high` |
| [Claude Code](https://code.claude.com/docs/en/cli-reference) | `--effort high` | `/effort high` |

## 历史对话

侧栏的「最近」按最后更新时间倒序排列。「文件路径」按会话启动时的工作目录分组，点击目录可以展开或折叠，悬停可查看完整路径。目录按组内最近活动排序。两种视图均支持工具筛选，浏览器会记住视图选择。切换视图不会移动或改写历史文件。

## 使用

- 侧栏可切换运行中的任务、按工具筛选历史。搜索支持标题、工具名和目录。打开历史后可以阅读、复制回复，点击「恢复终端」或输入消息继续。原目录移动后可先更改工作目录。成功恢复取决于 CLI 是否仍支持该记录与项目路径。
- 新任务的模型菜单读取 Codex 和 Grok 本地缓存，Claude Code 提供常用别名，也可以输入模型 ID。默认模型跟随 CLI 配置。正在运行时，点「切换模型」将发送 `/model`，通过终端方向键和确认按钮完成选择。
- 等待终端进入普通对话输入状态后使用「压缩」或快捷指令。压缩会发送 `/compact`，可能产生模型调用。若 CLI 正在登录、要求授权或弹出菜单，请先处理当前提示。快捷指令不会自动批准请求。
- 点击终端可直接键入控制键。中文和多行消息请使用下方输入框。粘贴内容会先放入输入框，可检查后发送。多行发送需要 CLI 开启括号粘贴模式。部分高级终端特性、鼠标协议及特殊字符的显示可能与系统终端不同。
- 「中断」发送 Ctrl+C，由 CLI 决定如何响应。「结束」关闭整个终端。「关闭」只移除已结束的终端视图。

| 操作 | 快捷键 |
| --- | --- |
| 新建任务 | Alt + N |
| 切换工具 | Alt + 1 / 2 / 3 |
| 搜索对话 | Ctrl + K |
| 工作目录 | Alt + O |
| 打开、恢复或聚焦终端 | Alt + T |
| 选择模型 | Alt + M |
| 聚焦推理强度滑块 | Alt + E |
| 压缩上下文 | Alt + C |
| 快捷指令 | Alt + / |
| 聚焦输入框 | Alt + I |
| 发送、换行 | Enter、Shift + Enter |
| 切换侧栏 | Alt + B |
| 查看快捷键 | Alt + K |

## 数据和权限

服务只监听本机回环地址。请勿把端口映射到公网。网页能访问本地历史、选择目录和操控本服务启动的终端，请仅在受信任的个人电脑上运行。首次任务文本通过 CLI 启动参数传递，可能出现在本机进程信息中，请勿填写密钥。登录、模型请求和工具执行均由各 CLI 按本机配置处理。

默认读取 `~/.codex/sessions`、`~/.grok/sessions`、`~/.claude/projects` 和对应索引。支持 `CODEX_HOME`、`GROK_HOME` 和 `CLAUDE_CONFIG_DIR`。展示可识别的用户与助手消息，工具日志、部分内部消息和无内容的会话会被过滤。会话格式随 CLI 版本变化，历史以各 CLI 原始记录为准。应用不会接管其他窗口独立运行的进程。浏览器本地保存主题、工作目录、工具和模型偏好。

## 测试

- `python -m unittest discover -s tests` 检查参数、历史解析、终端转义序列和本机请求校验。
- `python tests/cli.py` 用临时配置启动已安装的 CLI，不提交模型请求。
- 可选的浏览器测试 `node tests/check.cjs` 需要本机 Edge 和 playwright-core。测试使用内存 HTTP 请求、模拟历史和回显进程。

图标来自 Lucide，许可证见 [LUCIDE-LICENSE.txt](web/LUCIDE-LICENSE.txt)。命令参考见 [Codex CLI](https://developers.openai.com/codex/cli/slash-commands/)、[Claude Code 命令](https://code.claude.com/docs/en/commands) 和 [Claude Code CLI](https://code.claude.com/docs/en/cli-reference)。Grok Build 以本机 `grok --help` 和随附文档为准。

