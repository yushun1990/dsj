# DSJ 组件评审 · 可复核的现状

[结论](README.md) · [替代方案](proposal.md) · [迁移与顺序](roadmap.md)

2026-12-14，Linux，Node 22.23.2，仓库现有依赖。本次先取主线、查门禁和执行路径、跑模型与储罐样例、打开本地产品，再取 PR。下列代码行号对应同一个主线提交。评审材料独立于产品代码。

| 对象 | 精确版本 |
| --- | --- |
| 主线与两份评审的共同基线 | [ddca9fbfe04d53cd6384c2f382173428f0c47771](https://github.com/yushun1990/dsj/tree/ddca9fbfe04d53cd6384c2f382173428f0c47771) |
| PR #233 merge base | `a8af999d06066c2b8e4a90665959f8dcd6a60576` |
| PR head | [cc5d1e0b1797ec5c17549cfcde6986ddbeabc95c](https://github.com/yushun1990/dsj/blob/cc5d1e0b1797ec5c17549cfcde6986ddbeabc95c/docs/architecture/adr-component-authoring-model-redesign.md) |

`git fetch origin main`、`git fetch origin pull/233/head:refs/remotes/origin/pr/233`、`git merge-base origin/main origin/pr/233` 和 `git diff --stat origin/main...origin/pr/233` 确认 PR 只有一个文件，增加 456 行。主线比提案基线多品牌、入口和演示等变更，本文重新核对了当前目录和调用方。两个评审提交的实际 head 在各自 PR 交接记录中。

## E1　能够运行到哪一步

用干净的主线工作树执行，避免混入本地编辑。初次受限环境无法监听 tsx IPC 和预览端口，恢复本地监听后以下各项独立通过。

| 命令 | 实测结果 | 不能由此推出的结论 |
| --- | --- | --- |
| `npm test` | PASS，66 个模型检查和 56 个语法检查，注册检查 72 项 | 端到端编辑器接线、现场设备行为 |
| `npm run lint` | PASS，含 UI、令牌、StudioShell 和 214 个模块边界检查 | 模块无环并不能证明所有权正确 |
| `npm run build` | PASS，tsc 与 Vite 成功 | 性能达标或已发布 |
| `npm run preview -- --host 127.0.0.1 --port 4273 --strictPort` | PASS，本地构建可打开 | 生产上线 |

以下命令针对上述预览地址。Chromium 153.0.8010.12 与 Firefox 155.0 使用全新浏览器上下文。

```sh
export SCADA_PAGES_URL=http://127.0.0.1:4273/
SCADA_BROWSER=chromium node scripts/pages-component-capability-consistency-smoke.mjs
SCADA_BROWSER=firefox node scripts/pages-component-capability-consistency-smoke.mjs
node scripts/pages-standalone-runtime-smoke.mjs
```

- 前两项 PASS。保存 SVG 草稿、导入声明式 ready 样本、核对公开操作/事件未开放、预览改色不改源、导出组件和带确切依赖的作品、全新独立页渲染。注意 [L185–218](../../../scripts/pages-component-capability-consistency-smoke.mjs#L185) 分两次加载。第二次显式克隆作品并注入常量派生 `alarm`，不能据此声称场景编辑器生成了该语义或接入了遥测。
- 第三项 PASS。Chromium 直接加载独立构造的 Scene v8 阀门作品，保留实例颜色、派生 open、渲染紫色、自含资源，无创作壳和 Studio 数据库。详见[运行器样本](../../../scripts/pages-standalone-runtime-smoke.mjs#L54)。没有现场写入、网络协议、部署、未来格式兼容或性能验收。

## E2–E5　小型反例

在上述基线仓库根目录，使用 `node --import tsx --input-type=module` 从标准输入执行下方代码。只构造输入、调用生产导出并观察返回值。事件用内存中的受信任注册测试发布顺序，不作用户包激活证明。

```js
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { sampleStorageTankEntry as tank } from './src/persistence/sample-tank.ts'
import { resolveComponentVisualRules as resolve } from './src/component-system/visualRules.ts'
import { parseDistributableComponentPackage as parse } from './src/packages/distributable-component-package.ts'
import { createCompositeComponentRegistration as register } from './src/component-system/composite-registration.tsx'
import { evaluateVisualAnimations as animate } from './src/component-system/animations.ts'
import { ComponentRegistry } from './src/component-system/registry.ts'
import { PreviewRuntime } from './src/runtime/preview-runtime.ts'
const layer = (v,id) => v.layers.find(l => l.id === 'layer-'+id)
for (const level of [0,50,90]) {
  const v = resolve(tank.visual,{attributes:{},properties:{level,alarmThreshold:40}})
  console.log(level,layer(v,'liquid-fill').transform.scaleY,
    layer(v,'level-label').text,layer(v,'alarm-lamp').visible)
}
const dir = 'public/component-packages/'
for (const f of readdirSync(dir).filter(f=>f.endsWith('.json')).sort()) {
  const p = JSON.parse(readFileSync(dir+f,'utf8'))
  console.log(f,p.packageVersion,p.visual.version,parse(p)?.visual.version)
}
const definition = structuredClone(tank.definition)
definition.properties.alpha = {...definition.properties.level,defaultValue:0.5}
const a = {...tank.visual.rules[0],id:'a',compareValue:0,target:'opacity',value:0.3}
const b = {...a,id:'b',valueSource:{namespace:'property',key:'alpha'}}
const v4 = {...tank.visual,rules:[a,b]}
const parsed = parse({packageVersion:2,definition,visual:v4,implementationDraft:''})
assert.ok(parsed)
for (const alpha of [0.8,2]) {
  const v = resolve(parsed.visual,{attributes:{},properties:{level:20,alarmThreshold:40,alpha}})
  console.log('opacity',alpha,layer(v,'alarm-lamp').opacity)
}
const spin = {kind:'spin',id:'r',layerId:a.layerId,enabled:true,
  activation:{kind:'always'},degreesPerIteration:360,
  timing:{durationMs:1000,delayMs:0,iterations:1,direction:'normal',easing:'linear'}}
const moving = {...v4,animations:[spin,{...spin,id:'s'}]}
assert.ok(parse({packageVersion:2,definition,visual:moving,implementationDraft:''}))
console.log('rotation', [250,1000].map(t=>animate(moving,{},t)[a.layerId]?.['transform.rotation']))
// Test-only trusted registration for the host event API. No portable admission.
const reg = register({...tank.definition,events:{x:{title:'X'},y:{title:'Y'}}},tank.visual)
const runtime = new PreviewRuntime([],new ComponentRegistry([reg]))
const node = {id:'n',type:reg.definition.type,name:'n',visible:true,locked:false,
  parentId:null,transform:{x:0,y:0,width:320,height:280,rotation:0},attributes:{},
  propertyFallbacks:{level:65,alarmThreshold:85},behaviors:[],scadaSemantics:null,
  bindings:[{id:'b',property:'level',source:{kind:'runtime-value',key:'L'}}]}
const release = runtime.acquire({id:'work',name:'test',version:8,nodes:[node],
  connections:[],width:1280,height:720,background:'#ffffff'})
const snapshot = ()=>runtime.componentProps.getNodeSnapshot('n')
const base = snapshot()
let publishes = 0
const off = runtime.componentProps.subscribe(()=>publishes++)
for (const change of [()=>runtime.values.set('L',65),()=>runtime.values.set('L',65),
                       ()=>runtime.values.delete('L')]) {
  console.log('source',change(),snapshot().level,snapshot()===base,publishes)
}
const order = []
const offA = runtime.subscribeEvents(e=>{
  order.push('A'+e.sequence)
  if (e.eventName==='x') runtime.emitEvent('n','y')
})
const offB = runtime.subscribeEvents(e=>order.push('B'+e.sequence))
runtime.emitEvent('n','x')
console.log(order.join(' '))
offB()
offA()
off()
release()
```

输出如下。

```text
0 0.65 65.0 % true
50 0.65 65.0 % true
90 0.65 65.0 % true
process-valve.scada-component.json 2 3 4
running-motor.scada-component.json 2 3 4
signal-quality.scada-component.json 2 3 4
opacity 0.8 0.8
opacity 2 0.3
rotation [ 180, undefined ]
source true 65 true 0
source false 65 true 0
source true 65 true 0
A1 A2 B2 B1
```

| 证据 | 含义 |
| --- | --- |
| E2 储罐 | 三次输入阈值都为 40。输出依次为输入液位、液柱纵向缩放、标签、灯可见性。灯底图本来就可见，唯一规则只会置真。观察点为解析后的图层，未声称截图或真实设备测量。 |
| E3 历史格式 | 三个公开样本均是包 v2 内嵌 Visual v3，解析后才是 v4。另造的 v4 包通过正式解析。两条匹配规则先写 0.3 再取 alpha。2 是合法数值却超出透明度范围，第二次写被跳过。若直接回退会得到底图 1。两条同层 spin 在 250 ms 相加得到 180°，恰到 1000 ms 已无贡献。此例否定简单替换的等价性，未证明无法设计等价转换。 |
| E4 同值观测 | 列依次为源是否发布、有效值、是否与初始快照同一对象、Property 通知累计次数。首次收到 65、再次收到 65、删除 65，全程零次 Property 通知。同值第二次连源都不发布。 |
| E5 嵌套发布 | 监听者 A 在处理 x 时发布 y，B 先收到序号 2 再收到 1。仅测试同步订阅路径，无需设备或脚本。它给未来承诺的排序提供反例，现行文档未承诺全局 FIFO。 |

## E6　查接线的方法

```sh
rg -n 'createScadaDslCapabilityCatalog|persistScadaSemanticPlan|attachPreviewScadaSemantics|resolvePrimaryDevice|scadaSemantics' src/features src/renderer
rg -n 'runLayerMethod|ControlledRuntimeSession|createControlledComponentRuntime|ControlledScriptEngine|generateComponentSvgThemeBindings' src
rg -n 'inspectPortableUserComponentCapability|assertPortableUserComponentActivatable|dependencyIsRunnable|validationOnlyRenderer' src
```

结合 [Scene 编辑器](../../../src/features/scada-editor/ScadaEditorPage.tsx#L534)、[独立页](../../../src/features/runtime/StandaloneRuntimePage.tsx#L26) 和 [装载核心](../../../src/features/runtime/standalone-work-runtime-core.ts#L103) 读调用方向。域函数存在、测试脚本调用、浏览器可创作、交付后可运行是四种不同证据。没有把搜索不到调用方单独当成产品验收。
