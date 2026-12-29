// Offline benchmark only. Animation time is independent of simulation and hit timing.
async function installBattleVAT(troops,state){
  const gl=renderer.getContext();
  if(!renderer.capabilities.isWebGL2||gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)<1)throw Error('Vertex textures unavailable');
  const read=async path=>{
    const res=await fetch('vat/'+path);
    if(!res.ok)throw Error('Missing '+path);
    return res;
  };
  const layout=await (await read('clips.json')).json();
  const batches=[],depth=new T.Scene(),clock={value:0};
  const source=u=>{
    const list=[];
    u.bodyGroup.traverse(m=>{if(m.isMesh)list.push(m)});
    return list;
  };
  const category=u=>u.forestEnemy?(u.archer?'ranger':'enemy'):(u.archer?'bow':'sword');
  for(const [type,{clips,parts}] of Object.entries(layout)){
    const members=troops.filter(u=>u.soldier&&!u.horseman&&category(u)===type);
    if(!members.length)continue;
    const meshes=source(members[0]),names=Object.keys(clips);
    const meta=Object.values(clips).map(({start,count,duration},i)=>
      new T.Vector4(start,count,duration,/attack|die/.test(names[i])?1:0));
    const anim=new T.InstancedBufferAttribute(new Float32Array(4*members.length),4).setUsage(T.DynamicDrawUsage);
    const batch={members,names,clips,anim,draws:[]};
    batches.push(batch);
    for(const [i,{file,n,w,h}] of parts.entries()){
      const ref=meshes[i];
      if(ref.geometry.attributes.position.count!==n||Math.max(w,h)>renderer.capabilities.maxTextureSize)throw Error('VAT mismatch '+file);
      const data=new Uint16Array(await (await read(file)).arrayBuffer());
      if(data.length!==w*h*4)throw Error('Incomplete '+file);
      const tex=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType);
      tex.needsUpdate=true;
      tex.onUpdate=()=>{tex.image.data=null;tex.onUpdate=null};
      const geo=new T.BufferGeometry();
      geo.setIndex(ref.geometry.index);
      for(const attr of ['position','uv','normal'])geo.setAttribute(attr,ref.geometry.attributes[attr]);
      geo.setAttribute('vatAction',anim);
      function instance(material,mask){
        material.customProgramCacheKey=()=>file+mask;
        material.onBeforeCompile=shader=>{
          Object.assign(shader.uniforms,{vatMap:{value:tex},vatClips:{value:meta},vatNow:clock});
          shader.vertexShader=`
            attribute vec4 vatAction;
            uniform highp sampler2D vatMap;
            uniform vec4 vatClips[${meta.length}];
            uniform float vatNow;
            vec4 samplePose(int frame){
              int p=frame*${n}+gl_VertexID;
              return texelFetch(vatMap,ivec2(p%${w},p/${w}),0);
            }
            vec3 unpackPoseNormal(float code){
              vec2 p=vec2(mod(code,32.),floor(code/32.))/15.5-1.;
              vec3 v=vec3(p,1.-abs(p.x)-abs(p.y));
              if(v.z<0.)v.xy=(1.-abs(v.yx))*sign(v.xy);
              return normalize(v);
            }
          `+shader.vertexShader.replace('void main() {',`void main() {
            vec4 clipInfo=vatClips[int(vatAction.x)];
            float phase=max(0.,(vatNow-vatAction.y)*vatAction.z)/clipInfo.z;
            float frame=clipInfo.x+clipInfo.y*(clipInfo.w>0.?min(1.,phase):fract(phase));
            int first=int(frame);
            vec4 poseA=samplePose(first);
            vec4 poseB=samplePose(min(first+1,int(clipInfo.x+clipInfo.y)));
            float blend=fract(frame);
          `).replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(mix(unpackPoseNormal(poseA.w),unpackPoseNormal(poseB.w),blend));')
            .replace('#include <begin_vertex>', 'vec3 transformed=mix(poseA.xyz,poseB.xyz,blend);')
            .replace('#include <project_vertex>', '#include <project_vertex>\n'+(mask?'if(vatAction.w<0.5)gl_Position=vec4(2.,2.,2.,1.);':''));
        };
        const mesh=new T.InstancedMesh(geo,material,members.length);
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        mesh.frustumCulled=false;mesh.count=0;
        return mesh;
      }
      const draw=instance(ref.material.clone(),false);
      batch.draws.push(draw);
      if(type==='bow'||type==='sword'){
        const mask=instance(new T.MeshBasicMaterial({colorWrite:false}),true);
        mask.instanceMatrix=draw.instanceMatrix;draw.mask=mask;depth.add(mask);
      }
    }
  }
  for(const batch of batches){
    scene.add(...batch.draws);
    for(const u of batch.members){
      u.remove(u.bodyGroup);
      u.mixer.update=()=>u.mixer;
      u.vatState={name:'',elapsed:0};
    }
  }
  // Baked poses include the rig's native transform but predate the
  // spawn-time body scale. Scale local vertices, never world translation.
  const size=new T.Vector3().setScalar(troopVisualScale);
  const transform=new T.Matrix4();
  let previous=performance.now();
  return {
    depth(view){
      if(!state.units)return;
      const clear=renderer.autoClear;
      renderer.autoClear=false;
      try{renderer.render(depth,view)}finally{renderer.autoClear=clear}
    },
    update(){
      const now=performance.now(),dt=Math.min(.1,(now-previous)/1000);
      previous=now;if(state.animation)clock.value+=dt;
      for(const {members,names,clips,anim,draws} of batches){
        let count=0;
        for(const u of members){
          const v=u.vatState;
          const name=u.deathPlayback?'die':clips[u.motion]?u.motion:'idle';
          const speed=/march|run|sprint/.test(name)?u.action?.timeScale??1:1;
          if(v.name!==name){v.elapsed=0;v.name=name}
          else if(state.animation)v.elapsed+=dt*speed;
          if(!state.units||!u.parent||!u.visible||u.poseClock?.hidden)continue;
          const time=state.animation&&name.startsWith('attack')?u.attackElapsed:v.elapsed;
          anim.setXYZW(count,names.indexOf(name),clock.value-time/Math.max(speed,.001),Math.max(speed,.001),u.hp>0?1:0);
          u.updateMatrix();
          transform.copy(u.matrix).scale(size);
          for(const m of draws)m.setMatrixAt(count,transform);
          count++;
        }
        anim.needsUpdate=true;
        for(const m of draws){
          m.count=count;m.instanceMatrix.needsUpdate=true;
          if(m.mask)m.mask.count=count;
        }
      }
    }
  };
}
