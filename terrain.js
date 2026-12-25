requireGameOrigin();
// Both river meshes and placement checks use these bank positions.
function river(side,z){
  const bend=3.1*Math.sin(z*.089+side)+1.25*Math.sin(z*.21);
  const width=4.3+.65*Math.cos(z*.14+side);
  const center=side*(63+bend);
  // Keep the western channel beyond the western meadow.
  return {x:side<0?Math.min(center,-58-width):center,width};
}
const buildExtent=60,bankClearance=.65,bridgeClearance=1;
function touchesRiver(x,z,w,d){
  if(Math.abs(x)+w<52)return false;
  for(let row=Math.floor(z-d);row<=Math.ceil(z+d);row++){
    const bank=river(Math.sign(x),row);
    if(Math.abs(x-bank.x)<=w+bank.width+bankClearance)return true;
  }
  return false;
}
function createBuildBoundary(){
  const size=192,scale=8;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size*scale;
  const ctx=canvas.getContext('2d');
  ctx.scale(scale,scale);
  ctx.translate(size/2,size/2);
  const outline=new Path2D();
  // Trace the inner bank, stepping around each bridge's protected approach.
  for(const side of [-1,1]){
    const breaks=new Set();
    for(let z=-buildExtent;z<=buildExtent;z++)breaks.add(z);
    for(const b of villageBridges)if(b.side===side){
      breaks.add(b.z-b.d);breaks.add(b.z+b.d);
    }
    const rows=[...breaks].sort((a,b)=>side*(b-a));
    for(const [i,z] of rows.entries()){
      const bank=river(side,z);
      const edge=Math.min(buildExtent,Math.abs(bank.x)-bank.width-bankClearance);
      for(const adjacent of [rows[i-1],rows[i+1]]){
        const mid=(z+adjacent)/2;
        const bridge=villageBridges.find(b=>b.side===side&&Math.abs(mid-b.z)<b.d);
        outline.lineTo(side*(bridge?Math.min(edge,bridge.start-bridgeClearance):edge),z);
      }
    }
  }
  outline.closePath();
  const outside=new Path2D(outline);
  outside.rect(-size/2,-size/2,size,size);
  ctx.fillStyle='rgba(160,25,14,.23)';
  ctx.fill(outside,'evenodd');
  ctx.lineJoin='round';
  for(const [width,color] of [[.62,'rgba(70,15,5,.75)'],[.38,'#ff542b'],[.18,'#fff1a5']]){
    if(width===.18)ctx.setLineDash([1.1,.45]);
    ctx.lineWidth=width;
    ctx.strokeStyle=color;
    ctx.stroke(outline);
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  const mesh=new T.Mesh(new T.PlaneGeometry(size,size),new T.MeshBasicMaterial({
    map,transparent:true,depthTest:false,depthWrite:false,fog:false
  }));
  mesh.rotation.x=-Math.PI/2;
  mesh.position.y=.12;
  mesh.renderOrder=50;
  return mesh;
}
function createRivers(scene){
  const positions=[],colors=[],indices=[];
  const bands=[[-1.1,0xb38c54],[-1,0xe3bf81],[-.94,0x72d1bd],[-.71,0x2aabaa],
    [-.35,0x127c93],[.28,0x126f89],[.73,0x2aabaa],[.94,0x72d1bd],[1,0xe3bf81],[1.1,0xb38c54]];
  for(const side of [-1,1]){
    for(let z=-104;z<=104;z++){
      const {x,width}=river(side,z);
      for(let j=0;j<bands.length;j++){
        const [offset,color]=bands[j],i=positions.length/3;
        positions.push(x+offset*width,.045,z);
        colors.push(...new T.Color(color).toArray());
        if(z>-104&&j>0){
          const a=i-bands.length;
          indices.push(a-1,i-1,i,a-1,i,a);
        }
      }
      const next=river(side,z+1);
      const angle=Math.atan(next.x-x);
      for(let k=0;k<2;k++){
        add(cube,0x82d7cf,x+(random()-.5)*width*1.55,.056,z+random(),.05,.014,.35+random(),angle);
      }
      for(const edge of [-1,1]){
        const bx=x+edge*width;
        if(random()<.42){
          const r=.18+random()*.36;
          if(!bridgePassage(bx,z,1))add(leaf,0x81796a,bx,.07,z,r,r*.68,r*1.45,angle);
        }else if(random()<.35){
          for(let k=0;k<5;k++){
            const px=bx+random()*.36,pz=z+random()*.4,h=.6+random()*.6;
            if(!bridgePassage(px,pz,1))add(pole,0x81a343,px,.3,pz,.055,h,.055,angle,k*.13-.26);
          }
        }
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const water=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.55}));
  water.receiveShadow=true;
  scene.add(water);
}

// Bake the terrain once. The same path mask keeps grass off the roads.
const tradeRoad=[[-51,-15],[-19,-6],[-4,4],[13,8],[56,34]];
const villageRoad=[[-60,45],[-20,16],[-4,4],[6,-3],[13,-21],[20,-65]];
const villageBridges=[tradeRoad[0],tradeRoad.at(-1),villageRoad[0]].map(([end,z])=>{
  const side=Math.sign(end);
  const banks=[-3,0,3].map(offset=>river(side,z+offset));
  const start=Math.floor(Math.min(...banks.map(b=>Math.abs(b.x)-b.width)))-1;
  const finish=Math.ceil(Math.max(...banks.map(b=>Math.abs(b.x)+b.width)))+1;
  return {side,z,end,start,finish,x:side*(start+finish)/2,w:(finish-start)/2,d:2.5};
});
function bridgePassage(x,z,margin=0){
  return Math.abs(x)>45&&villageBridges.some(b=>
    Math.abs(z-b.z)<=2+margin&&x*b.side>=Math.min(Math.abs(b.end),b.start)-2-margin&&x*b.side<=b.finish+4+margin);
}
function clearBridgePaths(){
  for(const b of villageBridges){
    const a=Math.min(Math.abs(b.end),b.start)-2,h=b.finish+4;
    forest.clear({x:b.side*(a+h)/2,z:b.z,w:(h-a)/2,d:3});
  }
}
function buildVillageBridges(){
  for(const {x,z,w} of villageBridges){
    const length=2*w,count=Math.ceil(length/.52),step=length/count;
    for(let i=0;i<count;i++){
      const px=x-w+(i+.5)*step;
      add(cube,[0xad6836,0xbf7d45,0xb4723b,0xc38448][i%4],px,.015,z,step-.014,.18,5.3);
      for(const side of [-1,1])add(cube,0x493122,px,.11,z+side*2,.08,.02,.08);
    }
    for(const side of [-1,1]){
      const rail=z+side*2.45;
      add(cube,0x66351d,x,.14,rail,length,.25,.28);
      for(const y of [.62,1.12])add(cube,0x924a24,x,y,rail,length,.15,.16);
      const spans=Math.ceil(length/2.6);
      for(let i=0;i<=spans;i++){
        const px=x-w+i*length/spans;
        add(cube,0x64321d,px,.56,rail,.34,1.62,.34);
        add(cube,0xe4ac52,px,1.36,rail,.43,.12,.43);
        add(cube,0xc78d4c,px,.91,rail,.38,.13,.38);
        if(!i||i===spans)add(cube,0x867360,px,.23,rail,.85,.54,.8);
      }
    }
  }
}
function createTerrain(scene,missionRoad=null,roadRadius=2.5){
  const longPass=missionRoad && missionRoad.at(-1)[1]>450;
  // Fit the full pass and camera margins in a 4096-pixel texture.
  const size=longPass?336:missionRoad?512:2048;
  const extent=missionRoad?52:208;
  const rows=missionRoad?4096:size;
  const centerZ=longPass?235:missionRoad ? (missionRoad.at(-1)[1]>350?166:152) : 0;
  const scale=size/extent;
  let state=537;
  function rand(){
    state=Math.imul(1664525,state)+1013904223|0;
    return (state>>>0)/4294967296;
  }
  const grid=Float32Array.from({length:65536},rand);
  function mix(a,b,t){return a+(b-a)*t;}
  function smooth(t){
    t=Math.max(0,Math.min(1,t));
    return t*t*(3-2*t);
  }
  function noise(x,y){
    const i=Math.floor(x),j=Math.floor(y),u=smooth(x-i),v=smooth(y-j);
    const k=(i+j*256)&65535;
    return mix(mix(grid[k],grid[(k+1)&65535],u),
               mix(grid[(k+256)&65535],grid[(k+257)&65535],u),v);
  }
  const roads=new Float32Array(size*rows).fill(4);
  function trail(points,width){
    const curve=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)));
    for(const p of curve.getSpacedPoints(1100)){
      const cx=size/2+p.x*scale,cy=rows/2-(p.z-centerZ)*scale;
      const r=Math.ceil((width+1.6)*scale);
      for(let y=Math.floor(cy)-r;y<=cy+r;y++){
        for(let x=Math.floor(cx)-r;x<=cx+r;x++){
          const d=Math.sqrt((x-cx)**2+(y-cy)**2)/scale-width;
          roads[y*size+x]=Math.min(roads[y*size+x],d);
        }
      }
    }
  }
  if(missionRoad){
    trail(missionRoad,roadRadius);
  }else{
    trail(villageRoad,2.1);
    trail(tradeRoad,1.42);
    // Blend a 16 by 9 dirt square into all four approaches at the village crossroads.
    const [jx,jz]=tradeRoad[2];
    const cx=size/2+jx*scale,cy=rows/2-jz*scale;
    for(let y=Math.floor(cy-7*scale);y<=cy+7*scale;y++){
      for(let x=Math.floor(cx-11*scale);x<=cx+11*scale;x++){
        const dx=Math.abs(x-cx)/scale-7,dz=Math.abs(y-cy)/scale-3.5;
        const distance=Math.hypot(Math.max(dx,0),Math.max(dz,0))+Math.min(Math.max(dx,dz),0)-1;
        const i=y*size+x;
        roads[i]=Math.min(roads[i],distance);
      }
    }
    for(const b of villageBridges)trail([[b.end,b.z],[b.side*(b.finish+4),b.z]],2.1);
  }

  const pixels=new Uint8ClampedArray(size*rows*4);
  const shade=[77,97,42],sunlit=[128,144,60],soil=[174,133,55],sand=[195,151,75];
  for(let y=0;y<rows;y++)for(let x=0;x<size;x++){
    const i=y*size+x;
    const broad=noise(x/135,y/135),patch=noise(x/48,y/48),fine=noise(x/10,y/10);
    const green=smooth(.5*broad+.32*patch+.18*fine);
    const grain=rand()-.5;
    const edge=roads[i]+(patch-.5)*.36;
    // Broad dry patches fade into olive grass before reaching the paths.
    const dryness=.68*noise(x/154+31,y/154+17)+.24*patch+.08*fine;
    const exposed=smooth((dryness-.34)/.4);
    const path=1-smooth((edge+1.1)/3.1);
    const cloud=smooth((noise(x/195,y/195)-.42)*2.1);
    const detail=grain*3+(fine-.5)*12+(noise((x+y*.6)/4,y/3)-.5)*7;
    for(let c=0;c<3;c++){
      const meadow=mix(mix(shade[c],sunlit[c],green),soil[c],exposed);
      const base=mix(meadow,sand[c]+(patch-.5)*10,path);
      pixels[4*i+c]=base*(1-cloud*(.14-c*.025))+detail;
    }
    pixels[4*i+3]=255;
  }
  const texture=new T.DataTexture(new Uint8Array(pixels.buffer),size,rows);
  texture.colorSpace=T.SRGBColorSpace;
  texture.generateMipmaps=true;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  const ground=new T.Mesh(new T.PlaneGeometry(extent,rows/scale),
    new T.MeshStandardMaterial({map:texture,roughness:1}));
  ground.rotation.x=-Math.PI/2;
  ground.position.set(0,-.05,centerZ);
  ground.receiveShadow=true;
  scene.add(ground);
  // Mirror the grass beyond the north and south edges for distant raid arrivals.
  if(!missionRoad)for(const side of [-1,1]){
    const verge=ground.clone();
    verge.position.z=side*extent;
    verge.scale.y=-1;
    verge.material=ground.material.clone();
    verge.material.side=T.DoubleSide;
    scene.add(verge);
  }

  // Small clusters of tapered blades with darker roots and lime tips.
  const vertices=[],colors=[],tufts=[];
  const range=missionRoad ? 24 : 76;
  const depth=longPass?295:missionRoad ? 200 : range;
  const count=Math.round(7400*range*depth/(76*76));
  for(let i=0;i<count;i++){
    const x=rand()*2*range-range,z=centerZ+rand()*2*depth-depth;
    if(touchesRiver(x,z,.35,0))continue;
    const index=Math.floor(rows/2-(z-centerZ)*scale)*size+Math.floor(size/2+x*scale);
    if(roads[index]<.65||pixels[index*4]>pixels[index*4+1]+5||noise(x/4,z/4)<.38)continue;
    const h=.09+rand()*.18;
    tufts.push({x,z,start:vertices.length/3});
    for(let j=0;j<5;j++){
      const a=j*2.4+x,dx=Math.cos(a),dz=Math.sin(a);
      const u=x+dx*.085,v=z+dz*.085;
      vertices.push(u-dz*.055,-.05,v+dx*.055,u+dz*.055,-.05,v-dx*.055,
                    u+dx*h*.55,h*(.55+rand()*.45),v+dz*h*.55);
      colors.push(.08,.105,.019,.12,.155,.025,.22+rand()*.08,.34,.042);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const grass=new T.Mesh(geometry,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  grass.receiveShadow=true;
  grass.name='Grass tufts';
  scene.add(grass);

  if(missionRoad)return;
  const original=pixels.slice();
  return function paintFoundation(site){
    if(!site){
      pixels.set(original);
      texture.needsUpdate=true;
      for(const tuft of tufts)tuft.cleared=false;
      geometry.setIndex(null);
      return;
    }
    const {x,z,w,d}=site;
    // Convert the rotated footprint to texture coordinates, including a soft apron.
    const cx=size/2+x*scale,cy=size/2-z*scale;
    const rx=(w+2)*scale,ry=(d+2)*scale;
    const earth=[167,116,64].map((channel,c)=>mix(channel,sand[c],.3));
    for(let v=Math.floor(cy-ry);v<=cy+ry;v++){
      for(let u=Math.floor(cx-rx);u<=cx+rx;u++){
        const dx=Math.max(0,Math.abs(u-cx)/scale-w);
        const dz=Math.max(0,Math.abs(v-cy)/scale-d);
        const edge=Math.hypot(dx,dz)+.38*(noise(u/9,v/9)-.5);
        const blend=1-smooth((edge-.48)/1.26);
        const detail=18*(noise(u/15,v/15)-.5)+7*(noise(u/3,v/3)-.5);
        const index=4*(v*size+u);
        for(let c=0;c<3;c++)pixels[index+c]=mix(pixels[index+c],earth[c]+detail,blend);
      }
    }
    texture.needsUpdate=true;
    const indices=[];
    for(const tuft of tufts){
      if(Math.abs(tuft.x-x)<w+.65&&Math.abs(tuft.z-z)<d+.65)tuft.cleared=true;
      if(!tuft.cleared)for(let i=0;i<15;i++)indices.push(tuft.start+i);
    }
    geometry.setIndex(indices);
  };
}
