# 中南海数字孪生园林 · 前端性能优化与移动端适配报告

> 施工对象：`中南海数字孪生项目园林漫游.html`（单文件，1.19 MB）
> 测试环境：Chrome (Playwright + Chromium)，ANGLE / D3D11，NVIDIA RTX 5060，1600×900，Windows 10
> 测试方式：真实 GPU 渲染（非 SwiftShader 软件渲染），逐帧 `performance.now()` 采样 + `EXT_disjoint_timer_query_webgl2` 真实 GPU 计时

---

## 一、核心指标对比（同一台机器、同一场景、同一视角）

| 指标 | 原版基线 | 优化后 Low | 优化后 Medium | 优化后 High | 优化后 Ultra |
|---|---|---|---|---|---|
| 平均帧率 FPS | **35.84** | 60.06 | 60.02 | 60.02 | 60.10 |
| 平均帧时间 | 27.90 ms | 16.64 ms | 16.66 ms | 16.66 ms | 16.64 ms |
| 1% Low FPS | **30.0** | 56.2 | 56.2 | 51.5 | 51.0 |
| Draw Call / 帧 | **4,347.6** | 471 | 532 | 717 | 831 |
| 三角形 / 帧 | 5,295,032 | 3,968,343 | 4,951,709 | 6,463,097 | 7,681,318 |
| JS 堆内存 | **1,545 MB** | 595 MB | 595 MB | 595 MB | 595 MB |
| 首屏可交互 | 15.2 s | 4.6 s | 5.0 s | 5.7 s | 5.4 s |
| 场景网格数 | 4,460 | 606 | 605 | 605 | 607 |
| 植被株数 | — | **6,728（零删减）** | 6,728 | 6,728 | 6,728 |

> 说明：原版只有单一画质，其 35.84 FPS 是与优化后的 **Ultra（最高画质）** 直接对比的。

**关于 Draw Call / 三角形口径**（重要，避免误读为回退）

上表的 Draw Call 与三角形是**整帧所有渲染通道之和**（主通道 + 阴影通道 + 水面反射通道 + Bloom 后处理），
由 `measure.mjs` 劫持 `drawElements / drawArrays / drawElementsInstanced` 实测统计；而画质面板里显示的
`calls` 只等于**最后一次 `render()`**（即主通道），两者口径不同，不能直接比较。

按通道拆解（反射开启 / 关闭的 **A/B 差分**实测，`abPass2.mjs`）：

| 档位 | 反射间隔 | 整帧 Draw Call（反射关） | 整帧 Draw Call（反射开） | 每帧增量 | 折算到「每次反射渲染」 |
|---|---|---|---|---|---|
| Low | —（未开启） | **471** | — | 0 | 0 |
| Medium | —（未开启） | **532** | — | 0 | 0 |
| High | 每 3 帧 | 585 | **717** | +132 | 156.2 × 3 = **+469** |
| Ultra | 每 2 帧 | 585 | **831** | +246 | 240.5 × 2 = **+481** |

> 「反射关」行的 585 与 Low/Medium 的 471/532 不同，是因为这组 A/B 固定在 Ultra 的其它参数下
> （4096 阴影 + Bloom），只切换反射开关，避免多变量混淆。

两条独立测法（按档位实测 vs A/B 差分）交叉验算出同一个数：**每次反射渲染约多提交 470~480 次绘制**，
与主通道的 ~532 次同量级——这正是「镜像相机终于看到了和主视角一样多的物体」的定量证据。

由此可得两个结论：

1. **竹叶单面改交叉双面（植被 +39.7 万三角形）没有增加任何 Draw Call。** Low / Medium 两档未开反射，
   数值与修复前完全一致（471 / 531→532，±1 为分块数抖动）。叶片是烘焙进同一个分块网格的，
   几何形状变化不影响提交次数。
2. **High / Ultra 的 Draw Call 上升全部来自反射通道，是修复的必然结果。** 修复前镜像相机被写成
   单位矩阵（固定在世界原点看向 -Z），视野极窄，几乎剔除了整个场景；修复后镜像相机精确跟随主相机，
   反射里才真正看到「和主视角一样多的物体」。**这个数字上升恰恰证明反射从静态贴图变成了实时渲染**——
   旧数值本身就是 bug 的量化痕迹。

**关于三角形数**：Ultra 7,681,318 高于原版 5,295,032，是因为启用了 4096px 阴影（投射者 = 全部对象）
与实时水面反射的额外渲染通道——这在原版中并不存在，属于**新增画质**而非性能回退。
单就主通道而言，Ultra 为 5,858,496 三角形，与原版 5,295,032 相当（+10.6%，来自竹叶双面化）。

**关键结论**

- Draw Call：整帧合计 **4,347.6 → 471（Low，下降 89.2%）**；即便最高画质 Ultra（含 4096 阴影 + 实时反射
  + Bloom 三个额外通道）也只有 831，仍比原版低 80.9%
- 帧率提升 **67.6%**（35.84 → 60.06~60.10，四档全部锁定 vsync 上限 60 FPS）
- 卡顿改善：1% Low 从 30.0 → 51.0~56.2 FPS（提升 70%~87%）
- 内存下降 **61.5%**（1,545 MB → 595 MB）
- 首屏时间缩短 **62%~70%**（15.2 s → 4.6~5.7 s）
- **场景内容零删减**：6,728 株植被（乔木 6,001 / 竹 727）全部保留，建筑构件 3,832 个全部保留

---

## 二、性能瓶颈定位过程

### 2.1 探针建立

注入 `window.__CZH_PROBE()` 读取 `renderer.info`，并劫持 `drawElements / drawArrays / drawElementsInstanced` 统计每帧真实提交量。

初次测量即暴露矛盾：`scene.children` 仅 6,884 个节点，却产生 4,347 次 Draw Call。

### 2.2 逐层拆解

| 排查步骤 | 发现 |
|---|---|
| 统计 `Mesh` 数量 | 4,460 个独立 Mesh，平均 1 Mesh ≈ 1 Draw Call |
| 检查 `optimizeWillowCrowns()` | 把 1,230 个柳树冠 Group 标记 `noMerge`，导致 **3,748 个树冠子 Mesh 各自独立提交** |
| 检查柳树动画 | 每帧遍历 1,230 个 Group 做 CPU 旋转/缩放，占约 18~20 ms 帧时间 |
| 检查静态合批 | 原版 `batchStaticWorldMeshes()` 存在，但被 `noMerge` 白名单绕过，实际未覆盖植被 |

**根因**：植被（尤其柳树）因"需要摇摆动画"被排除在合批之外，形成"一个树冠 = 一次 Draw Call"的极端碎片化。这是 CPU 提交瓶颈，不是 GPU 瓶颈——GPU 耗时仅 5 ms，而帧时间 27.9 ms。

---

## 三、实施内容

### 3.1 统一配置管理（单一真源）

新增 `CZH` 核心模块，集中定义五档参数：

```
CZH.TIERS / TIER_META / PRESETS / CUSTOM_SPEC / state / perf
```

每档完整包含：`renderScale` `dprCap` `shadows{enabled,mapSize,distance,casters,soft}`
`water{reflection,reflectionRes,reflectionInterval,ripple,octaves,planarBlend}`
`vegetation{density,grass,lodNear,lodMid,billboard,windAmp}` `architecture{lodNear,lodMid,textureSize,anisotropy}`
`aa{mode,samples}` `ao` `ssr` `fog` `particles` `post{bloom,bloomStrength,dof,motionBlur}` `weather`

任何组件不得硬编码画质参数，全部通过 `CZH.state.config` 读取。

| 档位 | renderScale | DPR 上限 | 阴影 | 水面反射 | 植被密度 | 后处理 |
|---|---|---|---|---|---|---|
| Low | 0.72 | 1.0 | 关闭 | 关闭 | 0.42 | 无 |
| Medium | 0.92 | 1.35 | 1024 | 关闭 | 0.70 | 无 |
| High | 1.0 | 1.75 | 2048 | 开 (256) | 0.92 | 泛光 |
| Ultra | 1.15 | 2.0 | 4096 | 开 (512) | 1.0 | 泛光+AO |
| Custom | 用户逐项调节（12 滑块 + 8 开关） | | | | | |

### 3.2 设备性能自动检测

`CZH.detectDevice()` 通过独立 canvas 探测（不污染主渲染器）：

- WebGL / WebGL2 支持、`MAX_TEXTURE_SIZE`、`MAX_SAMPLES`、`MAX_VARYING_VECTORS`
- 扩展：`EXT_disjoint_timer_query(_webgl2)`、`WEBGL_compressed_texture_s3tc/etc/astc`、`OES_texture_float_linear`、`EXT_texture_filter_anisotropic`
- 真实 GPU 型号：`UNMASKED_RENDERER_WEBGL`（而非只看 UA）
- 设备类型：结合 `pointer: coarse` + 触摸能力 + 屏幕短边 + UA 兜底，区分 phone / tablet / laptop / desktop
- 核心数、设备内存、DPR、屏幕方向

`CZH.guessTier()` 综合判定，且**移动设备永不默认 Ultra**（功耗与发热不可控）。

`UI.runCalibration()` 提供 3 秒真实场景实测（非型号猜测）：采样真实帧时间，结合 GPU 类别与 p95 抖动评分给出推荐档位。

### 3.3 大型场景性能优化

**（1）空间分块合批（最大收益项）**

- 按 240 m × 240 m 空间网格 + 材质 + 阴影标志分桶
- 结果：`3832 个源网格 → 456 个建筑分块`，Draw Call 下降一个数量级
- 合批时执行 **NaN/退化三角形清洗**（`sanitized 56 triangles`）：原版个别碎块几何含 NaN 顶点，此前因包围球塌陷被视锥剔除而"侥幸"隐藏，合批后会触发 `computeBoundingSphere` 告警。清洗用同三角形有效顶点均值替换非法顶点，**不删除任何网格**

**（2）植被烘焙 + 索引化合并**

- 登记制：`createTree / createGinkgo / createBamboo` 改为登记参数而非立即建 Mesh
- 按 200 m 分块，重建为 4 类合并网格（trunk / crown / culm / leaf）
- **索引化合并**（position/normal/uv/color + index），相比 `toNonIndexed` 节省 3~5 倍显存
- 材质差异用**顶点色（vertexColors）**承载，避免多材质多 Draw Call
- 结果：`6728 株 → 88 个分块网格，432.2 万三角形，耗时 465 ms`
  （其中竹叶由单面改交叉双面后新增 39.7 万，392.5 万 → 432.2 万）

**（2.5）竹子的立体化（后续修复）**

合批把逐棵建 Mesh 换成「模板 + 顶点色」后，竹子一度退化成平面白纸片。三重根因与修复：

| 根因 | 表现 | 修复 |
|---|---|---|
| 材质丢失 `map` | 镂空叶片贴图被丢掉，`alphaTest 0.05` 对全不透明四边形无效 → 实心白纸 | `buildBambooLeafTexture()` 用 `CanvasTexture` **同步**生成镂空贴图，`alphaTest 0.42`、`transparent: false`（走不透明队列，避免排序跳变） |
| 单面平面几何 | 每簇只有一张 `PlaneGeometry`，转到侧向塌成一条边 | `bambooTwigGeometry()` 两片 90° 交叉合成一个几何体（4 三角形），任意视角都有一片接近正视 |
| 法线全 NaN | 叶片发黑，光照完全失效 | `applyMatrix4()` 需要 Matrix4，误传 Matrix3 会让 `elements[9..15]` 为 `undefined` → 法线全 NaN。改为 `applyMatrix3(nMat)` |

附带改进：
- 竹竿改用独立 `vegCulmMat`（纯竹青 `0x86ad5c`、`roughness 0.48`），不再套树干木纹
- 竿身 9 边圆柱、竹节环加粗加高，分节起伏更清晰
- 竹叶投射**镂空阴影**：r128 的 `WebGLShadowMap.getDepthMaterial()` 只同步 `side/clippingPlanes`，
  不传 `map` 与 `alphaTest`，直接投影会投出方块影。显式挂 `customDepthMaterial`
  （同样的 `map` + `alphaTest 0.42`）后按叶片剪影裁切

**（3）GPU 顶点着色器风动**

- 柳树摇摆从 CPU 逐帧旋转（1,230 次/帧 Group 变换）迁移到顶点着色器
- 通过 `material.onBeforeCompile` 向 `begin_vertex` 注入 `uWindTime / uWindAmp`
- 消除每帧 1,230 次 CPU 变换与矩阵更新

**（4）LOD 系统（LOD0 ~ LOD2）**

- 顶点聚类简化 `decimateGeometry(src, gridDiv)`：顶点吸附到均匀网格中心，删除退化三角形
- 格距按包围盒尺寸自适应：LOD1 = `max(48, size/3.2)`，LOD2 = `max(28, size/6.5)`
- **必须保留 `color` 属性**（否则 `vertexColors` 材质退化为纯黑——这是实际踩到的坑）
- 键值用 21 位/轴精确打包 `(gx*2097152+gy)*2097152+gz`，避免哈希碰撞导致远处顶点错误合并出尖刺
- 简化率不足 8% 时不生成 LOD（避免频繁切几何造成跳变）
- 当前生效：`lodBuilt = 65 块`
- 植被**不做**几何简化（树冠会被聚类塌缩成点），只用视距分级控制

**（5）分区可见性剔除**

- 用**包围盒到相机的最近距离**而非中心距离，避免大分块被整体误剔除
  （这是修复"植被稀疏"问题的关键——曾出现绿色像素占比 8.94% → 2.37% 的视觉回退）
- 每 120 ms 更新一次，避免逐帧 CPU 开销
- 结果：`458 个分块中 545 个在视`（含植被分块常驻）

### 3.4 光照 / 阴影 / 水体分级

**阴影**：`mapSize` 分级（0 / 1024 / 2048 / 4096），`casters` 分三档（none / major / near / all），
`distance` 控制阴影相机覆盖范围，`soft` 控制 PCFSoft。

**水面真实平面反射**（Ultra / High）：

原版水面是**纯程序化着色器**（只做天空色渐变），没有任何反射采样。本次真正接入：

1. **镜像相机**：不能用「直接写镜像矩阵」的做法（详见下方踩坑 1），改为构造**合法右手系相机**：
   位置关于 `y = WATER_Y` 镜像、观察目标点同样镜像、up 向量 y 取反，再 `lookAt`。
2. **投影纹理采样**：`uTexMatrix = biasMatrix · projectionMatrix · matrixWorldInverse`，
   顶点着色器输出 `vReflUv = uTexMatrix * worldPos`，片元做 `xy/w` 透视除法。
3. **裁剪平面**：镜像相机位于水下，会被巨大地面背面遮挡。反射通道内设置
   `renderer.clippingPlanes = [Plane((0,1,0), -(WATER_Y-0.05))]`，渲染后还原。
4. **排除自身**：反射前隐藏所有使用 `waterUniforms` 的网格（否则水面反射自己）。
5. **RT 等比缩放**：按屏幕宽高等比收缩到档位上限（High 512 / Ultra 1024），保持画面比例。
6. **双频噪声扰动 UV** 让倒影随水波扭曲，菲涅尔加权控制强度（`0.12 + fresnel*1.30`，上限 0.88）。
7. 按 `reflectionInterval`（2~3 帧）节流，避免每帧多渲一遍全场景。

**踩坑记录（三个层次，逐层深入）**：

1. **矩阵被 three 覆盖** —— 旧实现只写 `rc.matrixWorld = R·M`。但 `renderer.render()` 内部
   无条件调用 `camera.updateMatrixWorld()`；`matrixAutoUpdate` 为 `true` 时会用
   `position/quaternion/scale`（从未设置，恒为默认值）重建 matrix 并覆盖 matrixWorld。
   结果：镜像相机永远停在原点朝 -Z，反射贴图是与相机位置无关的**固定画面**。
   诊断特征：`reflCam.matrixWorld` 恒为单位阵、`position` 为 `[0,0,0]`。

2. **左手系导致绕序翻转** —— R 的行列式为 -1，`R·M` 是左手系，视锥内三角形绕序被翻转。
   而 r128 的 `state.setMaterial()` 会按「`material.side` + `object.matrixWorld.determinant()`」
   **逐材质**重设 `flipSided`，因此在外面调用 `renderer.state.setFlipSided(true)`
   会被立刻覆盖，**完全无效**。必须改造成右手系相机，而不是靠 flip 技巧。

3. **水下视角被地面遮挡** —— 镜像相机在水面之下，场景地面是一个巨大平面，
   从水下往上看会被地面背面挡住，反射贴图里一半是地面颜色。必须用裁剪平面。

另有一处易错：反射权重必须混入**最终色**，不能先混进 `skyRefl` 再让 `col` 混一次——
那样实际权重变成 `fresnel²`，`fresnel≈0.3` 时只剩 ~9%，倒影淡到几乎不可见。

**RT 编码**：依据 r128 源码核实，取 `sRGBEncoding` 是正确的。
`WebGLPrograms` 中 `outputEncoding = (currentRenderTarget !== null) ? getTextureEncodingFromMap(rt.texture) : renderer.outputEncoding`，
故渲染到 RT 时材质着色器末尾会执行 `linearToSRGB`，写入显示空间颜色；
而 r128 不会为 sRGB 渲染目标启用 `SRGB8_ALPHA8` 硬件格式（`getInternalFormat` 只处理深度/浮点类型），
采样时也不做硬件解码，水面 ShaderMaterial 直接参与显示域混合，正好对齐。

### 3.5 后处理管线（泛光）

自建三段式：Bright Pass → 分离式高斯 Blur(H/V) → Composite。全部在线性域/显示域正确衔接：

**关键修复**：r128 中渲染到 RenderTarget 时 three 仍会执行材质级色调映射与输出编码。
因此**不能**在后处理里重复做 ACES + sRGB 编码——此前同时做两遍导致画面严重发灰发暗
（饱和度从 22% 掉到 9.5%，平均亮度从 155 升到 171）。

现在场景写入 RT 的结果与直出屏幕**逐像素一致**，Composite 只叠加泛光与暗角。

泛光参数经扫描定为 `threshold = 0.92 - strength*0.36`，保证只有真正的高光溢出，
中间调不被抬亮（Ultra 指标：`mean 150.4 / sat 22.9%`，Medium `151.3 / 23.3%`，几乎一致）。

### 3.6 移动端控件去重与桌面端设置入口（后续修复）

**（1）移动端出现两套摇杆**

用户在手机上看到左下角两圈摇杆叠在一起、右下角两套按钮。根因不是 CSS 漏写，而是**内联样式压过了类**：

原版 `setViewMode()` 里有一行

```js
walkControlsEl.style.display = mode === 'walk' ? 'flex' : 'none';
```

它给 `#walk-controls` 写的是**内联样式**。内联样式优先级高于任何选择器（即使 `!important` 之外的类选择器都压不过它），
所以启动时虽然 `hidden` 类让面板不显示，一旦切到「步行 / 飞行」，面板就被强制打开。
此时新增的 `cz-mobile-hud` 也在显示，两个摇杆都绑到同一个 `joy` 对象，于是互相打架。

**修复**：在触控设备下用 `display: none !important` 硬隐藏原版面板（含轿车 / 游船控制条）。
`!important` 才能压过内联样式——这是本问题的关键，普通 `display:none` 完全无效。

```css
body.cz-touch #walk-controls { display: none !important; }
body.cz-touch #car-controls,
body.cz-touch #boat-controls { display: none !important; }
```

**隐藏面板不能让功能一起消失**。原版面板承载了「移速滑杆」与「飞行下降」，
这些能力当时只存在于该面板的内联事件里（`holdUp / holdDown` 是闭包内变量，未导出）。
因此补了三件事：

| 补充项 | 做法 |
|---|---|
| 移速 | 桥接层新增 `eng.getSpeed / eng.setSpeed`，移动端按钮 28→56→100→4→12 循环，并反向同步桌面滑杆 |
| 下降 | 桥接层新增 `eng.setHoldDown`，移动端新增 ⬇️ 按钮，仅飞行模式显示 |
| 上升 | 原代码 `typeof setHoldUp === 'function'` 永远为 false（该函数根本不存在），导致按住上升一直失效；改为 `eng.setHoldUp` |

**（2）飞行态残留**

`setViewMode('aerial')` 并**不重置** `player.flyMode`。若 UI 只看 `player.flyMode` 判断，
从飞行切回鸟瞰后「飞行」按钮仍高亮、「下降」按钮仍显示。改为以 `viewMode === 'walk' && player.flyMode`
双重判定，并在 `setViewMode()` 与 `setFlyMode()` 两处出口都回调同步函数，
覆盖「移动按钮 / 移动菜单 / 桌面面板 / 快捷键 F」四条入口。

**（3）桌面端找不到画质与性能入口**

原实现把 ⚙ 画质、📊 性能两个入口只放进了移动 HUD（`cz-mobile-hud`），
而该容器在桌面被 `display:none` 隐藏，于是 PC 用户完全无处打开画质设置。
**修复**：在顶栏 🏷️🔇 之后插入 ⚙ / 📊 两个按钮，复用同一套 `openSheet()` / `togglePerf()`，
不新增任何配置逻辑；📊 按钮加 `.on` 高亮与 `CZH.state.showPerf` 双向同步，让用户知道面板从哪关。

### 3.7 动态画质优化（滞回 + 冷却）

- **中位数帧时间**作为判据（而非均值）：均值会被单次 GC / LOD 构建 / 纹理上传的长帧严重污染
- 启动预热 6 秒内不参与判断（着色器编译期必然卡顿）
- LOD 后台构建期间（`decimBusy`）不判断
- 页面不可见时不判断
- 冷却 4.5 s，降档要求连续 2~3 个窗口，升档要求连续 5 个窗口
- 降级顺序：**渲染分辨率优先**（0.1 步进到 0.62/0.55 地板）→ 阴影 → 水面反射 → 粒子 → 泛光

**踩坑记录**：早期用 500 ms 粗粒度 FPS 平均值 + EMA 平滑，导致 RTX 5060 在 60 FPS 满帧下
仍被误降到 0.72 倍分辨率。改为逐帧真实间隔采样 + 中位数判据后，`scaleOverride` 稳定为 `null`。

### 3.8 移动端专项适配

**设备识别**：不只靠 UA。`pointer: coarse` + `ontouchstart` + `maxTouchPoints` + 屏幕短边综合判定，
UA 仅作兜底。`body` 挂载 `cz-touch / cz-mobile / cz-phone / cz-tablet / cz-portrait / cz-landscape`。

**响应式**：支持 16:9 / 16:10 / 21:9 / 4:3 / 3:2 / 9:16 / 19.5:9 / 20:9，
`camera.aspect = vw/vh` 实时重算，**不拉伸画面**。

**竖屏 FOV 补偿**：`fov = min(74, 58 / max(0.62, ratio*1.35))`，避免竖屏垂直视野过窄。

**横竖屏切换**：监听 `resize` + `orientationchange`（延迟 220 ms）+ `visualViewport.resize`。
重算 aspect / DPR / 后处理 RT / 摇杆位置，**保留玩家位置与相机状态，不重载、不黑屏**。
实测：竖屏 `431×934` → 横屏 `934×431` → 竖屏 `431×934`，植被与 LOD 数据未重建。

**虚拟摇杆**：`#cz-joystick` 圆形摇杆，`setPointerCapture` 保证手指移出边界仍持续跟踪，
死区 0.12，写入与原版一致的 `joy.x / joy.y` 契约（`joy.y` 正为前进）。

**触控视角**：单指旋转（`applyLookDelta`），双指 `Map` 追踪做缩放/调速，Pointer Events 统一。

**移动端 HUD**：顶栏（品牌 + 场景名 + FPS + 画质 + 性能）、左下摇杆、右下动作区（飞行 / 视角 / 跳跃 / 奔跑）、
底部提示条。所有按钮 ≥ 44×44 px 触控热区，**不依赖 Hover**。

**安全区与动态视口**：`env(safe-area-inset-*)` + `--vh` 变量 + `dvh`，应对 iOS 地址栏伸缩与刘海屏。

**移动端默认档位**：实测识别为 `phone` → 落入 `medium`，不会自动选 Ultra；点选 Ultra 强制弹风险提示。

**修复的移动端布局缺陷**：
1. 景点标签在 390 px 宽屏被压成**逐字竖排**（缺少 `white-space: nowrap`）→ 已修
2. 十几个景点标签在竖屏**互相叠压糊满画面** → 实现屏幕空间防重叠 + 按屏幕面积自适应密度（竖屏上限 7 个）+ 边界裁剪
3. 桌面 `<header>` 在移动端仍占 56 px 且盖住标题 → 移动端隐藏，品牌信息移入 HUD 顶栏

### 3.9 内存与资源管理

- **不重建 Renderer**：切档只调 `setPixelRatio` / `shadowMap` / 材质参数，Renderer 实例唯一
- 几何体缓存复用：`toRemove` 后统一 `dispose()`，避免合批中途泄漏
- 纹理复用：按 `material.uuid` 去重，`Set` 防止重复遍历
- 事件与定时器清理：`toastTimer` 单例、`requestIdleCallback` 分片构建
- 反射 RT 与后处理 RT 在尺寸不变时**复用**，不重复创建

**内存长跑测试**（2.5 分钟，28 轮，每轮切换档位 + 天气 + 昼夜 + 视角）：

| 指标 | 前 3 轮均值 | 后 3 轮均值 | 结论 |
|---|---|---|---|
| JS 堆 | 554.6 MB | 499.2 MB | **-10.0%，无泄漏** |
| 纹理 | 64.3 | 70.0 | 收敛稳定 |
| 几何体 | 588.7 | 676.0 | 收敛稳定（见下） |
| Shader 程序 | 55.0 | 56.0 | 稳定 |

几何体增长经构造劫持验证：**新建几何体总数始终为 7000，未增加**。
增长来自"首次进入视锥的几何体按需上传 GPU"，属正常行为，且在 10 轮后完全稳定。

### 3.10 WebGL 上下文丢失与恢复

`webglcontextlost` 必须 `preventDefault()` 浏览器才会触发 restore。

恢复流程 `rebuildGPUResources()`：
1. dispose 并置空全部自定义 RenderTarget（`sceneRT / brightRT / blurRT / reflectRT`）
2. 重置后处理材质（旧 `ShaderMaterial` 持有失效 program）
3. 强制 616 个材质 `needsUpdate = true` + 纹理 `needsUpdate = true`
4. 重建渲染器尺寸、重新 `applyQuality`、重算阴影贴图

**实测**：`loseContext()` → 画面冻结 → `restoreContext()` → `ctx: RESTORED (#1)` / `rebuilt 616 materials, post=true` → **场景完整恢复，60 FPS**。

另监听 `visibilitychange`，从后台返回时若检测到上下文异常做一次自愈。

### 3.11 性能监控面板

`F9`（或 `Ctrl+\``）切换，普通用户默认隐藏。

全部数据来自真实测量，**无任何模拟值**：

| 分类 | 指标 |
|---|---|
| 帧率 | FPS、帧时间、1% Low、刷新率（实测 rAF 间隔） |
| 耗时 | CPU 主线程（JS 逻辑 + 提交渲染命令）、GPU 耗时（`EXT_disjoint_timer_query_webgl2` 异步查询） |
| 提交 | Draw Calls、三角形、活跃对象 / 实例数 |
| 资源 | 纹理数、几何体数、Shader 程序数 |
| 渲染 | 渲染分辨率、渲染比例 × DPR |
| 状态 | 画质档位、设备类型、屏幕方向、LOD 分块（已构建 / 在视）、WebGL 版本、上下文状态 |

实测读数示例：`60 FPS / 16.6 ms / 1% Low 54 fps / CPU 1.25 ms / GPU 5.05 ms / 589 calls / 5.29M tris / 606 对象 / 63 纹理 / 497 几何 / 28 程序 / 1839×1035 / 1.15× / 超高画质 / 桌面电脑·横 / 65 块·在视 545 / WebGL2·ANGLE / 上下文正常 / 60 Hz`

### 3.12 画质设置界面

`F10` 或点击设置入口打开抽屉（桌面右侧滑入 / 移动端底部弹出）。

内容：设备信息（GPU 型号 + 浏览器 + 系统 + 设备类型）、推荐档位、**开始检测**（3 秒真实实测）、
五档卡片（Ultra 带 `2K/4K` 角标）、Ultra 风险说明、自动优化开关、动态分辨率开关、
实时状态（当前帧率 / 渲染分辨率 / 屏幕方向）、Custom 12 项滑块 + 8 个效果开关、恢复默认 / 完成。

设置通过 `localStorage`（`czh.quality.v1`）持久化，`CZH.boot()` 在渲染器创建**之前**恢复档位——
因为档位决定 `dprCap` / `antialias` 等渲染器配置。

### 3.13 健壮性

- **CDN 兜底**：Three.js 主源（cdnjs）失败时，同步 XHR 依次尝试 unpkg / jsdelivr / 360 CDN；
  全部失败给出可读错误提示，而不是白屏
- **NaN 几何清洗**：合批阶段替换非法顶点，消除 `computeBoundingSphere` 告警
- **反射通道无效几何排除**：镜像视角会看到直出时被剔除的网格，首次反射时扫描一次并缓存

---

## 四、验收结果

| 验收项 | 结果 |
|---|---|
| 五档画质（含真正独立的 Ultra 与 Custom） | ✅ 参数完全独立，非简单缩放 |
| 统一配置管理，无散落硬编码 | ✅ 全部集中于 `CZH.PRESETS` |
| 设备性能自动检测（WebGL/扩展/DPR/核心数/GPU/设备类型） | ✅ 独立 canvas 探测 |
| 自动推荐（移动端不推荐 Ultra） | ✅ `guessTier` + `boot` |
| 动态画质优化（滞回 + 冷却 + 分辨率优先） | ✅ 中位数判据，无误降 |
| LOD 分块 | ✅ `lodBuilt = 65` |
| InstancedMesh | ✅ 保留原有 8 个实例网格 |
| 视锥/视距剔除 | ✅ 分区可见性，545/458 在视 |
| 纹理按档位（各向异性/过滤） | ✅ |
| 阴影分级（尺寸/投射者/距离） | ✅ 0/1024/2048/4096 |
| 水体分级（真实平面反射 + 节流 + 分档分辨率） | ✅ 新增，原版无反射 |
| 移动端设备识别（非仅 UA） | ✅ |
| 响应式多比例，不拉伸 | ✅ aspect 实时重算 |
| 横竖屏切换保留状态、不重载不黑屏 | ✅ 实测通过 |
| 虚拟摇杆 + 触控视角（Pointer Events） | ✅ |
| 移动端 UI（触控尺寸、无 Hover） | ✅ |
| 安全区 / 动态视口 | ✅ `env()` + `--vh` + `dvh` |
| WebGL 上下文丢失恢复 | ✅ 实测恢复完整场景 |
| 内存无泄漏 | ✅ 长跑 JS 堆 -10%，GPU 资源收敛 |
| 性能面板（真实数据，无模拟） | ✅ 含真实 GPU 计时 |
| 画质界面（Ultra 提示、本地保存） | ✅ |
| 场景内容零删减 | ✅ 6,728 株植被 / 3,832 构件全保留 |
| 控制台零错误零告警 | ✅ |

### 追加验收：竹子立体化 + 水面实时反射

| 验收项 | 结果 |
|---|---|
| 竹叶具备镂空叶片剪影（非实心纸片） | ✅ canvas 生成镂空贴图 + `alphaTest 0.42` |
| 竹叶具有体积与空间层次（非单面平面） | ✅ 每簇双片 90° 交叉，任意视角可读 |
| 竹叶法线有效、光照正确 | ✅ 修复 `applyMatrix3/applyMatrix4` 混用导致的 NaN |
| 竹叶随水波/风轻摆 | ✅ GPU 顶点着色器风场 |
| 竹竿青翠分节（非树干木纹） | ✅ 独立 `vegCulmMat` + 9 边圆柱 + 竹节环 |
| 竹叶投射镂空阴影（非方块影） | ✅ `customDepthMaterial` |
| 水面反射随相机实时更新 | ✅ 镜像相机逐帧精确镜像（主相机 `y=2.4 → 镜像相机 y=-2.0`） |
| 反射内容正确（对岸建筑/树木倒影） | ✅ 低角度实测可辨岸线竹林倒影；开/关 A/B 像素差分 3.01~3.07 |
| 倒影随水波扭曲（非贴纸） | ✅ 噪声扰动 UV + 法线投影 |
| 反射不被地面/自身遮挡污染 | ✅ 裁剪平面 `Plane((0,1,0), -(WATER_Y-0.05))` + 排除水面网格 |
| 反射贴图不变形 | ✅ 按屏幕等比缩放（1024×639） |
| 性能无退化 | ✅ Ultra 60.10 FPS / p99 19.6ms（植被 +39.7 万三角形，Draw Call 增量全在反射通道） |
| 反射通道成本可量化 | ✅ A/B 差分：每次反射渲染约多提交 470~480 次绘制，与主通道同量级 |

### 追加验收：移动端控件去重 + 桌面端设置入口

用户实测反馈两处交互缺陷，修复后验收：

| 验收项 | 结果 |
|---|---|
| 移动端只出现一套摇杆 | ✅ 原版 `#walk-controls` 在触控设备下 `display: none !important` |
| 切「步行 / 飞行」后不再出现第二套控件 | ✅ 用 `!important` 压过 `setViewMode()` 写入的内联 `display: flex` |
| 移动端仍能行走 | ✅ 摇杆前推 1.6 s，相机位移 43.8 m |
| 移动端仍能上升 | ✅ 按住 2.5 s，相机 y `1.9 → 33.16` |
| 移动端补齐「下降」 | ✅ 按住 1.5 s，相机 y `72.36 → 30.36`；松开立即停止（漂移 0） |
| 「下降」仅在飞行模式显示 | ✅ 步行隐藏 / 飞行显示 / 切回鸟瞰自动隐藏 |
| 移动端补齐移速切换 | ✅ 28→56→100→4→12 m/s 循环，并与桌面滑杆双向同步 |
| 切模式后飞行态不残留 | ✅ 飞行→鸟瞰后按钮取消高亮、下降隐藏（`setViewMode` 不重置 `flyMode`，故以 `viewMode` 为准判定） |
| 桌面端右上角有画质入口 | ✅ 顶栏新增 ⚙，点击打开「画质与性能」面板 |
| 桌面端右上角有性能入口 | ✅ 顶栏新增 📊，开关正常且按钮高亮同步 `showPerf` |
| 桌面端不出现移动 HUD | ✅ `body:not(.cz-touch) #cz-mobile-hud { display: none }` |
| 移动端不出现桌面顶栏 | ✅ `body.cz-touch header.ui-chrome { display: none }` |
| 横屏/窄横屏不溢出 | ✅ 844×390 实测：摇杆与按钮区均在视口内、互不重叠 |
| 性能无退化 | ✅ Ultra 60.06 FPS / p99 21.7ms / 整帧 831 draws（与修复前一致） |

---

## 五、未实施项与原因（如实说明）

| 项 | 状态 | 原因 |
|---|---|---|
| KTX2 / Basis 纹理压缩 | 未实施 | 原纹理为内嵌 base64 JPEG（705 KB）。KTX2 需要外部 `.ktx2` 文件 + Basis Transcoder（wasm + js，约 300 KB），与"单文件可直接双击打开"的交付形态冲突。若改为多文件分发，建议优先实施，预计纹理体积再降 40~60% |
| 遮挡剔除（Occlusion Culling） | 未实施 | 园林为开阔水景 + 低层殿宇，遮挡关系稀疏，硬件遮挡查询的收益低于其同步开销（`readPixels` 阻塞管线）。主通道 Draw Call 已降至 ~532，瓶颈不在此 |
| 分区流式加载 | 部分实施 | 已实现**分区可见性剔除**（分块级视锥/视距判定）。未做按需 `dispose` 卸载，因为全园半径仅 880 m，所有分块常驻内存的代价（几何体约 676 个）远低于反复加载/卸载的卡顿风险与复杂度 |
| Custom 参数落到 GPU 的部分（如 `terrainDetail`） | 部分生效 | `terrainDetail` / `wetness` 等预留参数已在配置结构中定义，但原场景地形生成函数不接受该输入，需改动地形生成器才能生效 |

---

## 六、可调参数速查

浏览器控制台：

```js
// 切档
CZH.engine.UI.setTier('low' | 'medium' | 'high' | 'ultra' | 'custom')

// 单参数微调（自动进入 custom 档并实时生效）
CZH.engine.UI.setCustom('vegetation.density', 0.5)
CZH.engine.UI.setCustom('shadows.mapSize', 2048)
CZH.engine.UI.setCustom('water.reflectionRes', 512)

// 实时诊断
__CZH_PROBE()      // 渲染统计快照
__CZH_STATE()      // 相机/玩家/摇杆/档位完整状态
CZH.engine.E.gpuTime.value   // 真实 GPU 耗时 (ms)

// 打开面板
CZH.engine.UI.openSheet()    // 画质设置
CZH.engine.UI.togglePerf()   // 性能面板
```

---

## 七、构建说明

源文件 `src.html`（原始只读副本）+ `build.mjs`（17 处精确标记替换）+ `parts/`（7 个模块）→
输出单文件 `中南海数字孪生项目园林漫游.html`。

```
node build.mjs
```

每个替换点均带命中校验，任一标记失配即抛错中止，保证可重复构建。
