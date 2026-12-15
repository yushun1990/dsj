# T · 储罐的现有能力与缺口

[实施提案](README.md) · [CAM-ARCH](../../architecture/adr-component-authoring-model.md) · [验收矩阵](../../acceptance/cam-2d.md)

核对基线为 [`origin/main@1cdf0a1`](https://github.com/yushun1990/dsj/commit/1cdf0a1713d460b8afc6f59289ac11396a27a6bf)（#239）。`git rev-parse 52e8e79:src 1cdf0a1:src` 两行均为 `e7a9969ea0247dbd70842ceb2657cc91b9dc1012`。沿用 [D 在两个浏览器的原有核对](../../acceptance/cam-2d.md#d-现有能力核对)，包括绘制、两次放置、撤销、重开、导出与空库运行。D 没有动态读数。

**最短路径。** 图形、编辑事务和作品交付入口可以沿用。手工构造的结构化表达式已能同时读取两个设备。缺口在作者如何声明和接线、实测失效如何传到画面、公式如何改变几何与文字，以及三个执行入口如何得到相同结果。只改示例储罐或只接通 DSL v1 都无法完成这个流程。

## 实际路径

| 作者走到哪一步 | 基线中的生产入口与事实 | T 要改变什么 |
| --- | --- | --- |
| 从空白画图 | [createComponentDraft](../../../src/persistence/component-library-storage.ts#L209) 建空画布。[素材板](../../../src/features/component-library/layers/ComponentAuthoringPalette.tsx)可画矩形和文字。[组件](../../../src/editor/use-document-history.ts)和[场景](../../../src/scene/use-scene-history.ts)各有编辑事务 | 保留绘图、图层标识和一次提交一次撤销。素材板的 `placeComponentVisualCopy` 复制图层，不能用它证明实例化 |
| 约定输入与试值 | [definition.ts](../../../src/component-system/definition.ts) 的 Property 要求默认值，可选 `bindable`，没有量、单位、实测要求。[预览归一化](../../../src/features/component-library/contract/component-authoring-lifecycle.ts)可退回默认值，[数字控件](../../../src/features/component-library/contract/ComponentPreviewValues.tsx)对非数字显示 0 | 用一份有约束的输入声明替换双字段与回退。模拟必须能明确选择未知，且与实测接线分离 |
| 让液位改变画面 | [示例](../../../src/persistence/sample-tank.ts)写死 `scaleY: 0.65`、`65.0 %`。灯原本可见，唯一规则将其置真，比较值是 85，未读取 `alarmThreshold`。[VisualRule](../../../src/component-system/visualRules.ts)可比较 Property 与字面量，可从字段取目标值，按顺序应用，无文字内容目标 | 以单写者公式表达连续高度、原值格式化及跨输入比较。移除[自动加入组件库的示例](../../../src/persistence/component-library-storage.ts#L153)，不引入 Tank 专用渲染器 |
| 从同一份图形预览 | [组件画布](../../../src/features/component-library/canvas/ComponentVisualCanvas.tsx#L201)与[注册组件](../../../src/component-system/composite-registration.tsx)分别执行规则及动画。[图形校验](../../../src/component-system/visual.ts#L448)要求正尺寸、非零缩放。[绘制器](../../../src/component-system/CompositeComponentVisualRenderer.tsx#L904)已有原点、缩放和文字能力 | 复用[底部原点](../../../src/component-system/visual-primitives.ts)和绘制。先求当前显示结果。有效零的填充面积为零，无需把无效尺寸写回图层 |
| 选两台设备 | [场景检查器](../../../src/features/scada-editor/ScadaInspectorPanel.tsx#L299)传入[唯一的模拟状态序列](../../../src/runtime/mock-data-source.ts)，[绑定选项](../../../src/features/scada-editor/ComponentPropertiesInspector.tsx#L145)按样本值过滤。[updatePrimaryComponentBinding](../../../src/features/scada-editor/ScadaEditorPage.tsx#L534)为选中节点写 `bindings[].source.key` | 用逐输入表达式和带身份、含义、单位的成员补全替换键选择。不能从样本类型推断实测资格 |
| 解析与求值 | [文本根](../../../src/scene/scada-dsl.ts#L14)只有 `$self`、`$device`。[结构化读引用](../../../src/scene/scada-semantics-persistence.ts#L315)却已有 `external`，可按来源与成员逐项求值。[纯求值](../../../src/scene/scada-dsl-semantics.ts#L557)处理有限运算、条件未知和选中分支。[编译检查](../../../src/scene/scada-dsl-runtime.ts#L56)能拒绝同一 Property 的多个写入者 | 可提取上述纯逻辑、源码区间与诊断。移除主设备语义和旧持久化计划入口。检查范围需覆盖实测依据、单位和图层输出 |
| 读数撤销或恢复 | [标量仓库](../../../src/runtime/runtime-value-store.ts)合并相同数值，删除再写可发布。[语义接线](../../../src/runtime/preview-scada-semantics.ts#L92)能检测键的出现和消失。[派生值撤销](../../../src/runtime/component-property-store.ts)会暴露[底层默认和回退值](../../../src/runtime/effective-component-props.ts) | 同值丢失的关键在最终快照。保留只读快照和注销能力，将可用性变化传到最终订阅者，移除数值覆盖栈 |
| 场景预览与独立运行 | [编辑器绘制](../../../src/renderer/SceneNodeRenderer.tsx#L81)取得[带模拟源的运行时](../../../src/runtime/default-preview-runtime.ts)，未挂接 `scadaSemantics`。[独立宿主](../../../src/features/runtime/standalone-work-runtime-core.ts#L103)挂接该计划并为包建独立注册表，对需要主设备却无解析器的作品整体抛错。[文件入口](../../../src/features/runtime/StandaloneRuntimePage.tsx#L26)调用[加载函数](../../../src/features/runtime/standalone-work-runtime.ts)时未传外部能力 | 两者共用只读求值与释放路径。让正式宿主显式提供读能力。有效引用在当前环境不可用时按 O1 处理，移除运行时尚未启动时[直接取回退值](../../../src/features/runtime/StandaloneSceneRuntime.tsx#L134)的显示分支 |
| 保存、重开和打包 | [组件文档](../../../src/packages/component-document.ts)与[分发包](../../../src/packages/distributable-component-package.ts)校验图形及规则，还含旧件迁移和 `implementationDraft`。[场景](../../../src/scene/schema.ts#L62)并列保存回退、旧绑定、行为和结构化语义。[作品存储](../../../src/persistence/scada-works-storage.ts#L231)按已保存场景从[当时的库存](../../../src/packages/scada-work-transfer.ts#L67)按类型取依赖 | 保留提交后更新缓存、[原子导入](../../../src/persistence/scada-works-storage.ts#L316)和直接依赖检查。保存作者原文、选定定义和必要资源，避免同类型库更新改变重开与导出结果。解析失败不得用[默认场景](../../../src/persistence/scada-works-storage.ts#L135)掩盖 |
| 准入与隔离 | [作品包](../../../src/packages/scada-work-package.ts#L30)检查缺项、多余项和冲突，但[查询接口](../../../src/component-system/registry-view.ts)要求完整注册，因而用 `validationOnlyRenderer` 强制转换。[场景解析](../../../src/scene/validation-core.ts#L144)还调用历史迁移钩子。[激活](../../../src/packages/runtime-activation-core.ts)还检查类型冲突和便携能力 | 让场景校验只依赖定义查询，移除迁移钩子与假渲染器。保留隔离与资源检查。校验通过后才创建展示注册 |

[图层方法试运行](../../../src/features/component-library/methods/ComponentLayerMethodInspector.tsx#L231)可将结果写回设计稿。[组件注册](../../../src/packages/runtime-activation.ts)只取定义和图形，便携组件仍有[操作与事件准入检查](../../../src/packages/portable-user-component-capability.ts)。T 无需放开这些入口。计算液位只读当前输入，不能依赖修改图层或执行草稿。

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
