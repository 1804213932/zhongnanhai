import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('.');
const SRC = path.join(ROOT, 'src.html');
const OUT = path.join(ROOT, '中南海数字孪生项目园林漫游.html');
const P = (f) => fs.readFileSync(path.join(ROOT, 'parts', f), 'utf8');

let html = fs.readFileSync(SRC, 'utf8');
const report = [];
function rep(name, from, to, optional) {
  if (!html.includes(from)) {
    if (optional) { report.push(`SKIP  ${name}`); return; }
    throw new Error(`MISS  ${name}`);
  }
  const n = html.split(from).length - 1;
  html = html.replace(from, to);
  report.push(`OK    ${name} (${n} hit${n > 1 ? 's' : ''})`);
}

/* ============================================================
   1. CSS 注入
   ============================================================ */
rep('css',
  '    #btn-exit-pure:active { transform: scale(0.97); }\n  </style>',
  '    #btn-exit-pure:active { transform: scale(0.97); }\n\n' + P('10-perf.css') + '\n  </style>');

/* ============================================================
   2. 核心模块注入（在 <script> 起始，主逻辑之前）
   ============================================================ */
rep('core',
  '<script>\nwindow.addEventListener(\'DOMContentLoaded\', () => {',
  `<script>\n/* ---------- 画质体系核心（独立于场景闭包） ---------- */\n${P('20-czh-core.js')}\n</script>\n\n<script>\nwindow.addEventListener('DOMContentLoaded', () => {\n  /* ---------- 场景闭包前置声明：供早期构建阶段调用 ---------- */\n  const eng = (CZH.engine = {});\n  // 设备能力初判 + 本地存档恢复（必须早于渲染器创建：档位决定渲染器配置）\n  CZH.boot();
  /* 植被登记表与登记接口。
     原先这段是硬编码在 build.mjs 里的字符串副本，同时 parts/15-veg-early.js
     也存着一份同源代码 —— 两份会静默分叉：改了文件、构建产物却没变。
     改为直接引用分片文件，单一真源。 */
${P('15-veg-early.js')}
`);

/* ============================================================
   3. 渲染器初始化 → 由画质系统接管
   ============================================================ */
rep('renderer-init',
`  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  const _isLowSpec = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
  const _maxDpr = _isLowSpec ? 1.25 : 1.5;
  let _currentDpr = Math.min(window.devicePixelRatio || 1, _maxDpr);
  renderer.setPixelRatio(_currentDpr);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;
  container.appendChild(renderer.domElement);`,
`  // 抗锯齿由画质档位决定（Low 关闭 MSAA 以节省带宽）
  const _aaOn = CZH.state.config.aa.mode !== 'off';
  const renderer = new THREE.WebGLRenderer({
    antialias: _aaOn,
    powerPreference: 'high-performance',
    alpha: false,
    stencil: false,
    depth: true,
    preserveDrawingBuffer: false
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;
  // 保持原始线性输出管线（与原版视觉一致）；Ultra 的对比度提升在后处理合成阶段完成
  renderer.info.autoReset = false;
  container.appendChild(renderer.domElement);`);

/* ============================================================
   4. 树木 / 银杏 / 竹子：改为登记式（不建 Mesh）
   ============================================================ */
rep('createTree',
`  const willowCrowns = [];
  function createTree(x, z, type = 'willow', baseY = 0.0) {
    const g = new THREE.Group();
    const seed = Math.abs(Math.sin(x * 0.13 + z * 0.07));
    const scaleVar = 0.86 + seed * 0.34;
    if (type === 'willow') {`,
`  // 植被不再逐棵建 Mesh：统一登记后按 200m 空间分块烘焙为合批网格（内容零删减）
  const willowCrowns = [];
  let _vegRegistered = 0;
  function createTree(x, z, type = 'willow', baseY = 0.0) {
    _vegRegistered++;
    if (typeof eng.registerTree === 'function') { eng.registerTree(x, z, type, baseY); return; }
    const g = new THREE.Group();
    const seed = Math.abs(Math.sin(x * 0.13 + z * 0.07));
    const scaleVar = 0.86 + seed * 0.34;
    if (type === 'willow') {`);

rep('createGinkgo',
`  function createGinkgo(x, z) {
    const g = new THREE.Group();`,
`  function createGinkgo(x, z) {
    _vegRegistered++;
    if (typeof eng.registerGinkgo === 'function') { eng.registerGinkgo(x, z); return; }
    const g = new THREE.Group();`);

rep('createBamboo',
`  function createBamboo(x, z) {
    const g = new THREE.Group();`,
`  function createBamboo(x, z) {
    _vegRegistered++;
    if (typeof eng.registerBamboo === 'function') { eng.registerBamboo(x, z); return; }
    const g = new THREE.Group();`);

/* ============================================================
   5. 柳树逐帧旋转 → GPU 风动着色器（移除 CPU 每帧 1230 次变换）
   ============================================================ */
rep('willow-anim',
`    willowCrowns.forEach((c, idx) => {
      c.rotation.z = Math.sin(elapsed * 1.3 * windBoost + idx) * 0.045 * windBoost;
    });`,
`    // 柳树摆动已迁移至顶点着色器（GPU），此处不再逐帧修改 CPU 变换矩阵`);

/* ============================================================
   6. 主渲染循环：接管渲染与性能采样
   ============================================================ */
rep('render-call',
`    {
      const sig = miniSignature();
      const nowMs = elapsed * 1000;
      const changed = sig !== _miniSig;
      if (changed) { _miniSig = sig; _miniDirty = true; }
      if (_miniDirty || nowMs - _miniLastMs >= MINI_REDRAW_MS) {
        const mb = document.getElementById('minimap-box');
        if (mb) {
          const r = mb.getBoundingClientRect();
          const hidden = mb.classList.contains('hidden')
            || getComputedStyle(mb).display === 'none'
            || r.width < 8 || r.height < 8;
          if (!hidden) {
            drawMinimap();
            _miniDirty = false;
            _miniLastMs = nowMs;
          }
        }
      }
    }

    renderer.render(scene, camera);
  }`,
`    {
      const sig = miniSignature();
      const nowMs = elapsed * 1000;
      const changed = sig !== _miniSig;
      if (changed) { _miniSig = sig; _miniDirty = true; }
      if (_miniDirty || nowMs - _miniLastMs >= MINI_REDRAW_MS) {
        const mb = document.getElementById('minimap-box');
        if (mb) {
          const r = mb.getBoundingClientRect();
          const hidden = mb.classList.contains('hidden')
            || getComputedStyle(mb).display === 'none'
            || r.width < 8 || r.height < 8;
          if (!hidden) {
            drawMinimap();
            _miniDirty = false;
            _miniLastMs = nowMs;
          }
        }
      }
    }

    // ---- 性能采样：按真实帧间隔逐帧采集（不依赖 500ms 的粗略 FPS 统计）----
    if (typeof CZH !== 'undefined' && CZH.perf && CZH.perf.push) {
      const _nowMs = performance.now();
      const _dtMs = _nowMs - (CZH.perf._lastFrameMs || _nowMs);
      CZH.perf._lastFrameMs = _nowMs;
      // 丢弃首帧、切档/切后台造成的异常间隔（> 500ms 视为暂停而非卡顿）
      if (_dtMs > 0 && _dtMs < 500) CZH.perf.push(_dtMs, 0);
    }

    // ---- 画质系统每帧调度（LOD / 反射 / 自动调优）----
    if (typeof eng.frame === 'function') eng.frame(dt, nowPerf);
    // ---- 实际渲染：支持后处理管线 / 平面反射 ----
    renderer.info.reset();
    // CPU 计时开始：包含 LOD 判定、反射、post 合成等全部 JS 工作
    if (typeof eng.markCpuStart === 'function') eng.markCpuStart();
    if (typeof E !== 'undefined' && E.gpuTime) E.gpuTime.begin();
    if (typeof eng.renderFrame === 'function') eng.renderFrame();
    else renderer.render(scene, camera);
    if (typeof E !== 'undefined' && E.gpuTime) E.gpuTime.end();
    if (typeof eng.markCpuEnd === 'function') eng.markCpuEnd();
  }`);

/* ============================================================
   7. 旧自动降 DPR 逻辑 → 交给统一自动优化器
   ============================================================ */
rep('old-dpr',
`      if (fps < 24) {
        _lowFpsStreak++;
        _highFpsStreak = 0;
        if (_lowFpsStreak >= 3 && _currentDpr > 1.0) {
          _currentDpr = Math.max(1.0, Number((_currentDpr - 0.15).toFixed(2)));
          renderer.setPixelRatio(_currentDpr);
          _lowFpsStreak = 0;
        }
      } else if (fps > 48) {
        _highFpsStreak++;
        _lowFpsStreak = 0;
        if (_highFpsStreak >= 6 && _currentDpr < _maxDpr) {
          _currentDpr = Math.min(_maxDpr, Number((_currentDpr + 0.1).toFixed(2)));
          renderer.setPixelRatio(_currentDpr);
          _highFpsStreak = 0;
        }
      } else {
        _lowFpsStreak = 0;
        _highFpsStreak = 0;
      }
      fpsFrames = 0;
      fpsLast = nowPerf;`,
`      // 动态分辨率由 CZH 统一自动优化器处理（带滞回与冷却），此处只做数据上报
      fpsFrames = 0;
      fpsLast = nowPerf;`);

/* ============================================================
   8. FPS 上报 → 移动端 HUD
   ============================================================ */
rep('fps-hud',
`      const fps = Math.round((fpsFrames * 1000) / (nowPerf - fpsLast));
      if (fpsReadout) fpsReadout.textContent = \`• \${fps} FPS\`;`,
`      const fps = Math.round((fpsFrames * 1000) / (nowPerf - fpsLast));
      if (fpsReadout) fpsReadout.textContent = \`• \${fps} FPS\`;
      const mf = document.getElementById('cz-m-fps');
      if (mf) mf.textContent = fps;
      if (CZH.perf._frameAcc === undefined) CZH.perf._frameAcc = 0;
      CZH.perf.drawCalls = renderer.info.render.calls;
      CZH.perf.triangles = renderer.info.render.triangles;`);

/* ============================================================
   9. resize → 统一适配（含竖屏 FOV 补偿、DPR、后处理 RT）
   ============================================================ */
rep('resize',
`  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });`,
`  // resize / 横竖屏切换统一由 CZH.UI 处理：重算 aspect、竖屏 FOV 补偿、
  // DPR、后处理 RenderTarget、摇杆位置，并保留玩家位置与相机控制状态
  if (typeof UI !== 'undefined' && UI.onResize) UI.onResize();
  window.addEventListener('resize', () => { if (typeof UI !== 'undefined' && UI.onResize) UI.onResize(); });`);

/* ============================================================
   9.5 景点标签：移动端密度控制 + 屏幕空间防重叠
   ============================================================ */
rep('label-layout',
`    if ((_frameCount & 1) === 0 && showLabels && !document.body.classList.contains('ui-hidden')) {
      const w = window.innerWidth, h = window.innerHeight;
      for (let i = 0; i < LANDMARKS.length; i++) {
        const lm = LANDMARKS[i];
        const el = labelElements[lm.id];
        _projVec.set(lm.pos.x, 22, lm.pos.z);
        const dist = _projVec.distanceTo(camera.position);
        _projVec.project(camera);
        if (_projVec.z > 1 || dist > 1250) {
          if (el.style.opacity !== '0') {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          }
        } else {
          const sx = (_projVec.x * 0.5 + 0.5) * w;
          const sy = (-_projVec.y * 0.5 + 0.5) * h;
          el.style.left = \`\${sx}px\`;
          el.style.top = \`\${sy}px\`;
          el.style.opacity = dist < 700 ? '1' : '0.7';
          el.style.pointerEvents = 'auto';
        }
      }
    }`,
P('45-labels.js'));

/* ============================================================
   9.6 静态合批几何清洗：剔除 NaN/Inf 顶点
       原版个别碎块几何含 NaN 顶点，因包围球塌陷被视锥剔除而侥幸躲过；
       合批后整体包围球失效，会在渲染时触发 computeBoundingSphere 警告。
       这里在顶点写入阶段把非法顶点替换为该三角形的「有效顶点均值」，
       既不删除任何网格，也保证包围球有效。
   ============================================================ */
rep('merge-sanitize',
`    for (let i = 0; i < nonIndexed.length; i++) {
      const g = nonIndexed[i];
      const p = g.attributes.position.array;
      const n = g.attributes.normal.array;
      const u = g.attributes.uv.array;
      const cnt = g.attributes.position.count;
      posOut.set(p, vOff * 3);
      normOut.set(n, vOff * 3);
      uvOut.set(u, vOff * 2);
      vOff += cnt;
      g.dispose();
    }`,
`    let sanitized = 0;
    for (let i = 0; i < nonIndexed.length; i++) {
      const g = nonIndexed[i];
      const p = g.attributes.position.array;
      const n = g.attributes.normal.array;
      const u = g.attributes.uv.array;
      const cnt = g.attributes.position.count;
      // 逐个三角形检查：若某顶点坐标非法，用同三角形其余有效顶点的均值替换
      for (let t = 0; t + 2 < cnt; t += 3) {
        const a = (t * 3), b = (t + 1) * 3, c = (t + 2) * 3;
        const okA = isFinite(p[a]) && isFinite(p[a + 1]) && isFinite(p[a + 2]);
        const okB = isFinite(p[b]) && isFinite(p[b + 1]) && isFinite(p[b + 2]);
        const okC = isFinite(p[c]) && isFinite(p[c + 1]) && isFinite(p[c + 2]);
        if (okA && okB && okC) continue;
        // 收集有效顶点
        const vs = [];
        if (okA) vs.push(a); if (okB) vs.push(b); if (okC) vs.push(c);
        if (vs.length === 0) {
          // 整个三角形都无效：压成一个退化点（渲染不可见，但包围球有效）
          p[a] = p[a + 1] = p[a + 2] = 0;
          p[b] = p[b + 1] = p[b + 2] = 0;
          p[c] = p[c + 1] = p[c + 2] = 0;
        } else {
          let mx = 0, my = 0, mz = 0;
          for (let k = 0; k < vs.length; k++) { mx += p[vs[k]]; my += p[vs[k] + 1]; mz += p[vs[k] + 2]; }
          mx /= vs.length; my /= vs.length; mz /= vs.length;
          if (!okA) { p[a] = mx; p[a + 1] = my; p[a + 2] = mz; }
          if (!okB) { p[b] = mx; p[b + 1] = my; p[b + 2] = mz; }
          if (!okC) { p[c] = mx; p[c + 1] = my; p[c + 2] = mz; }
        }
        sanitized++;
      }
      posOut.set(p, vOff * 3);
      normOut.set(n, vOff * 3);
      uvOut.set(u, vOff * 2);
      vOff += cnt;
      g.dispose();
    }
    if (sanitized && window.__CZH_LOG) window.__CZH_LOG('batch: sanitized ' + sanitized + ' NaN/degenerate triangles');
    mergedSanitized += sanitized;`);

/* ============================================================
   9.65 水面平面反射：真正接入水面着色器
        原水面是纯程序化着色器（天空色渐变），没有任何反射采样；
        此处注入 uReflection 贴图与 uUseReflection 开关，并用菲涅尔混合。
   ============================================================ */
// 1) uniforms 增加反射相关项
rep('water-uniforms',
`  const waterUniforms = {
    uTime: { value: 0 },`,
`  const waterUniforms = {
    uTime: { value: 0 },
    // 平面反射（High/Ultra 开启）：镜像相机渲染结果 + 投影纹理矩阵
    uReflection: { value: null },
    uUseReflection: { value: 0 },
    uReflectionStrength: { value: 1.0 },
    uTexMatrix: { value: new THREE.Matrix4() },
    uResolution: { value: new THREE.Vector2(1, 1) },`);

// 2) 顶点着色器：用投影纹理矩阵把水面顶点映射到镜像相机的裁剪空间
//    这是 three.js 官方 Reflector 的等价做法。
//    投影纹理由「水面顶点 × 镜像相机 VP 矩阵」算出，自洽且与相机朝向无关。
//    注意：镜像相机必须是合法右手系（见 updateReflection），
//    否则三角形绕序翻转，背面剔除会把正面的几何全部剔掉。
rep('water-vert',
`    vertexShader: \`
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    \`,`,
`    vertexShader: \`
      uniform mat4 uTexMatrix;
      varying vec3 vWorldPos;
      varying vec4 vReflUv;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        // 投影纹理坐标（齐次）：由镜像相机的 view 矩阵与水面世界坐标直接相乘
        vReflUv = uTexMatrix * wp;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    \`,`);

// 3) fragment shader 声明
rep('water-frag-decl',
`      uniform float uFogDensity;
      varying vec3 vWorldPos;`,
`      uniform float uFogDensity;
      uniform sampler2D uReflection;
      uniform float uUseReflection;
      uniform float uReflectionStrength;
      varying vec3 vWorldPos;
      varying vec4 vReflUv;`);

// 4) 合成阶段接入反射
rep('water-frag-reflect',
`        // 柔和天光倒影
        vec3 R = reflect(-V, N);
        float skyFactor = clamp(R.y * 1.15, 0.0, 1.0);
        vec3 skyRefl = mix(uSkyBot, uSkyTop, skyFactor);
        vec3 col = mix(baseWater, skyRefl, fresnel);`,
`        // 柔和天光倒影
        vec3 R = reflect(-V, N);
        float skyFactor = clamp(R.y * 1.15, 0.0, 1.0);
        vec3 skyRefl = mix(uSkyBot, uSkyTop, skyFactor);
        vec3 col = mix(baseWater, skyRefl, fresnel);

        /* 平面反射：投影纹理采样镜像相机的渲染结果。
           注意必须直接混入【最终色 col】，不能先混进 skyRefl 再让 col 混一次：
           那样反射的实际权重会变成 fresnel²（乘两遍），
           fresnel≈0.3 时只剩下 ~9%，倒影淡到几乎看不见。 */
        if (uUseReflection > 0.5 && vReflUv.w > 0.0001) {
          vec2 ruv = vReflUv.xy / vReflUv.w;
          vec2 baseUv = ruv;
          // 波纹扰动：两个不同频率的噪声叠加，幅度随距离衰减。
          // 扰动沿"屏幕切向 + 法线投影"合成，避免规则拉伸感。
          float rippleAmp = 0.0060 * distFade * uReflectionStrength;
          float nA = snoise(vWorldPos.xz * 0.18 + vec2(t * 0.22, -t * 0.16));
          float nB = snoise(vWorldPos.xz * 0.42 - vec2(t * 0.31, t * 0.19));
          ruv += (vec2(nA, nB) + N.xz * 0.6) * rippleAmp;
          // 越界时不采样（否则边缘会被拉出一条硬边），保留天光色
          if (ruv.x > 0.002 && ruv.x < 0.998 && ruv.y > 0.002 && ruv.y < 0.998) {
            vec3 reflCol = texture2D(uReflection, ruv).rgb;
            /* 反射权重：以菲涅尔为主体，水面越平（掠射角）倒影越强。
               下限 0.12 保证俯视时也能看到淡淡的水中倒影，
               上限 0.88 保留水体本色，不至于变成一面纯镜子。 */
            float reflW = clamp(0.12 + fresnel * 1.30, 0.0, 0.88) * uReflectionStrength;
            col = mix(col, reflCol, reflW);
          }
        }`);

/* ============================================================
   9.7 关键修复：合批不得对单几何体 bucket 提前返回
       原实现 `if (geos.length === 1) return geos[0]` 会绕过几何清洗，
       使原始几何中的 NaN 顶点直接进入场景，导致包围球失效与渲染告警。
   ============================================================ */
rep('merge-single',
`  function mergeBufferGeometriesSafe(geos) {
    if (!geos || geos.length === 0) return null;
    if (geos.length === 1) return geos[0];`,
`  function mergeBufferGeometriesSafe(geos) {
    if (!geos || geos.length === 0) return null;
    // 注意：不可提前返回 geos[0]。单几何 bucket 也必须经过下方清洗流程，
    // 否则原始几何里的 NaN 顶点会被原样保留，包围球失效引发渲染告警。`);

/* ============================================================
   10. 静态合批：保存为 E.staticGroup 并标记类型
   ============================================================ */
rep('batch-head',
`  function batchStaticWorldMeshes() {
    optimizeWillowCrowns();`,
`  var mergedSanitized = 0;
  function batchStaticWorldMeshes() {
    // 柳树冠已是烘焙合批的一部分，无需再单独处理（保留函数以兼容）
    optimizeWillowCrowns();`);

rep('batch-tail',
`    const batchGroup = new THREE.Group();
    batchGroup.name = 'StaticBatchedWorld';
    for (const bucket of buckets.values()) {
      const merged = mergeBufferGeometriesSafe(bucket.geos);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, bucket.mat);
      mesh.castShadow = bucket.cast;
      mesh.receiveShadow = bucket.recv;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      batchGroup.add(mesh);
    }
    scene.add(batchGroup);
  }

  batchStaticWorldMeshes();
  renderLandmarkList();
  animate();
});`,
`    const batchGroup = new THREE.Group();
    batchGroup.name = 'StaticBatchedWorld';
    const tmpC = new THREE.Vector3();
    let chunkIdx = 0;
    for (const bucket of buckets.values()) {
      const merged = mergeBufferGeometriesSafe(bucket.geos);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, bucket.mat);
      mesh.castShadow = bucket.cast;
      mesh.receiveShadow = bucket.recv;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.userData.kind = 'arch';
      mesh.userData.noMerge = true;
      // 记录分块中心与初始距离，供 LOD 与分区可见性使用
      merged.computeBoundingBox();
      merged.boundingBox.getCenter(tmpC);
      mesh.userData.center = { x: tmpC.x, z: tmpC.z };
      mesh.userData.bbox = { minX: merged.boundingBox.min.x, maxX: merged.boundingBox.max.x, minZ: merged.boundingBox.min.z, maxZ: merged.boundingBox.max.z };
      mesh.userData._d0 = Math.hypot(tmpC.x - camera.position.x, tmpC.z - camera.position.z);
      if (!E.lodList) E.lodList = [];
      E.lodList.push(mesh);
      batchGroup.add(mesh);
      chunkIdx++;
    }
    batchGroup.userData.chunks = chunkIdx;
    scene.add(batchGroup);
    E.staticGroup = batchGroup;
    E.totalChunks = chunkIdx;
    if (window.__CZH_LOG) window.__CZH_LOG('batch: ' + chunkIdx + ' architecture chunks from ' + toRemove.length + ' source meshes');
  }

  /* ============================================================
     15. 执行静态合批 → 再烘焙植被（顺序不可颠倒：需先有 staticGroup）
     ============================================================ */
  batchStaticWorldMeshes();
  eng.bakeVegetation();
  /* 花坛花草必须在树木之后烘焙：两者都写入 E.staticGroup，
     且花坛的植株模板依赖 leafCardGeometry（树木模块内定义的单例）。
     顺序反过来会拿到 null 几何。 */
  eng.bakeFlowerBeds();

  /* ============================================================
     16. 画质系统启动：应用档位 → 标定 → 后台构建 LOD
     ============================================================ */
  eng.applyQuality({ fade: false });
  eng.resize(true);
  if (typeof UI !== 'undefined' && UI.init) UI.init();
  // 逐帧测量真实刷新率（用于目标帧率与 FPS 百分比）
  eng.measureRefresh();
  // 首帧后记录真实 CPU 耗时，并在空闲时构建分块 LOD
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      scheduleLodBuild();
      eng.updatePanel();
      const boot = document.getElementById('cz-boot');
      if (boot) { boot.classList.add('done'); setTimeout(() => boot.remove(), 600); }
      window.__CZH_READY = true;
      if (window.__CZH_LOG) {
        const s = eng.snapshot();
        window.__CZH_LOG('ready: calls=' + s.calls + ' tris=' + s.triangles + ' meshes=' + s.meshes + ' tier=' + s.tier);
      }
    });
  });

  renderLandmarkList();
  /* 园林音乐控件绑定：桌面侧边栏那套播放器在这里接上。
     移动端抽屉的播放器在 buildEnvPanel 里自建宿主时单独绑（见 parts/40-ui.js），
     两边共用 MUSIC 这一份状态，由 syncMusicUI() 统一投射。 */
  if (typeof window.__czBindMusicControls === 'function') window.__czBindMusicControls();
  animate();
});`);

/* ============================================================
   11. 注入桥接层 + UI 层（在 animate 之前，闭包内）
   ============================================================ */
rep('bridge+ui',
`  // =========================================================================
  // 12. 主渲染循环
  // =========================================================================
  const clock = new THREE.Clock();`,
`  // =========================================================================
  // 11.5 画质 / 性能 / 移动端适配体系（引擎桥接 + UI）
  // =========================================================================
${P('30-bridge-core.js')}

${P('40-ui.js')}

${P('65-audio.js')}

/* 内嵌音频资源必须排在 70-music.js 之前：
   70 在 IIFE 执行期就会读取 window.CZH.MUSIC_ASSETS 来建曲目表，
   晚一行注入就拿到空数组、整张表退回合成占位。 */
${P('72-music-assets.js')}

${P('70-music.js')}

${P('60-render.js')}

${P('50-veg.js')}

${P('55-gputime.js')}

${P('58-ctx.js')}

  // =========================================================================
  // 12. 主渲染循环
  // =========================================================================
  const clock = new THREE.Clock();`);

/* ============================================================
   12. 移动端 viewport meta
   ============================================================ */
rep('viewport',
`  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />`,
`  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
  <meta name="theme-color" content="#eae5d9" />
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="default" />
  <meta name="format-detection" content="telephone=no" />`);

/* ============================================================
   13. 加载遮罩注入
   ============================================================ */
rep('boot',
`  <div id="canvas-container"></div>`,
`  <div id="cz-boot">
    <div class="t">中南海 · 太液秋光</div>
    <div class="ln"><i></i></div>
    <div class="s">正在营建数字园林…</div>
  </div>
  <div id="cz-fade"></div>
  <div id="canvas-container"></div>`);

/* ============================================================
   13.5 依赖加载兜底：Three.js 主源失败时切换备用源
        并在彻底失败时给出可读提示（避免只留一片空白）
   ============================================================ */
rep('three-fallback',
`  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>`,
`  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
  <script>
    /* Three.js 是硬依赖：主 CDN 失败时按顺序切换备用源，全部失败才提示。
       这段必须是同步阻塞的，否则后续场景脚本会在 THREE 未定义时执行。 */
    (function () {
      if (window.THREE) return;
      var mirrors = [
        'https://unpkg.com/three@0.128.0/build/three.min.js',
        'https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js',
        'https://lib.baomitu.com/three.js/r128/three.min.js'
      ];
      for (var i = 0; i < mirrors.length && !window.THREE; i++) {
        try {
          var xhr = new XMLHttpRequest();
          xhr.open('GET', mirrors[i], false); // 同步：保证后续脚本可用
          xhr.send(null);
          if (xhr.status >= 200 && xhr.status < 300 && xhr.responseText) {
            (0, eval)(xhr.responseText);
          }
        } catch (e) {}
      }
      if (!window.THREE) {
        document.addEventListener('DOMContentLoaded', function () {
          var boot = document.getElementById('cz-boot');
          if (!boot) return;
          boot.innerHTML = '<div class="t">渲染引擎加载失败</div>' +
            '<div class="s" style="max-width:280px;text-align:center;line-height:1.7">' +
            '三维引擎（Three.js）未能从网络加载。请检查网络连接后刷新页面，' +
            '或将页面放在可访问 CDN 的网络环境中打开。</div>';
        });
      }
    })();
  </script>`);

/* ============================================================
   14. 移除会污染画面的 NaN 几何体
   ============================================================ */
// （保留：NaN 警告来自某处 taihu rock 生成，后续单独修）

fs.writeFileSync(OUT, html);
console.log(report.join('\n'));
console.log('\nOUT:', OUT, (html.length / 1024 / 1024).toFixed(2) + 'MB');