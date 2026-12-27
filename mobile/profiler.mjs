// Installed before the game binds its outline and FPS render functions.
export function profileMobile(renderer) {
  const option = document.getElementById('mobileProfile');
  const panel = document.getElementById('mobileStats');
  const info = renderer.info, shadow = renderer.shadowMap;
  const render = renderer.render.bind(renderer);
  const drawShadows = shadow.render;
  const gl = renderer.getContext();
  let ext, query, gpu, nextSample, start, frames, triangles, calls, scene, outlines, shadows;

  function reset(now) {
    start = now;
    frames = triangles = calls = scene = outlines = shadows = 0;
  }

  function stopQuery() {
    if (query) gl.deleteQuery(query);
    query = null;
    gpu = null;
  }

  function measureShadows(...args) {
    const begin = performance.now();
    try { return drawShadows.apply(this,args); }
    finally { shadows += performance.now()-begin; }
  }

  function toggle() {
    panel.hidden = !option.checked;
    shadow.render = option.checked ? measureShadows : drawShadows;
    stopQuery();
    if (!option.checked) return;
    ext = gl.createQuery && gl.getExtension('EXT_disjoint_timer_query_webgl2');
    nextSample = 0;
    reset(performance.now());
    panel.textContent = 'Sampling frames...';
  }
  option.addEventListener('change',toggle);
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    if (option.checked) toggle();
  });
  document.addEventListener('visibilitychange',()=>{
    if (option.checked) toggle();
  });

  // Read only completed queries. Never force a synchronous GPU finish.
  function sample(now) {
    if (!ext || now < nextSample || gl.isContextLost()) return false;
    nextSample = now + 250;
    if (query) {
      if (gl.getParameter(ext.GPU_DISJOINT_EXT)) stopQuery();
      else if (!gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)) return false;
      else {
        gpu = gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6;
        gl.deleteQuery(query);
        query = null;
      }
    }
    if (gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)) return false;
    query = gl.createQuery();
    if (!query) return false;
    gl.beginQuery(ext.TIME_ELAPSED_EXT,query);
    return true;
  }

  function display(now) {
    const elapsed = now-start;
    if (!frames || elapsed < 600) return;
    const avg = value => (value/frames).toFixed(1);
    const count = value => Math.round(value/frames).toLocaleString('en-US');
    const {width,height} = renderer.domElement;
    panel.textContent = [
      (frames*1000/elapsed).toFixed(1)+' FPS   '+avg(elapsed)+' ms/frame',
      'Triangles   '+count(triangles),
      'Draw calls  '+count(calls),
      'CPU render  '+avg(scene+outlines)+' ms',
      '  Scene     '+avg(Math.max(0,scene-shadows))+' ms',
      '  Shadows   '+avg(shadows)+' ms',
      '  Outlines  '+avg(outlines)+' ms',
      'GPU scene   '+(gpu==null ? (ext?'...':'N/A') : gpu.toFixed(1)+' ms'),
      width+' x '+height+' px'
    ].join('\n');
    reset(now);
  }

  function pass(world,camera,outline) {
    if (!option.checked) return render(world,camera);
    const now = performance.now();
    if (!outline) {
      display(now);
      frames++;
    }
    const timed = !outline && sample(now);
    // Count shadow draws even on Three versions that reset after shadows.
    const auto = info.autoReset;
    if (auto) {
      info.reset();
      info.autoReset = false;
    }
    const t = info.render.triangles, c = info.render.calls;
    const begin = performance.now();
    try { return render(world,camera); }
    finally {
      const ms = performance.now()-begin;
      if (timed) gl.endQuery(ext.TIME_ELAPSED_EXT);
      info.autoReset = auto;
      if (outline) outlines += ms;
      else scene += ms;
      triangles += info.render.triangles-t;
      calls += info.render.calls-c;
    }
  }
  renderer.render = (world,camera)=>pass(world,camera,false);
  renderer.mobileOutline = (world,camera)=>pass(world,camera,true);
  toggle();
  return renderer;
}
