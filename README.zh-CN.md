# ChatSnap 对话快照

[English](./README.md)

**ChatSnap** 是 DeepSeek Harness（DSH）的对话分享插件。任意选择需要分享的消息，一键生成精美长图，直接粘贴到微信、QQ、飞书等支持图片的应用中。

版本 **0.1.1** · DSH **`^0.3.0-rc.1`** · MIT 许可证

## 安装

### 推荐：通过包名安装

在 DSH 中打开 **插件 → 添加插件**，填写以下 npm 包名。选择官方 npm 源或中国大陆镜像，安装完成后启用 ChatSnap。

```text
dsh-chatsnap
```

需要固定版本时，可填写 `dsh-chatsnap@0.1.1`。新版本同步到镜像可能需要一些时间，如果镜像暂未同步，可以先选择官方 npm 源。

### GitHub 与离线安装

GitHub 网络正常时，也可以在同一安装界面填写 Git 地址。

```text
git+https://github.com/WilisonKing/ChatSnap.git#v0.1.1
```

如果希望安装固定的发布提交，将 `COMMIT` 替换为完整的 40 位 Git 提交 SHA。

```text
git+https://github.com/WilisonKing/ChatSnap.git#COMMIT
```

完整提交地址还符合 DSH 的 Git 更新机制要求。使用分支或标签安装时需要手动更新。DSH 也支持普通 GitHub HTTPS 地址和 `github:WilisonKing/ChatSnap` 简写。

GitHub 连接检查超时时，从 [GitHub Releases](https://github.com/WilisonKing/ChatSnap/releases) 下载 `dsh-chatsnap-0.1.1.tgz` 安装包，将文件的绝对路径填写到 **添加插件** 中即可。安装包已附带编译好的客户端，无运行时 npm 依赖。

如果已安装最初仅通过 Git 发布的 `@chatsnap/dsh-chatsnap@0.1.0`，请先卸载旧包，再安装 `dsh-chatsnap`，以免重复加载同一对话扩展。

本地开发时，也可在 **添加插件** 界面填写包含构建产物的项目绝对目录。本插件的 DSH 兼容范围由 `engines.dsh` 声明。

## 使用方法

1. 打开对话，将鼠标移到用户消息或已完成的 AI 回复上，点击操作栏中的分享图标，也可以使用会话顶部的分享图标。
2. 进入多选模式后自由勾选。按住 Shift 点击可以连续选择，也可使用 **全选已加载** 或 **选中本轮**。
3. 在输入框上方工具栏点击 **复制图片**，到支持图片粘贴的软件中按 Ctrl+V（macOS 为 ⌘V）。
4. 点击主按钮右侧箭头选择其他分享格式。主按钮默认保持复制图片，在预览中打开 **记住上次复制格式** 后，可以将最近一次成功使用的格式作为快捷操作。

通过 **消息列表** 还可以选择 DSH 中没有独立操作栏的中间回复。选区支持不连续消息，按照对话原顺序导出。请通过 DSH 加载更早的历史后继续勾选。不同会话的选区相互独立，滚动和切换会话时保留。

| 操作 | 支持格式 |
| --- | --- |
| 复制到剪贴板 | PNG 长图、纯文本、Markdown、带纯文本备用表示的富文本 HTML |
| 导出和下载 | PNG、TXT、Markdown、PDF、Word（DOCX）、HTML、JSON |

打开 **预览** 可以切换极简白底、深色模式和聊天气泡模板，设置图像宽度，编辑分享标题，并控制时间、图片嵌入和 ChatSnap 水印。超长选区的预览最多显示前 60 条，实际导出包含完整选区。

## 隐私与使用限制

- 渲染与文件生成在当前浏览器本地完成，不调用 AI 模型，也不会将导出内容上传至第三方服务。
- 分享范围为已持久化的用户消息和已完成的 AI 回复，排除思考过程、系统消息、工具调用及结果、未提交内容和中断回复。
- 消息原生图片通过 DSH 授权的会话附件接口读取。外部图片与本地路径 Markdown 图片保留描述，普通文件附件显示文件名。超出图片尺寸、字节数限制时显示相应标记及提示。
- 单张长图受画布尺寸及像素预算限制，对更长的对话可使用分页 PDF。PDF 使用图像保留排版，Word 提供可编辑文字和表格，数学公式保留源码。
- 剪贴板能力取决于浏览器、操作系统和粘贴目标。生成成功而剪贴板写入失败时，可以重新复制或下载对应文件。PDF 等文档格式以文件方式下载。
- 本地浏览器存储分享偏好，选区与编辑后的分享标题保存在内存。分享前请根据需要检查正文中的敏感信息。

## 开发

开发环境需要 Node.js 22 或更高版本及 npm。

```sh
npm ci
npm run build
npm test
npm run check
npm pack --dry-run
```

`src/` 保存可读的源代码。`client.js` 是构建生成的 DSH 客户端文件，复用 DSH 提供的 React，并将导出依赖打包在本地。`index.js`、`cordis.patch.yml`、`locale/` 和 `icon.svg` 组成 DSH Bundle 入口和展示资源。

### 发布新版本

1. 创建一个 Git 仓库，项目目录作为仓库和插件包根目录。
2. 执行构建及检查，将源码、`package-lock.json`、生成的 `client.js` 和 `THIRD_PARTY_NOTICES.txt` 一起提交。
3. 创建与包版本一致的 Git 标签，例如 `v0.1.1`，并将提交及标签推送到你的仓库。
4. 执行 `npm pack`，使用已授权的维护者账号将安装包发布到 npm，同时将同一安装包添加到对应的 GitHub Release。

清单已经声明 DSH Bundle 和客户端入口，仓库内附带构建产物。项目不需要在安装时构建，也没有 `prepare` 生命周期脚本。每次发布新版本时同步更新版本号、构建产物和变更记录。Git 安装无需发布 npm 包。

## 许可证

[MIT](./LICENSE)。打包的第三方依赖许可证见 [THIRD_PARTY_NOTICES.txt](./THIRD_PARTY_NOTICES.txt)。
