requireGameOrigin();
// Raid-only geometry. Never replace materials on the shared building models.
function createRaidEffects(){
  const root=new T.Group(),fires=new Map();
  scene.add(root);
  const transform=new T.Object3D(),tint=new T.Color();
  let time=0;
  function instances(geometry,material,count){
    const mesh=new T.InstancedMesh(geometry,material,count);
    mesh.count=0;
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(mesh);
    return mesh;
  }
  function put(mesh,x,y,z,sx,sy,sz,color,rx=0,ry=0,rz=0){
    if(mesh.count>=mesh.instanceMatrix.count)return;
    transform.position.set(x,y,z);
    transform.scale.set(sx,sy,sz);
    transform.rotation.set(rx,ry,rz);
    transform.updateMatrix();
    mesh.setMatrixAt(mesh.count,transform.matrix);
    mesh.setColorAt(mesh.count++,tint.setHex(color));
  }
  function upload(mesh){
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  }
  const flameShape=new T.ConeGeometry(.5,1,7,3);
  // Round out the base and give the tip a slight sideways curl.
  const vertices=flameShape.attributes.position;
  for(let i=0;i<vertices.count;i++){
    const t=vertices.getY(i)+.5;
    const width=.72+.68*Math.sin(t*Math.PI);
    vertices.setX(i,vertices.getX(i)*width+.15*t*t);
    vertices.setZ(i,vertices.getZ(i)*width);
  }
  const flames=instances(flameShape,new T.MeshBasicMaterial({fog:false}),1500);
  const smoke=instances(new T.IcosahedronGeometry(1,0),
    new T.MeshLambertMaterial({transparent:true,opacity:.36,depthWrite:false}),900);
  const sparks=instances(new T.OctahedronGeometry(1),new T.MeshBasicMaterial(),1200);
  const stone=new T.DodecahedronGeometry(1),box=new T.BoxGeometry();
  const ash=new T.CylinderGeometry(1,1,.065,14);
  const char=new T.MeshLambertMaterial({flatShading:true});
  const glow=new T.MeshBasicMaterial({color:0xff651e});
  function rubble(x,z,w,d){
    const radius=Math.min(w,d);
    const wreck=instances(box,char,30);
    const rocks=instances(stone,char,38);
    const ground=instances(ash,char,9);
    const coals=instances(box,glow,16);
    const rand=()=>Math.random()-.5;
    put(ground,x,.07,z,w,.8,d,0x352d27);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      put(ground,x+Math.cos(a)*w*.6,.08+i*.004,z+Math.sin(a)*d*.6,
        w*.43,1,d*.43,i%2?0x261e1a:0x463831);
    }
    for(let i=0;i<38;i++){
      const a=i*2.4,r=.22+Math.random()*.65,s=radius*(.07+Math.random()*.13);
      put(rocks,x+w*r*Math.sin(a),.12+s*.35,z+d*r*Math.cos(a),s*1.4,s,s,
        [0x51473f,0x302923,0x776654,0x493e37][i%4],rand(),a,rand());
    }
    for(let i=0;i<14;i++){
      const a=rand()*Math.PI,px=x+rand()*w,pz=z+rand()*d;
      const len=radius*(.55+Math.random()*.65),y=.24+radius*.08+Math.random()*.24;
      put(wreck,px,y,pz,len,.17,.22,i%2?0x241a15:0x3c281d,0,a,rand()*.5);
      put(coals,px,y+.1,pz,len*.42,.025,.036,0xffa55a,0,a);
    }
    for(const side of [-1,1])for(const end of [-1,1]){
      const px=x+side*w*.66,pz=z+end*d*.66,h=radius*(.22+Math.random()*.38);
      put(wreck,px,h/2,pz,.26,h,.28,0x2e211a,rand()*.45,0,rand()*.45);
      put(wreck,px,.23,pz,w*.55,.35,.32,0x584941,0,rand()*.25);
    }
    for(const mesh of [wreck,rocks,ground,coals]){upload(mesh);mesh.receiveShadow=true;}
  }
  function damage(site){
    const fraction=site.hp/site.maxHP;
    const stage=fraction<=0?4:fraction<=.25?3:fraction<=.5?2:fraction<=.75?1:0;
    if(!stage||fires.get(site)?.stage===stage)return;
    const model=site.model||site.mesh;
    const w=site.core||site.w||2,d=site.core||site.d||2;
    const {x,z}=site;
    const ruined=stage===4;
    if(ruined)rubble(x,z,w,d);
    const size=Math.min(1.6,Math.min(w,d)*.34+.4);
    const points=[];
    model.updateWorldMatrix(true,true);
    const down=new T.Vector3(0,-1,0);
    for(let i=0;i<[0,2,4,7,3][stage];i++){
      const angle=i*2.4+.6;
      const px=x+w*.57*Math.sin(angle),pz=z+d*.57*Math.cos(angle);
      const hit=ruined?null:new T.Raycaster(new T.Vector3(px,30,pz),down).intersectObject(model,true)[0];
      points.push({x:px,z:pz,y:ruined ? .36:Math.max(.2,(hit?.point.y||.6)-.24),phase:i*1.8+x+z});
    }
    fires.set(site,{stage,points,size,born:time});
  }
  function update(dt){
    time+=dt;
    flames.count=smoke.count=sparks.count=0;
    for(const {stage,points,size,born} of fires.values()){
      const ruined=stage===4;
      const intensity=ruined ? .22+.6*Math.exp(-(time-born)*.85):.65+stage*.21;
      const scale=size*intensity;
      for(const {x,y,z,phase} of points){
        const t=time+phase;
        for(let j=0;j<3;j++){
          const a=t*8+j*2.1;
          const h=scale*(1.1+.26*Math.sin(a)+.18*Math.sin(a*1.7));
          const px=x+(j-1)*scale*.24,pz=z+.16*scale*Math.cos(a);
          put(flames,px,y+h*.5,pz,scale*.76,h,scale*.76,j===1?0xff7016:0xf0430b,
            .16*Math.sin(a),a*.25,.22*Math.cos(a));
          put(flames,px,y+h*.32,pz+.16*scale,scale*.55,h*.73,scale*.54,
            j===1?0xffef94:0xffb41b,.26,a*.25,.14*Math.sin(a));
          const life=T.MathUtils.euclideanModulo(t*.56+j/3,1);
          const r=(.15+.48*life)*Math.sin(Math.PI*life)*size;
          put(smoke,x+life*life*1.6,y+scale+life*size*2.8,z+.28*Math.sin(a*.2),
            r,r*1.2,r,ruined?0x71665e:0x383331,t,phase,life);
          const spark=.047*size*(1-life);
          put(sparks,px+life*.8,y+life*scale*2.6,pz+.25*Math.cos(a),spark,spark*2,spark,0xffbd42);
        }
      }
    }
    for(const mesh of [flames,smoke,sparks])upload(mesh);
  }
  function dispose(){
    scene.remove(root);
    for(const mesh of root.children)mesh.dispose();
    for(const asset of [box,stone,ash,char,glow,flameShape,flames.material,
      smoke.geometry,smoke.material,sparks.geometry,sparks.material])asset.dispose();
    fires.clear();
  }
  return {damage,update,dispose};
}
