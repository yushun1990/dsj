# DSJ · PR #233 独立架构评审

**建议大幅重写，暂缓按现稿合入。** 先交付一个在空白环境中能显示可信液位的储罐，再让开关和设定值走通可核验的请求链。不要先建设一套所有组件都要经过的执行框架。

2026-12-14 · CAM-ARCH · [评审对象 cc5d1e0](https://github.com/yushun1990/dsj/blob/cc5d1e0b1797ec5c17549cfcde6986ddbeabc95c/docs/architecture/adr-component-authoring-model-redesign.md) · 主线 `ddca9fb` · [可复跑证据](evidence.md) · [替代架构及七个实例](proposal.md) · [迁移、权威与交付顺序](roadmap.md)

这是一组待决建议。现行授权仍由 [PLAN §11.5](../../../PLAN.md#115-2d-component-authoring-and-scene-editing-stabilization-sequence) 决定。CAM 实施为 `not-started`。本文没有批准替代 ADR、关停功能或放行后续阶段。

## 一、先看产品能交付什么

产品承诺可用一个问题检验。组件作者做好一次之后，场景作者能否只选设备、对应点位和操作，换一台没有创作库的电脑仍能区分“看到什么、请求了什么、设备实际变成什么”？由此需要三种不同的判断。

1. **连续量必须可直接表达。** 给量程、数值、单位和阈值，就能得到几何、颜色和读数。使用者不应为每一个液位配置离散规则。
2. **读数需要证据，操作需要授权。** 看到数值、看见按钮按下、宿主接收请求和设备状态变化分别来自不同来源。任何两项数值相同都不足以合并其含义。
3. **分发是产品的一部分。** 同一文档和同一输入序列应给出同样的语义结果。每个入口都须能说明所需的宿主能力、无法工作的原因以及关闭后的清理责任。

依据为 [PLAN §§2–5、12–13](../../../PLAN.md)、[组件系统 §§2、16–19](../../architecture/component-system.md)、[CIO §§2、5–7](../../architecture/adr-component-input-output-composition.md) 和 [R0 验收要求](../../acceptance/m10-3d-acceptance-matrix.md)。以下基线先于读取 #233 建立。源文件路径和行号按本次主线复核，部分旧 ADR 中的路径早于源码分层调整。

| 层面 | 已有能力及证据 | 边界 |
| --- | --- | --- |
| 创作 | [生命周期](../../../src/features/component-library/contract/component-authoring-lifecycle.ts#L129) 有本地 draft/ready 检查。[画布](../../../src/features/component-library/canvas/ComponentVisualCanvas.tsx#L201) 用预览值求规则再叠动画。§11.5 的 2D-1A/B、1C 为 `accepted`，1D 为 `implemented`。 | 规则、动画、连接点 UI 不能证明数值映射、真实输入或便携交互成立。 |
| 显示 | [规则](../../../src/component-system/visualRules.ts#L31) 支持单个 Property 对字面量的条件，结果可取 Attribute 或 Property。已有直接跟随数值的子集。[示例储罐](../../../src/persistence/sample-tank.ts#L152) 在 E2 三种液位下的输出相同。[内置泵](../../../src/component-system/builtins/pump-contract.ts#L82) 状态默认 running，[受信任操作](../../../src/component-system/builtins/pump.ts#L17) 发布请求。 | 没有可配置的连续换算及文本内容目标。内置泵没有转速输入。默认 running 无法证明设备在运行。 |
| 场景 | [Scene v8](../../../src/scene/schema.ts#L62) 携带旧绑定、旧行为和规范语义。[编辑器](../../../src/features/scada-editor/ScadaEditorPage.tsx#L534) 仍写 runtime key 和 Event → Component Action，L599 可从检查器调用操作。[DSL 域](../../../src/scene/scada-dsl-semantics.ts#L557) 已能做算术、条件、短路。[传播会话](../../../src/scene/scada-dsl-propagation-session.ts#L251) 处理失效、预算和重绑回滚。 | [DSL-AUTH §1–3](../../architecture/adr-scene-dsl-text-first-authoring.md) 的接线缺口仍在。编辑器预览使用[默认模拟源](../../../src/runtime/default-preview-runtime.ts#L10)。E1 的规范语义案例来自额外构造。 |
| 运行与交付 | 有 [Property 快照](../../../src/runtime/component-property-store.ts#L193)、[载荷校验](../../../src/component-system/interactions.ts#L69)、[自含图像引用检查](../../../src/packages/distributable-component-package.ts#L79)、[包内专属注册和运行会话](../../../src/features/runtime/standalone-work-runtime-core.ts#L209)。E1 在两种浏览器验证了现有链条。 | [用户组件门禁](../../../src/packages/portable-user-component-capability.ts#L18) 拒绝带公开事件或操作的激活。传输解析可保留历史声明，不等于可执行。现有作品依赖只覆盖直接引用的类型。 |
| 方向与实验 | [CIO](../../architecture/adr-component-input-output-composition.md)、[CAR-0](../../architecture/adr-component-authored-update-runtime.md) 和 [DSL-AUTH](../../architecture/adr-scene-dsl-text-first-authoring.md) 规定了不同的职责与待决次序。QuickJS 图层试运行确实存在。 | T2–T4、CAR-1–4、DSL 接线均 `not-started`。通用 controlled session 是实验。旧公开 Action 源码执行已由 [R0](../../progress/m10-r0-closeout.md) 移除。M10A 草案和 spike 与 2D 产品分开，M10A 仍 `active` 且暂停，M10B+ `not-started`。 |

## 二、阻断架构采纳的问题

P0 会使工作结果失真、误派发或破坏交付。P1 涉及不可逆格式、生命周期或无法成立的阶段验收。以下均须在确立方向前明确决策，代码和实现证据属于后续单独门禁。L 指 PR 唯一文档的行号。

### A01 · P0　同值与失联不能从现有标量恢复

**要求**　JA-001、JA-002。**证据**　L132–138、259–303。[值仓库](../../../src/runtime/runtime-value-store.ts#L56) 合并相等值，[适配器](../../../src/runtime/managed-runtime-adapter.ts#L283) 发布批次并在断开后报告连接状态，未同步删除所有旧值。[依赖对比](../../../src/runtime/preview-scada-semantics.ts#L92) 只看存在性和标量。E4 证明在 Property 层补一个查询函数已经太迟。

**后果**　示例只给读数加守卫，断联仍可由回退 0 点亮低液位灯、显示仪表零位。泵只检查状态的来源，转速可能已过期。滑块把回退值当作已确认值，启用默认 true。合法的 `unknown` 枚举也可能来自新鲜报文。**决策**　源会话必须先交付观测和失效，派生与子输入保留来源。受监测字段一并失效，显示明确未知。激活和派发各检查一次，权限独立于数据。

### A02 · P0　声明一个事件还不能交付一条命令

**要求**　一次有效提交有明确接收人、参数、权限和结果边界。**证据**　L198–223、296–312、414–418。[宿主](../../../src/runtime/preview-runtime.ts#L177) 已校验 payload，[接线](../../../src/runtime/preview-scada-semantics.ts#L217) 却只传事件名，[语义 v1](../../../src/scene/scada-semantics-persistence.ts#L358) 无载荷引用。`claimCompiledSemantics` 按源节点压制整组旧路由。[派发接口](../../../src/runtime/device-action-dispatcher.ts#L3) 返回 void。

**后果**　`setpointRequested(42)` 到不了参数。给同一节点增加规范读值还可能压住旧操作。直接并开两套派发又会重复。把频率请求改名为 `frequencyChanged` 存在误导。**决策**　先让所有入口认同一份路由和主设备解析。保留旧语义的分支进入行为，明确版本化词法载荷、目标实例、单位、拒绝与取消，再开放对应输出。禁止从消费者结果推断设备状态。

### A03 · P0　回滚范围与顺序不成立

**要求**　可重复的提交、失效隔离和单次作用。**证据**　L94–111、231–252。[同步订阅](../../../src/runtime/preview-runtime.ts#L196) 可重入，E5 中 B 先看到了后发事件。[当前提交](../../../src/runtime/preview-scada-semantics.ts#L188) 在每个源节点会话内先写再调，不能推出跨实例原子性。L239 的 `invokeChild` 未被 L246–250 的缓冲、验证和提交清单覆盖。L245 冻结 state 又要求直接写入。

**后果**　子操作或外发已经发生后，父调用失败无法“全回滚”。子依赖无环也不能排除事件反馈环。**决策**　每个输入形成有限的本地事务，先算齐受影响输入和私有变更，验证有序待发记录后一次提交。嵌套调用排队。外发独立报告，决不承诺撤回网络操作。对失效实例和重绑前的异步回复做代次检查。

### A04 · P0　“100% 无损”会改变合法旧作品

**要求**　旧包可解释，升级失败保留原件。**证据**　L149–156、175–183、380–381、435、452。E3 实测有效 v4 文档后一次 opacity 越界仍保留 0.3。[逐条应用](../../../src/component-system/visualRules.ts#L508) 和[无效目标跳过](../../../src/component-system/visualRules.ts#L449) 与新方案回到底图 1 不同。主题和标签填充可以间接触及同一颜色。[旧动画](../../../src/component-system/animations.ts#L405) 以传入时间采样，并按[加、乘、逻辑与](../../../src/component-system/visualRuntime.ts#L90) 叠加。三个随仓样本还要先走 [Visual v3 归一化](../../../src/component-system/visualMigration.ts#L8)。

**后果**　倒序 case 只能处理部分覆盖。把挂载起算改成激活起算、用一个速率轨替掉两个有限轨，都会改画面。旧规则还允许 `fontFamily / verticalAlign / lineHeight / borderWidth` 等未列入 L180 的字段。**决策**　先固定差分样本，按有证明的子集转换。保留只读旧表示、显式副本升级、拒绝有歧义的发布，见[迁移表](roadmap.md)。

### A05 · P1　组件投影和语义输入存在相互写入的通道

**要求**　M9 单向配置与唯一有效输入。**证据**　L166–169、176、218、307。L176 把 child.attr、child.prop 放进通用视觉绑定，L218 又把配置限定为静态，同时允许私有 state 供应子 Property。[CIO §2、§5](../../architecture/adr-component-input-output-composition.md) 要求只读消费与宿主所有权。

**后果**　一个父按钮的按压值可以被误认为子泵的设备观测。若视觉字段、子输入和手势启用互读，单字段单写者仍可能成环。**决策**　配置在实例化时解析。观测沿显式输入映射自上而下传播。展示结果不可回读。子事件向上按声明重发，子标识与权限保持私有。

### A06 · P1　预览和分发存在不止一个准入点

**要求**　同一组件能独立分发，并在不安装到创作库的作品里运行。**证据**　L71、343–365、379、387、435–439。[工作包](../../../src/packages/scada-work-package.ts#L30) 用假 renderer 做校验，L47 单独判空 Actions/Events，L143–157 把额外依赖拒绝为多余。[激活](../../../src/packages/runtime-activation-core.ts#L96) 另调能力检查。[独立加载页](../../../src/features/runtime/StandaloneRuntimePage.tsx#L26) 未提供主设备与 dispatcher。[服务端](../../../server/src/publication-contract.js#L38) 只收 v1/v2 且要求草稿字符串。另有 [M10A 的 v3 草案](../../../src/scene3d-draft/component-package-v3.ts#L6)。

**后果**　仅改 L436 点名的函数会产生能 ready 却不能打包的组件。不能默认沿用 v3 编号、从本地补子依赖，或把单纯缺少样本解释为宿主不支持。**决策**　先拆出无渲染器的契约视图、统一能力判断与错误分类。组件包和作品包都验证传递依赖、宿主要求与资源，重新明确版本分配。

### A07 · P1　视觉公式、运动和交互没有完整边界

**要求**　相同输入和时间给出相同结果，空值和取消可预测。**证据**　L147–161、183–212、262、283–284、298–303、345。Scene 求值在无法计算时返回 [undefined](../../../src/scene/scada-dsl-semantics.ts#L554)，影响[释放派生与跳过请求](../../../src/scene/scada-dsl-runtime.ts#L334)，不能并入合法 null。现有[变换](../../../src/component-system/visual.ts#L434) 和[规则目标](../../../src/component-system/visualRules.ts#L185) 拒绝零缩放。预览时 [Scene 动态图层](../../../src/renderer/SceneRenderer.tsx#L1695) 不监听，独立页 [L134–151](../../../src/features/runtime/StandaloneSceneRuntime.tsx#L134) 传了 listening 却没有实例回传通道。

**后果**　零液位、错误量程、同一组件多热区、帧间变速、指针捕获丢失都缺少确定结果。若求值顺便推进相位，重复绘制会改变结果。**决策**　分开不可用和空值，给零量程与零填充明确定义。运动用提交时间更新，采样只读。手势按区域和实例隔离，采用激活和调整两类行为。

### A08 · P1　验收顺序和已接受决策相冲突

**要求**　每一阶段能独立复核。**证据**　L382–396、408–439 与 [PLAN §§11.1–11.5](../../../PLAN.md#11-immediate-execution-sequence)。CAM-1 示例已用 CAM-2 的 isLive，CAM-2 的提交闭环依赖 CAM-3。受控试运行对应 [#209 的编辑器任务](../../architecture/adr-proposal-controlled-layer-methods.md)，其用途与便携执行独立。取消 T2 若只删页签会留下调用、数据和未修正的写入责任。

**后果**　演示可被误报为可交付能力，历史用户失去可恢复流程。**决策**　先审查替代契约及退出计划，再以同一可分发样本跨入口验收。旧能力若仍可调用，T2 的保护义务继续有效。

## 三、非阻断改进与原六项判断

| 编号 | 证据、影响与建议 |
| --- | --- |
| A09 · P2 | L26、60–62、160、187、244 的 85%–90%、10%、亚毫秒、缓存开销极低等均缺样本、测量方法与分母。去掉比例和性能承诺。收集具版本的真实作者任务，记录覆盖的输入、操作、失败与分发步骤，按完整任务统计通过数、失败原因与需要代码的原因。固定设备与负载再测帧时、长任务、峰值内存和解码次数。六个纸面例子不能代表组件库。 |
| A10 · P2 | L320–336 的就地配置方向有价值。任意条件嵌套与格式化无法保证能还原成范围表，强行切换会丢逻辑。只在可逆时提供表单编辑，否则预览当前公式，明确另建或替换。页签数量、连接点显隐与学习成本应通过作者任务观察，不作为执行架构依据。 |
| A11 · P2 | L187–188、356 建议的缓存需要考虑现有[按来源复用、尺寸栅格与匹配检查](../../../src/component-system/CompositeComponentVisualRenderer.tsx#L153)。不同定义可以有同名 layer，单用 layerId 与变更值不足以隔离内容。比较解码开销后再决定是否加缓存，不承诺 GPU、60 fps 或自动提取 SVG 图元。 |

| #233 原判断 | 复核结果 |
| --- | --- |
| CAM-R1 | **驳回现状定性。** [CAR §2](../../architecture/adr-component-authored-update-runtime.md#2-message--update--output-responsibilities) 明写 Update 可选，[绑定架构 §6](../../architecture/scada-binding-behavior.md#6-elmiced-inspired-runtime-separation) 把 Elm 作为启发。当前没有作者被迫写 reducer 的产品路径。未来也不必强制内部采用 TEA。 |
| CAM-R2 | **主要成立。** E2 证明储罐承诺落空。现有 `valueSource` 能直接驱动数值，真正缺口为换算、文本、动态比较和未知态。 |
| CAM-R3 | **链路缺失成立。** 当前限制是 R0 有意设置的边界。用户组件可以动态展示，尚不能凭声明发出便携事件。A02、A06、A07 需一起解决。 |
| CAM-R4 | **范围需纠正。** [L231–279](../../../src/features/component-library/methods/ComponentLayerMethodInspector.tsx#L231) 确实试运行并写文档，L329 明示编辑器限定。未接线的通用 setter 与 [QuickJS 操作记录](../../../src/runtime/controlled-layer-method-engine.ts#L188) 属于不同路径。没有在场景中自动执行旧方法符合现行契约。 |
| CAM-R5 | **时序缺口成立。** [组合注册](../../../src/component-system/composite-registration.tsx#L60) 对非空动画表逐实例启动帧循环，[画布](../../../src/features/component-library/canvas/ComponentVisualCanvas.tsx#L277) 另有一套。未量化负载，先定速率与暂停语义，调度可按视图共享。 |
| CAM-R6 | **承认接线分散，证据不足以推出统一语言。** 菜单、惰性数据、域求值器、编辑器工具和待决 ADR 并非七套线上执行器。收敛可执行入口和权威数据比统一命名更重要。 |

## 四、对 §10 的明确答复

| 问题 | 建议决策 |
| --- | --- |
| Q1 | 采用宿主维护的观测语义。默认按用途保护测量与控制，可提供只读状态查询。拒绝靠单一 `isLive`、枚举或平行布尔量证明新鲜度、授权和完成。 |
| Q2 | **有条件替代 T2**。方向是退役图层执行和通用 setter。先明确 #209 使用者的保留、导出和退出路径。若试运行保留就先落实 T2，若全撤则用退出验收替代该批次。不能留下可写的旧入口。 |
| Q3 | **分批转换**。仅证明等价的子集进入新编辑器。未覆盖项保留旧读法和可恢复原件，避免长期双写，退出条件见路线图。 |
| Q4 | 受管 SVG 保持资源及少量离散样式目标。连续运动使用独立层或原生形状。暂不扩展通用内部几何、树编译、自动提取或逐帧解码。 |
| Q5 | **取消预定脚本阶段**。代表性场景不依赖通用脚本。若真实需求出现可提前评审，须证明受限方案不足、准备好隔离和便携成本。二次确认优先由授权宿主绑定具体请求。 |

**下一步**　评审[最小执行契约](proposal.md)和[替代次序](roadmap.md)中的前置决定。先解决观测、旧路由、格式边界和图层执行去留，再由独立 PR 同步权威文件。当前 PR 不应作为实现授权。
