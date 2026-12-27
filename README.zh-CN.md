# Paper Relay · 纸上接力

一张 A4 纸同时携带 Knolo 资料和查询回执。示例有 11 格数据码，条纹 R 格能补回任意一格缺失的数据。另一台电脑备好网页文件后，断网也能从照片恢复原件。

[在线体验](https://aetherial048.github.io/knolo-paper-relay/#zh) · [下载单文件离线版](https://github.com/aetherial048/knolo-paper-relay/releases/download/v1.0.0/paper-relay.html) · [中文打印页](https://github.com/aetherial048/knolo-paper-relay/releases/download/v1.0.0/sheet-zh.pdf) · [英文技术说明](README.md)

## 一分钟试读

1. 将 HTML 保存到电脑再用浏览器打开。点击右上角切换中文。示例缺少第 6 格，程序会识别其余码，用 R 格还原这一格。
2. 选“移除两格”，程序会停止核验。点击任意一格缺口补回。选“混入其他页”，可以观察同一份资料的两次不同查询为什么不能拼在一起。
3. 选“保存 PNG”，再到“读图”中打开刚保存的图片。也可以整页打印、拍照，缺格时靠近补拍。相同编号的照片只计算一次。
4. 打开“回执与文件”下载还原的两个文件和引用。可用 [Knolo CLI](README.md#check-the-example-independently) 在另一台电脑复核。

## 制作自己的传递页

准备一份可完整公开的小型 V5 资料，以及用 `knolo receipt export --redact` 导出的、获准读取的查询回执。打开“制作”，选择这两个文件。原始数据含头部最多 128 KiB，压缩后最多 4,400 字节。

**纸张不加密。** 整包内容、查询词、主体与规则都能读出。请勿放入客户资料、私人记录或聊天。核验仅说明这份资料可以重现所记录的查询和授权结果。核对版本时应向发布方另取完整资料指纹。核验不能保证内容真实、仍然有效或由某个人签发。

## 测试与署名

[原始示例](evidence/)由五篇自写的中英文说明构建。已测试全部 12 种单格缺失、66 种双格缺失、混页、重复码及独立指纹不一致的情况。测试覆盖电子 PDF 渲染，纸张材质、打印机和手机拍照表现需要现场确认。

这是 aetherial048 的 [Knolo 国际开源挑战第 3 赛道](https://github.com/HiveForensics-AI/knolo-core/issues/294)作品。参赛者授权 OpenAI Codex 编写和测试。原创内容按 [Apache-2.0](LICENSE) 公开，第三方组件见 [NOTICE](NOTICE)。
