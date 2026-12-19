# T · 储罐的现有能力与缺口

[实施提案](README.md) · [CAM-ARCH](../../architecture/adr-component-authoring-model.md) · [验收矩阵](../../acceptance/cam-2d.md)

**历史基线。** #240 合并后复核的生产差距和后续实现见[实施记录](../../progress/cam-t-preparation.md)。以下行号对应原修订。

核对基线为 [`origin/main@1cdf0a1`](https://github.com/yushun1990/dsj/commit/1cdf0a1713d460b8afc6f59289ac11396a27a6bf)（#239）。#240 初稿 [`05cba3bd`](https://github.com/yushun1990/dsj/commit/05cba3bd0bb9888e494e5f90fcd61ebd582a8801) 和本轮复核的 [`9aca293`](https://github.com/yushun1990/dsj/commit/9aca2930400da313be5003cbd4497bbed5a0b2d5) 均只改文档。`git rev-parse 52e8e79:src 1cdf0a1:src 05cba3bd:src 9aca293:src` 四行均为 `e7a9969ea0247dbd70842ceb2657cc91b9dc1012`。沿用 [D 在两个浏览器的原有核对](../../acceptance/cam-2d.md#d-现有能力核对)，包括绘制、两次放置、撤销、重开、导出与空库运行。D 没有动态读数。

**最短路径。** 图形、编辑事务和作品交付入口可以沿用。手工构造的结构化表达式已能同时读取两个设备。缺口在作者如何声明和接线、实测失效如何传到画面、公式如何改变几何与文字，以及三个执行入口如何得到相同结果。另有一个与求值无关的缺口。库中仅改标签，也能让同一已存场景的下一次导出带出不同图形。下表中间列为现状，右列及移除范围均为建议。

## 实际路径

| 作者走到哪一步 | 基线中的生产入口与事实 | T 要改变什么 |
| --- | --- | --- |
| 从空白画图 | [createComponentDraft](../../../src/persistence/component-library-storage.ts#L209) 建空画布。[素材板](../../../src/features/component-library/layers/ComponentAuthoringPalette.tsx)可画矩形和文字。[组件](../../../src/editor/use-document-history.ts)和[场景](../../../src/scene/use-scene-history.ts)各有编辑事务 | 保留绘图、图层标识和一次提交一次撤销。素材板的 `placeComponentVisualCopy` 复制图层，不能用它证明实例化 |
| 约定输入与试值 | [definition.ts](../../../src/component-system/definition.ts) 的 Property 要求默认值，可选 `bindable`，没有量、单位、实测要求。[预览归一化](../../../src/features/component-library/contract/component-authoring-lifecycle.ts)可退回默认值，[数字控件](../../../src/features/component-library/contract/ComponentPreviewValues.tsx)对非数字显示 0 | 用一份有约束的输入声明替换双字段与回退。模拟必须能明确选择未知，且与实测接线分离 |
| 让液位改变画面 | [示例](../../../src/persistence/sample-tank.ts)写死 `scaleY: 0.65`、`65.0 %`。灯原本可见，唯一规则将其置真，比较值是 85，未读取 `alarmThreshold`。[VisualRule](../../../src/component-system/visualRules.ts)可比较 Property 与字面量，可从字段取目标值，按顺序应用，无文字内容目标 | 以单写者公式表达连续高度、原值格式化及跨输入比较。从空白创作，无需示例或 Tank 专用渲染器 |
| 从同一份图形预览 | [组件画布](../../../src/features/component-library/canvas/ComponentVisualCanvas.tsx#L201)与[注册组件](../../../src/component-system/composite-registration.tsx)分别执行规则及动画。[图形校验](../../../src/component-system/visual.ts#L448)要求正尺寸、非零缩放。[绘制器](../../../src/component-system/CompositeComponentVisualRenderer.tsx#L904)已有原点、缩放和文字能力 | 复用[底部原点](../../../src/component-system/visual-primitives.ts)和绘制。先求当前显示结果。有效零的填充面积为零，无需把无效尺寸写回图层 |
| 调整样式 | [renderScalarInput](../../../src/features/scada-editor/ComponentPropertiesInspector.tsx#L44) 已按类型画出布尔、数字和颜色控件。[写入方](../../../src/features/scada-editor/ScadaEditorPage.tsx#L472)分开改 `attributes` 和 `propertyFallbacks`。[加载时](../../../src/scene/validation-core.ts#L97)也会填默认，省略和等值覆盖无法区分 | 复用交互，改同一段赋值原文。[配色器](../../../src/editor/ColorPickerInput.tsx#L48)可选透明色且连续触发更新，T 需限制为合法颜色、合并一次提交，不能用控件显示的替代色修正文档 |
| 选两台设备 | [场景检查器](../../../src/features/scada-editor/ScadaInspectorPanel.tsx#L299)传入[唯一的模拟状态序列](../../../src/runtime/mock-data-source.ts)，[绑定选项](../../../src/features/scada-editor/ComponentPropertiesInspector.tsx#L145)按样本值过滤。[updatePrimaryComponentBinding](../../../src/features/scada-editor/ScadaEditorPage.tsx#L534)为选中节点写 `bindings[].source.key` | 用逐输入表达式和带身份、含义、单位的成员补全替换键选择。不能从样本类型推断实测资格 |
| 核实读源 | [宿主读源](../../../src/features/runtime/standalone-work-runtime-core.ts#L33)中的 [RuntimeDataSource](../../../src/runtime/data-source.ts#L5)只有标识和启动、停止观察的接口。[外部引用](../../../src/scene/scada-semantics-persistence.ts#L324)保存来源和成员。[快照比较](../../../src/runtime/preview-scada-semantics.ts#L105)能发现键消失，但不能保证何时失效 | [T 读契约](README.md#外部成员至少要提供什么)还要按稳定身份核对类型、单位、权限、当前有效性和已声明的成员含义。作者核实实际用途。不能凭键名或一个数值断言来源 |
| 解析与求值 | [文本根](../../../src/scene/scada-dsl.ts#L14)只有 `$self`、`$device`。[结构化读引用](../../../src/scene/scada-semantics-persistence.ts#L315)却已有 `external`，可按来源与成员逐项求值。[纯求值](../../../src/scene/scada-dsl-semantics.ts#L557)处理有限运算、条件未知和选中分支。[编译检查](../../../src/scene/scada-dsl-runtime.ts#L56)能拒绝同一 Property 的多个写入者 | 可提取上述纯逻辑、源码区间与诊断。移除主设备语义和旧持久化计划入口。检查范围需覆盖实测依据、单位和图层输出 |
| 读数撤销或恢复 | [标量仓库](../../../src/runtime/runtime-value-store.ts)合并相同数值，删除再写可发布。[语义接线](../../../src/runtime/preview-scada-semantics.ts#L92)能检测键的出现和消失。[派生值撤销](../../../src/runtime/component-property-store.ts)会暴露[底层默认和回退值](../../../src/runtime/effective-component-props.ts) | 同值丢失的关键在最终快照。保留只读快照和注销能力，将可用性变化传到最终订阅者，移除数值覆盖栈 |
| 场景预览与独立运行 | [编辑器绘制](../../../src/renderer/SceneNodeRenderer.tsx#L81)取得[带模拟源的运行时](../../../src/runtime/default-preview-runtime.ts)，未挂接 `scadaSemantics`。[独立宿主](../../../src/features/runtime/standalone-work-runtime-core.ts#L103)挂接该计划并为包建独立注册表，对需要主设备却无解析器的作品整体抛错。[文件入口](../../../src/features/runtime/StandaloneRuntimePage.tsx#L26)调用[加载函数](../../../src/features/runtime/standalone-work-runtime.ts)时未传外部能力 | 两者共用只读求值与释放路径。让正式宿主显式提供读能力。有效引用在当前环境不可用时按 O1 处理，移除运行时尚未启动时[直接取回退值](../../../src/features/runtime/StandaloneSceneRuntime.tsx#L134)的显示分支 |
| 保存、重开和打包 | [组件文档](../../../src/packages/component-document.ts)与[分发包](../../../src/packages/distributable-component-package.ts)校验图形及规则，还含旧件迁移和 `implementationDraft`。[场景](../../../src/scene/schema.ts#L62)并列保存回退、旧绑定、行为和结构化语义。[作品存储](../../../src/persistence/scada-works-storage.ts#L231)按已保存场景从[当时的库存](../../../src/packages/scada-work-transfer.ts#L67)按类型取依赖 | 保留提交后更新缓存、原子写入要求和直接依赖检查。保存作者原文、选定定义和必要资源，避免同类型库更新改变重开与导出结果。解析失败不得用[默认场景](../../../src/persistence/scada-works-storage.ts#L135)掩盖 |
| 准入与隔离 | [作品包](../../../src/packages/scada-work-package.ts#L30)检查缺项、多余项和冲突，但[查询接口](../../../src/component-system/registry-view.ts)要求完整注册，因而用 `validationOnlyRenderer` 强制转换。[场景解析](../../../src/scene/validation-core.ts#L144)还调用历史迁移钩子。[激活](../../../src/packages/runtime-activation-core.ts)还检查类型冲突和便携能力 | 让场景校验只依赖定义查询，在当前准入路径移除旧迁移分支和假渲染器。保留隔离与资源检查。校验通过后才创建展示注册 |

[图层方法试运行](../../../src/features/component-library/methods/ComponentLayerMethodInspector.tsx#L231)可将结果写回设计稿。[组件注册](../../../src/packages/runtime-activation.ts)只取定义和图形，便携组件仍有[操作与事件准入检查](../../../src/packages/portable-user-component-capability.ts)。T 只读当前输入，不能依赖修改图层或执行草稿。

## 从放置到独立激活

**类型能找出当前登记项，不能找回作者当时选的图。** 下表沿用同一例子。A 是首次放置时的内容。B 只改库内同一记录的一行标签文字。第二次打开时，A 的类型、记录 ID 和两个实例 ID 均没有改变。

| 路径 | `05cba3bd` 的实际消费者 | 后果及 T 的最小切入点 |
| --- | --- | --- |
| 登记与替换 | [注册表](../../../src/component-system/registry.ts#L34)拒绝同表重复类型。[两个全局名称](../../../src/component-system/builtins/index.ts#L16)指向同一对象。[组件库](../../../src/persistence/component-library-storage.ts#L86)刷新本地及已安装条目，[replace](../../../src/packages/runtime-activation-core.ts#L122)先撤旧注册再登记新内容 | 同时只能登记一个 Tank 不妨碍先后出现 A 和 B。保留库作候选目录，已放置节点在本作品内容里查找 |
| 首放、再放、复制 | [面板](../../../src/features/scada-editor/ScenePalette.tsx#L8)列当前库。[添加](../../../src/features/scada-editor/ScadaEditorPage.tsx#L296)和 [createComponentNode](../../../src/scene/model.ts#L19)按类型取注册，分配新节点 ID 并复制默认字段。[历史](../../../src/scene/use-scene-history.ts#L4)含场景和选择，未持有定义。[复制](../../../src/scene/hierarchy.ts#L272)换节点 ID | 两次添加之间可以换库。实例 ID 只区分两次使用。首次将 A 和节点一起提交，在已有 A 时明确提供作品内 A，拒绝同型不同内容 B。复制和删除也须维护同一历史快照中的依赖 |
| 编辑和预览 | [检查器](../../../src/features/scada-editor/ScadaEditorPage.tsx#L219)、[锚点](../../../src/scene/anchors.ts#L29)、[变换限制](../../../src/renderer/SceneRenderer.tsx#L1096)、[节点绘制](../../../src/renderer/SceneNodeRenderer.tsx#L313)及[预览](../../../src/runtime/default-preview-runtime.ts)读全局注册 | 下一次取值可能读到 B 的契约或图形。只改导出器来不及。所有这些消费者都应按作品读 A |
| 保存、重开、复制作品 | [保存](../../../src/persistence/scada-works-storage.ts#L167)只存序列化场景。[解析](../../../src/scene/validation.ts#L14)依赖当前注册。列表、[准备和缓存读取](../../../src/persistence/scada-works-storage.ts#L95)、[复制](../../../src/persistence/scada-works-storage.ts#L193)均无 A | 相容改图可静默通过。删除或不相容编辑可能导致校验失败、记录被列表过滤或打开默认场景。作品记录、缓存和复制须带 A，失败保留原件并报错 |
| 两种文件入口 | [高级场景导入导出](../../../src/features/scada-editor/ScadaEditorPage.tsx#L774)只读写裸场景。[作品导出](../../../src/persistence/scada-works-storage.ts#L231)重读已存场景，由 [resolveScadaWorkDependencies](../../../src/packages/scada-work-transfer.ts#L67)收集类型并在当时库存中取唯一的本地或已安装包 | 前者无 A，后者可能打包 B。T 去掉可绕过闭包的裸场景入口。保留类型去重和直接引用集检查，把库存换成作品选择 |
| 作品导入 | [planScadaWorkPackageImport](../../../src/packages/scada-work-transfer.ts#L117)比较规范化序列化结果，同内容复用，缺少则安装，同型不同内容拒绝。[提交](../../../src/persistence/scada-works-storage.ts#L277)将缺失组件和场景原子写入，但作品行只存 `workPackage.scene` | 冲突能挡住一次导入，挡不住导入后的库修改。建议只写一条含 A 的新作品记录，即使本机已有 B 也不动库。省去库存协调，代价是导入作品不再顺带获得可编辑的库组件。[确认信息](../../../src/features/workspace/WorkspacePage.tsx#L181)要去掉新增和复用库项数量，说明只保存作品 |
| 组件包导入与独立运行 | [单独组件入库](../../../src/packages/component-package-transfer.ts#L41)拒绝同类型碰撞。[作品包校验](../../../src/packages/scada-work-package.ts#L73)拒绝重复、宿主冲突、缺失与多余项。[宿主](../../../src/features/runtime/standalone-work-runtime-core.ts#L209)按包建隔离注册 | 保留两者各自的边界。早先已导出的 A 包仍可独立运行。宿主无须知道本地库 B。T 两次放置只需一个定义，不需要多版本查找 |

## 移除的边界

[架构取舍](../../architecture/adr-component-authoring-model.md#保留替换和移除清单)描述目标。这里按执行 T 时必须切断的依赖划分。以生产入口可达性为准，不能依据文件名整批删除。以下没有产品代码变更。

### 为正确性必须切换的路径

仅让当前表达进入创作、校验、预览和独立运行。旧字段和混合内容在边界拒绝。不得自动迁移、丢弃未知行为后装作成功、回退到旧运行时或用适配器生成旧接线。

| 当前机制及直接消费者 | T 必须替换或移除的部分 | 若只删不接替 |
| --- | --- | --- |
| [契约编辑](../../../src/features/component-library/contract/ComponentContractEditor.tsx#L327)、模型建点、检查器和场景解析器填充双集合与必填默认 | 将用于便携创作的 Attribute / Property、`bindable`、`propertyFallbacks` 及按样本类型选键换成一次声明、可省略的普通赋值与实测检查。保留标量控件 | 颜色、布尔配置和来源不再可编。把默认值复制到实例还会丢失省略信息 |
| [场景节点](../../../src/scene/schema.ts#L62)、[场景交互编辑](../../../src/features/scada-editor/ScadaEditorPage.tsx#L593)和[独立准备](../../../src/features/runtime/standalone-work-runtime-core.ts#L103)各用旧语义 | 当前作品不再生成、接收或派发 `bindings` / `behaviors`、`scadaSemantics` 的 Value / Behavior / Interaction 计划、主设备、`$device`、隐式事件路由和操作。以明确成员及有限换算取代读绑定 | 仅删文本根仍有结构化入口。只删计划则独立宿主连明确的第二台设备也读不到 |
| [PreviewRuntime](../../../src/runtime/preview-runtime.ts#L37)创建 [Attribute](../../../src/runtime/component-attribute-store.ts#L67) 和 Property 两个仓库。[旧计算](../../../src/runtime/effective-component-props.ts#L15)叠加默认、回退、绑定、派生值。节点与独立绘制在启动前另读回退 | 组件预览、场景预览和独立运行共用输入与展示契约。去掉覆盖栈、启动回退和默认模拟注入。替换[拼接键](../../../src/runtime/preview-scada-semantics.ts#L46)的身份假设，保留观察、注销与提交后通知 | 只有源值，没有实例结果，或首帧出现假液位。失效和同值恢复可被相等比较吞掉 |
| [组件画布](../../../src/features/component-library/canvas/ComponentVisualCanvas.tsx#L201)和[组合图形注册](../../../src/component-system/composite-registration.tsx#L62)分别应用规则与动画。[图层面板](../../../src/features/component-library/inspector/ComponentLayerInspectorPanel.tsx#L220)暴露规则、轨道、方法试跑 | 公式是当前绘制目标的唯一动态写入者。替换顺序规则入口，去掉本路径动画覆盖、方法写回、脚本及动态规则复制。保留静态图形和安全绘制 | 旧规则可覆盖公式。硬删所有图层工具又会破坏从空白作图 |
| 上表的库查找、裸场景、库存打包和[作品导入安装](../../../src/persistence/scada-works-storage.ts#L296) | 用单份选定内容贯穿编辑、历史、存储和交付。停止写入库。新建作品不从[排序首项](../../../src/scene/model.ts#L50)隐式放置一个未选择的组件。取消坏记录的假成功 | 仍可在保存前或重开后换成 B。仅去掉安装而仍单存场景会使空库重开失败 |
| [组件文档](../../../src/packages/component-document.ts#L334)、[分发包](../../../src/packages/distributable-component-package.ts#L193)、[场景解析](../../../src/scene/validation-core.ts#L144)和[包内校验](../../../src/packages/scada-work-package.ts#L30) | 当前格式停用 `implementationDraft`、旧字段修补、自动转换与 `validationOnlyRenderer` 强转。只传契约查询，继续校验图形、脚本禁入、宿主冲突及精确资源 | 直接删除校验会放过缺少定义、错误接线或非法依赖。不能为通过准入伪造渲染器 |

### 替换后失去调用方的代码

这些代码只随对应的替换删除。先查生产调用、模块导出和测试。仍有独立用途的共用函数只切断上表中的调用。

| 可删除的范围 | 最后一个用途和联动后果 |
| --- | --- |
| `getCompatibleRuntimeSources` 和 `updatePrimaryComponentAttribute`、`updatePrimaryComponentProperty`、`updatePrimaryComponentBinding` 旧回调及传参 | [属性面板](../../../src/features/scada-editor/ComponentPropertiesInspector.tsx#L143)通过 [ScadaInspectorPanel](../../../src/features/scada-editor/ScadaInspectorPanel.tsx#L299)接编辑页。改写原文后不再筛样本或分三路写节点，保留数字、布尔和颜色输入 |
| `planUsesPrimaryDevice`、旧 `prepareSemanticPrograms` 分支与 `claimCompiledSemantics` 的互斥逻辑 | [独立装载](../../../src/features/runtime/standalone-work-runtime-core.ts#L79)和 [attachPreviewScadaSemantics](../../../src/runtime/preview-scada-semantics.ts#L135)用于编译旧计划并抑制另一条事件派发。当前计划和旧路由都退出后无需争用标记，保留会话释放 |
| `resolveScadaWorkDependencies` 的库存匹配、`planScadaWorkPackageImport` 的安装清单及其库存读取 | [作品存储](../../../src/persistence/scada-works-storage.ts#L231)与导入确认改用作品内容后，清理相关类型和仅用于此处的[多表写入](../../../src/storage/indexeddb-repositories.ts#L302)调用。[传输测试](../../../scripts/check-scada-work-transfer.ts#L160)改验独立保存、同型冲突和回滚，仍测闭包 |
| 固定样例的自动加入与专用隐藏记录 | [准备库](../../../src/persistence/component-library-storage.ts#L153)会加入旧格式 `sampleStorageTankEntry`，[删除时](../../../src/persistence/component-library-storage.ts#L362)专门记录。停止注入不兼容示例后配套逻辑失去用途。下方复验使用基线样本，无需把它改造成产品 Tank |

### 无需在 T 中删除的共享代码

| 仍有的消费者与风险 | 边界 |
| --- | --- |
| [内置泵](../../../src/component-system/builtins/pump-contract.ts#L87)和[状态灯](../../../src/component-system/builtins/status-indicator.ts#L11)依赖原生注册与旧字段。[模拟序列](../../../src/runtime/mock-data-source.ts)和事件操作也有独立测试 | 不重做这些产品。保留必要的宿主类型保留名和独立工具。不能满足当前契约的内容不进入新作品或可放置列表，不以原生组件恢复旧行为 |
| [多图生成](../../../src/features/component-library/canvas/component-multi-image-create.ts#L141)写 Property 与规则，[图层复制](../../../src/features/component-library/layers/ComponentAuthoringPalette.tsx#L358)也复制规则。[SVG 编辑](../../../src/features/component-library/svg-editor/ComponentSvgSourceEditor.tsx)复用主题色工具。[方法检查器](../../../src/features/component-library/methods/ComponentLayerMethodInspector.tsx)引用 QuickJS 引擎 | 当前作者入口不能生成不支持的动态内容，相关动作停用或拒绝并说明原因。无须改造多图、SVG 内部目标、轨道、图层语言或清理所有引擎依赖。静态画布、颜色工具和资源检查保留 |
| [发布契约](../../../src/packages/publication-contract.ts)、[远程安装](../../../src/packages/remote-component-installation.ts)及[浏览器调试恢复](../../../src/persistence/browser-persistence.ts#L149)共享序列化边界。旧存储初始化还调用历史规范化 | 只处理当前共享类型与准入影响。不能把调试恢复或历史导入当作绕过作品校验的通道。不扩展发布服务、转换已有数据或维护旧包运行 |
| [暂停的投影草稿](../../../src/scene3d-draft/runtime-scene-projection.ts#L29)直接读取 2D 旧字段。[模型检查](../../../scripts/run-model-checks.mjs)覆盖旧场景、规则、预览及分发 | 删除共用类型会牵动编译和检查。实施前逐项确认引用。历史实验可用隔离样本保留，不能要求产品继续读旧字段。更新被替换的行为断言，保留独立检查。无 3D 设计或实现任务 |

## 四项评审意见的复现

[独立评审](https://github.com/yushun1990/dsj/pull/240#pullrequestreview-6347775806)以 [`e20940b`](https://github.com/yushun1990/dsj/commit/e20940b9f1e34cbe762dcbea9f24060099a9fdfa) 为准，`src` 与上面的基线相同。下文用 Node 22.23.2 和现有生产导出复核。输入为手工构造的作品和受控读源。[候选构建的验收](../../acceptance/cam-2d.md#t-补充验收)仍需真实编辑器的产物。

### R1 和 R2 读源启动

[独立入口](../../../src/features/runtime/standalone-work-runtime-core.ts#L242-L250)把所有宿主源交给运行时。[取得会话](../../../src/features/runtime/standalone-work-runtime-core.ts#L148-L152)会先启动这些源，再挂接求值。[启动循环](../../../src/runtime/preview-runtime.ts#L298-L314)中一个源抛错就停止此前全部源并清空快照。文件页[先切换作品](../../../src/features/runtime/StandaloneRuntimePage.tsx#L25-L32)，视图[随后取得会话](../../../src/features/runtime/StandaloneSceneRuntime.tsx#L226)。单查解析成功无法证明启动成功或原会话保留。

| [R1](https://github.com/yushun1990/dsj/pull/240#discussion_r4926856881) / [R2](https://github.com/yushun1990/dsj/pull/240#discussion_r4926856903) 输入 | 现有入口的结果 | T 要改变什么 |
| --- | --- | --- |
| 液位先报 0.50，高限启动抛出 `limit read unavailable` | `level start → high start → level stop`。取得会话抛错，运行停止，快照为空 | [R1](README.md#r1-初次观察失败) 由宿主在成员边界报告失败，运行时保留液位。只有内部初始化失败才撤销整个候选会话 |
| 双箭头，无外部引用，提供两个读源 | 编译的语义程序数为 0，两个源仍启动。第二个源抛错时同样停止 | [R2](README.md#r2-按需读取) 由准备结果决定访问范围。空依赖跳过整个读入口 |

[旧接口](../../../src/runtime/data-source.ts#L5-L8)仅在 `start` 成功返回时交付停止函数。抛错前已分配但未交付的资源只有提供方能清理。它也没有独立的成员解析和读取计数。T5/T7 须在新接入边界查清理归属，D 须查三个计数，不能只看最终画面。

<details>
<summary>复现启动和回滚，沿用下方基线实验的场景</summary>

```sh
{
  awk '/^```js$/{p=1;next} /^const open = /{exit} p' docs/reviews/cam-t/source-audit.md
  cat <<'JS'
const host = new ComponentRegistry([])
const arrow = structuredClone(tank)
arrow.definition.type = 'portable.flow-arrow'
arrow.definition.title = 'FlowArrow'
arrow.definition.properties = {}
arrow.definition.anchors = []
arrow.visual.rules = []
arrow.visual.animations = []
arrow.visual.layers = [{
  id:'line', name:'FlowArrow', kind:'vector', primitive:'line', parentId:null,
  visible:true, opacity:1, style:{fill:'',stroke:'#0066ff',strokeWidth:8,endMarker:'arrow'},
  transform:{x:50,y:100,width:100,height:10,scaleX:1,scaleY:1,rotation:0}
}]
const nodes = [0,90].map((rotation,i) => ({
  ...scene.nodes[0], type:arrow.definition.type, id:'arrow'+i, scadaSemantics:null, propertyFallbacks:{},
  transform:{x:i?780:200,y:300,width:320,height:240,rotation}
}))
const D = createScadaWorkPackage({...scene,width:1280,height:720,nodes},
  [createDistributableComponentPackage(arrow)],host)
const T = createScadaWorkPackage(scene,[dep],host)
for (const [work,fail] of [[T,true],[D,false],[D,true]]) {
  const calls = []
  const run = createStandaloneWorkRuntimeWithHost(work,[],{dataSources:[
    {id:'B/LT2',start(v){calls.push('level start'); v.set('B/LT2:levelFraction',0.5)
      return () => calls.push('level stop')}},
    {id:'B/LIMIT9',start(){calls.push('high start')
      if(fail) throw Error('limit read unavailable')
      return () => calls.push('high stop')}}
  ]})
  let release
  try { release = run.acquire() } catch(e) { console.log(e.message) }
  console.log(run.semanticProgramCount,run.runtime.isRunning,calls.join(' → '),run.runtime.values.getSnapshot())
  release?.()
}
JS
} | node --import tsx --input-type=module
```

</details>

### R3 换算与分段

[R3](https://github.com/yushun1990/dsj/pull/240#discussion_r4926856915) 的两个节点共用 29% 高限。[现有乘法和比较](../../../src/scene/scada-dsl-semantics.ts#L614-L633)使直接读数得到 `29 >= 29`，比例读数得到 `28.999999999999996 >= 29`。后者判正常。57% 和 58% 也能复现。

在高限合法区间取 15.01% 至 100.00%，每隔 0.01 个百分点生成一对等值输入。百分数和比例分别从同一整数按十进制指数 −2 和 −4 构造。下表统计 8,500 对中本应相等却出现的差异。“低于”会令本应判高的一对读数分段不同。

| 比较方法 | 数值不等 | 误判低于 |
| --- | ---: | ---: |
| 现有二进制乘法将比例乘 100 | 2,101 | 1,053 |
| 反过来将百分数高限除以 100 | 2,376 | 1,189 |
| 提议仅将比例的十进制指数加 2，再转回有限数 | 0 | 0 |

选[第三种语义](../../architecture/scada-dsl-v1.md#t-percentage-comparisons)。保留现有单一数值和比较运算，只在已识别的比例换算处处理一次。十进制位数来自输入能往返的表示，0.01 只是采样间隔。固定小数位会丢失更细的差别，全局容差也可能把略低于高限的值判高。无需引入通用十进制运算或单位系统。提供方已截断的精度无法恢复，极近的值仍可能落到同一浮点数，溢出须诊断为不可用。这个有限样本仅用于选择方案，不能证明任意输入或产品实现已经通过。

<details>
<summary>复核三种方法。乘、除和比较调用生产求值器，指数移位只用于纸面方案的数值实验</summary>

```sh
node --import tsx --input-type=module <<'JS'
import { evaluateScadaDslSemanticExpression as ev } from './src/scene/scada-dsl-semantics.ts'
const lit = value => ({kind:'literal',value})
const op = (operator,a,b) => ev({kind:'binary',operator,left:lit(a),right:lit(b)}, {})
const unequal = [0,0,0], below = [0,0,0]
for(let i=1501; i<=10000; i++){
  const p = Number(i+'e-2'), f = Number(i+'e-4')
  const [d,e=0] = String(f).split('e')
  const shifted = Number(d+'e'+(Number(e)+2))
  const pairs = [[op('*',f,100),p], [f,op('/',p,100)], [shifted,p]]
  pairs.forEach(([a,b],k) => {
    if (a !== b) unequal[k]++
    if (!op('>=',a,b)) below[k]++
  })
}
console.log(unequal, below)
JS
```

</details>

### R4 渐变遮蔽填充

[R4](https://github.com/yushun1990/dsj/pull/240#discussion_r4926856931) 沿[矩形绘制](../../../src/component-system/CompositeComponentVisualRenderer.tsx#L481-L504)进入[填充选择](../../../src/component-system/CompositeComponentVisualRenderer.tsx#L39-L80)。有渐变时，函数直接返回渐变绘制参数。只替换纯色字段或写空串都无法停止它。

`npm run build` 后在本地 Vite preview 的 `#/runtime` 复测。取[样例液柱](../../../src/persistence/sample-tank.ts#L152-L184)单独居中放在 320 × 280 白底上，缩放和不透明度设为 1，去掉阴影、描边、规则和动画。分别保留及移除渐变，逐次用 `createScadaWorkPackage`、`serializeScadaWorkPackage` 生成文件。Playwright 以 1200 × 840、像素比 1 打开，读取画布中心及上下各 14 像素处。Chromium 153.0.8010.12 和 Firefox 155.0 结果一致。

| 液柱静态 `fill` 依次写入 | 黄 `#FFFF00` | 灰 `#808080` | 灰 `#707070` | 空串 |
| --- | --- | --- | --- | --- |
| 保留渐变，中心像素 | `#0281C3` | `#0281C3` | `#0281C3` | `#0281C3` |
| 移除渐变，中心像素 | `#FFFF00` | `#808080` | `#707070` | `#FFFFFF` |

保留渐变时四次上下采样也各自相同。这个实验只证明当前绘制入口的冲突。T 需要由[同一个填充规则](README.md#r4-谁决定实际填充)交付完整结果，再以带描边和圆角的真实作品验证动态切换、无填充、恢复和邻层保持。

## 未知条件的复现

在 `9aca293` 手工构造条件，调用[生产求值器](../../../src/scene/scada-dsl-semantics.ts#L585)。高限缺失时只读 `level,high`，没有读取颜色分支，结果为 `undefined`。[静态样式](../../../src/component-system/visual.ts#L704)本身有默认填色 `#cbd5e1`，[矩形绘制](../../../src/component-system/CompositeComponentVisualRenderer.tsx#L482)按图层样式绘制。二者都不能表达作者指定的未知颜色。T 需在[目标呈现](README.md#未知结果怎样显示)中明确给出占位或停止该项绘制。此实验只验证现有表达式求值。

<details>
<summary>复核高限、读取顺序和结果（Node 22.23.2）</summary>

```sh
awk '/^```javascript$/{p=1;next} /^```$/{p=0} p' docs/reviews/cam-t/source-audit.md | node --import tsx --input-type=module
```

```javascript
import { evaluateScadaDslSemanticExpression as evaluate } from './src/scene/scada-dsl-semantics.ts'

const ref = property => ({ kind: 'reference', reference: { kind: 'component-property', property } })
const fill = {
  kind: 'conditional',
  condition: { kind: 'binary', operator: '>=', left: ref('level'), right: ref('high') },
  consequent: ref('warningColor'), alternate: ref('normalColor')
}
for (const high of [85, 40, undefined, 40]) {
  const inputs = { level: 50, high, normalColor: '#3498DB', warningColor: '#FFFF00' }
  const reads = []
  const value = evaluate(fill, {
    primaryDevice: null, readSourceValue: () => undefined,
    readComponentProperty(key) { reads.push(key); return inputs[key] }
  })
  console.log(high, reads.join(','), value)
}
```

```log
85 level,high,normalColor #3498DB
40 level,high,warningColor #FFFF00
undefined level,high undefined
40 level,high,warningColor #FFFF00
```

</details>

## 同一场景两次打包

用生产导出模拟库替换。两节点共用 A，t1 省略旧回退字段中的值，t2 显式填写 65 和 85。按 A 序列化，第一行表明两份 `propertyFallbacks` 已变得完全相同。若沿用这一步，重开时无法区分省略和显式等值。

再用同一场景原文在库替换前后分别打包。替换后给两个包创建独立会话，宿主注册为空。读取会话的包内标签，原包仍是 `65.0 %`，再次打包得到 `B`。这说明变化发生在导出选择依赖时。随后三行依次为原包导入空库、已有 A、已有 B 的预检，数字为拟安装及复用的数量。最后一行验证包内重复类型遭拒。没有写 IndexedDB 或测浏览器像素。

<details>
<summary>定义变化的复核命令与输出（Node 22.23.2）</summary>

```sh
awk '/^```mjs$/{p=1;next} /^```$/{p=0} p' docs/reviews/cam-t/source-audit.md | node --import tsx --input-type=module
```

```mjs
import { sampleStorageTankEntry as a } from './src/persistence/sample-tank.ts'
import { ComponentRegistry } from './src/component-system/registry.ts'
import { createCompositeComponentRegistration } from './src/component-system/composite-registration.tsx'
import { createUserComponentActivationController } from './src/packages/runtime-activation-core.ts'
import { serializeSceneDocumentWithRegistry, parseSceneDocumentWithRegistry } from './src/scene/validation-core.ts'
import { resolveScadaWorkDependencies, planScadaWorkPackageImport } from './src/packages/scada-work-transfer.ts'
import { createScadaWorkPackage, parseScadaWorkPackage } from './src/packages/scada-work-package.ts'
import { createStandaloneWorkRuntimeWithHost } from './src/features/runtime/standalone-work-runtime-core.ts'

const studio = new ComponentRegistry([]), host = new ComponentRegistry([])
const catalog = createUserComponentActivationController({
  registry: studio, builtInRegistrations: [],
  createRegistration: e => createCompositeComponentRegistration(e.definition, e.visual)
})
const label = e => e.visual.layers.find(l => l.id === 'layer-level-label')
const b = structuredClone(a)
label(b).text = 'B'
const inventory = (...components) => ({ components, installedRemoteComponents: [] })
catalog.replace([a])
const raw = serializeSceneDocumentWithRegistry({
  version: 8, id: 's', name: 'S', width: 640, height: 360, background: '#ffffff', connections: [],
  nodes: ['t1','t2'].map((id, i) => ({
    id, type: a.definition.type, name: id, parentId: null, visible: true, locked: false,
    transform: { x: 320*i, y: 0, width: 320, height: 280, rotation: 0 },
    attributes: {}, propertyFallbacks: i === 0 ? {} : { level: 65, alarmThreshold: 85 },
    bindings: [], behaviors: [], scadaSemantics: null
  }))
}, studio)
function reopenAndPack(entry) {
  const scene = parseSceneDocumentWithRegistry(raw, studio)
  return createScadaWorkPackage(scene, resolveScadaWorkDependencies(scene, inventory(entry)), host)
}
console.log('omitted/explicit', ...JSON.parse(raw).nodes.map(n => JSON.stringify(n.propertyFallbacks)))
const first = reopenAndPack(a)
catalog.replace([b])
const second = reopenAndPack(b)
console.log('same id/type/scene', a.id === b.id, a.definition.type === b.definition.type,
  JSON.stringify(first.scene) === JSON.stringify(second.scene))
for (const work of [first, second]) {
  const session = createStandaloneWorkRuntimeWithHost(work, [])
  const stop = session.acquire()
  console.log('nodes/definitions/label', work.scene.nodes.length, session.registry.list().length,
    label(session.workPackage.dependencies[0]).text)
  stop()
}
for (const inv of [inventory(), inventory(a), inventory(b)]) {
  const p = planScadaWorkPackageImport(first, inv)
  console.log(p.kind, ...(p.kind === 'ready' ? [p.dependenciesToImport.length, p.reusedDependencies.length] : []))
}
console.log('duplicate rejected', parseScadaWorkPackage({ ...first,
  dependencies: [...first.dependencies, ...second.dependencies] }, host) === null)
```

```console
omitted/explicit {"level":65,"alarmThreshold":85} {"level":65,"alarmThreshold":85}
same id/type/scene true true true
nodes/definitions/label 2 1 65.0 %
nodes/definitions/label 2 1 B
ready 1 0
ready 0 1
collision
duplicate rejected true
```

</details>

## 基线复现

下列实验延续 [#237 的 E2、E4](https://github.com/yushun1990/dsj/blob/36643c49e1c8b7a2098afa0fe350fc72f57b728e/docs/reviews/cam-233/evidence.md)，直接调用 #239 基线的包、独立运行、规则与解析器导出。手工输入一份 Scene v8 和两个 `external` 引用，只观察模型结果。没有用编辑器生成文件、绘制像素或接入实际设备。

- 空源时得到 65、85。输入 0.65、删除、再输入 0.65，来源三次均发布，Property 通知累计仍为 **0**。来源重复发布相同有效值可合并，失效和恢复不能合并。
- 写入 0 和 40 得 0、40。比例改为 0.50 得 50、40。删除高限退回 85，删除液位退回 65。所有步骤液柱缩放均为 0.65，读数均为 `65.0 %`，灯始终可见。
- 两种零几何规则目标均被拒绝。旧文本解析器可读主设备表达式，不能读示例中的直接引用。仅将液位改为主设备引用、不提供主设备解析能力，原本能打开的包即无法创建会话。

<details>
<summary>复核命令、完整输入与实测输出（Node 22.23.2）</summary>

在上述基线的仓库根目录安装锁定依赖后，以本提案中的代码块为输入。此次实际执行使用 `node --import tsx --input-type=module`。

```sh
awk '/^```js$/{p=1;next} /^```$/{p=0} p' docs/reviews/cam-t/source-audit.md | node --import tsx --input-type=module
```

```js
import { sampleStorageTankEntry as tank } from './src/persistence/sample-tank.ts'
import { resolveComponentVisualRules, visualRuleTargetAcceptsValue } from './src/component-system/visualRules.ts'
import { createDistributableComponentPackage } from './src/packages/distributable-component-package.ts'
import { createScadaWorkPackage } from './src/packages/scada-work-package.ts'
import { ComponentRegistry } from './src/component-system/registry.ts'
import { createStandaloneWorkRuntimeWithHost } from './src/features/runtime/standalone-work-runtime-core.ts'
import { parseScadaDsl } from './src/scene/scada-dsl.ts'

const dep = createDistributableComponentPackage(tank)
const read = (sourceId, property) => ({
  kind: 'reference', reference: { kind: 'source-property',
    reference: { scope: 'external', sourceId, property } }
})
const level = { kind: 'binary', operator: '*', left: read('B/LT2', 'levelFraction'),
  right: { kind: 'literal', value: 100 } }
const scene = { version: 8, id: 's', name: 'S', width: 640, height: 360,
  background: '#ffffff', connections: [], nodes: [{
    id: 't', type: dep.definition.type, name: 'T', parentId: null, visible: true, locked: false,
    transform: { x: 0, y: 0, width: 320, height: 280, rotation: 0 },
    attributes: {}, propertyFallbacks: { level: 65, alarmThreshold: 85 }, bindings: [], behaviors: [],
    scadaSemantics: { version: 1, behaviors: [], interactions: [], valueBindings: [
      { id: 'a', targetProperty: 'level', expression: level },
      { id: 'b', targetProperty: 'alarmThreshold', expression: read('B/LIMIT9', 'highPct') }
    ] }
  }] }
const open = () => createStandaloneWorkRuntimeWithHost(
  createScadaWorkPackage(scene, [dep], new ComponentRegistry([])), [])
const session = open()
const stop = session.acquire()
const { values, componentProps } = session.runtime
const key = 'B/LT2:levelFraction', high = 'B/LIMIT9:highPct'
let notifications = 0
const off = componentProps.subscribe(() => notifications++)
function show(change) {
  const properties = componentProps.getNodeSnapshot('t')
  const { layers } = resolveComponentVisualRules(dep.visual, { attributes: {}, properties })
  const layer = id => layers.find(l => l.id === 'layer-' + id)
  console.log(change, notifications, properties.level, properties.alarmThreshold, layer('liquid-fill').transform.scaleY,
    layer('level-label').text, layer('alarm-lamp').visible)
}
show('initial')
show(values.set(key, 0.65))
show(values.delete(key))
show(values.set(key, 0.65))
show(values.setMany({ [key]: 0, [high]: 40 }))
show(values.set(key, 0.5))
show(values.set(key, 0.5))
show(values.delete(high))
show(values.set(high, 40))
show(values.delete(key))
show(values.set(key, 0.5))
show(values.set(key, 1.1))
off()
stop()
const column = dep.visual.layers.find(l => l.id === 'layer-liquid-fill')
console.log('zero', ...['transform.height', 'transform.scaleY'].map(
  field => visualRuleTargetAcceptsValue(column, field, 0)))
for (const text of ['$self.level = $device.level', '$self.level = @["B/LT2"].levelFraction * 100%'])
  console.log('parse', Boolean(parseScadaDsl(text).program))
level.left.reference.reference = { scope: 'primary-device', property: 'levelFraction' }
try { open() } catch (e) { console.log(e.message) }
```

前十二行依次记录源是否发布、Property 通知累计数、液位、高限、液柱缩放、标签和灯可见性。后四行记录高度与缩放能否取零、两个文本解析结果和缺少主设备能力的错误。

```text
initial 0 65 85 0.65 65.0 % true
true 0 65 85 0.65 65.0 % true
true 0 65 85 0.65 65.0 % true
true 0 65 85 0.65 65.0 % true
true 1 0 40 0.65 65.0 % true
true 2 50 40 0.65 65.0 % true
false 2 50 40 0.65 65.0 % true
true 3 50 85 0.65 65.0 % true
true 4 50 40 0.65 65.0 % true
true 5 65 40 0.65 65.0 % true
true 6 50 40 0.65 65.0 % true
true 7 110.00000000000001 40 0.65 65.0 % true
zero false false
parse true
parse false
Standalone SCADA semantics for node t requires a primary-device host capability
```

</details>
