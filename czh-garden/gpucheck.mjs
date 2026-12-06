import { chromium } from 'playwright';
for (const cfg of [
  { name: 'default', args: [] },
  { name: 'd3d11', args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu-rasterization'] },
  { name: 'headless-new', args: ['--headless=new','--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] },
]) {
  try {
    const b = await chromium.launch({ args: cfg.args, headless: true });
    const p = await b.newPage();
    const info = await p.evaluate(() => {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return { ok: false };
      const d = gl.getExtension('WEBGL_debug_renderer_info');
      return { ok: true, renderer: d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) };
    });
    console.log(cfg.name, JSON.stringify(info));
    await b.close();
  } catch (e) { console.log(cfg.name, 'ERR', e.message.slice(0,120)); }
}
