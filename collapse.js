requireGameOrigin();
// Each scene owns its debris so restoring a village cannot leave stale effects.
function createCollapseEffects(world,view){
  const collapses=new Set();
  function startCollapse(wall,slide,blocks,rand,timber){
      const geometry=slide.geometry;
      renderer.shadowMap.needsUpdate=true;
      wall.visible=false;
      world.add(slide);
      slide.position.copy(wall.position);
      slide.frustumCulled=false;
      // Keep the original pieces in one draw call while they tumble independently.
      const {position,normal}=geometry.attributes;
      const rest=position.array.slice(),normals=normal.array.slice();
      const matrix=new T.Matrix4(),rotation=new T.Quaternion(),origin=new T.Vector3();
      const scale=new T.Vector3(),point=new T.Vector3();
      const clouds=[];
      function plume(x,y,z,delay,impact){
        clouds.push({x,y,z,delay,life:1.05+rand()*.75,size:(impact?1.6:2.5)+rand()*1.6,
          dx:(rand()-.5)*3,dz:(rand()-.5)*4,dy:impact?.65:1.7,roll:rand()*6});
      }
      for(const b of blocks){
        b.center=new T.Vector3(b.x,b.y,b.z);
        const small=b.w<.7;
        if(timber){
          // Supports give way before the deck and watchtower roof.
          b.delay=.045*b.y+rand()*.08;
          b.vx=(rand()-.5)*(b.shard?10:3.6);
          b.vz=(b.z<0?-1:1)*(.6+rand()*(b.shard?6:2.8));
          b.vy=b.shard?2+rand()*5:rand()*1.8;
          b.axis=new T.Vector3(rand()-.5,rand()-.5,rand()-.5).normalize();
          b.spin=(rand()-.5)*(b.shard?30:9);
          b.floor=b.shard?.025:.11;
          b.bounces=0;
          if(b.dust)plume(b.x,b.y,b.z,b.delay,false);
          continue;
        }
        // Undercut the base first, then let the heavier slabs drop into the gap.
        b.delay=Math.abs(b.x)*.016+b.y*.055+rand()*.05;
        b.vx=Math.sign(b.x||1)*(.65+rand()*1.65);
        b.vz=Math.sign(b.z||1)*(.8+rand()*(small?4:1.7));
        b.vy=small?2+rand()*5:b.y>1.65?.3:1.4+rand()*1.8;
        b.spin=(small?7:1.2)+rand()*(small?10:2);
        b.axis=new T.Vector3(b.vz,rand()-.5,-b.vx).normalize();
        b.angle=0;
        b.floor=Math.min(b.y,b.h*.64);
        b.bounces=0;
        b.resting=false;
        if(!small&&b.y<1.5)plume(b.x,b.y,b.z,b.delay,false);
      }
      // Impact chips use one instanced mesh for the entire barricade.
      const fragments=[];
      let chips;
      if(!timber){
        chips=new T.InstancedMesh(new T.DodecahedronGeometry(1),
          new T.MeshStandardMaterial({roughness:1,flatShading:true}),blocks.length*4);
        chips.position.copy(wall.position);
        chips.frustumCulled=false;
        chips.count=0;
        world.add(chips);
      }
      function advanceRock(b,dt,age){
        // Short substeps keep bounce height consistent on slower devices.
        while(dt>0){
          const h=Math.min(dt,1/90);
          dt-=h;
          b.x+=b.vx*h;
          b.z+=b.vz*h;
          b.angle+=b.spin*h;
          if(b.resting){
            const drag=Math.exp(-6*h);
            b.vx*=drag;b.vz*=drag;b.spin*=drag;
            continue;
          }
          b.vy-=18*h;
          b.y+=b.vy*h;
          if(b.y>b.floor)continue;
          b.y=b.floor;
          const impact=-b.vy;
          if(!b.bounces&&b.w>=.7){
            plume(b.x,.25,b.z,age,true);
            for(let i=0;i<4;i++){
              const a=rand()*Math.PI*2,speed=1+rand()*3;
              chips.setColorAt(fragments.length,tintChip.setHex(i%2?0x938675:0x585754));
              fragments.push({x:b.x,z:b.z,vx:Math.sin(a)*speed,vz:Math.cos(a)*speed,
                vy:2+rand()*Math.min(5,impact),r:.055+.14*rand(),start:age});
            }
            chips.instanceColor.needsUpdate=true;
          }
          b.vy=impact*(b.w<.7?.44:.26);
          b.vx*=.62;b.vz*=.62;b.spin*=.56;
          b.resting=++b.bounces>=3||b.vy<.8;
        }
      }
      const tintChip=new T.Color();
      // Soft, irregular dust billboards with a warm sunlit edge.
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=128;
      const ctx=canvas.getContext('2d');
      for(let i=0;i<64;i++){
        const a=rand()*Math.PI*2,r=rand()*39,x=64+Math.cos(a)*r,y=64+Math.sin(a)*r;
        const gradient=ctx.createRadialGradient(x,y,0,x,y,12+rand()*13);
        gradient.addColorStop(0,y<60?'rgba(253,220,161,.42)':'rgba(162,116,75,.42)');
        gradient.addColorStop(1,'rgba(179,133,80,0)');
        ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
      }
      const map=new T.CanvasTexture(canvas);
      map.colorSpace=T.SRGBColorSpace;
      const haze=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity:.46});
      const plane=new T.PlaneGeometry();
      const mistCloud=new T.InstancedMesh(plane,haze,blocks.length*2);
      mistCloud.frustumCulled=false;
      mistCloud.position.copy(wall.position);
      world.add(mistCloud);
      const sprite=new T.Object3D();
      let age=0;
      const effect={
        dispose(){
          world.remove(mistCloud,slide);
          if(chips){
            world.remove(chips);
            chips.geometry.dispose();chips.material.dispose();chips.dispose();
          }
          if(timber)geometry.dispose();
          mistCloud.dispose();plane.dispose();haze.dispose();map.dispose();
        },
        update(dt){
          age+=dt;
          for(const b of blocks){
            const time=age-b.delay;
            if(time<=0||b.gone)continue;
            const step=Math.min(dt,time);
            let size=1;
            if(timber){
              b.vy-=19*step;
              b.y+=b.vy*step;
              if(b.y<b.floor){
                b.y=b.floor;
                if(!b.bounces&&b.dust)plume(b.x+b.vx*time,b.y,b.z+b.vz*time,age,true);
                b.vy=b.bounces++?0:-b.vy*.32;
              }
              size=1-T.MathUtils.smoothstep(time,.78,1.22);
              b.gone=size===0;
              origin.set(b.x+b.vx*time,b.y*size,b.z+b.vz*time);
              rotation.setFromAxisAngle(b.axis,b.spin*time);
            }else{
              advanceRock(b,step,age);
              // Settle at full scale, then bury the rubble under the dust.
              const sink=T.MathUtils.smoothstep(time,1.04,1.68);
              b.gone=sink===1;
              origin.set(b.x,b.y-sink*(b.floor+b.h*1.5+.12),b.z);
              rotation.setFromAxisAngle(b.axis,b.angle);
            }
            matrix.compose(origin,rotation,scale.setScalar(size));
            for(let i=b.start;i<b.end;i++){
              point.fromArray(rest,i*3).sub(b.center).applyMatrix4(matrix).toArray(position.array,i*3);
              point.fromArray(normals,i*3).applyQuaternion(rotation).toArray(normal.array,i*3);
            }
          }
          position.needsUpdate=normal.needsUpdate=true;
          const finished=age>(timber?1.6:2.2);
          if(finished)slide.visible=false;
          if(chips){
            chips.count=fragments.length;
            for(let i=0;i<fragments.length;i++){
              const f=fragments[i],t=age-f.start;
              sprite.position.set(f.x+f.vx*t,.12+t*(f.vy-9*t),f.z+f.vz*t);
              sprite.rotation.set(t*8,i,t*13);
              sprite.scale.set(f.r,f.r*.63,f.r*1.38);
              sprite.updateMatrix();
              chips.setMatrixAt(i,sprite.matrix);
            }
            chips.instanceMatrix.needsUpdate=true;
          }
          let count=0;
          for(const c of clouds){
            const t=(age-c.delay)/c.life;
            if(t<0||t>=1)continue;
            sprite.position.set(c.x+c.dx*t,c.y+c.dy*t,c.z+c.dz*t);
            sprite.quaternion.copy(view.quaternion);
            sprite.rotateZ(.35*Math.sin(c.roll+t*2));
            sprite.scale.setScalar(c.size*Math.sin(Math.PI*t)**.58);
            sprite.updateMatrix();
            mistCloud.setMatrixAt(count++,sprite.matrix);
          }
          mistCloud.count=count;
          mistCloud.instanceMatrix.needsUpdate=true;
          if(finished&&!count){this.dispose();collapses.delete(this);}
        }
      };
      collapses.add(effect);
      // Hide the foliage as the first rocks move.
      geometry.setDrawRange(0,blocks[blocks.length-1].end);
  }
  function breakTimbers(wall){
    // Bake a private copy in wall space, including both mirrored gate leaves.
    const xyz=[],rgb=[],uv=[],blocks=[],v=new T.Vector3();
    wall.updateMatrixWorld(true);
    const inverse=new T.Matrix4().makeTranslation(-wall.position.x,-wall.position.y,-wall.position.z);
    wall.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const transform=inverse.clone().multiply(mesh.matrixWorld);
      const {position,color,uv:grain}=mesh.geometry.attributes;
      const starts=mesh.geometry.userData.boardStarts;
      for(let i=0;i<starts.length;i++){
        const start=xyz.length/3,bounds=new T.Box3();
        for(let j=starts[i];j<(starts[i+1]??position.count);j++){
          v.fromBufferAttribute(position,j).applyMatrix4(transform);
          bounds.expandByPoint(v);
          xyz.push(v.x,v.y,v.z);
          rgb.push(color.getX(j),color.getY(j),color.getZ(j));
          uv.push(grain.getX(j),grain.getY(j));
        }
        const {x,y,z}=bounds.getCenter(v);
        blocks.push({start,end:xyz.length/3,x,y,z,dust:blocks.length%9===0});
      }
    });
    // Pale torn wood contrasts with the dark weathered faces of the boards.
    const rand=Math.random;
    for(let i=0;i<54;i++){
      const x=rand()*3.6-1.8,y=(.6+rand()*2.7)*wall.scale.y,z=rand()*3.8-1.9;
      const start=xyz.length/3,h=.08+rand()*.32,r=.018+rand()*.04;
      const points=[[0,h,0],[-r,-h,0],[r,-h*.7,0],[0,-h,r]];
      for(const k of [0,1,2,0,2,3,0,3,1,1,3,2]){
        const [a,b,c]=points[k];
        xyz.push(x+a,y+b,z+c);
        rgb.push(.86,.44,.14);
        uv.push(a,b);
      }
      blocks.push({start,end:xyz.length/3,x,y,z,shard:true});
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.computeVertexNormals();
    const debris=new T.Mesh(geometry,rampartMaterial);
    debris.castShadow=debris.receiveShadow=true;
    startCollapse(wall,debris,blocks,rand,true);
  }
  return {
    startCollapse,breakTimbers,
    update(dt){
      if(!collapses.size)return false;
      for(const effect of collapses)effect.update(dt);
      renderer.shadowMap.needsUpdate=true;
      return true;
    },
    clear(){
      for(const effect of collapses)effect.dispose();
      collapses.clear();
    }
  };
}
