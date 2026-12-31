# XSMT 贴片坐标工作台

参考同目录的 xterm 工程，用 Vite 和原生 JavaScript 构建。坐标在浏览器内处理。可直接打开构建后的 `dist/xsmt.html`，也可以部署整个 `dist/` 到静态网站根目录。

## 操作

1. 从导入窗口下载示例 CSV，或拖入带表头的 CSV、TSV、TXT、POS。每次成功导入会替换当前数据，刷新后恢复示例。支持 UTF-8 和 GB18030。
2. 位号、X、Y、角度必填。缺少板面列时在导入窗口指定。单位优先使用单元格、列名、文件前言中的标注，其次使用导入选择。统一转换为 mm。
3. 在坐标列表最左侧核对 NC。导入时根据 SMD、贴装标记、NC、DNP 等信息自动勾选。勾选的行变灰，保留在坐标列表和预览中，排除在物料统计和所有生产导出之外。取消勾选即可恢复。手动修改仅在当前会话生效。顶部顶层和底层数量包含 NC。
4. 点击表格行高亮预览中的器件，点击器件定位到表格。按料号、参数和封装组合统计物料。缺少料号和参数时按位号单列。
5. 表格下载按钮导出当前坐标或物料统计，仅包含符合筛选条件且未勾选 NC 的记录。分割导出始终输出坐标。可按板面、物料种数或点数分割，多份打包为 ZIP。若需按板面分别限制料站数量，先筛选顶层或底层，再按物料种数分割。每种物料按一个料站估算，不考虑飞达宽度。

## 坐标示例

```csv
Designator,Value,Footprint,Mid X(mm),Mid Y(mm),Rotation,Layer,NC
R1,10k,0603,12.5,6.35,90,Top,0
C1,100nF,0402,15,8,0,Bottom,1
```

通用坐标 CSV 仅保留上述列。BOM 使用英文表头 `Value,Footprint,Top,Bottom,Quantity,Designator`。若导出记录中有料号，BOM 会在末尾附加 `Part Number` 列。

搜索也会限制导出范围。预览根据封装估算器件外形。尺寸未知时显示长宽比为 2∶1 的点划线圆角框，中心点标示贴片坐标，框的大小仅供定位。绿色板框按全部器件的外接矩形向外留 3 mm，仅供定位参考。顶层用珊瑚红，底层用天蓝，NC 用灰色斜杠。点击空白处或按 Esc 取消选中。未做原点平移、底层镜像或机型角度修正。上机前请用已知坐标复核机型要求、方向、单位和贴装标记。

## 开发

使用 Node.js 22.12+ 和 npm。

```sh
make start
make check
make build
```

## 发布

[打开 XSMT](https://xsmt.xboot.org/)

推送到 `main` 后，GitHub Actions 自动执行检查、构建并将 `dist/` 发布至 GitHub Pages。也可以在登录 GitHub CLI 后运行 `make deploy` 手动触发。

## 嘉立创 CPL

自动识别包含 Designator、Device、Footprint、Mid X/Y、Ref X/Y、Pad X/Y、Pins、Layer、Rotation、SMD、Comment、Name 的 15 列文件。使用 Mid X/Y 作为贴片中心，T/B 对应顶层和底层。Device 用于区分物料，Comment 为空时使用 Name。

SMD 为 No 的器件默认勾选 NC。顶部数量统计覆盖完整文件，底部显示当前筛选结果。要保留原始 15 列，使用「分割导出」并选择「嘉立创 CPL」，只需一份时选「合并为单个文件」。取消 NC 后，该器件会被导出。原始格式保留 SMD 字段，重新导入时会根据原始标记重新初始化 NC。表格下载仍使用通用 CSV 或 BOM。
