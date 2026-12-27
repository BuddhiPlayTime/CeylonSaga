// Serialized into the Android bundle. Static details are baked into one colored mesh per building.
export function mobileBuildings(T, buildings) {
  const timber=0x874527, dark=0x50281d, teak=0xb96b35, gold=0xf5b643, straw=0xdda34c;
  const ivory=0xffdf9e, brick=0xb94e29, red=0xa12a24, stone=0x958674, shade=0x34232a;
  const mat=new T.MeshLambertMaterial({vertexColors:true});
  const cube=new T.BoxGeometry(), rock=new T.DodecahedronGeometry(.52);
  const log=new T.CylinderGeometry(.5,.5,1,8);
  const up=new T.Vector3(0,1,0), v=new T.Vector3(), color=new T.Color();
  const cache=new Map();

  function build(k,level) {
    const rich=level===2, trim=rich?gold:teak;
    const pos=[],rgb=[];
    function point(x,y,z,c,light=1) {
      pos.push(x,y,z);
      color.setHex(c);
      rgb.push(color.r*light,color.g*light,color.b*light);
    }
    function piece(shape,x,y,z,w,h,d,c,q) {
      const a=shape.attributes.position, ix=shape.index;
      for(let i=0;i<(ix||a).count;i++){
        v.fromBufferAttribute(a,ix?ix.getX(i):i);
        const light=.9+.2*v.y;
        v.set(v.x*w,v.y*h,v.z*d);
        if(q)v.applyQuaternion(q);
        point(x+v.x,y+v.y,z+v.z,c,light);
      }
    }
    const box=(x,y,z,w,h,d,c)=>piece(cube,x,y,z,w,h,d,c);
    function beam(a,b,r,c,round=false) {
      const dir=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
      const h=dir.length();
      piece(round?log:cube,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,h,r,c,
        new T.Quaternion().setFromUnitVectors(up,dir.normalize()));
    }
    function bake(name) {
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
      geo.computeVertexNormals();
      const mesh=new T.Mesh(geo,mat);
      mesh.castShadow=mesh.receiveShadow=true;
      mesh.name=name;
      pos.length=rgb.length=0;
      return mesh;
    }
    // Banded hipped roofs, raised corner battens and gilt ridge tips.
    function roof(x,y,z,w,d,h,c) {
      const ridge=w*.48;
      box(x,y-.09,z,w,.18,d,dark);
      box(x,y-.21,z,w-.36,.08,d-.36,timber);
      box(x,y,z,w+.04,.09,d+.04,trim);
      const corners=(t,lip)=>[[-1,1],[1,1],[1,-1],[-1,-1]].map(([a,b])=>
        [x+a*((w+(ridge-w)*t)/2+lip),y+h*(.7*t+.3*t*t),z+b*(d*(1-t)/2+.035+lip)]);
      for(let j=0;j<5;j++){
        const a=corners(j/5,.06), b=corners((j+1)/5,0);
        for(let i=0;i<4;i++){
          const n=(i+1)%4;
          // Narrow seams follow the taper of the tiles, without extra materials.
          const count=Math.ceil((i%2?d:w)*1.7);
          for(let seam=1;seam<count;seam++){
            const t=seam/count;
            const edge=(row,u)=>row[i].map((value,axis)=>value+(row[n][axis]-value)*u+(axis===1?.012:0));
            const l=edge(a,t),r=edge(a,t+.035/count),top=edge(b,t);
            for(const p of [l,r,top])point(...p,c,.43);
          }
          for(const p of [a[i],a[n],b[n],a[i],b[n],b[i]])point(...p,c,p===a[i]||p===a[n]?1.1:.68);
        }
      }
      for(let i=0;i<4;i++){
        const a=corners(0,.08)[i],b=corners(.5,.065)[i],e=corners(1,0)[i];
        beam(a,b,.105,trim);beam(b,e,.105,trim);
      }
      box(x,y+h,z,ridge+.34,.17,.21,trim);
      for(const s of [-1,1])beam([x+s*ridge/2,y+h,z],[x+s*(ridge/2+.28),y+h+.24,z],.12,trim);
    }
    function steps(x,z,w,h) {
      for(let i=0;i<3;i++)box(x,h*(3-i)/6,z+.27*i,w,h*(3-i)/3,.32,i===0?teak:stone);
    }
    function hall(x,z,w,d,y,h,c,open=false) {
      box(x,y+.09,z,w+.28,.18,d+.28,teak);
      if(!open)box(x,y+h/2,z,w-.12,h,d-.12,rich?ivory:0xdba461);
      for(const s of [-1,1])for(const t of [-1,1]){
        const a=x+s*w/2,b=z+t*d/2;
        box(a,y+h/2,b,.21,h,.21,timber);
        box(a,y+.22,b,.34,.26,.34,stone);
        box(a,y+h-.19,b,.33,.16,.33,trim);
      }
      if(!open){
        const f=z+d/2;
        box(x,y+h*.4,f,w*.32,h*.8,.15,dark);
        for(const s of [-1,1]){
          box(x+s*w*.073,y+h*.38,f+.09,w*.135,h*.74,.09,timber);
          box(x+s*w*.34,y+h*.56,f,w*.16,h*.36,.13,shade);
          box(x+s*w*.34,y+h*.56,f+.08,.075,h*.38,.08,trim);
          box(x+s*w/2,y+h*.53,z,.1,h*.4,d*.34,dark);
        }
        box(x,y+h*.81,f+.08,w*.4,.14,.19,trim);
        box(x,y+h*.38,f+.16,.14,.14,.08,gold);
      }
      roof(x,y+h,z,w+.9,d+.9,Math.min(d*.46,1.85),c);
    }
    function flag(x,y,z,c=red) {
      box(x,y+.9,z,.09,1.8,.09,dark);
      box(x+.48,y+1.3,z,1,.66,.07,c);
      box(x+.46,y+1.3,z+.04,.24,.24,.04,gold);
      piece(rock,x,y+1.82,z,.17,.3,.17,gold);
    }
    function fence(x,z,w,d,h) {
      for(const s of [-1,1]){
        for(const f of [.38,.78])box(x+s*w/2,h*f,z,.13,.14,d,teak);
        for(let i=-2;i<=2;i++)box(x+s*w/2,h/2,z+i*d/4,.19,h,.19,timber);
      }
    }
    const tile=rich?0xd44520:0xc7632e;
    function crest(x,y,z,r) {
      piece(log,x,y,z,r,.1,r,gold,new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI/2));
      piece(rock,x,y,z+.08,r*.57,r*.57,.2,red);
    }
    const base=new T.Group();
    if(k===0){
      box(0,.17,0,4.3,.34,3.9,stone);
      hall(0,0,4,3.5,.34,1.92,rich?tile:straw);
      steps(0,1.98,1.6,.36);
      if(rich)roof(0,2.04,1.92,2.4,1.35,.78,brick);
    }else if(k===1){
      for(const x of [-1.95,0,1.95])for(const z of [-1.85,1.85]){
        box(x,.42,z,.32,.84,.32,timber);
        box(x,.2,z,.58,.4,.58,stone);
      }
      hall(0,0,4.25,3.8,.82,1.65,rich?tile:straw);
      for(const x of [-1.8,-1.07,1.07,1.8]){
        box(x,1.65,1.94,.09,1.56,.09,timber);
        box(x,1.25,1.97,.14,.12,.12,trim);
      }
      if(rich)roof(0,3.69,0,2.75,2.38,.91,brick);
      steps(0,2.07,1.55,.85);
      for(const s of [-1,1])for(let i=0;i<2;i++){
        const x=s*(1.26+i*.7);
        piece(log,x,.41,2.28,.7,.82,.7,teak);
        piece(rock,x,.84,2.28,.7,.36,.7,ivory);
        box(x,.65,2.28,.72,.09,.62,straw);
      }
    }else if(k===2||k===9){
      const big=k===9, r=big?2.1:1.28,h=big?5.6:6.4;
      for(const s of [-1,1])for(const t of [-1,1]){
        const x=s*r,z=t*r;
        box(x,h/2,z,.43,h,.43,timber);
        box(x,.46,z,.73,.92,.73,stone);
        for(let i=0;i<2;i++){
          const a=i*h/2,b=a+h/2;
          beam([x,a,z],[-x,b,z],.21,teak);
          beam([x,a,z],[x,b,-z],.21,teak);
        }
      }
      for(const y of [.9,h/2,h]){
        box(0,y,0,2*r+.77,.28,2*r+.77,dark);
        for(const s of [-1,1])for(const t of [-1,1])box(s*r,y,t*r,.58,.15,.58,gold);
      }
      box(0,h+.15,0,2*r+1,.16,2*r+1,gold);
      if(!big){
        hall(0,0,3.1,3.1,h+.2,2.05,brick,true);
        for(const s of [-1,1]){
          box(0,h+1.12,s*1.55,3.61,.13,.26,gold);
          box(s*1.55,h+1.12,0,.26,.13,3.61,gold);
          box(0,h+.71,s*1.55,3.45,.7,.18,teak);
          box(s*1.55,h+.71,0,.18,.7,3.45,teak);
        }
      }else{
        piece(log,0,6.12,0,3.7,.6,3.7,timber);
        base.add(bake('Foundation'));
        const head=new T.Group();
        head.name='BallistaHead';head.position.y=5.8;head.scale.setScalar(.049);
        base.add(head);
        box(0,1.32,0,1.05,1.84,1.04,dark);
        box(0,2.28,0,.82,.62,4.2,teak);
        for(const s of [-1,1]){
          beam([0,2.47,1.34],[s*2.3,2.47,.94],.31,timber);
          beam([s*2.3,2.47,.94],[s*2.86,2.47,.12],.23,gold);
          beam([s*2.86,2.47,.12],[0,2.6,-1.6],.062,ivory);
        }
        const mount=bake('Bow');
        mount.scale.setScalar(1/.049);head.add(mount);
        for(const s of [-1,1]){
          for(let i=0;i<8;i++){
            const p=j=>[0,.65*Math.cos(j*Math.PI/4),.65*Math.sin(j*Math.PI/4)];
            beam(p(i),p(i+1),.15,gold);
            if(i%2===0)beam([0,0,0],p(i),.12,timber);
          }
          const wheel=bake(s<0?'Wheel_1':'Wheel_2');
          wheel.scale.setScalar(1/.049);wheel.position.set(s*14,36,-9);head.add(wheel);
        }
        const bolt=makeBallistaBolt();
        bolt.name='LoadedBolt';bolt.rotation.x=Math.PI/2;bolt.position.set(0,56,6);
        bolt.scale.setScalar(1/.049);head.add(bolt);
        return base;
      }
    }else if(k===3){
      hall(-1.05,-.96,4.75,2.75,0,1.93,rich?tile:straw,true);
      for(let i=0;i<3;i++)for(let j=0;j<4-i;j++){
        const y=.29+i*.48,z=.94+(j+i*.5)*.58;
        beam([-3.4,y,z],[.9,y,z],.56,timber,true);
        beam([.91,y,z],[.93,y,z],.45,straw,true);
      }
      for(let i=0;i<3;i++){
        const x=2+i*.63;
        beam([x,.28,-2.5],[x,.28,2.48],.58,teak,true);
      }
      if(rich){
        for(const x of [1.65,3.48])for(const z of [-1.8,1.8])box(x,.8,z,.14,1.6,.14,dark);
        roof(2.53,1.6,0,2.4,4,.85,brick);
      }
    }else if(k===4){
      hall(-1.52,-1.52,3.9,2.52,0,1.8,rich?tile:0x6e6560,true);
      for(let i=0;i<12;i++){
        const r=.68+(i%4)*.23;
        piece(rock,-3.2+i%5*1.1,.42+(i>9?.71:0),1+Math.floor(i/5)*.8,r,r*1.24,r,[stone,0x746c65,0xc5b28e][i%3]);
      }
      box(2.42,2,-.9,.44,4,.44,timber);
      beam([2.42,1.4,-.9],[2.42,3.92,1.1],.25,teak);
      box(2.42,4,.48,.32,.32,4.8,teak);
      box(2.42,2.95,2.61,.08,2.12,.08,dark);
      piece(rock,2.42,1.54,2.61,1.15,1.1,1,stone);
      if(rich)flag(2.42,4,-.88);
    }else if(k===5){
      box(0,.31,0,12.9,.62,7.4,stone);
      box(0,.69,0,13,.18,7.5,gold);
      hall(0,-1,6.4,5,.78,2.94,brick);
      for(const s of [-1,1])hall(4.97*s,0,2.82,5.9,.78,2.28,0xcc4022);
      hall(0,2.6,4.1,2,.78,2.2,0xe15420,true);
      steps(0,3.9,3.7,.8);
      roof(0,5,-1,5.32,3.58,1.65,0xe15420);
      for(const x of [-1.08,0,1.08])piece(rock,x,6.97,-1,.36,x===0?1.12:.74,.36,gold);
      for(const x of [-1.55,1.55]){
        box(x,1.92,3.63,.28,2.23,.28,red);
        for(const y of [1.04,2.69])box(x,y,3.63,.39,.24,.39,gold);
      }
      box(0,2.75,3.67,3.25,.45,.19,red);
      crest(0,2.78,3.89,.69);
      for(const x of [-3.44,3.44])flag(x,.76,3.43);
    }else if(k===6){
      hall(0,-2.52,7.32,2.62,0,2.65,tile);
      for(const s of [-1,1]){
        hall(s*3.02,1.16,1.56,4.82,0,1.94,rich?brick:straw,true);
        flag(s*2.1,0,3.73);
        for(let i=0;i<3;i++){
          const z=.08+i*1.15;
          beam([s*2.13,1.05,z],[s*2.38,1.05,z],.94,red,true);
          piece(rock,s*2.11,1.05,z,.26,.39,.39,gold);
        }
      }
      for(const x of [-1.76,1.76]){
        box(x,1.7,-1.06,.71,1.82,.08,red);
        crest(x,1.91,-.97,.43);
      }
      if(rich)roof(0,3.84,-2.52,4,2.3,1.14,red);
    }else if(k===7){
      hall(0,-2.36,7.66,2.58,0,1.83,rich?tile:straw,true);
      for(const s of [-1,1]){
        const x=s*2.45;
        for(const a of [-1,1])box(x+a*1.71,1.03,1.78,.14,2.06,.14,timber);
        box(x,.43,2.08,3.55,.86,1.37,timber);
        for(let i=0;i<7;i++){
          const p=x+(i-3)*.55,c=i%2?ivory:s>0?0x287875:red;
          beam([p,2.74,-.88],[p,2.02,2.08],.55,c);
          box(p,1.8,2.08,.55,.46,.12,c);
          piece(rock,p,.98,2.39,.52,.48,.6,[gold,0x8ea940,0xe64a1e][i%3]);
        }
      }
      if(rich)flag(0,3,-2.36);
    }else if(k===8){
      hall(0,-2,8.82,4.1,0,2.72,rich?tile:straw,true);
      box(0,1.23,-3.91,8.83,2.46,.19,timber);
      fence(0,2.16,8.48,4.38,1.34);
      for(const x of [-3,0,3]){
        box(x,.65,-.14,2.86,1.3,.16,teak);
        box(x,1.48,-.58,.8,1.34,1.77,timber);
        beam([x,1.45,-.48],[x,2.18,.48],.6,timber);
        box(x,2.03,.65,.48,.52,.97,teak);
        box(x,1.94,1.07,.51,.38,.34,dark);
        for(const s of [-1,1])box(x+s*.18,2.38,.41,.12,.35,.16,dark);
        box(x,2.05,.85,.52,.56,.09,gold);
      }
      if(rich)roof(0,3.91,-2,4.6,2.7,1.12,brick);
    }
    return base.add(bake(buildings[k].name));
  }
  return (kind,level=1)=>{
    const tier=level===2&&![2,5,9].includes(kind)?2:1;
    const key=kind+':'+tier;
    if(!cache.has(key))cache.set(key,build(kind,tier));
    return cache.get(key);
  };
}
