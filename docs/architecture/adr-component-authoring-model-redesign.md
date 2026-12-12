# ADR Proposal: SCADA 组件开发模型专项架构重审与渐进式声明架构设计

- **Status:** proposed for independent architectural review（`CAM-1`–`CAM-5` 均为 `not-started`；**本 PR 不修改任何产品代码、Schema 或已接受的 `PLAN.md` 门禁状态**）
- **Work item:** `CAM-ARCH`（Component Authoring Model Architecture Review）
- **Date:** 2026-12-08
- **Review baseline:** `origin/main@a8af999`（包含已合入的 `2D-1D` PR #232 `54db6f8`、源码分层重构 `f7eddff` / `4b76a94` 及 UI 精简 `ec29706` / `a8af999`）
- **Base authority:** [`PLAN.md`](../../PLAN.md)、[`component-system.md`](component-system.md)、[`component-attributes-properties.md`](component-attributes-properties.md)、[`adr-component-input-output-composition.md`](adr-component-input-output-composition.md)、[`adr-component-authored-update-runtime.md`](adr-component-authored-update-runtime.md)、[`adr-proposal-controlled-layer-methods.md`](adr-proposal-controlled-layer-methods.md)、[`scada-dsl-v1.md`](scada-dsl-v1.md)、[`adr-scene-dsl-text-first-authoring.md`](adr-scene-dsl-text-first-authoring.md)、[`3d-scene-editor.md`](3d-scene-editor.md)。
- **Scope:** 产品目标对照审计、六大典型工业组件场景逆向推导、目标组件开发模型与运行时内核、组件工作台创作体验、现有 ADR/抽象的保留与废弃处分、版本化迁移与分阶段推进路线。
- **Non-goals:** 本 PR 不修改 `src/`、`scripts/`、`server/`、`PLAN.md` 或任何已接受文档的正文；不引入新依赖；不开启 `CAR-1`–`CAR-4`、`CIO-T2`–`T4` 或 `M10B+` 实施。

---

## 1. 评审结论（Executive Summary）

对最新 `main@a8af999` 进行独立源码与文档全量审计后，结论如下：

1. **地基是优秀的，不应推倒重来**：文档驱动画布（Konva 仅作 2D 展示适配）、`Attributes`（静态配置）与 `Properties`（运行属性）权威分离、宿主唯一属性真相、受管 SVG 稳定标识与资源闭包、包级隔离的 Standalone 运行时，以及为 3D 预留的单语义运行时投影，均为高质量工业软件地基。
2. **但当前组件开发模型存在结构性断层与方向性偏差**，具体表现为四重瓶颈：
   - **Elm/TEA 概念向作者层泄漏**：`CAR-0` 将本应属于**引擎内部执行纪律**的 `Model / Update / Message / Effect` 直接暴露为组件作者心智，导致组件开发门槛过高且设计思路失焦；
   - **连续遥测数据驱动能力缺失**：当前 `VisualRule` 仅支持“属性与字面量离散比较”，无法表达工业 SCADA 最高频的连续量映射、数值格式化、属性间阈值比较与参数化转速动画（以仓库自带的 `sample-tank.ts` 被迫硬编码液位与读数为直接证据）；
   - **组件交互与脚本处于“不可运行”的死锁态**：编辑器内的 `Layer Operations`（QuickJS `layer.methods`）仅限点击 `▶` 试运行且会直接改写设计稿，SCADA 场景与 Standalone 完全不执行；同时可移植组件只要声明任何 `Action` 或 `Event` 即被激活门禁一刀切拒绝；
   - **抽象碎片化与重复建设**：仓库内并存 `VisualRule`、`VisualAnimation`、`Layer Operations`、`ControlledComponentRuntime`、`implementationDraft`、`CAR-0` 与 `Scene DSL v1` 七套互相割裂的动态/行为概念与语法，心智与维护成本极高。
3. **目标架构提案**：确立 **“渐进式三层声明模型（作者视角）+ 隐藏式单向事务内核（引擎视角）”**：
   - **将 Elm/TEA 纪律彻底收回引擎内部**，组件作者不再接触 `Model / Update / Message / Effect`；
   - **统一纯表达式内核 `ScadaExpr`**，贯穿组件内部绑定与 SCADA 场景绑定，替代分散的规则/DSL 语法碎片；
   - **将 `VisualRule` 升级为单写者 `VisualBinding`（含阻尼过渡）**，将 `VisualAnimation` 升级为参数化 `VisualMotion` + 宿主共享帧时钟，并引入**内置声明式交互控件原语 `VisualControl`**（`button / toggle / drag-axis / drag-arc`），使 **85%–90% 的工业组件（水罐、水泵、仪表、开关、滑块、大多数复合组件）零脚本即可完整构建并安全移植**；
   - **废弃编辑器特供的 `Layer Operations`（取消 `CIO-T2`）与未接线的实验脚本接口**，复用现有 QuickJS-WASM 沙箱基础设施，在最后阶段按需提供**组件级、可移植、事务性**的 Tier 3 逻辑脚本作为 10% 复杂场景的逃生舱。

---

## 2. 现状基线审计与问题清单（Baseline Findings on `main@a8af999`）

以下发现均经源码实证，非概念推测：

| ID | 严重度 | 源码实证与根因 | 对真实组件开发的影响 |
| --- | --- | --- | --- |
| `CAM-R1` | P0 | **Elm 范式向作者心智泄漏**：[`adr-component-authored-update-runtime.md`](adr-component-authored-update-runtime.md)（`CAR-0`）与 [`scada-binding-behavior.md`](scada-binding-behavior.md) §6 把引擎内部的单向消息/副作用约束直接包装成组件开发者需编写的 `Model / Update / Message / Effect` 契约，并把标准启停按钮也纳入该脚本范式。 | 作者在画一个普通按钮或开关时，被迫思考 Reducer、消息联合体、命令回执语义与未知态失效流程，产生强烈设计困惑。 |
| `CAM-R2` | P0 | **连续遥测驱动视觉全面缺口**：[`src/component-system/visualRules.ts`](../../src/component-system/visualRules.ts)（L30–93）仅允许 `propertyKey <op> literalValue` 写入标量/单引用，不支持算术表达式、范围映射、属性间比较与文本绑定（`VisualRuleTargetField` 无 `text`）。仓库示例 [`src/persistence/sample-tank.ts`](../../src/persistence/sample-tank.ts) 宣称“自底向上液位动态生长”，实际 `layer-liquid-fill` 硬编码 `scaleY: 0.65`（L162）、`layer-level-label` 硬编码 `'65.0 %'`（L279）、`rule-high-level-alarm` 硬编码 `compareValue: 85`（L300）且完全未消费声明好的 `alarmThreshold` 属性。 | 水罐、仪表、进度条、温压数字牌等最基础的工业监控组件均无法真正做出来。 |
| `CAM-R3` | P0 | **交互链路断裂且可移植组件锁死**：[`src/component-system/renderer.ts`](../../src/component-system/renderer.ts)（L13–27）中 `ComponentRendererProps` 无任何交互事件回传通道；[`src/component-system/CompositeComponentVisualRenderer.tsx`](../../src/component-system/CompositeComponentVisualRenderer.tsx) 不产生任何运行期交互；[`src/packages/portable-user-component-capability.ts`](../../src/packages/portable-user-component-capability.ts)（L18–29）强制要求 `actionKeys.length === 0 && eventKeys.length === 0` 才能激活。 | 用户无法开发任何可点击、可切换、可拖拽的工业控件（开关、按钮、滑块、旋钮），只能做纯只读贴图。 |
| `CAM-R4` | P0 | **组件脚本无法实际运行且与设计态冲突**：[`src/runtime/controlled-layer-method-engine.ts`](../../src/runtime/controlled-layer-method-engine.ts) 的 `runLayerMethod` 在整个 `src/` 中**仅被** [`src/features/component-library/methods/ComponentLayerMethodInspector.tsx`](../../src/features/component-library/methods/ComponentLayerMethodInspector.tsx)（L231）的 `▶` 试运行按钮调用；执行后通过 `onUpdateLayer` / `onUpdateVisual` 直接改写设计文档，且能力仅限整层 `setTheme` 和 `setLayerVisible`（控不了 SVG 子部件）；Scene 预览和 Standalone 完全忽略 `layer.methods`。同时 [`src/component-system/controlledRuntime.ts`](../../src/component-system/controlledRuntime.ts) 与 `src/runtime/controlled-script-*.ts` 处于未接线悬空态，还残留违背 M9 的 `properties.set` 接口。 | 作者在「图层操作」里写的脚本在场景中完全失效；同时 QuickJS 沙箱投入没有转化为真实运行时价值。 |
| `CAM-R5` | P1 | **动画模型僵化且存在每实例空转帧循环**：[`src/component-system/animations.ts`](../../src/component-system/animations.ts) 仅支持固定 `durationMs` 与单一标量激活条件，无法将转速 `speed` 映射到叶轮旋转角速度，也不支持属性变化阻尼平滑（Transition）。[`src/component-system/composite-registration.tsx`](../../src/component-system/composite-registration.tsx)（L60–90）为每个带动画定义的组件实例各自启动独立 `window.requestAnimationFrame` 并每帧 `setState`，即使动画未激活也持续空转触发 React 渲染。 | 无法表达变频水泵转速变化与仪表平滑阻尼；场景中放置数十台设备时存在明显帧率与主线程开销隐患。 |
| `CAM-R6` | P1 | **表达体系与工作台心智严重碎片化**：组件侧并存 `属性 / 规则 / 动画 / 图层操作` + `静态配置 / 运行属性 / 连接点 / 操作(未开放) / 事件(未开放)`；场景侧 [`src/scene/scada-dsl*.ts`](../../src/scene/scada-dsl.ts) 拥有独立的完整语法编译器但无生产 UI 消费（[`adr-scene-dsl-text-first-authoring.md`](adr-scene-dsl-text-first-authoring.md) §1）；连接点显隐开关在无连接点组件上依然常驻高亮于顶栏。 | 同一个产品里存在多套互不兼容的语法和 8+ 并列概念，学习成本与后续维护成本失控。 |

---

## 3. 从六大真实工业场景逆向推导能力需求

不从抽象理论出发，直接用六类最典型的工业 SCADA 组件检验“自然、简洁且够用”的最小完备能力集合：

| 场景 | 核心输入（公开契约） | 核心动态与交互需求 | 暴露的最小原语需求 |
| --- | --- | --- | --- |
| **1. 水罐** | `attr`: `min/max/unit/precision/highAlarm/lowAlarm/颜色`<br>`prop`: `level`<br>`anchors`: `inlet/outlet/drain` | 液柱自底向上连续缩放 + 阻尼平滑；读数实时格式化（断联显示 `--`）；液位超限自动切换颜色、点亮并闪烁报警灯（比较 `prop.level >= attr.highAlarm`） | 连续表达式绑定、文本格式化、`isLive` 可用性判断、数值阻尼过渡、条件显隐/闪烁 |
| **2. 水泵** | `attr`: 5 态颜色、`maxRpm`<br>`prop`: `state`（含 `unknown`）、`speed`<br>`events`: `startRequested/stopRequested`<br>`anchors`: `suction/discharge` | 受管 SVG 壳体按状态切换主题/子部件着色；叶轮按 `speed` 实时调速旋转且调速时不发生角度跳变；点击可发启停请求，但叶轮仅受真实遥测 `state == "running"` 驱动 | 受管 SVG 主题/子部件绑定、参数化速率积分运动、内置点击交互 + 安全真值隔离 |
| **3. 仪表** | `attr`: `title/unit/min/max/warn/danger/precision/起止角`<br>`prop`: `value` | 指针旋转角与进度圆弧扫角按量程线性映射并带阻尼平滑；按警告/危险阈值自动分段变色；中心实时显示带单位精度读数 | `map/clamp` 线性映射、`arc.angle` 与 `rotation` 绑定、平滑过渡、分段条件着色、文本格式化 |
| **4. 开关** | `attr`: `label/颜色`<br>`prop`: `enabled`、`equipmentState`（含 `unknown`）<br>`events`: `startRequested/stopRequested`（或 `toggled`） | ① **标准开关**：悬停/按下即时手感反馈、键盘可达、禁用态与 `unknown` 态禁止下发、点击发出对应请求事件；<br>② **两段式安全开关（进阶）**：首次点击进入“待确认/武装”态并提示，再次点击才真正发出控制请求，失联或外部重置时自动撤销武装 | ① 内置 `button / toggle` 控件原语 + 内建 `ui.hovered/pressed/disabled` 瞬态；<br>② 少数复杂状态机由可选组件级脚本承接私有 `state` |
| **5. 滑块** | `attr`: `min/max/step/unit/orientation`<br>`prop`: `value`、`enabled`<br>`events`: `setpointRequested({ value })` | 沿轨道（即便组件在场景中被旋转缩放）平滑拖拽；步长量化；支持键盘微调与 `Esc` 取消；**双重反馈**（已确认遥测值 bar + 拖拽中目标虚影 `ui.dragValue` + 浮标读数）；松手提交带数值载荷事件，绝不私自篡改 `prop.value` | 内置 `drag-axis / drag-arc` 连续交互控件 + 内建 `ui.dragging / ui.dragValue` + 类型化载荷事件发出 |
| **6. 复合组件（泵站控制单元）** | 汇总子组件公开配置与运行数据；对外仅暴露组合后的 `attr/prop/events/actions/anchors` | 内部组合「水泵 + 压力表 + 启停开关 + 频率滑块」+ 外框文本；父属性经纯表达式下发给子组件；子组件 `Event` 默认私有，可内部驱动兄弟子组件 `Action` 或显式映射重发为父 `Event` | `kind: 'component'` 子组件图层、子属性纯表达式绑定、显式内部事件路由与对外重发、依赖闭包与无环校验 |

**关键推导结论**：
- 上述 6 大类组件中，**水罐、水泵、仪表、标准开关、滑块、以及常规复合组件（占真实工业组件库 85%–90%）完全不需要手写任何过程式脚本，更不需要理解 Elm！**
- 真正阻碍它们的，从来不是缺少图灵完备脚本，而是缺少三样中层声明能力：**① 纯表达式视觉绑定 + 过渡、② 参数化运动调度、③ 内置交互控件原语**。
- 剩余 **10%** 需要私有状态机的复杂组件（如两段式安全确认开关、长按倒计时按钮、复杂多态自检面板），才需要一个**面向普通开发者、隐藏 Elm 细节、真正在全运行环境生效**的受控组件脚本层。

---

## 4. 目标架构：渐进式三层声明模型 + 隐藏式单向引擎

### 4.1 核心设计原则

1. **作者心智极简，引擎纪律严格**：将 Elm/TEA 的不可变快照、单向数据流、事务性提交、显式副作用和代次隔离**封装在宿主引擎内部**；对外只呈现符合前端与工业设计师直觉的「接口 → 外观 → 绑定/运动 → 交互控件 → 可选脚本」渐进模型。
2. **一处表达，全域运行**：消除“编辑器特供脚本”。组件工作台所见即所得，同一份组件包在 **Component Preview、SCADA Scene Preview、Standalone Runtime** 走完全一致的求值与沙箱路径。
3. **单向真值与安全默认**：保留并强化 M9 与 JA-001/JA-002 工业安全原则——组件只读 `attrs` 与 `props`，绝不能伪造设备状态，事件发出不等于设备执行成功。
4. **共享纯表达式内核**：组件绑定与场景绑定共用一套纯表达式语言 `ScadaExpr`（AST + 类型检查 + 工业纯函数白名单），彻底消灭多套分裂语法。
5. **维度无关的语义与展示分离**：`Contract + Expressions + Controls + Optional Logic` 完全不依赖 Konva 或 Three.js，可直接投影到 2D（Konva）和未来 M10 3D（Three/R3F）展示适配层。

### 4.2 总体分层架构

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                        Authoring Surface（作者视角）                         │
│  [Public Contract]   Attributes | Properties | Events | Actions | Anchors  │
│  [Tier 1 静态构成]    Vector / Text / Image / Managed SVG / Group / 子组件   │
│  [Tier 2 声明动态]    VisualBinding(ScadaExpr + Transition)                 │
│                      VisualMotion(速率/激活表达式)                           │
│                      VisualControl(button / toggle / drag-axis / drag-arc) │
│                      Internal Wiring(声明式事件路由与重发 / 简单 Action)      │
│  [Tier 3 高级逻辑]    Optional Component Script（私有 state + 简洁事件钩子）  │
└────────────────────────────────────┬───────────────────────────────────────┘
                                     │ 编译 / 校验 / 打包（无渲染器依赖）
                                     ▼
┌────────────────────────────────────────────────────────────────────────────┐
│              Engine-Internal Unidirectional Kernel（隐藏式单向引擎）          │
│                                                                            │
│  External Telemetry ──► Host Property Store (value + liveStatus) ──┐       │
│  Authored Overrides ──► Host Attribute Store (read-only) ──────────┼─►(只读)│
│  Renderer Gestures  ──► Built-in Control Machine (ui.* + triggers) ┤       │
│  Scene/Parent Calls ──► Validated Action Queue ────────────────────┤       │
│  Rebind / Loss      ──► Generation Fence + Reset Signal ───────────┘       │
│                                     │                                      │
│                                     ▼                                      │
│          [ Transaction Evaluator (Tier 2 纯引擎 / Tier 3 QuickJS 事务) ]     │
│            - 校验新私有 state schema 与字节上限                               │
│            - 校验发出 Event 名称与载荷 schema                                 │
│            - 校验 runtimeEpoch / bindingGeneration（过期静默丢弃）            │
│            - 原子提交：commit state' + publish Event(s) / 失败全回滚          │
│                                     │                                      │
│                                     ▼                                      │
│          [ Pure Presentation Pipeline: View = f(Base, attr, prop, ui, st) ]│
│            1. ScadaExpr 求值（拓扑顺序、按依赖脏标重算）                       │
│            2. Shared Motion & Transition Clock（相位积分 + 阻尼插值）         │
│            3. 输出渲染器无关的 Presentation Patch / Snapshot                 │
└──────────────────────────┬──────────────────────────────┬──────────────────┘
                           ▼                              ▼
             [ 2D Adapter: Konva ]            [ Future 3D Adapter: Three/R3F ]
             (渲染 + 指针/键盘归一化回传)        (渲染 + 射线交互归一化回传)
```

---

### 4.3 Public Contract（公开契约）的演进

保留已接受的五元组词汇，但补齐可移植运行与工业真值语义：

```text
Attributes  配置   静态创作配置（颜色、量程、单位、精度、步长）；运行期只读、不可绑定遥测
Properties  数据   外部/宿主拥有的运行期语义数据；唯一数据绑定目标
Events      事件   组件向外发出的类型化离散事件（名称 + 标量载荷 Schema）；对可移植组件开放
Actions     操作   外部可请求组件执行的离散意图（名称 + 标量参数 Schema）；对可移植组件分阶段开放
Anchors     连接点 纯几何连线挂点，不承担运行期数据或事件端口语义
```

#### 对 JA-001（可用观察 vs 回退值）的引擎级无感收敛
原有 `CAR-0` 要求作者手工处理“标量值未变但来源从 fallback 变为 live 又变为断联”的复杂边界。本架构改为**由宿主 `ComponentPropertyStore` 统一维护每个 Property 的可用状态**（`liveStatus: 'fallback' | 'live' | 'invalid' | 'stale'`）：
- **普通显示绑定**：直接写 `prop.level`，设计态和预览态平滑使用 fallback，运行态无缝读取实时值，零额外心智。
- **工业安全/确认敏感绑定**：在 `ScadaExpr` 与脚本中直接使用内建只读谓词 `isLive(prop.equipmentState)`（以及可选 `propStatus(prop.equipmentState)`）：
  - 启动未接数、来源删除、非法值、适配器声明断联或超时、以及主设备重绑（即使新旧标量同为 `'running'`）都会触发宿主把 `liveStatus` 切换为非 `'live'` 并推进 `bindingGeneration`；
  - 控件与规则可直接写 `enabled = prop.enabled && isLive(prop.equipmentState)` 或 `text = isLive(prop.level) ? format(prop.level, 1) + " %" : "-- %"`。
- 这样既严格满足 `JA-001` 的工业安全义务，又彻底消除让每个组件作者自行发明“平行有效性属性”的割裂感。

---

### 4.4 共享纯表达式内核：`ScadaExpr`

将原先割裂在 `VisualRule` 和 `Scene DSL v1` 中的求值能力合并为一套**独立、无副作用、静态类型检查、有界复杂度**的纯表达式内核。模块分层上可置于 `src/expressions/`（仅依赖 `shared`，在 `scripts/check-module-boundaries.mjs` 中作为 `component-system`、`scene`、`runtime` 的共同上游无环层）或 `src/component-system/expressions/`（复用现有 `component-system → scene → runtime` 单向依赖链）：

#### 1. 语言特性与安全求值语义（克制且够用）
- **字面量与类型**：`number`（有限浮点）、`string`、`boolean`、`null`、`color`（规范化颜色字符串）。
- **运算符**：算术 `+ - * / %`、比较 `== != > >= < <=`、逻辑 `&& || !`、三元条件 `cond ? a : b`、字符串模板 `` `${format(prop.level, 1)} %` ``。
- **确定性异常与空值回退语义（Fail-Safe）**：
  - `ScadaExpr` 绝不向视觉目标输出 `NaN` 或 `±Infinity`；
  - 除零、对 `null` 做数值运算或越界结果统一归约为 `null`；
  - 若绑定求值结果为 `null` 或超出目标值域，呈现层自动安全回退到该图层的**静态底图基值**（除非表达式显式写了 `coalesce(expr, fallback)`），并在预览态输出非崩溃诊断。
- **固定白名单纯函数**：
  - 范围与映射：`clamp(x, min, max)`、`lerp(a, b, t)`、`map(x, inMin, inMax, outMin, outMax)`、`min(...)`、`max(...)`、`abs(x)`、`round(x)`、`floor(x)`、`ceil(x)`
  - 多分支选择：`case(expr, k1, v1, k2, v2, ..., fallback)`（直接无损承接所有枚举着色与状态映射）
  - 文本与空值：`format(num, decimals)`、`coalesce(a, b)`
  - 宿主真值查询：`isLive(propRef)`（编译期要求实参必须是 `prop.*` 引用，不可伪造）
- **严格安全与性能上限**：
  - 纯 AST 解释器，**零 `eval`、零 `new Function`、零对象原型访问、零循环语句、零递归调用**；
  - 编译期限制最大 AST 深度（如 `<= 32`）与节点总数（如 `<= 256`），保证单次求值严格 $O(N)$ 且亚毫秒级；
  - 静态提取精确的 `readDependencies`（读取了哪些 `attr.* / prop.* / ui.* / state.*`），供增量重算和引用完整性重命名（重命名 Attribute/Property 时自动重写 AST 引用，不再遗留悬空规则）。

#### 2. 作用域隔离（同一套内核，按宿主场景注入不同只读上下文）
| 宿主语境 | 允许读取的只读命名空间 | 禁止项 |
| --- | --- | --- |
| 组件内部 `VisualBinding` / `VisualMotion` / `VisualControl.enabled` | `attr.*`, `prop.*`, `ui.*`, `state.*`（若声明 Tier 3） | 禁止访问外部设备/场景节点 |
| 组件 `VisualControl` 事件载荷 / 内部子事件重发载荷 | 以上 + `event.*`（仅限当前触发事件载荷） | 禁止在视觉绑定里读取 `event.*` |
| SCADA 场景 Value Binding | `$self.*`（仅 Properties）, `$device.*`（及未来具名设备槽） | 禁止写入 `Attributes`，禁止访问组件私有图层/`state` |
| SCADA 场景 Event → Action 参数映射 | `$self.*`, `$device.*`, `$event.*`（仅当前事件载荷） | 禁止用于 Value Binding |

---

### 4.5 Tier 1 & Tier 2：声明式视觉、SVG、运动、交互与组合

#### 1. `VisualBinding`（取代 `VisualRule`）
- **单写者模型**：对同一个 `(layerId, svgTagId?, targetField)`（或子组件 `(childLayerId, 'prop'|'attr', key)`）至多允许 **一条** `VisualBinding`。彻底消除多条规则互相覆盖、依赖脆弱排序的问题。
- **扩展后的目标面**：
  - **所有图层**：`visible`、`opacity`、`transform.x / y / width / height / rotation / scaleX / scaleY`
  - **Vector 图层**：`style.fill`、`style.stroke`、`style.strokeWidth`、`angle`（圆弧扫角，支撑仪表盘！）、`innerRadiusRatio`
  - **Text 图层**：**`text`（补齐动态文本！）**、`style.fill`、`style.fontSize`、`style.fontStyle`、`style.align`、`style.backgroundColor`、`style.borderColor`、`style.borderVisible`
  - **Image / SVG 图层**：`style.fit`、`svg.themeState`（整层受管 SVG 6 态光影主题）
  - **受管 SVG 子部件（`svgTagId`）**：`fill`、`stroke`、`strokeWidth`、`opacity`、**`visible`**、**`text`（限 `<text>`/`<tspan>`）**、以及**安全结构化变换**（`svg.rotate` / `svg.translateX` / `svg.translateY` / `svg.scaleX` / `svg.scaleY`）与受控几何字段（如 `<rect>` 的 `height`/`y`）。
- **绑定级平滑过渡（`transition`）**：任意数值或颜色绑定可声明可选 `transition: { durationMs, easing }`，引擎自动在瞬态展示层对目标值做阻尼插值（用于水罐液位、仪表指针平滑移动）。

> **受管 SVG 渲染性能分层约束（工程红线）**
> 现有 2D 渲染器将受管 SVG 序列化为 `data:image/svg+xml` 并栅格化为 `HTMLImageElement` 供 Konva 绘制。本架构明确区分两类 SVG 动态：
> 1. **低频状态型变更**（主题切换、子部件着色、显隐、阀门开关、低频文字更新）：直接作用于 `ManagedSvgDocument`，渲染适配层通过内容哈希 LRU 缓存 + 异步解码代次防竞态处理，开销极低。
> 2. **60fps 连续运动/高频过渡**（如水泵高速旋转叶轮、高帧率扫动指针）：**架构规范与工作台提示**推荐将高频运动部件拆分为独立图层（独立 `svg` / `vector` / `group` 层），直接走 Konva 原生 GPU/Canvas2D 矩阵变换，避免每帧重新序列化与解码整个 SVG 文档。工作台可在用户对 `svgTagId` 绑定高频动画或平滑过渡时给出明确性能提示（并提供一键“提取为独立图层”辅助能力）。

#### 2. `VisualMotion` + 宿主共享帧调度器（升级 `VisualAnimation`）
- 保留 `spin`、`move`、`scale`、`fade`、`blink` 五类预设，新增 `flow`（管线虚线流动偏移，SCADA 高频刚需）。
- **核心升级**：
  - `active` 条件从单算符结构体升级为任意布尔 `ScadaExpr`（如 `prop.state == "running" && prop.speed > 0`）；
  - 周期/速率类运动支持 **`rate` 表达式**（如 `spin` 的 `rateDegPerSec` 绑定 `prop.speed / attr.maxRpm * 720`）；
  - **相位连续积分**：宿主运动引擎维护每实例每轨道的瞬态 `phase`，每帧按 `phase += dt * rate` 积分，**调速时永不跳变角度**；
  - **共享单一时钟**：废弃 `composite-registration.tsx` 每实例各自 `requestAnimationFrame` 的做法；由宿主 Runtime / 渲染壳维护唯一共享 `MotionScheduler`，无活跃运动/过渡时自动休眠（0 rAF 开销），有活跃轨道时单帧合并驱动，减少无谓 React 重渲染。

#### 3. `VisualControl`（内置声明式交互原语——解决开关/按钮/滑块/旋钮零脚本落地）
交互控件挂载在组件内部图层（或透明热区图层）上，声明该区域作为标准工业人机控件的行为。**指针捕获、坐标逆变换（兼容场景旋转缩放）、键盘无障碍、`Esc` 取消、焦点管理全部由宿主与渲染适配层统一实现**：

| 控件原语 `kind` | 典型工业部件 | 引擎自动提供的只读 `ui.*` 状态 | 触发输出（声明式） |
| --- | --- | --- | --- |
| `button` | 启停按钮、复位键、点动键 | `ui.hovered`、`ui.pressed`、`ui.focused`、`ui.disabled` | `onActivate`（点击 / Enter / Space，支持守卫表达式与条件分支发出声明的 `Event`）、可选 `onPressStart` / `onPressEnd`（点动） |
| `toggle` | 二态拨动开关、手自动切键 | 同上 | `onToggle`：按当前绑定值计算目标状态并发出声明的 `Event`（如 `toggled({ value: !prop.on })`） |
| `drag-axis` | 水平/垂直设定值滑块、阀门开度条 | 同上 + `ui.dragging`、`ui.dragValue`、`ui.dragRatio` | `onCommit`（松手/键盘步进确认，默认）或节流 `onChange`，发出带 `ui.dragValue` 载荷的声明 `Event` |
| `drag-arc` | 旋转电位器、频率旋钮 | 同上 + `ui.dragging`、`ui.dragValue`、`ui.dragAngle` | 同上 |

- **可访问性、模式隔离与工业防误触内建**：
  - **严格运行态隔离**：`VisualControl` 在 **Component 设计态**与 **SCADA 场景编辑态**完全停用（不干扰选择、拖拽节点与变换框），**仅在 Component 预览态、SCADA 场景预览态与 Standalone 运行态激活**；
  - **跨变换坐标系投影**：拖拽控件（`drag-axis` / `drag-arc`）由展示适配层（2D Konva / 3D 射线平面）用逆世界变换把指针投影回组件局部 `designSize` 坐标系再传给 `ComponentRuntimeInstance`，同时捕获指针防止误触画布平移，因此组件即使在场景中被缩放、旋转或编组依然精准可拖；
  - `enabled` 绑定一个 `ScadaExpr`（如 `prop.enabled && isLive(prop.equipmentState)`）；拖拽/按压过程中若 `enabled` 变为 `false` 或发生设备重绑，引擎自动中断手势、`ui.pressed/dragging` 归零，**绝不发出事件**；
  - 每次有效点击/提交严格产生一次事件，杜绝重复触发。

#### 4. 轻量声明式 `Actions` 与复合组件（`kind: 'component'`）
- **无脚本声明式公开 Action**：对常见的纯表现/本地复位型 Action（如 `resetLocalState`、触发一次性 `pulse` 动效、或转发到子组件 Action），可直接通过声明式映射实现，无需引入 QuickJS 沙箱！
- **复合组件图层（`kind: 'component'`）**：
  - 作为 `VisualLayer` 的新变体，引用子组件 `componentType`（打包时锁定到依赖闭包的精确版本/摘要）；
  - 父组件通过 `VisualBinding` 向子组件写入 `attr`（静态或绑定父 `attr`）与 `prop`（绑定父 `prop`/`attr`/`state` 表达式）；
  - 子组件公开契约在父编辑器内**严格只读**，绝不拆散扁平化为散落图层；
  - 子组件发出的 `Event` 默认私有，父组件通过 **Internal Event Wiring** 显式声明：
    - 路由给兄弟子组件的 `Action`（如 `testBtn.clicked -> alarmLamp.flash()`），或
    - 显式重发为父组件已声明的公开 `Event`（带 `ScadaExpr` 载荷映射，如 `freqSlider.setpointRequested -> emit frequencyChanged({ hz: event.value })`）。
  - 保存、导入与激活时强制校验无循环依赖（DAG）及完整资源与子包闭包。

---

### 4.6 Tier 3：可选组件级受控脚本（Component Logic — 隐藏 Elm 的 10% 逃生舱）

当且仅当 Tier 2 声明能力不足以表达某些特殊私有状态机（如：两段式武装确认开关、长按 2 秒倒计时、复杂自定义多部件联动逻辑）时，作者可为组件启用一份**组件级私有逻辑模块**（一个组件最多一份，取代分散的 `layer.methods`）。

#### 1. 面向作者的简洁心智（零 Elm 术语）
作者只需要写一个极简、强提示、无外部依赖的 JS 模块：
- 声明私有瞬态状态对象 `state`（对应显式声明的标量/浅层 JSON Schema，自动随实例初始化与销毁）；
- 编写按需钩子：`onInteract(controlId, event)`、`onAction(actionName, args)`、`onPropChange(changedKeys)`、`onReset()`；
- 在钩子内：
  - 只读访问 `attrs`、`props`、`propStatus(key)`、`ui`；
  - 直接读写本组件私有 `state.<key>`（用于驱动画布上的 Tier 2 `VisualBinding` / `VisualMotion`！）；
  - 调用 `emit(eventName, payload?)` 发出已声明的公开 `Event`；
  - 可选调用 `invokeChild(childId, actionName, args?)`（仅限复合组件内部已声明子组件）；
  - **单一视觉投影不变量（禁止脚本直接改图层）**：Tier 3 脚本**不提供任何直接修改图层/SVG/样式的命令式 API**（彻底杜绝 `$self.layers[i].show = ...` 式双写冲突）。所有视觉变化一律通过更新私有 `state` 并由 Tier 2 `VisualBinding` / `VisualMotion` 纯推导得出——从而同时保证 2D（Konva）与 3D（Three/R3F）展示层完全复用同一份组件逻辑。

#### 2. 引擎内部的 Elm/TEA 事务执行机制（对作者完全透明）
复用并升级现有 QuickJS-WASM 懒加载沙箱（[`src/runtime/controlled-layer-method-engine.ts`](../../src/runtime/controlled-layer-method-engine.ts) 的隔离与限额底座）：
1. **按需加载**：不含 Tier 3 逻辑的组件包（85%–90%）**完全不加载 QuickJS-WASM**，零启动与内存成本。
2. **输入快照**：每次触发前将冻结的 `(attrs, props, propStatuses, ui, state)` 序列化拷贝进沙箱，无 DOM / React / Konva / Three / 网络 / 定时器 / `eval` 权限。
3. **事务缓冲**：钩子内对 `state` 的写入和 `emit(...)` 调用全部记录到本次调用的 **Transaction Buffer**，在资源限额内运行（单次超时、内存上限、栈上限、单次最大事件数上限、同步重入深度上限）。
4. **失败封闭原子提交**：
   - 沙箱返回后，宿主一次性校验：新 `state` 符合 Schema 且未超字节限额、所有 `emit` 事件均在 `definition.events` 中声明且载荷通过类型检查、`runtimeEpoch` 与 `bindingGeneration` 未过期；
   - **任一校验失败或沙箱异常/超时 → 整笔事务回滚**（不修改 `state`，不发出任何事件，仅记诊断日志）；
   - 全部通过 → 原子提交 `state'`、向宿主事件总线发布已验证事件、触发 Pure Presentation 重推导。
5. **JA-002 边界严格成立**：`emit(...)` 永远同步返回 `undefined`，没有隐式命令回执通道；设备重绑/源失联/实例销毁时，宿主递增代次并触发 `onReset()` 清空过期本地状态。
6. **显式能力声明与准入**：包含 Tier 3 脚本的组件包必须携带显式 `capabilities: ['component-logic-v1']` 声明与版本化 ABI 标识；Component Preview、Scene Preview 与 Standalone 走**完全同一套准入与沙箱执行器**，不支持的 ABI/能力一律 fail-closed 拒绝，绝不静默降级剥离逻辑。

---

## 5. 六大典型场景在目标架构下的完整落地验证

### 5.1 水罐（Tier 2 · 零脚本）
- **Contract**：`attr`: `minLevel(0)`, `maxLevel(100)`, `highAlarm(85)`, `lowAlarm(15)`, `unit("%")`, `precision(1)`, `liquidColor("#0284c7")`, `alarmColor("#ef4444")`；`prop`: `level(0)`；`anchors`: `inlet / outlet / drain`。
- **Bindings & Motion**：
  - `layer-liquid-fill`（`origin: 'bottom-center'`）：
    - `transform.scaleY` ← `clamp((prop.level - attr.minLevel) / max(attr.maxLevel - attr.minLevel, 0.0001), 0, 1)`，配 `transition: { durationMs: 250, easing: 'ease-out' }`
    - `style.fill` ← `prop.level >= attr.highAlarm ? attr.alarmColor : attr.liquidColor`
  - `layer-alarm-lamp`：
    - `visible` ← `prop.level >= attr.highAlarm || prop.level <= attr.lowAlarm`
    - `VisualMotion(blink)`：`active` ← `prop.level >= attr.highAlarm`，`durationMs: 700`
  - `layer-level-label`：
    - `text` ← `isLive(prop.level) ? format(prop.level, attr.precision) + " " + attr.unit : "-- " + attr.unit`
- **结果**：直接修复当前 `sample-tank.ts` 的全部硬编码假动态，且 100% 声明式可移植。

### 5.2 变频水泵（Tier 2 · 零脚本）
- **Contract**：`attr`: 5 态配色、`maxRpm(3000)`；`prop`: `state('unknown' | 'stopped' | 'running' | 'warning' | 'fault', default 'unknown')`、`speed(0)`；`anchors`: `suction / discharge`。
- **Visuals & Bindings & Motion**：
  - `pump-body`（Managed SVG 层）：`svg.themeState` ← `case(prop.state, "running", "running", "warning", "warning", "fault", "alarm", "stopped", "offline", "default")`（或绑定 `svgTagId="casing"` 的 `fill` 到 `attr.*Color`）。
  - `impeller`（独立旋转图层，规避 SVG 逐帧重栅格化）：
    - `VisualMotion(spin)`：`active` ← `isLive(prop.state) && prop.state == "running" && prop.speed > 0`；`rateDegPerSec` ← `clamp(prop.speed / max(attr.maxRpm, 1), 0, 2) * 720`。
  - `unknown-badge`：`visible` ← `!isLive(prop.state) || prop.state == "unknown"`。
- **结果**：变频调速平滑无相位跳变；启动无遥测或断联时绝不误转叶轮。

### 5.3 工业圆盘仪表（Tier 2 · 零脚本）
- **Contract**：`attr`: `title("压力")`, `unit("MPa")`, `min(0)`, `max(10)`, `warn(7.5)`, `danger(9.0)`, `precision(2)`, `startAngle(-135)`, `sweepAngle(270)`, 三态颜色；`prop`: `value(0)`。
- **Bindings**：
  - `progress-arc`（`arc` 图元）：`angle` ← `map(clamp(prop.value, attr.min, attr.max), attr.min, attr.max, 0, attr.sweepAngle)` + `transition(200ms)`；`style.stroke` ← `prop.value >= attr.danger ? attr.dangerColor : (prop.value >= attr.warn ? attr.warnColor : attr.normalColor)`。
  - `needle`（`origin: 'bottom-center'`）：`transform.rotation` ← `map(clamp(prop.value, attr.min, attr.max), attr.min, attr.max, attr.startAngle, attr.startAngle + attr.sweepAngle)` + `transition(200ms)`。
  - `readout-text`：`text` ← `isLive(prop.value) ? format(prop.value, attr.precision) + " " + attr.unit : "---"`。

### 5.4 工业开关（标准版 Tier 2 零脚本 + 安全双步确认版 Tier 3）
- **标准启停开关（Tier 2 · 零脚本）**：
  - `prop`: `enabled(true)`、`equipmentState('unknown')`；`events`: `startRequested`、`stopRequested`。
  - `btn-hit` 配置 `VisualControl(button)`：`enabled` ← `prop.enabled && isLive(prop.equipmentState) && prop.equipmentState != "unknown"`；`onActivate` 按条件发出 `prop.equipmentState == "stopped" ? startRequested : stopRequested`。
  - 外观直接绑定内建 `ui.pressed`（按键下压位移 `2px`）、`ui.hovered`、`ui.disabled`（半透明）及 `prop.equipmentState`（状态光环颜色）。
- **两段式武装确认安全开关（Tier 3 · 15 行简洁脚本）**：
  - 声明私有 `state: { armed: false }`；`onInteract('btn-hit')` 首次点击置 `state.armed = true`，二次点击置 `state.armed = false` 并 `emit(...)`；`onReset()` / `onAction('cancel')` 归零 `state.armed`。
  - 画布文字绑定 `state.armed ? "再次点击确认" : attr.label`，提示灯绑定 `state.armed` 闪烁。作者全程零 Elm 概念，安全边界由引擎内核兜底。

### 5.5 工业设定值滑块（Tier 2 · 零脚本）
- **Contract**：`attr`: `min(0)`, `max(100)`, `step(1)`, `unit("Hz")`, `precision(0)`；`prop`: `value(0)`, `enabled(true)`；`events`: `setpointRequested({ value: number })`。
- **Control**：`track-hit` 配置 `VisualControl(drag-axis)`，绑定 `min/max/step/initialValue=prop.value/enabled=prop.enabled`，`onCommit` 发出 `setpointRequested({ value: ui.dragValue })`。
- **双重反馈视觉绑定**：
  - `confirmed-bar`：`transform.scaleX` ← `map(clamp(prop.value, attr.min, attr.max), attr.min, attr.max, 0, 1)`（真实设备确认设定值）
  - `ghost-bar`：`visible` ← `ui.dragging`；`transform.scaleX` ← `map(clamp(ui.dragValue, attr.min, attr.max), attr.min, attr.max, 0, 1)`（拖拽中的待提交目标）
  - `thumb`：`transform.x` ← `map(clamp(ui.dragging ? ui.dragValue : prop.value, attr.min, attr.max), attr.min, attr.max, 12, 188)`
  - `tooltip`：`visible` ← `ui.dragging || ui.hovered`；`text` ← `format(ui.dragging ? ui.dragValue : prop.value, attr.precision) + " " + attr.unit`

### 5.6 复合组件：泵站控制单元（Tier 2 组合 · 零脚本）
- **内部图层**：背景框 + 标题文本 + 子组件实例 `pump`、`pressureGauge`、`powerSwitch`、`freqSlider`。
- **数据流**：父组件通过 `VisualBinding` 将 `prop.pumpState / motorRpm / pressure / frequencySetpoint / remoteEnabled` 及 `attr.*` 表达式绑定至各子组件输入（例如 `freqSlider.prop.enabled` ← `prop.remoteEnabled && prop.pumpState == "running"`）。
- **事件流**：通过 Internal Event Wiring 显式声明：
  - `powerSwitch.startRequested` → 重发父 `startPumpRequested`
  - `powerSwitch.stopRequested` → 重发父 `stopPumpRequested`
  - `freqSlider.setpointRequested` → 重发父 `frequencyChanged({ hz: event.value })`
- **结果**：在 SCADA 场景中，业务人员只拖入一个「泵站控制单元」，绑定一台泵站设备的点位即可全部就绪，内部复杂度完全封装。

---

## 6. 组件工作台开发体验（Authoring UX Redesign）

针对当前工作台页签过多、概念割裂、试运行误导等问题，重构信息架构：

### 6.1 精简后的界面心智
1. **图层检查器（右侧）从 4 页签收敛为 2 页签**：
   - **`外观`（含就地 `⚡` 绑定）**：每个可绑定属性（位置/缩放/旋转/圆弧角/填色/描边/透明度/可见性/文本/SVG 主题与子部件属性）右侧都有一个紧凑的绑定图标 `⚡`；点开即在**同一套 `ScadaExpr` 底层**上切换 3 种渐进视图：
     1. **数值映射（Map）**：选数据源 + 填输入/输出区间（零公式搞定液位、指针）；
     2. **条件分段（Cases）**：可视化条件表 + 默认值（平滑替代旧规则列表）；
     3. **公式（Formula）**：带自动补全、实时类型检查与即时结果预览的单行表达式栏；
     - 数值/颜色绑定下可一键勾选**平滑过渡（ms）**。
   - **`动态与交互`**：集中管理该图层的 **运动（Motion）** 与 **交互控件（Control：按钮/开关/滑块/旋钮）**。
   - **移除「图层操作」页签**：彻底结束“编辑器内点 ▶ 改写设计稿、场景不执行”的混乱体验。
2. **组件定义 / 逻辑区（中央工作页）清晰收口**：
   - **`接口契约`**：配置（Attributes）/ 数据（Properties）/ 事件（Events）/ 操作（Actions）/ 连接点（Anchors）；随阶段真实开放可移植能力，不再长期挂着令人困惑的“未开放”死页签。
   - **`组件逻辑（高级 · 可选）`**：仅在需要 Tier 3 状态机时开启；带基于当前组件精确契约的补全提示、只读 `attrs/props/ui` 提示、私有 `state` Schema 表单与沙箱诊断面板。
3. **工具栏与连接点交互减噪**：
   - 画布顶栏不再在 `anchors.length === 0` 时常驻高亮「显示连接点」按钮；改为**切入连接点编辑态自动显示、有连接点时在视图选项/状态栏快捷开关**。
4. **真正可交互的组件预览模式**：
   - 预览态右侧除可调 `Properties` 模拟值外，新增**来源状态切换**（`实时 live` / `回退 fallback` / `断联失联`）与**实时事件流水面板**；
   - 预览画布直接响应点击、按键、滑块拖拽、旋转动画与过渡阻尼，所见即与 SCADA 场景和 Standalone 完全一致，且绝不污染设计态文档与撤销栈。

---

## 7. 运行时模型关键工程规范

### 7.1 渲染器适配接口解耦（解决 `CAM-R3` 与 `R3D-005`）
当前 `ComponentRendererProps`（[`src/component-system/renderer.ts`](../../src/component-system/renderer.ts)）只向下传 `(attributes, properties, geometry)`，缺少交互上行通道，且 `ComponentRegistration` 将契约验证与 Konva 组件耦合。目标运行时将组件实例拆分为清晰的两侧：
- **渲染器无关的组件实例控制器（`ComponentRuntimeInstance`）**：持有私有 `state`、内建 `ui` 控件状态机、运动相位状态、当前 `bindingGeneration`，提供：
  - `evaluatePresentation(attrs, props, propStatuses, nowMs)` → 渲染器无关的展示快照；
  - `dispatchInteraction(normalizedGesture)` → 事务性更新 + 产出已校验事件；
  - `invokeAction(actionName, args)` → 事务性执行；
  - `handleLifecycle(reset / rebind / dispose)` → 代次递增与清理。
- **展示适配层（2D Konva / 3D Three-R3F）**：
  - 只负责把展示快照画出来，并把原始指针/键盘/射线手势归一化为 `(controlId, gestureKind, localDesignPoint / key)` 回传给 `ComponentRuntimeInstance`；
  - **2D 与 3D 共享同一个 `ComponentRuntimeInstance` 与 `PreviewRuntime`**，完全符合 `AGENTS.md` 单运行时红线与 `M10C` 方向。

### 7.2 依赖图求值与性能预算
- **静态依赖索引**：组件编译阶段从所有 `VisualBinding` 和 `VisualMotion` 提取依赖集合，遥测仅更新 `prop.pressure` 时只重算依赖它的绑定，不重算无关图层。
- **共享 `MotionScheduler`**：场景级单一 `requestAnimationFrame` 调度器，仅在存在 `active == true` 的周期运动或未收敛的 `transition` 时运行，空闲时 0 帧回调。
- **SVG 安全缓存**：对 `ManagedSvgDocument` 派生结果按 `(layerId, resolvedMutationKey)` 做有界 LRU 缓存与异步加载代次校验，防止高频更新导致闪烁或内存增长。

### 7.3 与不可协商架构规则（`AGENTS.md`）的合规校验
| 仓库红线 | 本方案合规情况 |
| --- | --- |
| 保留 Scene v8，不混入 3D 字段 | 完全遵守；本方案不往 Scene v8 添加任何 3D 字段。 |
| 2D 与 3D 共享同一渲染器无关运行时 | 完全遵守；`ScadaExpr`、`ComponentRuntimeInstance`、`VisualControl` 语义全部渲染器无关，可同时驱动 Konva 与 Three/R3F。 |
| Konva 限 2D、Three 限懒加载 3D；契约校验不依赖渲染器 | 完全遵守并进一步修复现有 `ComponentRegistration` 耦合。 |
| 禁止 `eval`、`new Function` 及直访 DOM/React/Konva/Three | 完全遵守；Tier 2 用纯 AST 解释器，Tier 3 用 QuickJS-WASM 事务沙箱。 |
| 外部资源加载 fail-closed，便携包资源闭包 | 完全遵守；复合组件新增精确子包依赖与无环闭包校验。 |
| 编辑器私有状态不静默持久化 | 完全遵守；`ui.*`、`state.*`、运动相位、预览模拟状态全为运行期瞬态。 |
| 一次用户手势 = 一条可撤销命令 | 完全遵守；工作台所有绑定/运动/控件/脚本保存提交均走文档单事务历史。 |

---

## 8. 现有设计的保留、升级、替换与废弃清单

| 现有资产 / 文档 / 工作项 | 处分 | 论证与迁移方式 |
| --- | --- | --- |
| `editor-foundation.md`（文档驱动画布、命令历史、几何引擎） | **保留** | 核心地基，无改动冲突。 |
| `component-attributes-properties.md`（M9 Attribute/Property 分离） | **保留并增强** | 保留全部权威边界；在宿主层增补只读 `liveStatus` 追踪以支撑 `isLive(...)`。 |
| `PLAN.md §3.4`（Anchors 纯几何连线语义） | **保留语义，优化 UI** | 保持纯几何不变；收敛工作台工具栏连接点显隐开关的视觉干扰。 |
| `M6.3P1`（受管 SVG 安全解析、`svgTagId`、资源闭包） | **保留并扩展** | 扩展 `svgTagId` 的声明式目标面（新增 `visible`、`<text>`、安全结构化 `transform`）。 |
| `M8`（Scene v8、Portable Work Package、Standalone 包级隔离） | **保留** | 保持完整兼容性；新组件能力通过显式版本化包 Schema 演进。 |
| `src/component-system/visualRules.ts`（`VisualRule`） | **合并替换 → `VisualBinding`** | 旧规则无法表达连续量、文本、属性间比较且多规则写同一字段易冲突。在 Visual v5 中以单写者 `VisualBinding(ScadaExpr)` 取代；提供 100% 无损的 `VisualRule[] → case/if` 确定性迁移器，现有 `process-valve` 与所有 v4 包无缝可读。 |
| `src/component-system/animations.ts` + `composite-registration.tsx` 每实例 rAF | **升级 → `VisualMotion` + 共享调度器** | 保留 5 类预设并新增 `flow` 与速率表达式绑定；将每实例 rAF 替换为宿主共享帧时钟，并补齐绑定级 `transition` 阻尼过渡。 |
| `adr-proposal-controlled-layer-methods.md`、`SvgVisualLayer.methods`、「图层操作」tab、**`CIO-T2`** | **废弃并下线**（保留 QuickJS-WASM 沙箱底座） | 图层级命令式脚本挂错层级、污染设计稿、在场景/Standalone 永不执行。**建议正式取消 `CIO-T2`**，避免给死胡同继续堆工程；读取历史包时对 `layer.methods` 保留宽容解析与一次性废弃诊断提示，不再提供编辑/运行入口。 |
| `src/component-system/controlledRuntime.ts`、`src/runtime/controlled-script-*.ts` | **废弃并清理** | M6.5 未接线实验代码，含违背 M9 的 `properties.set`，在 Phase 1/2 清理移除。 |
| `adr-component-authored-update-runtime.md`（`CAR-0` 及 `CAR-1..4`） | **修订替代** | 吸收其三角色定位、事务隔离与 JA-001/JA-002 安全约束；**废除“面向作者暴露 Elm `Model/Update/Message/Effect`”与“用脚本解决标准按钮/滑块”的路线**，由本提案的 `CAM-1`–`CAM-5` 分阶段计划取代。 |
| `adr-component-input-output-composition.md`（`CIO-ARCH`） | **保留核心原则，重排实施序列** | 保留 Action=输入意图、Event=独立输出、Host 拥有 Property/Effects、子组件契约只读保留与显式重发、JA-001/JA-002；废除 `CIO-T2`，将 `CIO-T3` 与 `CIO-T4` 收编进 `CAM-3` 与 `CAM-4` 统一基于 `ScadaExpr` 实现。 |
| `scada-dsl-v1.md`、`src/scene/scada-dsl*.ts`、`DSL-AUTH-ARCH` | **共享表达式内核并重定位** | 抽取共享 `ScadaExpr` 内核，避免两套表达式语法；SCADA 场景侧收口为「数据绑定 + 事件路由」两类核心关系，Scene DSL 文本降级为同一规范语义之上的可选专业视图，减少对复杂边缘触发 `Behavior Binding` 的依赖。 |
| `DistributableComponentPackage.implementationDraft` | **废弃（随包 v3 清理）** | 惰性字符串草稿不再承载含义；未来 Tier 3 逻辑由显式版本化且带能力声明的 `logic` 资产字段替代。 |
| `src/component-system/visualRuntimeState.ts` | **整合清理** | 与新 `ComponentRuntimeInstance` 派生管线合并，不再维持冗余抽象层。 |

### 若本提案获接受，需同步修订的权威文档索引
本 PR 严守门禁纪律，不提前修改以下已接受文档；待架构评审通过后，由独立收口 PR 一次性同步更新：
- `PLAN.md`：§3.1/§3.11（开放声明式可移植 Event/Action 边界描述）、§11.1（废除 `CIO-T2`，将 `CIO-T3`/`T4` 收编映射至 `CAM-3`/`CAM-4`）、§11.2（以 `CAM-ARCH` 修订替代 `CAR-0`–`CAR-4` 路线）、§11.3（与 `CAM-3` 对齐）、§11.5（更新 Stage 2+ 序列为 `CAM-1`–`CAM-5`）。
- `docs/architecture/adr-component-authored-update-runtime.md`：头部状态更新为 `superseded`（指向本文），注明保留其安全/JA-001/JA-002 纪律并内化至引擎内核。
- `docs/architecture/adr-proposal-controlled-layer-methods.md`：头部状态更新为 `superseded`（指向本文），明确下线 `layer.methods` 并复用其 QuickJS 沙箱底座。
- `docs/architecture/adr-component-input-output-composition.md`：增补修正注记，标注 `CIO-T2` 取消与 `CIO-T3/T4` 对齐至 `CAM-3/4`。
- `docs/architecture/component-system.md` & `scada-binding-behavior.md` & `scada-dsl-v1.md`：增补 `ScadaExpr` 共享内核与 `VisualBinding` / `VisualControl` 衔接说明。

---

## 9. 分阶段迁移与推进计划（Roadmap & Acceptance Gates）

严格遵守“一次只推一个可独立评审、先领域/运行时后 UI、每阶段闭环验证”的仓库交付纪律。以下所有阶段在**本 ADR 评审通过并正式修订 `PLAN.md` 之后**方可启动：

```text
Phase 0 (本 PR)   CAM-ARCH 架构重审与 ADR 评审（仅文档，不改代码）
      │  [评审通过 + 独立 PR 更新 PLAN.md 与受影响 ADR 状态]
      ▼
Phase 1 (CAM-1)   共享表达式内核 ScadaExpr + VisualBinding + VisualMotion/共享时钟
                  → 水罐、水泵、仪表 100% 零脚本全链路跑通（Preview / Scene / Standalone）
      │
      ▼
Phase 2 (CAM-2)   内置交互控件 VisualControl + 宿主 isLive 真值 + 声明式 Events/Actions 开放
                  + 下线「图层操作」tab（正式取代 CIO-T2）
                  → 开关、滑块 100% 零脚本全链路跑通；工作台支持真实交互预览
      │
      ▼
Phase 3 (CAM-3)   SCADA 场景数据绑定与事件路由收口（共享 ScadaExpr + $event 载荷映射）
                  → 收编原 CIO-T3 与 DSL-AUTH §3 step 1，打通“滑块/开关 → 场景 → 设备/组件”闭环
      │
      ▼
Phase 4 (CAM-4)   复合组件（kind: 'component'）+ 内部事件路由 + 依赖闭包与无环校验
                  → 收编原 CIO-T4，泵站控制单元全链路跑通
      │
      ▼
Phase 5 (CAM-5)   可选 Tier 3 组件级 QuickJS 事务沙箱脚本（取代原 CAR-1..4）
                  → 仅在 Tier 2 实战观察确认刚需缺口后开启；两段式安全开关等高级组件可移植运行
```

> **与 M10（3D）的关系**：`CAM-1` 与 `CAM-2` 与现有 2D 稳定化阶段（`PLAN.md §11.5`）高度同向，且其产出的渲染器无关 `ScadaExpr` + `ComponentRuntimeInstance` 直接为 `M10C`（运行时/展示层解耦）铺平道路，避免在旧 `VisualRule` 和旧 `ComponentRegistration` 上做完 3D 适配后再二次返工。`M10A` 保持暂停直至 2D 核心闭环达成。

### 各阶段契约、兼容与验收门禁摘要

| 阶段 | Schema / 兼容与回滚要求 | 必达验收证据（非仅编译通过） |
| --- | --- | --- |
| **`CAM-1`** | Visual schema `v4 → v5` 版本化解析：`v4` 的 `rules` / `animations` 确定性无损迁移到 `v5` 的 `bindings` / `motions`；旧 `v2` 包读入兼容，畸形表达式/非法目标/循环依赖 fail-closed 拒绝且保留原文档；清理未接线 `controlledRuntime.ts`。 | 生产导出模型测试（表达式求值、静态类型检查、重命名引用同步、相位积分无跳变、v4→v5 迁移与畸形输入 fixtures）；Chromium/Firefox 端到端验证**水罐、变频水泵、圆盘仪表**在 Preview → Scene → Export → Fresh Standalone 全链路一致；验证空闲场景 rAF 回调为 0。 |
| **`CAM-2`** | 扩展 `ComponentPackage` / Visual v5 携带 `controls` 与声明式 `actions`；更新 `inspectPortableUserComponentCapability`：对纯声明式 `Events/Actions` 开放激活，继续拒绝无实现的非法声明；历史 `layer.methods` 只读诊断降级，移除编辑器写入/运行入口。 | 生产导出测试（按钮/开关/滑块控件状态机、旋转缩放场景下的拖拽逆变换、Esc 取消、禁用中断、`isLive` 断联/同值重绑转换 fixtures）；端到端浏览器验证**标准启停开关与设定值滑块**（含双重反馈与键盘无障碍）在 Preview 与 Standalone 一致运行。 |
| **`CAM-3`** | Scene 侧主设备绑定与事件载荷映射按 `DSL-AUTH-ARCH` 要求执行显式版本化迁移，保留旧 v5/v6 兼容性与单路径派发防重复；统一使用 `ScadaExpr`。 | Scene 绑定/重绑/复制/撤销模型测试 + 畸形输入回滚测试；浏览器验证场景内「滑块拖动 → 事件载荷映射 → 目标动作/设备命令」及「开关 → 泵站控制」全链路。 |
| **`CAM-4`** | 新增 `kind: 'component'` 图层与 `internalWiring`；工作包与组件包依赖闭包扩展递归子组件校验与 DAG 环检测。 | 嵌套依赖闭包、环拒绝、只读子契约保护、显式 Event 重发隔离测试；端到端验证**泵站控制单元复合组件**导入/导出与 Fresh Standalone 独立运行。 |
| **`CAM-5`** | 启动前需先提交并接受独立安全与 ABI 细化规范；新增 `capabilities: ['component-logic-v1']` 版本化准入；移除惰性 `implementationDraft`。 | 威胁模型与对抗测试（死循环/内存炸弹/栈溢出/原型污染/非法载荷/过期代次/事务回滚）；Preview 与 Standalone 同构执行证明（以两段式武装安全开关为验收样例）。 |

---

## 10. 待架构评审决策项（Open Review Questions）

在合并本提案并修订 `PLAN.md` 前，建议评审聚焦拍板以下 5 个关键权衡：

1. **Q1 — `isLive(prop.x)` 宿主元数据 vs 显式可空/未知枚举**：
   本提案推荐由宿主 `ComponentPropertyStore` 统一维护每属性的 `liveStatus`，并通过内建纯谓词 `isLive(prop.x)` 暴露给表达式与控件守卫（既兼容普通标量回退值，又无感满足 `JA-001`）。是否确认采纳该方案，或仍坚持由组件作者额外声明平行布尔属性？
2. **Q2 — 取消 `CIO-T2` 并直接下线「图层操作」tab**：
   当前 `PLAN.md §11.5 Stage 2` 仍列着修补编辑器专用图层操作的 `CIO-T2`。鉴于其无法进入运行态且与数据驱动模型冲突，是否确认直接取消 `CIO-T2`、把精力转入 `CAM-1/CAM-2`，并将历史 `layer.methods` 降级为只读兼容数据？
3. **Q3 — `VisualRule` 与 `VisualBinding` 的迁移窗口**：
   在 `CAM-1` 落地 Visual v5 时，是一步到位在工作台 UI 中用「属性旁 `⚡` 绑定（含条件分段表视图）」完全替代「规则」tab（底层自动迁移 v4 `rules`），还是在过渡期保留只读的旧规则视图？本提案推荐**一步替代 + 底层无损迁移**，避免工作台继续长期维护两套 UI。
4. **Q4 — 受管 SVG 子部件的 60fps 动效策略**：
   受管 SVG 当前走 data URL 栅格化。本提案推荐在 `CAM-1` 先支持低频 `svgTagId` 绑定（含 `visible`/`text`/安全 `transform`）并配缓存与性能提示，高频 60fps 运动引导拆为独立图层；是否需要在后续阶段探索将简单受管 SVG 编译为原生 Konva 矢量节点树？
5. **Q5 — Tier 3 脚本（`CAM-5`）的启动门槛**：
   本提案将 Tier 3 QuickJS 组件逻辑排在最后阶段（`CAM-5`），要求先完成 `CAM-1`–`CAM-4` 并通过真实工业组件库打磨验证“声明式覆盖率与真实脚本缺口”后再启动。是否认同“先做透声明式 + 内置控件，再按真实缺口开沙箱脚本”的排序？
