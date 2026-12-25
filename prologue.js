function startPrologue(complete,trip=null){
  mapMusic('prologue');
  const story=document.querySelector('#story');
  const mist=document.querySelector('#mist');
  const waypoint=document.querySelector('#waypoint');
  const speech=document.querySelector('#speech');
  const next=speech.querySelector('button');


  const main=story.parentElement;
  const world=new T.Scene();
  const view=new T.OrthographicCamera(-1,1,1,-1,.1,200);
  world.background=new T.Color(0x17272b);
  // Warm low sun, cool skylight and a narrow backlight separate silhouettes.
  const daylight=new T.DirectionalLight(0xffd29a,3.05);
  const backlight=new T.DirectionalLight(0x96dafa,.93);
  backlight.position.set(12,8,-24);
  world.add(daylight,daylight.target,backlight,new T.HemisphereLight(0xbadfff,0xad7960,1.32));
  let shadowSize=quality.value==='high'?2048:1024;
  daylight.shadow.mapSize.set(shadowSize,shadowSize);
  Object.assign(daylight.shadow.camera,{left:-33,right:33,top:33,bottom:-33,near:1,far:135});
  daylight.shadow.camera.updateProjectionMatrix();
  daylight.shadow.normalBias=.026;
  daylight.shadow.bias=-.00015;
  const shapes=new Set(),materials=new Map();
  function part(parent,shape,color,x,y,z,w,h,d){
    shapes.add(shape);
    if(!materials.has(color))materials.set(color,new T.MeshLambertMaterial({color,flatShading:true}));
    const mesh=new T.Mesh(shape,materials.get(color));
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    parent.add(mesh);
    return mesh;
  }
  const box=new T.BoxGeometry(),ball=new T.IcosahedronGeometry(1,1);
  const terrain=new T.Group();
  const forestTrail=trip?.road==='forest';
  const serpentPass=trip?.road==='pass';
  const bridgeZ=-4;
  const spawnZ=bridgeZ+(trip?(serpentPass?500:350):330);
  const ambushZ=(spawnZ+bridgeZ)/2;
  const south=spawnZ+19;
  function expeditionSlots(army){
    const xs=army.map(u=>u.x),zs=army.map(u=>u.z);
    const cx=(Math.min(...xs)+Math.max(...xs))/2,cz=(Math.min(...zs)+Math.max(...zs))/2;
    const compact=army.every((u,i)=>Math.abs(u.x-cx)<=4&&Math.abs(u.z-cz)<=4&&
      army.slice(0,i).every(v=>Math.hypot(u.x-v.x,u.z-v.z)>=
        (u.horseman||v.horseman?(u.horseman&&v.horseman?1.6:1.3):.9)));
    return compact?army.map(u=>({x:u.x-cx,z:u.z-cz})):spacedFormationSlots(army).slice(0,army.length);
  }
  const slots=trip?expeditionSlots(trip.army):[];
  const halfWidth=trip?Math.max(3,...slots.map(p=>Math.abs(p.x)+1),
    ...villageSlots(trip.count).slice(0,trip.count).map(p=>Math.abs(p.x)+1)):2.5;
  const trailWidth=trip?Math.max(halfWidth,...slots.map(p=>Math.abs(p.x)+1+Math.abs(p.z)*(serpentPass?.81:.31))):2.5;
  const palace=models[palaceKind].clone();
  palace.position.set(0,.08,-37);
  palace.visible=!trip;
  world.add(palace);
  const entranceZ=palace.position.z+buildings[palaceKind].size[1]/2+2;
  let palaceRevealed=false;
  const road=[];
  for(let z=forestTrail?bridgeZ:-48;z<=south;z+=3)road.push([roadX(z),z]);
  createTerrain(terrain,road,trailWidth);
  world.add(terrain);
  const foliage=new T.Group();
  const missionTrees=[];
  for(let i=0;i<210;i++){
    const z=Math.random()*90-45;
    if(!forestTrail&&Math.abs(z-bridgeZ)<7)continue;
    const x=(i%2?1:-1)*(13+Math.random()*10);
    const slender=Math.random()<.3;
    missionTrees.push({
      x,z,variant:slender?Math.floor(Math.random()*3):3+Math.floor(Math.random()*10),
      height:(slender?6.2:4.7)+Math.random()*2.3,angle:Math.random()*Math.PI*2
    });
  }
  const missionForest=plantForest(foliage,spaceTreeTrunks(missionTrees));
  const groves=[foliage];
  for(let i=1;i<(serpentPass?6:forestTrail?5:4);i++){
    const grove=foliage.clone();
    grove.position.z=i*96;
    grove.rotation.y=i%2?Math.PI:0;
    groves.push(grove);
  }
  world.add(...groves);
  function updateMissionQuality(){
    const level=['high','medium','low'].indexOf(quality.value);
    missionForest.setDetail?.(level);
    for(const grove of groves.slice(1)){
      grove.children.forEach((mesh,i)=>{
        mesh.geometry=foliage.children[i].geometry;
        mesh.boundingSphere=null;
      });
    }
    terrain.getObjectByName('Grass tufts').visible=level!==2;
    shadowSize=level===0?2048:1024;
    daylight.shadow.map?.dispose();
    daylight.shadow.map=null;
    daylight.shadow.mapSize.set(shadowSize,shadowSize);
  }
  updateMissionQuality();
  quality.addEventListener('change',updateMissionQuality);

  const objective=document.querySelector('#objective');
  const followRange=7;
  let escorting=false,waiting=false,arrived=false;
  const crossing=forestTrail?null:createPrologueCrossing(world,bridgeZ,shapes,materials,Math.max(1,halfWidth/3));
  const guide=trip?new T.Group():createStandingCharacter(abhayaAsset,abhayaTextures);
  guide.position.z=bridgeZ;
  guide.ring=part(guide,new T.RingGeometry(.82,.94,40),0xffd066,0,.08,0,1,1,1);
  guide.ring.rotation.x=-Math.PI/2;
  guide.speed=2.3;
  let guideVelocity=0;
  function roadX(z){
    if(trip)return (trip.road==='pass'?6*Math.sin((z-bridgeZ)*.135):4*Math.sin((z-bridgeZ)*.076))*T.MathUtils.smoothstep(Math.abs(z-bridgeZ),6,18);
    return 3*Math.sin(z*.16)*Math.min(1,Math.abs(z-bridgeZ)/10,Math.abs(z-entranceZ)/6);
  }
  function bridgeLimit(z){
    if(serpentPass&&Math.abs(z-outpostZ)<8)return 21;
    if(trip)return Math.min(11,halfWidth+Math.max(0,Math.abs(z-bridgeZ)-6));
    return Math.min(trip?11:7,2.8+Math.max(0,Math.abs(z-bridgeZ)-6));
  }
  let animateTreasure;
  if(!trip)world.add(guide);
  else{
    story.querySelector('.chapterLabel').textContent='Expedition';
    story.querySelector('#missionTitle').textContent=trip.road==='pass'?'Serpent Pass':'Forest Trail';
    if(forestTrail){
      // Recess the cave behind the loot so its roof clears the overhead camera.
      const cave=new T.Group();
      cave.position.z=bridgeZ-4;
      world.add(cave);
      const rock=new T.DodecahedronGeometry(1,0);
      const stone=[0x4e5044,0x68665a,0x55564c,0x77715d];
      const mouth=part(cave,ball,0x100f12,0,2,-1.6,4.2,4.4,2.3);
      mouth.material=new T.MeshBasicMaterial({color:0x100f12});
      part(cave,ball,0x29251c,0,.03,.45,4,.12,2.8);
      for(let i=0;i<13;i++){
        const a=i*Math.PI/12,x=5.4*Math.cos(a),y=5.6*Math.sin(a);
        const boulder=part(cave,rock,stone[i%4],x,y,-1.1,2,2.25,2.8);
        boulder.rotation.set(.2*Math.sin(i),i*.7,a);
        part(cave,rock,0x52652e,x,y+1.55,-1.25,1.9,.86,2.35).rotation.y=i;
      }
      for(const side of [-1,1]){
        for(let i=0;i<9;i++){
          const x=side*(6+i*.82),z=Math.sin(i*2)*1.8-1;
          const h=4.5-i*.34;
          part(cave,rock,stone[i%4],x,1,z,2.6,h,3).rotation.y=i;
          part(cave,rock,0x43632c,x,h+.4,z,2,.92,2.5);
          part(cave,rock,0x395429,x,.45,z+3,1.35,.97,1.4);
        }
        const x=side*3.3;
        part(cave,box,0x563019,x,1,2,.24,2,.24);
        part(cave,ball,0xffb332,x,2.22,2,.29,.59,.29);
        const glow=new T.PointLight(0xff9633,12,6);
        glow.position.set(x,2.55,2.2);
        cave.add(glow);
      }
    }
    animateTreasure=createExpeditionChest();
  }
  function createExpeditionChest(){
    const chest=new T.Group(),lid=new T.Group();
    chest.position.z=bridgeZ;
    chest.rotation.y=-.16;
    lid.position.set(0,1.24,-.82);
    chest.add(lid);
    world.add(chest);
    const brass=0xd68a29,gold=0xffcf57,bronze=0x783814,wood=0x512416;
    const jewel=serpentPass?0x31f4cb:0xeb3546;
    const plank=[0x873819,0x9d451f,0x763016,0xab5224];
    const coin=new T.CylinderGeometry(1,1,1,12);
    const gem=new T.OctahedronGeometry(1);
    // Bake the decorative pieces by finish, keeping the hinged lid independent.
    const batches=new Map(),pose=new T.Object3D(),v=new T.Vector3(),tint=new T.Color();
    function piece(parent,shape,color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
      const metal=color===brass||color===gold||color===bronze;
      const key=(parent===lid?'lid':'coffer')+(metal?'Metal':'Matte');
      if(!batches.has(key))batches.set(key,{parent,metal,xyz:[],rgb:[]});
      const {xyz,rgb}=batches.get(key);
      pose.position.set(x,y,z);
      pose.rotation.set(rx,ry,rz);
      pose.scale.set(w,h,d);
      pose.updateMatrix();
      tint.setHex(color);
      const attr=shape.attributes.position;
      for(let i=0;i<(shape.index?.count??attr.count);i++){
        v.fromBufferAttribute(attr,shape.index?shape.index.getX(i):i).applyMatrix4(pose.matrix);
        xyz.push(v.x,v.y,v.z);
        rgb.push(tint.r,tint.g,tint.b);
      }
    }
    piece(chest,box,wood,0,.56,0,2.88,.86,1.64);
    for(let i=0;i<3;i++){
      for(const side of [-1,1])piece(chest,box,plank[i],0,.44+i*.29,side*.79,2.94,.275,.1);
    }
    for(const y of [.25,1.18]){
      piece(chest,box,bronze,0,y,0,3.1,.17,1.8);
      piece(chest,box,gold,0,y+.04,0,3.13,.065,1.83);
    }
    const straps=[-1.43,-.87,.87,1.43];
    for(const x of straps){
      piece(chest,box,brass,x,.71,0,.18,1.08,1.79);
      for(const y of [.42,.72,1.01])piece(chest,ball,gold,x,y,.91,.047,.047,.033);
      piece(chest,box,bronze,x,.13,0,.22,.22,1.73);
    }
    // Barrel lid with curved bands and a raised lotus crest.
    const vault=new T.SphereGeometry(1,24,8,0,Math.PI*2,0,Math.PI/2);
    piece(lid,vault,wood,0,0,.82,1.46,.62,.84);
    vault.dispose();
    piece(lid,box,brass,0,0,.82,3.05,.09,1.78);
    piece(lid,box,wood,0,-.055,.82,2.8,.045,1.52);
    for(let i=0;i<13;i++){
      const a=(i+.5)*Math.PI/13;
      const y=.63*Math.sin(a),z=.82+.85*Math.cos(a);
      const pitch=-Math.atan2(.63*Math.cos(a),.85*Math.sin(a));
      piece(lid,box,plank[i%4],0,y,z,3,.13,.21,pitch);
      for(const x of straps){
        piece(lid,box,brass,x,y*1.07,.82+(z-.82)*1.06,.19,.16,.235,pitch);
        if(i%3===1)piece(lid,ball,gold,x,y*1.21,.82+(z-.82)*1.16,.052,.052,.052);
      }
    }
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      piece(lid,gem,i%2?brass:gold,.38*Math.sin(a),.705,.82+.38*Math.cos(a),.11,.075,.27,0,a);
    }
    piece(lid,coin,bronze,0,.755,.82,.29,.1,.29);
    piece(lid,coin,gold,0,.81,.82,.245,.07,.245);
    piece(lid,gem,jewel,0,.87,.82,.205,.155,.205);
    piece(lid,box,gold,0,-.14,1.77,.44,.56,.1);
    piece(lid,box,bronze,0,-.16,1.83,.31,.34,.04);
    piece(lid,gem,jewel,0,-.14,1.87,.13,.16,.1);
    for(let i=0;i<85;i++){
      const x=Math.sin(i*71)*1.14,z=Math.cos(i*31)*.54;
      piece(chest,coin,i%3?gold:brass,x,1.04+.055*(1-Math.abs(x))+.015*Math.sin(i),z,.15,.065,.15,.3*Math.cos(i),0,.23*Math.sin(i));
    }
    for(let i=0;i<18;i++){
      piece(chest,coin,i%3?gold:brass,(i%2?1:-1)*(1.22+.55*Math.sin(i*4)),.075+.025*(i%3),1.16+.39*Math.cos(i*7),.135,.055,.135,.13,0,.09);
    }
    coin.dispose();gem.dispose();
    for(const [key,{parent,metal,xyz,rgb}] of batches){
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
      geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
      geometry.computeVertexNormals();
      const material=new T.MeshStandardMaterial({vertexColors:true,metalness:metal?.43:.04,roughness:metal?.32:.73});
      shapes.add(geometry);materials.set(key,material);
      const mesh=new T.Mesh(geometry,material);
      mesh.castShadow=mesh.receiveShadow=true;
      parent.add(mesh);
    }
    const halo=part(chest,new T.RingGeometry(2.46,2.53,64),0xffce46,0,.14,0,1,1,1);
    halo.rotation.x=-Math.PI/2;
    const glow=new T.PointLight(0xffb637,12,6);
    glow.position.set(0,2.35,.45);
    chest.add(glow);
    return (now,distance)=>{
      const open=1-T.MathUtils.smoothstep(distance,3,7);
      lid.rotation.x=-1.48*open;
      glow.intensity=11+open*21+2*Math.sin(now*.004);
      halo.scale.setScalar(1+.035*Math.sin(now*.003));
    };
  }
  const company=new T.Group();
  world.add(company);

  const formation=trip?slots.map(p=>[roadX(spawnZ)+p.x,p.z]):[[-2,2],[2,2],[0,3.6]];
  const escort=formation.map(([x,z],index)=>{
    const unit=spawnSoldier(x,z+spawnZ,trip?.army[index]);
    company.add(unit);
    unit.rotation.y=Math.PI;
    unit.speed=unit.horseman?mountedTroopSpeed:5;
    return unit;
  });
  const horse=trip?new T.Group():createMountedKing();
  if(!trip)company.add(horse);
  horse.rotation.y=Math.PI;
  horse.position.z=spawnZ;
  horse.ring=escort[0].ring.clone();
  horse.ring.scale.setScalar(1.4);
  horse.add(horse.ring);
  const units=trip?escort:[horse,...escort],targets=new Map();
  const wolfPack=createWolfPack();
  function spawnWolf(){
    const wolf=wolfPack.spawn();
    world.add(wolf);
    return wolf;
  }
  const wolves=trip?[]:Array.from({length:4},spawnWolf);
  function placePack(){
    wolves.forEach((wolf,i)=>wolf.position.set(i%2?5:-5,0,ambushZ-Math.floor(i/2)*3));
  }
  function forestFighter(ranger=false){
    const enemy=spawnForestEnemy(0,0,ranger);
    world.add(enemy);
    enemy.ring.visible=true;
    enemy.ring.material.color.setHex(0xe63e28);
    return enemy;
  }
  if(!trip){
    wolves.push(forestFighter());
    placePack();
  }
  else{
    wolves.length=0;
    const camps=trip.road==='pass'?[437,367,324,178,95,48]:[285,135];
    camps.forEach((distance,index)=>{
      const z=bridgeZ+distance;
      const count=serpentPass?(index===2?4:3):2;
      for(let i=0;i<count;i++){
        const originalIndex=i;
        const bandit=serpentPass?(index%2===1||index===2||originalIndex%2===1):index===1;
        const enemy=bandit?forestFighter():spawnWolf();
        const columns=serpentPass?Math.ceil(count/2):count;
        enemy.position.set(roadX(z)+(i%columns-(columns-1)/2)*2.5,0,z+Math.floor(i/columns)*2.5);
        wolves.push(enemy);
      }
    });
  }
  const gates=[],ramparts=[];
  const outpostZ=spawnZ-200-2.2;
  const breached=()=>ramparts.some(piece=>piece.hp===0);
  const currentGate=()=>gates.find(g=>g.boss.hp&&(!g.boss.fort||!breached()));
  const collapses=new Set();
  function forestRockslide(wall,distance){
    // Bake the whole slide into one mesh, including the chips and plants.
    const ridge=distance===300;
    const palette=ridge?[0x4a5259,0x626b70,0x766e64,0x56575e,0x888477]:
      [0x766e64,0x857c6b,0x656364,0x928371,0x736e69];
    let seed=distance;
    const rand=()=>((seed=seed*16807%2147483647)/2147483647);
    const vertices=[],colors=[];
    const stone=new T.IcosahedronGeometry(1,3),chip=new T.IcosahedronGeometry(1,1);
    const tint=new T.Color(),moss=new T.Color(ridge?0x71953e:0x78903b),vein=new T.Color(ridge?0xc5c4ac:0xe1c397);
    function emit(v,c){
      vertices.push(v.x,v.y,v.z);
      colors.push(c.r,c.g,c.b);
    }
    const blocks=[];
    function boulder(x,y,z,w,h,d){
      const start=vertices.length/3;
      const points=(w>1?stone:chip).attributes.position;
      const base=new T.Color(palette[Math.floor(rand()*palette.length)]);
      const yaw=rand()*6.28,tilt=rand()*.55-.275,phase=rand()*6;
      const pivot=new T.Euler(0,yaw,tilt,'ZXY'),v=new T.Vector3();
      for(let i=0;i<points.count;i++){
        v.fromBufferAttribute(points,i);
        // Clip the rounded faces into fractured slabs with uneven ledges.
        const noise=Math.sin(v.x*5+phase)*Math.cos(v.z*6-v.y*3);
        v.multiplyScalar(1+.085*noise);
        v.x=Math.min(.83+v.y*.16,Math.max(-.86+v.z*.15,v.x));
        v.y=Math.min(.78+v.x*.15-v.z*.08,Math.max(-.8,v.y));
        v.z=Math.min(.84-v.y*.12,v.z);
        v.applyEuler(pivot);
        const layer=v.y+.22*v.x+.07*noise;
        tint.copy(base).lerp(vein,Math.abs(layer-.27)<.065?.32:0);
        if(w>.45)tint.lerp(moss,T.MathUtils.smoothstep(layer+.32*noise,.44,.87)*.86);
        tint.multiplyScalar((.77+.32*v.y+.1*noise)*(y<.4?.78:1));
        v.set(x+w*v.x,y+h*v.y,z+d*v.z);
        emit(v,tint);
      }
      blocks.push({start,end:vertices.length/3,x,y,z,w,h});
    }
    for(let i=-6;i<=6;i++){
      if(ridge){
        // Staggered slate shelves frame a low saddle behind the ranger.
        const x=i*1.95,z=-.32+.36*Math.cos(i*1.42);
        const peak=Math.abs(i+3)<2||Math.abs(i-4)<2;
        const height=1.45+rand()*.46+(peak?.7:0);
        boulder(x,height*.54,z,1.72+rand()*.41,height,1.42);
        boulder(x-.55,.69,z-1.02,1.27,1.25,1.03);
        boulder(x+.35,.48,z+1.24,1.38,.87,.82);
        boulder(x-.28,height*1.14,z+.06,1.56,.57+rand()*.28,1.12);
        if(peak)boulder(x+.12,height*1.28,z-.34,.9,1.12,.91);
        boulder(x-.56,.23,z+1.86,.48+rand()*.42,.42,.49);
        continue;
      }
      const x=i*1.95,z=.45*Math.sin(i*1.6);
      const h=1.25+rand()*.6+(i===-2||i===3?.95:0);
      boulder(x,h*.56,z,1.65+rand()*.5,h,1.35+rand()*.45);
      boulder(x+.75,.65,z-1.1,1.4,1.35,1);
      boulder(x-.5,.42,z+1.1,.7+rand()*.65,.65+rand()*.58,.8);
      if(i%3===0)boulder(x+.4,h*1.12,z-.2,1.1,.7,.85);
    }
    for(let i=0;i<105;i++){
      const r=.08+.44*rand()**2;
      boulder(rand()*25-12.5,r*.32,(rand()<.72?1:-1)*(1.28+rand()*1.14),r*1.3,r,r);
    }
    // Curved split leaves grow out of the rubble at the foot of the slide.
    for(let i=0;i<19;i++){
      const x=rand()*24-12,z=1.45+rand()*.48;
      const root=new T.Vector3(x,.03,z);
      for(let k=0;k<9;k++){
        const a=k*2.4,len=.35+rand()*.72;
        const tip=new T.Vector3(x+Math.cos(a)*len,.23+rand()*.52,z+Math.sin(a)*len);
        const mid=root.clone().lerp(tip,.55);
        mid.y+=.28;
        const side=new T.Vector3(-Math.sin(a)*.105,-.065,Math.cos(a)*.105);
        for(const sign of [-1,1]){
          const edge=mid.clone().addScaledVector(side,sign);
          emit(root,tint.setHex(0x294323));emit(edge,tint.setHex(0x63902c));emit(mid,tint.setHex(0x95b438));
          emit(mid,tint);emit(edge,tint.setHex(0x63902c));emit(tip,tint.setHex(0xb6cb4a));
        }
      }
    }
    stone.dispose();
    chip.dispose();
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    const material=new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide});
    shapes.add(geometry);
    materials.set('forestRockslide'+distance,material);
    const slide=new T.Mesh(geometry,material);
    slide.castShadow=slide.receiveShadow=true;
    wall.add(slide);
    wall.breakApart=()=>startCollapse(wall,slide,blocks,rand,false);
  }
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
  if(forestTrail){
    for(const distance of [150,300]){
      const z=spawnZ-distance;
      const ranger=distance===300;
      const boss=ranger?forestFighter(true):spawnWolf();
      boss.bossName=ranger?'Forest Ranger':'Wolf Boss';
      boss.position.set(roadX(z),0,z);
      boss.scale.setScalar(ranger?1.35:1.85);
      if(ranger){
        boss.ring.material.color.setHex(0xffaa33);
        boss.arrow=part(world,new T.ConeGeometry(.1,1.4,6),0xffcb59,0,0,0,1,1,1);
        boss.arrow.visible=false;
      }
      const ring=part(boss,new T.RingGeometry(1.06,1.18,40),0xff5325,0,.06,0,1,1,1);
      ring.rotation.x=-Math.PI/2;
      wolves.push(boss);
      const wall=new T.Group();
      wall.position.z=z-4;
      world.add(wall);
      forestRockslide(wall,distance);
      gates.push({boss,wall,distance});
    }
  }
  if(serpentPass){
    const layout=new Map();
    for(let i=-3;i<=3;i++){
      const type=i===0?'Gate':Math.abs(i)===3?'Tower':'Wall';
      layout.set(wallKey(i*4,0),{x:i*4,z:0,dir:0,type});
    }
    for(const tile of layout.values()){
      const mesh=new T.Mesh(wallShape(tile,wallMask(tile,layout)),rampartMaterial);
      mesh.position.set(roadX(spawnZ-200)+tile.x,0,outpostZ);
      mesh.castShadow=mesh.receiveShadow=true;
      if(tile.type==='Gate')gateDoors(mesh,tile,rampartMaterial);
      world.add(mesh);
      const piece=new T.Group();
      piece.position.set(mesh.position.x,0,outpostZ+2.2);
      piece.fort=true;
      piece.wall=mesh;
      piece.tile=tile;
      piece.layout=layout;
      world.add(piece);
      ramparts.push(piece);
      wolves.push(piece);
      if(tile.type==='Gate'){
        piece.bossName='Outpost Wall';
        gates.push({boss:piece,distance:200});
      }
    }
    for(const distance of [250,500]){
      const king=distance===500;
      const data=king?basiliskData:serpentData;
      const maps=data.images.map(src=>{
        const texture=new T.TextureLoader().load(src);
        texture.flipY=false;
        return texture;
      });
      maps[1].colorSpace=T.SRGBColorSpace;
      const clips=data.clips.map(clip=>T.AnimationClip.parse(clip));
      const boss=new T.Group();
      boss.position.set(roadX(spawnZ-distance),0,spawnZ-distance);
      boss.bossName=king?'Crowned Serpent':'Jade Serpent';
      boss.serpent=true;
      boss.king=king;
      world.add(boss);
      const model=new T.ObjectLoader().parse(data.asset);
      const mesh=model.getObjectByProperty('isSkinnedMesh',true);
      mesh.material.dispose();
      mesh.material=new T.MeshStandardMaterial({map:maps[1],normalMap:maps[2],
        roughnessMap:maps[0],metalnessMap:maps[0],metalness:1,roughness:1});
      mesh.castShadow=mesh.receiveShadow=true;
      mesh.frustumCulled=false;
      const size=king?18:8;
      model.scale.setScalar(size);
      model.position.set((king?.43:.41)*size,-(king?.044:.09)*size,king?.12*size:0);
      boss.add(model);
      const ring=part(boss,new T.RingGeometry(2,2.13,48),0xff6524,0,.08,0,1,1,1);
      ring.rotation.x=-Math.PI/2;
      if(king)ring.scale.setScalar(1.6);
      const mixer=new T.AnimationMixer(model);
      const actions=Object.fromEntries(clips.map(c=>[c.name,mixer.clipAction(c)]));
      let active=actions.Idle.play(),dead=false;
      function play(action,once=false){
        if(active===action)return;
        active.fadeOut(.12);
        active=action.reset();
        if(once){
          active.setLoop(T.LoopOnce,1);
          active.clampWhenFinished=true;
        }
        active.fadeIn(.12).play();
      }
      actions.Bite.setDuration(1.05);
      boss.bite=()=>{if(!dead)play(actions.Bite,true);};
      boss.die=()=>{
        if(dead)return;
        dead=true;
        ring.visible=false;
        play(actions.Death,true);
      };
      boss.animateSerpent=dt=>{
        if(!dead&&(active!==actions.Bite||!active.isRunning()))
          play(boss.sliding?actions['Side winding']:actions.Idle);
        mixer.update(dt);
        const ground=(king?.044:.09)+(king?.012:.055)*actions['Side winding'].getEffectiveWeight()*
          Number(actions['Side winding'].isRunning());
        model.position.y=-size*ground;
        if(dead&&active.paused)boss.visible=false;
        boss.sliding=false;
      };
      mixer.update(0);
      wolves.push(boss);
      gates.push({boss,distance});
    }
  }
  function breakTimbers(wall){
    // Bake a private copy in wall space, including both mirrored gate leaves.
    const xyz=[],rgb=[],uv=[],blocks=[],v=new T.Vector3();
    wall.updateMatrixWorld(true);
    const inverse=wall.matrixWorld.clone().invert();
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
      const x=rand()*3.6-1.8,y=.6+rand()*2.7,z=rand()*3.8-1.9;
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
  // Approach the opening on the near side, then clear the far edge before
  // steering back toward the formation slot. Keep the same gap mid-crossing.
  function throughOutpost(unit,goal){
    if(!serpentPass||!breached())return goal;
    const p=unit.position,dz=p.z-outpostZ;
    const side=Math.sign(dz)||1;
    if(unit.crossing){
      const {exit}=unit.crossing;
      if(Math.abs(p.z-exit.z)>.05)return exit;
      unit.crossing=null;
      return goal;
    }
    if(Math.abs(dz)>7)return goal;
    if(unit.marching&&side<0){
      if(goal.z>outpostZ-3)return new T.Vector3(goal.x,0,outpostZ-3.4);
      return goal;
    }
    if((goal.z-outpostZ)*side>=3)return goal;
    if(!unit.marching&&Math.abs(goal.z-outpostZ)<3){
      if(ramparts.some(w=>!w.hp&&Math.abs(goal.x-w.position.x)<=1.35)){
        if(Math.abs(p.x-goal.x)>.12&&Math.abs(dz)>=2.95)
          return new T.Vector3(goal.x,0,outpostZ+side*3.4);
        return goal;
      }
      goal.z=outpostZ+side*3.4;
      return goal;
    }
    const gap=ramparts.filter(w=>!w.hp).reduce((a,b)=>
      Math.abs(a.position.x-p.x)<=Math.abs(b.position.x-p.x)?a:b);
    const x=gap.position.x+(units.indexOf(unit)%3-1)*.82;
    if(Math.abs(p.x-x)>.12&&Math.abs(dz)>=2.94)
      return new T.Vector3(x,0,outpostZ+side*3.4);
    const exit=new T.Vector3(x,0,outpostZ-side*3.4);
    unit.crossing={exit};
    return exit;
  }
  function updateGates(dt){
    for(const piece of ramparts){
      if(piece.hp||!piece.wall.visible)continue;
      breakTimbers(piece.wall);
      piece.layout.delete(wallKey(piece.tile.x,0));
      for(const other of ramparts){
        if(other.hp)other.wall.geometry=wallShape(other.tile,wallMask(other.tile,piece.layout));
      }
      for(const unit of units){
        if(unit.opponent?.fort&&!unit.attackOrder?.hp)disengage(unit);
      }
    }
    for(const {boss,wall} of gates){
      if(boss.hp||!wall?.visible)continue;
      if(boss.arrow)boss.arrow.visible=false;
      wall.breakApart();
    }
    for(const effect of collapses)effect.update(dt);
    if(breached())for(const unit of units){
      const p=unit.position,dz=p.z-outpostZ;
      if(Math.abs(dz)>=2.95)continue;
      if(ramparts.some(w=>!w.hp&&Math.abs(p.x-w.position.x)<=1.35))continue;
      p.z=outpostZ+(Math.sign(dz)||1)*2.95;
    }
    const gate=currentGate();
    if(!gate)return;
    const boundary=gate.boss.fort?gate.boss.position.z+1.2:gate.wall?gate.wall.position.z+2.3:spawnZ-gate.distance-3;
    for(const unit of units){
      if(!unit.hp||unit.position.z>boundary)continue;
      unit.position.z=boundary;
      if(unit.movingAway){
        targets.delete(unit);
        unit.movingAway=false;
        unit.attackOrder=gate.boss;
      }
    }
  }
  const fighters=[...units,...wolves];
  const expeditionArmy=new Set(units);
  for(const actor of [guide,...fighters])actor.traverse(mesh=>{
    if(mesh.isMesh&&mesh.geometry.type!=='RingGeometry'&&(mesh.isSkinnedMesh||wolves.includes(actor)))mesh.castShadow=true;
  });
  // Each successive route adds 50% of base enemy health.
  const routeTier=trip?['forest','pass'].indexOf(trip.road):0;
  for(const fighter of fighters){
    fighter.maxHp=fighter.fort?625:
      fighter.serpent?(fighter.king?550:470):
      fighter.bossName?(fighter.arrow?280:250):wolves.includes(fighter)?(trip?(fighter.soldier?95:65):216):fighter===horse?2000:120;
    if(routeTier>0&&!fighter.fort&&wolves.includes(fighter)){
      fighter.maxHp=Math.round(fighter.maxHp*(1+routeTier*.5));
    }
    if(serpentPass&&!fighter.fort&&wolves.includes(fighter))fighter.maxHp*=fighter.bossName?6:3;
    fighter.hp=fighter.maxHp;
    fighter.cooldown=0;
  }
  let fighting=!!trip,packDefeated=false;
  const bridgeObjective=objective.textContent;
  function nearest(actor,opponents){
    let enemy=null,range=Infinity;
    for(const other of opponents){
      if(other.fort&&(!other.bossName||breached()))continue;
      const distance=actor.position.distanceTo(other.position);
      if(other.hp>0&&distance<range){
        enemy=other;
        range=distance;
      }
    }
    return {enemy,range};
  }
  function disengage(actor){
    actor.opponent=null;
    actor.bypass=null;
    actor.attack=null;
    if(actor===horse&&actor.windingUp){
      actor.windingUp=false;
      actor.cooldown=0;
      actor.cancelSwing();
    }
    actor.holding=false;
    actor.rotation.x=0;
  }
  function reservePosition(actor,enemy){
    const offset=actor.position.clone().sub(enemy.position);
    const heading=Math.atan2(offset.x,offset.z);
    const reach=actor.bossName||enemy.bossName?2.7:actor===horse||enemy===horse||actor.horseman||enemy.horseman?2.6:2.05;
    let bestScore=Infinity;
    for(let i=0;i<12;i++){
      const angle=heading+i*Math.PI/6;
      const slot=new T.Vector3(Math.sin(angle)*reach,0,Math.cos(angle)*reach);
      if(enemy.fort&&slot.z<1.25)continue;
      const point=enemy.position.clone().add(slot);
      let score=point.distanceTo(actor.position);
      for(const other of fighters){
        if(!other.hp||other===actor||other===enemy)continue;
        const occupied=other.opponent===enemy?other.slot:other.position;
        const distance=other.opponent===enemy?slot.distanceTo(occupied):point.distanceTo(occupied);
        score+=Math.max(0,2.1-distance)*10;
      }
      if(score<bestScore){
        bestScore=score;
        actor.slot=slot;
      }
    }
    if(actor.opponent!==enemy)actor.bypass=null;
    actor.opponent=enemy;
    actor.holding=false;
  }
  // Commit to a short detour until it clears the obstruction.
  let trailSearches=0;
  function steerPastFighters(actor,delta,dt){
    const p=actor.position,side=expeditionArmy.has(actor);
    if(actor.bypass?.wait>0&&(actor.bypass.wait-=dt)>0)return delta.set(0,0,0);
    const obstacles=fighters.filter(other=>other!==actor&&other.hp&&!other.fort&&
      (side!==expeditionArmy.has(other)||(other.holding&&other.opponent?.hp))&&p.distanceToSquared(other.position)<81);
    if(!obstacles.length){actor.bypass=null;return delta;}
    const clear=(x,z)=>{
      if(Math.abs(x)>bridgeLimit(z)&&Math.abs(x)>Math.abs(p.x))return false;
      if(serpentPass&&Math.abs(z-outpostZ)<2.9&&ramparts.some(w=>w.hp&&Math.abs(w.position.x-x)<2))return false;
      return !obstacles.some(o=>{
        const q=o.position,d=(x-q.x)**2+(z-q.z)**2;
        return d<1.45**2&&d<p.distanceToSquared(q)-1e-6;
      });
    };
    const step=Math.min(1,1/Math.max(.001,delta.length()));
    if(delta.lengthSq()<=1&&clear(p.x+delta.x,p.z+delta.z)){
      actor.bypass=null;
      return delta;
    }
    const plan=actor.bypass;
    if(plan?.steps&&(p.x+delta.x-plan.x)**2+(p.z+delta.z-plan.z)**2<2.25){
      while(plan.steps.length){
        const next=plan.steps.at(-1),dx=next.x-p.x,dz=next.z-p.z;
        if(dx*dx+dz*dz<.0025){plan.steps.pop();continue;}
        if(!clear(next.x,next.z))break;
        return delta.set(dx,0,dz);
      }
    }
    actor.bypass=null;
    if(clear(p.x+delta.x*step,p.z+delta.z*step))return delta;
    if(trailSearches>=4){
      actor.bypass={wait:.04+(actor.id%7)*.009};
      return delta.set(0,0,0);
    }
    trailSearches++;
    const queue=[{x:0,z:0}],seen=new Set([0]);
    let best=delta.lengthSq(),waypoint=null;
    for(let i=0;i<queue.length;i++){
      const node=queue[i];
      for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const x=node.x+dx,z=node.z+dz,key=x*16+z;
        if(Math.abs(x)>6||Math.abs(z)>6||seen.has(key))continue;
        seen.add(key);
        if(!clear(p.x+x,p.z+z))continue;
        const candidate={x,z,parent:node};
        queue.push(candidate);
        const score=(delta.x-x)**2+(delta.z-z)**2;
        if(score<best-.0001){best=score;waypoint=candidate;}
      }
    }
    if(!waypoint){
      if(actor.opponent)reservePosition(actor,actor.opponent);
      actor.bypass={wait:.32+(actor.id%7)*.023};
      return delta.set(0,0,0);
    }
    const steps=[];
    for(let node=waypoint;node.parent;node=node.parent){
      steps.push({x:p.x+node.x,z:p.z+node.z});
    }
    actor.bypass={steps,x:p.x+delta.x,z:p.z+delta.z};
    const next=steps.at(-1);
    return delta.set(next.x-p.x,0,next.z-p.z);
  }
  function separateFighters(){
    const alive=fighters.filter(actor=>actor.hp&&!actor.fort);
    for(let pass=0;pass<3;pass++){
      for(let i=0;i<alive.length;i++){
        for(let j=i+1;j<alive.length;j++){
          const a=alive[i],b=alive[j];
          if(expeditionArmy.has(a)!==expeditionArmy.has(b))continue;
          // Village formation slots are closer than melee separation. Only
          // push two allies apart while both are actively engaging enemies.
          if(expeditionArmy.has(a)&&expeditionArmy.has(b)&&
            (!a.engaging||!b.engaging))continue;
          const delta=b.position.clone().sub(a.position);
          const distance=delta.length();
          const overlap=(a===horse||b===horse?2.1:1.65)-distance;
          if(overlap<=0)continue;
          if(distance===0)delta.set(1,0,0);
          else delta.divideScalar(distance);
          const priorityA=a.movingAway?2:a.holding?1:0;
          const priorityB=b.movingAway?2:b.holding?1:0;
          const share=priorityA===priorityB ? .5 : Number(priorityA<priorityB);
          a.position.addScaledVector(delta,-overlap*share);
          b.position.addScaledVector(delta,overlap*(1-share));
        }
      }
    }
  }
  const flights=[];
  function defeatActor(actor){
    if(actor.forestEnemy)fallForestEnemy(actor,u=>{u.visible=false;});
    else if(expeditionArmy.has(actor))fallTroop(actor);
    else if(actor.serpent)actor.die();
    else if(!actor.animateWolf)actor.visible=false;
  }
  function advanceArrows(dt){
    for(let i=flights.length-1;i>=0;i--){
      const {arrow,target}=flights[i];
      const dir=target.position.clone().sub(arrow.position);
      dir.y+=target.bossName?2:1;
      if(!target.hp||dir.length()<=dt*26){
        target.hp=Math.max(0,target.hp-17);
        if(!target.hp)defeatActor(target);
        world.remove(arrow);
        flights.splice(i,1);
      }else{
        arrow.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize());
        arrow.position.addScaledVector(dir,dt*26);
      }
    }
  }
  const shaft=new T.ConeGeometry(.065,1.25,5);
  function fight(actor,enemy,dt){
    const beast=wolves.includes(actor);
    if(actor.opponent!==enemy){
      if(actor===horse&&actor.windingUp)disengage(actor);
      reservePosition(actor,enemy);
    }
    const delta=enemy.position.clone().sub(actor.position);
    if(enemy.fort&&actor.position.z<outpostZ){
      delta.z=outpostZ-2.2-actor.position.z;
      actor.slot.z=-Math.abs(actor.slot.z);
    }
    const range=delta.length();
    if(actor.archer&&range<=10){
      actor.route.length=0;
      actor.holding=true;
      turnUnit(actor,Math.atan2(delta.x,delta.z),dt);
      actor.cooldown=Math.max(0,actor.cooldown-dt);
      if(!actor.cooldown){
        const arrow=part(world,shaft,0xffda64,actor.position.x,actor.horseman?2.9:1.6,actor.position.z,1,1,1);
        flights.push({arrow,target:enemy});
        actor.cooldown=1.2;
        actor.attack='attack1';
      }
      reveal(actor.position);
      animateUnit(actor,dt);
      return;
    }
    const approach=delta.clone().add(actor.slot);
    const reach=actor.slot.length();
    actor.holding=range<=reach+(actor.holding ? .45 : .15)&&
      (actor.holding||approach.length()<.45||range<reach);
    const moving=!actor.holding;
    if(moving)steerPastFighters(actor,approach,dt);
    if(moving&&!approach.lengthSq()){
      if(actor.soldier){actor.route.length=0;animateUnit(actor,dt);}
      return;
    }
    const facing=moving&&approach.lengthSq()?approach:delta;
    const turn=actor.animateWolf?actor.face(facing,dt):0;
    if(!actor.animateWolf)turnUnit(actor,Math.atan2(facing.x,facing.z),dt);
    actor.cooldown=Math.max(0,actor.cooldown-dt);
    if(moving){
      if(actor===horse&&actor.windingUp){
        actor.windingUp=false;
        actor.cooldown=0;
        actor.cancelSwing();
      }
      const stride=Math.min(approach.length(),dt*(beast?4:actor.horseman?mountedTroopSpeed:5)*Math.max(0,Math.cos(turn)));
      if(actor.animateWolf)actor.wolfSpeed=dt?stride/dt:0;
      actor.position.addScaledVector(approach.normalize(),stride);
      if(actor===horse)travel+=stride;
    }else if(actor===horse&&!actor.cooldown&&!actor.windingUp){
      actor.swing();
      actor.windingUp=true;
      actor.cooldown=.32;
    }else if(!actor.cooldown&&turn<.25){
      if(actor===horse)actor.windingUp=false;
      actor.cooldown=beast ? 1.2 : actor===horse ? .63 : .95;
      actor.bite?.();
      const damage=actor.serpent?(actor.king?23:18):actor.bossName?13:beast?(serpentPass?12:9):19;
      enemy.hp=Math.max(0,enemy.hp-damage*(serpentPass&&actor.serpent?1.5:1));
      if(!enemy.hp)defeatActor(enemy);
    }
    if(actor.serpent)actor.sliding=moving;
    else if(beast&&actor.soldier){
      actor.route.length=moving?1:0;
      actor.speed=moving?4:0;
      if(!moving&&!actor.attack)actor.attack='attack1';
      animateUnit(actor,dt);
    }else if(!beast){
      reveal(actor.position);
      if(actor!==horse){
        actor.route.length=moving?1:0;
        if(!moving&&!actor.attack)actor.attack='attack1';
        animateUnit(actor,dt);
      }
    }
  }
  function advancePack(dt){
    if(trip){
      for(const enemy of wolves){
        if(!enemy.hp)continue;
        const near=nearest(enemy,units);
        if(enemy.fort)continue;

        if(enemy.arrow&&near.enemy){
          const arrow=enemy.arrow;
          if(arrow.visible){
            const delta=arrow.target.position.clone().add(new T.Vector3(0,1,0)).sub(arrow.position);
            if(delta.length()<=dt*22||!arrow.target.hp){
              arrow.visible=false;
              arrow.target.hp=Math.max(0,arrow.target.hp-12);
              if(!arrow.target.hp)defeatActor(arrow.target);
            }else{
              arrow.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
              arrow.position.addScaledVector(delta,dt*22);
            }
          }
          if(enemy.archer||near.range>3){
            enemy.cooldown=Math.max(0,enemy.cooldown-dt);
            enemy.route.length=0;
            if(near.range<11){
              turnUnit(enemy,Math.atan2(near.enemy.position.x-enemy.position.x,near.enemy.position.z-enemy.position.z),dt);
              if(!enemy.cooldown&&!arrow.visible){
                arrow.position.copy(enemy.position).y=1.9;
                arrow.target=near.enemy;
                arrow.visible=true;
                enemy.cooldown=1.65;
                enemy.attack='attack1';
              }
            }
            animateUnit(enemy,dt);
            continue;
          }
        }
        const range=enemy.bossName?15:12;
        // Keep the same combat slot when two soldiers are nearly equidistant.
        const current=enemy.animateWolf&&enemy.opponent?.hp>0?enemy.opponent:null;
        if(current&&enemy.position.distanceTo(current.position)<Math.min(range,near.range+1.5)){
          fight(enemy,current,dt);
        }else if(near.range<range)fight(enemy,near.enemy,dt);
        else if(enemy.animateWolf)disengage(enemy);
        else if(enemy.soldier){
          enemy.route.length=0;
          animateUnit(enemy,dt);
        }
      }
      return;
    }
    if(packDefeated)return;
    if(!fighting){
      for(const enemy of wolves)if(enemy.soldier)animateUnit(enemy,dt);
      if(!units.some(unit=>unit.position.z<=ambushZ+8))return;
      fighting=true;

    }
    for(const wolf of wolves){
      if(!wolf.hp)continue;
      const enemy=wolf.opponent?.hp&&!wolf.opponent.movingAway
        ?wolf.opponent:nearest(wolf,units).enemy;
      if(enemy&&Math.abs(enemy.position.z-ambushZ)<17){
        fight(wolf,enemy,dt);
      }else{
        disengage(wolf);
      }
    }
    if(units.every(unit=>!unit.hp)){
      targets.clear();
      follow=null;
      fighting=false;
      aimX=centerX=0;
      aimZ=center=ambushZ+17;
      units.forEach((unit,i)=>unit.position.set((i%2-.5)*2.5,0,center+Math.floor(i/2)*3));
      placePack();
      for(const actor of fighters){
        if(actor.forestEnemy){
          actor.motion=null;
          actor.attack=null;
          actor.ring.visible=true;
          actor.route.length=0;
          animateUnit(actor,0);
        }
        reviveTroop(actor);
        actor.visible=true;
        actor.hp=actor.maxHp;
        actor.cooldown=0;
        disengage(actor);
        actor.attackOrder=null;
        actor.movingAway=false;
        actor.holdGround=false;
      }
      objective.textContent='Regroup and defeat the ambush';
      return;
    }
    const defeated=wolves.filter(wolf=>!wolf.hp).length;
    const goal='Defeat the wolves and raider · '+defeated+' / '+wolves.length;
    if(objective.textContent!==goal)objective.textContent=goal;
    if(defeated===wolves.length){
      fighting=false;
      packDefeated=true;
      objective.textContent=bridgeObjective;
      horse.rotation.x=0;
      for(const unit of units){
        disengage(unit);
        unit.movingAway=false;
        unit.holdGround=false;
        if(!unit.hp){
          reviveTroop(unit);
          unit.hp=1;
          unit.visible=true;
        }
      }
    }
  }
  function drawHealth(){
    if(!fighting||!healthBarsOption.checked)return;
    for(const actor of fighters){
      if(!actor.hp)continue;
      if(trip&&wolves.includes(actor)&&nearest(actor,units).range>10)continue;
      const point=actor.position.clone();
      point.y=actor.serpent&&actor.king?10.6:actor.serpent||actor.fort?5.8:actor.bossName?4.4:actor===horse||actor.horseman?3.65:2.6;
      point.project(view);
      const x=(1+point.x)*innerWidth/2-19,y=(1-point.y)*innerHeight/2;
      if(actor.bossName&&(!actor.fort||!breached())){
        screen.save();
        screen.font='bold 15px Georgia';
        screen.textAlign='center';
        screen.lineWidth=3;
        screen.strokeStyle='#201508';
        screen.strokeText(actor.bossName,x+19,y-6);
        screen.fillStyle='#ffcf71';
        screen.fillText(actor.bossName,x+19,y-6);
        screen.restore();
      }
      screen.fillStyle='#161513';
      screen.fillRect(x,y,38,6);
      screen.fillStyle=wolves.includes(actor)?'#ff6346':'#96db55';
      screen.fillRect(x+1,y+1,36*actor.hp/actor.maxHp,4);
    }
  }
  let zoom=27,space=false,panning=false;
  let chosen=trip?[...units]:[],start=null,cursor=null,follow=null;
  const fog=document.createElement('canvas');
  fog.width=480;
  fog.height=(south+48)*10;
  const mask=fog.getContext('2d');
  const screen=mist.getContext('2d');
  let scale,centerX=trip?roadX(spawnZ):0,center=spawnZ-3,step=-1,last=performance.now(),travel=0;
  function reveal(point,radius=115){
    const x=240+point.x*10,y=480+point.z*10;
    const gradient=mask.createRadialGradient(x,y,radius*.65,x,y,radius);
    gradient.addColorStop(0,'black');
    gradient.addColorStop(1,'transparent');
    mask.fillStyle=gradient;
    mask.fillRect(x-radius,y-radius,2*radius,2*radius);
  }
  for(const unit of units){reveal(unit.position);if(trip)unit.ring.visible=true;}
  let aimX=centerX,aimZ=center,viewSpan=zoom;
  let hoverPoint=null;
  function wolfAt(e){
    if(!e||step>=0||packDefeated||!chosen.some(u=>u.hp))return null;
    let wolf=enemyUnderPointer(e,serpentPass?wolves.filter(w=>!w.fort):wolves,view,scale);
    if(!wolf&&serpentPass){
      const x=centerX+(e.clientX-innerWidth/2)/scale;
      const z=center+(e.clientY-innerHeight/2)/(scale*.8);
      if(Math.abs(x-roadX(spawnZ-200))<14.5&&Math.abs(z-outpostZ)<9){
        const ray=new T.Raycaster();
        ray.setFromCamera(new T.Vector2(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight),view);
        const intact=ramparts.filter(p=>p.hp>0);
        const hit=ray.intersectObjects(intact.map(p=>p.wall),true)[0];
        if(hit)wolf=intact.find(p=>p.wall===hit.object||p.wall.getObjectById(hit.object.id));
      }
      wolf??=wolves.find(u=>u.hp&&u.serpent&&Math.abs(x-u.position.x)<(u.king?2.6:1.8)&&z>=u.position.z-(u.king?8:4)&&z<=u.position.z+1.8);
    }
    if(!wolf)return null;
    const p=wolf.position;
    return mask.getImageData(240+p.x*10,480+p.z*10,1,1).data[3]>80?wolf:null;
  }
  function command(x,z,march=false){
    if(step>=0||!chosen.length)return;
    if(trip)chosen=chosen.filter(u=>u.hp);
    const offsets=trip?(chosen.length===units.length?chosen.map(u=>slots[units.indexOf(u)]):
      spacedFormationSlots(chosen).slice(0,chosen.length)):[];
    const marchGroup=trip&&march?{z:Math.max(...chosen.map((u,i)=>u.position.z-offsets[i].z)),frame:-1}:null;
    if(trip&&chosen.length){
      const front=Math.min(...offsets.map(p=>p.z)),back=Math.max(...offsets.map(p=>p.z));
      z=T.MathUtils.clamp(z,bridgeZ-front,spawnZ+6-back);
      const room=Math.min(...offsets.map(p=>bridgeLimit(z+p.z)-Math.abs(p.x)));
      x=T.MathUtils.clamp(x,-room,room);
    }
    if(chosen.length)showMovePing(view,x,z);
    chosen.forEach((unit,i)=>{
      unit.crossing=null;
      unit.bypass=null;
      unit.marching=march;
      unit.attackOrder=null;
      if(fighting){
        disengage(unit);
        unit.movingAway=!march;
        unit.holdGround=!trip;
      }
      if(trip){
        unit.marchGroup=marchGroup;
        unit.slotOffset=offsets[i];
        targets.set(unit,new T.Vector3(x+offsets[i].x,0,z+offsets[i].z));
        return;
      }
      const dx=chosen.length===1 ? 0 : (i%2-.5)*2.5;
      const endZ=T.MathUtils.clamp(z+Math.floor(i/2)*2.5,escorting?entranceZ:bridgeZ,spawnZ+6);
      const limit=bridgeLimit(endZ);
      targets.set(unit,new T.Vector3(T.MathUtils.clamp(x+dx,-limit,limit),0,endZ));
    });
    dragged=false;
    follow=chosen[0];
  }
  mist.oncontextmenu=waypoint.oncontextmenu=e=>e.preventDefault();
  let dragged=false;
  waypoint.onpointerdown=mist.onpointerdown=e=>{
    if(step>=0||!e.isPrimary||!(e.button===2||(e.button===0&&e.target===mist)))return;
    mist.setPointerCapture(e.pointerId);
    panning=e.button===2||space;
    dragged=false;
    start=cursor=e;
  };
  mist.onpointerleave=()=>{hoverPoint=null;};
  mist.onpointermove=e=>{
    hoverPoint=e;
    if(start?.pointerId!==e.pointerId||step>=0)return;
    if(panning){
      if(!dragged){
        if(start.button===2&&!isRightDrag(start,e)){
          cursor=e;
          return;
        }
        // Take control at the visible camera position, ignoring the click tolerance.
        aimX=centerX;
        aimZ=center;
        follow=null;
        dragged=true;
        mist.classList.add('panning');
      }
      aimX=T.MathUtils.clamp(aimX+(cursor.clientX-e.clientX)/scale,-18,18);
      aimZ=T.MathUtils.clamp(aimZ+(cursor.clientY-e.clientY)/(scale*.8),-39,spawnZ+6);
    }
    cursor=e;
  };
  mist.onlostpointercapture=()=>{start=null;mist.classList.remove('panning');};
  mist.onpointerup=e=>{
    if(start?.pointerId!==e.pointerId||step>=0)return;
    if(start.button===2){
      if(e.button===2&&!dragged&&!isRightDrag(start,e)){
        const wolf=start.target===mist&&wolfAt(e);
        if(wolf){
          fighting=true;
          for(const u of chosen.filter(u=>u.hp)){
            u.crossing=null;
            u.marching=false;
            targets.delete(u);
            disengage(u);
            u.movingAway=u.holdGround=false;
            u.attackOrder=wolf;
          }
        }else if(start.target===mist)command(centerX+(e.clientX-innerWidth/2)/scale,center+(e.clientY-innerHeight/2)/(scale*.8));
      }
      start=null;
      return;
    }
    if(panning||e.button!==0)return;
    const x=start.clientX,y=start.clientY;
    if(Math.hypot(x-e.clientX,y-e.clientY)<5){
      const ray=new T.Raycaster();
      ray.setFromCamera(new T.Vector2(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight),view);
      const hit=ray.intersectObjects(units,true).find(h=>h.object.visible);
      chosen=clickedUnits(e,units.find(unit=>hit&&unit.getObjectById(hit.object.id)),units);
    }else{
      chosen=units.filter(unit=>{
        const point=unit.position.clone();
        point.y=1;
        point.project(view);
        const px=(1+point.x)*innerWidth/2,py=(1-point.y)*innerHeight/2;
        return (px-x)*(px-e.clientX)<=0&&(py-y)*(py-e.clientY)<=0;
      });
    }
    for(const unit of units)unit.ring.visible=chosen.includes(unit);
    start=null;
  };
  mist.onwheel=e=>{
    e.preventDefault();
    if(step<0){
      zoom=T.MathUtils.clamp(zoom*Math.exp(e.deltaY*.001),15,55);
    }
  };
  function blockKeys(e){
    if(e.key==='Escape'&&!graphicsPanel.hidden){
      toggleSettings(false);
      settingsButton.focus();
      e.stopImmediatePropagation();
      return;
    }
    if(graphicsPanel.contains(e.target)||e.target===settingsButton){
      e.stopImmediatePropagation();
      return;
    }
    if(e.code==='Space')space=e.type==='keydown';
    if(e.key!=='Tab'&&e.key!=='Enter'&&e.key!==' ')e.preventDefault();
    e.stopImmediatePropagation();
  }
  window.addEventListener('keydown',blockKeys,true);
  window.addEventListener('keyup',blockKeys,true);
  let council=null;
  const welcome=[
    ['Chief Abhaya','මහානාග කුමරුනි, ඔබතුමාගේ පැමිණීම අපේක්ෂාවෙන් මා මෙහි රැඳී සිටියා. මෙතෙක් පැමිණි ගමන බොහෝ දුෂ්කර වන්නට ඇති.'],
    ['Prince MahaNaga','මා සිතුවාටත් වඩා රුහුණු දේශය සුන්දරයි, අභය කුමරුනි. මෙවන් සුන්දර දේශයකට පැමිණි පසු ගමන් විඩාවක් කෙසේ නම් දැනෙන්නද?'],
    ['Chief Abhaya','ඔබතුමා එසේ පැවසීම අපට මහත් සතුටක්. රුහුණේ ප්‍රාදේශීය පාලකයන් මේ වන විටත් මාගමට රැස්ව සිටිනවා. ඔවුන් සියලු දෙනාම ඔබතුමාගේ පැමිණීම අපේක්ෂාවෙන් සිටින්නේ. එබැවින් අප සමඟ මාගම වෙත පැමිණෙන ලෙස ගෞරවයෙන් ආරාධනා කරනවා.'],
    ['Prince MahaNaga','එසේ නම් අපි පිටත් වෙමු. රුහුණේ පාලකයන් හමුවීමට මමත් මහත් උනන්දුවෙන් සිටිනවා.']
  ];
  const voiceFolders={
    "Chief Abhaya": "අභය කුමරු (Jack)",
    "Prince MahaNaga": "මහානාග කුමරු (Adam)",
    "Minister Tissa": "තිස්ස අමාත්‍ය (Derek)",
    "General Sumitta": "සුමිත්ත සෙන්පති (Alan)"
};
  // The four bridge lines and the council share one continuous recording sequence.
  const firstCouncilClip=5;
  const voice=new Audio();
  function playArrivalVoice(speaker,number){
    if(!number)return;
    voice.src='Story/Chapter/Prologue_TheArrival/Voice/'+encodeURIComponent(voiceFolders[speaker])+'/'+number+'.mp3?v=arrival-2';
    voice.play().catch(error=>{
      if(error.name!=='AbortError')console.warn('Arrival voice',number,error);
    });
  }
  function dialogue(){
    voice.pause();
    step++;
    if(escorting&&!council){
      mist.style.display='none';
      story.classList.add('council');
      council=createCouncilHall(part,box,ball,guide);
      step=0;
    }
    const lines=council ? council.lines : welcome;
    if(step===lines.length&&!council){
      escorting=true;
      document.querySelector('#missionPart').textContent='Part II';
      step=-1;
      speech.hidden=true;
      story.classList.remove('talking');
      start=null;
      space=false;
      last=performance.now();
      requestAnimationFrame(tick);
      return;
    }
    if(step===lines.length){
      council.stop();
      next.disabled=true;
      const fade=story.animate([{backgroundColor:'#0004'},{backgroundColor:'#101e19'}],350,{fill:'forwards'});
      fade.onfinish=()=>{
        quality.removeEventListener('change',updateMissionQuality);
        toggleSettings(false);
        story.hidden=true;
        main.classList.remove('storyMode');
        window.removeEventListener('keydown',blockKeys,true);
        window.removeEventListener('keyup',blockKeys,true);
        mist.onpointerdown=mist.onpointermove=mist.onpointerup=mist.onwheel=null;
        mist.onlostpointercapture=waypoint.onpointerdown=next.onclick=null;
        const treeGeometries=new Set(),treeMaterials=new Set(),treeTextures=new Set();
        for(const mesh of groves.flatMap(grove=>grove.children)){
          mesh.dispose();
          treeGeometries.add(mesh.geometry);
          for(const material of [mesh.material].flat()){
            treeMaterials.add(material);
            if(material.map)treeTextures.add(material.map);
          }
        }
        treeGeometries.forEach(geometry=>geometry.dispose());
        treeMaterials.forEach(material=>material.dispose());
        treeTextures.forEach(texture=>texture.dispose());
        for(const effect of collapses)effect.dispose();
        collapses.clear();
        for(const shape of shapes)shape.dispose();
        for(const material of materials.values())material.dispose();
        for(const mesh of terrain.children){
          mesh.geometry.dispose();
          mesh.material.map?.dispose();
          mesh.material.dispose();
        }
        daylight.shadow.dispose();
        crossing?.dispose();
        renderer.shadowMap.needsUpdate=true;
        wolfPack.dispose();
        horse.dispose();
        guide.dispose();
        complete();
      };
      return;
    }
    story.classList.add('talking');
    speech.hidden=false;
    const [speaker]=lines[step];
    if(council)council.highlight(speaker);
    showChapterLine(...lines[step]);
    playArrivalVoice(speaker,step+(council?firstCouncilClip:1));
    next.textContent=step<lines.length-1?'Continue':council?'Enter village':'Follow Abhaya';
    next.focus();
  }
  next.onclick=dialogue;
  // Project the objective onto the same ground plane used by movement orders.
  const missionPanel=story.querySelector('.mission');
  const marchHint=story.querySelector('#march');
  let bearing=-Math.PI/2;
  function drawWaypoint(destination,meters){
    const cx=innerWidth/2,cy=innerHeight/2;
    const dx=(destination.position.x-centerX)*scale;
    const dy=(destination.position.z-center)*scale*.8;
    const x=cx+dx,y=cy+dy;
    if(x>0&&x<innerWidth&&y>0&&y<innerHeight){
      // A hollow footprint leaves the target and its health bar unobstructed.
      screen.save();
      screen.translate(x,y);
      screen.scale(1,.8);
      const radius=T.MathUtils.clamp(scale*(destination.serpent?2.7:1.65),17,62);
      screen.beginPath();
      for(let i=0;i<4;i++){
        const a=i*Math.PI/2;
        screen.moveTo(Math.cos(a-.4)*radius,Math.sin(a-.4)*radius);
        screen.arc(0,0,radius,a-.4,a+.4);
      }
      screen.strokeStyle='#382510ba';
      screen.lineWidth=4;
      screen.stroke();
      screen.strokeStyle='#ffda75';
      screen.lineWidth=2;
      screen.stroke();
      screen.restore();
    }
    // Hold the last direction when the camera is centered over the objective.
    if(Math.hypot(dx,dy)>10)bearing=Math.atan2(dy,dx);
    const ux=Math.cos(bearing),uy=Math.sin(bearing);
    const reach=Math.min((cx-51)/Math.abs(ux),(cy-30)/Math.abs(uy));
    let left=cx+ux*reach,top=cy+uy*reach;
    const panel=missionPanel.getBoundingClientRect();
    if(top<panel.bottom+22&&left<panel.right+48){
      if(top<=31&&panel.right+48<innerWidth-112)left=panel.right+48;
      else if(top<=31)left=innerWidth-51;
      else top=Math.min(cy*2-30,panel.bottom+24);
    }
    if(top<84&&left>innerWidth-112){
      left=innerWidth-51;
      top=84;
    }
    marchHint.classList.toggle('clearWaypoint',top>innerHeight-88);
    waypoint.hidden=false;
    waypoint.style.left=Math.round(left)+'px';
    waypoint.style.top=Math.round(top)+'px';
    waypoint.style.setProperty('--bearing',(bearing+Math.PI/2)+'rad');
    const label=Math.ceil(meters)+' m';
    if(waypoint.textContent!==label)waypoint.textContent=label;
  }
  function tick(now){
    const dt=Math.min(.05,(now-last)/1000);
    last=now;
    const previousTravel=travel;
    advanceArrows(dt);
    trailSearches=0;
    advancePack(dt);
    if(serpentPass)for(const boss of wolves)if(boss.serpent&&boss.visible)boss.animateSerpent(dt);
    // Help against active enemies without pulling the next patrol.
    const threats=trip?wolves.filter(enemy=>enemy.hp>0&&!enemy.fort&&
      nearest(enemy,units).range<(enemy.bossName?15:12)):wolves;
    for(const wolf of wolves)if(wolf.animateWolf&&wolf.visible){
      wolf.animateWolf(dt,wolf.wolfSpeed||0);
      wolf.wolfSpeed=0;
    }
    for(const unit of units){
      if(!unit.hp)continue;
      unit.engaging=false;
      if(unit.opponent&&!unit.opponent.hp)disengage(unit);
      if(fighting&&!unit.movingAway){
        if(!unit.attackOrder?.hp)unit.attackOrder=null;
        const nearby=nearest(unit,wolves);
        const assist=nearby.range<11?nearby:nearest(unit,threats);
        const enemy=unit.attackOrder||(unit.opponent?.hp?unit.opponent:assist.enemy);
        const engageRange=unit.holdGround ? (unit===horse?2.7:2.2) : combatResponseRange;
        const across=enemy&&serpentPass&&!enemy.fort&&
          (enemy.position.z-outpostZ)*(unit.position.z-outpostZ)<0;
        if(across&&unit.attackOrder&&breached())targets.set(unit,enemy.position.clone());
        if(enemy&&!across&&!unit.crossing&&(unit.attackOrder||unit.position.distanceTo(enemy.position)<engageRange)){
          unit.engaging=true;
          fight(unit,enemy,dt);
          continue;
        }
      }
      if(trip&&unit.marching&&unit.marchGroup){
        const group=unit.marchGroup,slot=unit.slotOffset;
        if(group.frame!==now){
          group.frame=now;
          const rear=Math.max(...units.filter(u=>u.hp&&u.marching&&u.marchGroup===group)
            .map(u=>u.position.z-u.slotOffset.z));
          group.z=Math.max(bridgeZ-4,rear-2,group.z-dt*(serpentPass?3.7:4.6));
        }
        const z=Math.max(bridgeZ,group.z+slot.z);
        targets.set(unit,new T.Vector3(roadX(group.z)+slot.x,0,z));
      }
      const destination=targets.get(unit);
      let target=destination&&throughOutpost(unit,destination);
      if(target===destination&&target&&unit.position.distanceToSquared(target)<.12**2){
        targets.delete(unit);
        unit.bypass=null;
        unit.movingAway=false;
        target=null;
      }
      if(target){
        const delta=target.clone().sub(unit.position);
        const remaining=delta.length();
        if(fighting)steerPastFighters(unit,delta,dt);
        const length=delta.length();
        const speed=unit===horse?T.MathUtils.clamp(length*1.7,1.8,5):unit.horseman?mountedTroopSpeed:5;
        const distance=Math.min(length,dt*speed);
        const oldX=unit.position.x,oldZ=unit.position.z;
        unit.position.addScaledVector(delta.normalize(),distance);
        const limit=bridgeLimit(unit.position.z);
        unit.position.x=T.MathUtils.clamp(unit.position.x,-limit,limit);
        // Face actual travel, keeping the last heading through final slot corrections.
        const dx=unit.position.x-oldX,dz=unit.position.z-oldZ;
        if(remaining>.28&&dx*dx+dz*dz>1e-8)turnUnit(unit,Math.atan2(dx,dz),dt);
        if(unit===horse)travel+=distance;
        if(distance===length&&target===destination&&remaining<=distance+.001){
          targets.delete(unit);
          unit.movingAway=false;
        }
        reveal(unit.position);
      }
      if(unit!==horse){
        unit.route.length=target&&!unit.bypass?.wait?1:0;
        animateUnit(unit,dt);
      }
    }
    if(fighting)separateFighters();
    if(gates.length)updateGates(dt);
    if(trip){
      chosen=chosen.filter(u=>u.hp);
      const alive=units.filter(u=>u.hp);
      const gate=currentGate();
      const goal=gate?(gate.boss.fort?'Breach one outpost section':'Defeat the '+gate.boss.bossName)+' at '+gate.distance+' m':'Reach the treasure';
      objective.textContent=goal+' · '+alive.length+' / '+units.length+' alive';
      const chestDistance=gate?Infinity:Math.min(...alive.map(u=>u.position.distanceTo(guide.position)));
      animateTreasure(now,chestDistance);
      if(!alive.length||chestDistance<=3){
        step=0;
        window.removeEventListener('keydown',blockKeys,true);
        window.removeEventListener('keyup',blockKeys,true);
        // Finish the WebGL frame before pausing for the result dialog.
        renderer.render(world,view);
        complete(!!alive.length);
        return;
      }
    }
    if(!trip&&!horse.deathPlayback)horse.animate(dt,dt>0?(travel-previousTravel)/dt:0);
    const guideX=guide.position.x,guideZ=guide.position.z;
    const survivors=units.filter(unit=>unit.hp>0);
    const gap=Math.min(...survivors.map(unit=>unit.position.distanceTo(guide.position)));
    if(escorting){
      if(!palaceRevealed&&units.some(unit=>unit.position.z<entranceZ+11)){
        reveal(palace.position,165);
        palaceRevealed=true;
      }
      waiting=gap>(waiting?followRange-.4:followRange);
      guide.walking=!waiting&&!arrived;
      if(guide.walking){
        const lead=Math.min(...survivors.map(unit=>unit.position.z));
        const catchUp=T.MathUtils.smoothstep(guide.position.z-lead,.6,3.6);
        const desired=T.MathUtils.lerp(guide.speed,5,catchUp);
        guideVelocity=T.MathUtils.damp(guideVelocity,desired,7,dt);
        // Account for bends so lateral travel does not accelerate the gait.
        const slope=(roadX(guideZ)-roadX(guideZ-.1))/.1;
        const z=Math.max(entranceZ,guideZ-guideVelocity*dt/Math.hypot(1,slope));
        const x=roadX(z);
        turnUnit(guide,Math.atan2(x-guide.position.x,z-guide.position.z),dt);
        guide.position.set(x,0,z);
        arrived=z===entranceZ;
      }else{
        guideVelocity=0;
        turnUnit(guide,0,dt);
      }
      objective.textContent=arrived?'Join Abhaya at the Royal Palace':waiting?'Abhaya is waiting · Move closer':'Follow Abhaya · Stay within 7 m';
    }
    const guideDistance=Math.hypot(guide.position.x-guideX,guide.position.z-guideZ);
    if(!trip)guide.animate(dt,dt>0?guideDistance/dt:0);
    if(fighting&&follow&&!follow.hp)follow=units.find(unit=>unit.hp);
    if(follow&&(!start||(start.button===2&&!dragged))){
      const approach=escorting?T.MathUtils.clamp((entranceZ+11-follow.position.z)/11,0,1):0;
      aimX=follow.position.x;
      aimZ=follow.position.z-3-approach*4;
      if(!targets.has(follow)&&!follow.marching)follow=null;
    }
    // Ease both axes together and limit the speed of distant recentering.
    const dx=aimX-centerX,dz=aimZ-center;
    const manual=panning&&dragged;
    const blend=1-Math.exp(-(manual?30:6)*dt);
    const fraction=manual?blend:Math.min(blend,viewSpan*1.4*dt/Math.max(.001,Math.hypot(dx,dz)));
    centerX+=dx*fraction;
    center+=dz*fraction;
    const desiredSpan=palaceRevealed&&center<entranceZ+8?Math.max(zoom,25):zoom;
    viewSpan=T.MathUtils.damp(viewSpan,desiredSpan,10,dt);
    scale=Math.min(innerHeight/viewSpan,innerWidth/18);
    const halfX=innerWidth/(2*scale),halfY=innerHeight/(2*scale);
    Object.assign(view,{left:-halfX,right:halfX,top:halfY,bottom:-halfY});
    view.position.set(centerX,80,center+60);
    view.lookAt(centerX,0,center);
    view.updateProjectionMatrix();
    for(const grove of groves)grove.visible=Math.abs(grove.position.z-center)<60+halfY/.8;
    missionForest.update(innerHeight/scale,{x:centerX,z:center},innerWidth/innerHeight);
    crossing?.update(now*.001,center,halfY/.8);
    daylight.castShadow=renderer.shadowMap.enabled;
    const focus=Math.round(center*shadowSize/66)*66/shadowSize;
    daylight.position.set(-38,34,focus+21);
    daylight.target.position.z=focus;
    if(daylight.castShadow)renderer.shadowMap.needsUpdate=true;
    renderer.render(world,view);
    drawUnitOutlines(view,units);
    mist.classList.toggle('attackCursor',!!(!start&&wolfAt(hoverPoint)));
    if(mist.width!==innerWidth||mist.height!==innerHeight){
      mist.width=innerWidth;
      mist.height=innerHeight;
    }

    screen.fillStyle='#000000';
    screen.fillRect(0,0,innerWidth,innerHeight);
    // Cut only explored areas out of the full-screen black layer.
    screen.globalCompositeOperation='destination-out';
    screen.drawImage(fog,innerWidth/2-(24+centerX)*scale,innerHeight/2-(48+center)*scale*.8,48*scale,(south+48)*scale*.8);
    screen.globalCompositeOperation='source-over';
    if(start&&!panning){
      screen.fillStyle='#adff5b24';
      screen.strokeStyle='#edffb5';
      const rect=[start.clientX,start.clientY,cursor.clientX-start.clientX,cursor.clientY-start.clientY];
      screen.fillRect(...rect);
      screen.strokeRect(...rect);
    }
    drawHealth();
    const destination=currentGate()?.boss||guide;
    const markerGap=destination===guide?gap:nearest(destination,units).range;
    drawWaypoint(destination,markerGap);
    if(!trip&&(!escorting||arrived)&&gap<=3){
      targets.clear();
      follow=null;
      start=null;
      dialogue();
    }else requestAnimationFrame(tick);
  }
  main.classList.add('storyMode');
  story.hidden=false;
  requestAnimationFrame(tick);
}
