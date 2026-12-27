import {workshop,random,mix} from './workshop.mjs';

// Barracks face +Z at both tiers, with a raised training veranda to the east.
export async function makeBarrack(level){
  const rich=level===2,rand=random(872+level);
  const {box,beam,face,lathe,finish}=workshop(rand);
  const dark=0x723719,wood=0xc2682e,oak=0xe48b40,rope=0xffbf58;
  const red=0xb32d1c,iron=0x635349,steel=0xb5a59a,brass=0xe8a34c;
  const tau=Math.PI*2,top=rich?5.02:4.46,front=rich?3.38:3.12;
  const stick=(a,b,r,c)=>beam(a,b,r,r,c);
  const circle=(i,n)=>[Math.sin(i*tau/n),Math.cos(i*tau/n)];

  // Broad, overhanging palm-leaf courses. The upper tier draws in at both ends.
  function thatch(cx,cz,w,d,peak,drop,rows,bundles,small=false){
    const hip=rich&&!small?.94:0;
    const edge=(s,u,v,lift=0)=>[cx+s*w*u,peak-drop*u-.115*Math.sin(Math.PI*u)+lift,
      cz+v*(d-hip*(1-u))];
    for(const s of [-1,1]){
      for(let j=0;j<4;j++){
        const a=j/4,b=(j+1)/4;
        face([edge(s,a,-1),edge(s,b,-1),edge(s,b,1),edge(s,a,1)],dark,.82);
      }
      for(let i=0;i<rows;i++){
        const a=i/rows,b=(i+1)/rows;
        for(let j=0;j<bundles;j++){
          const v=(2*j+1-bundles)/bundles,g=1.09/bundles;
          const t=b+.018+rand()*(rich?.027:.051);
          const head=edge(s,a,v,.058),tip=edge(s,t,v,.198+rand()*.075);
          const tint=rich?(rand()<.32?0xffab42:0xed8b2c):(rand()<.4?0xffbd39:0xffa42c);
          const shine=rich?.86+rand()*.42:1.01+rand()*.37;
          for(const sign of [-1,1]){
            const p=edge(s,a,v+sign*g,.058),q=edge(s,t-.026,v+sign*g,.196);
            face([p,head,tip,q],tint,shine,[.47,.62,1.25,1],.052);
            // The cut edge is dark beneath each individual sheaf.
            face([tip,q,edge(s,t-.026,v+sign*g,.053),edge(s,t,v,.05)],tint,.54);
            if(!small){
              const tail=mix(tip,q,.61);
              face([mix(head,p,.48),mix(tip,q,.2),[tail[0]+s*.074,tail[1]-.069,tail[2]]],
                0xffc35c,shine,[.45,1,.78],.028);
            }
          }
        }
      }
      for(const v of [-1,1]){
        stick(edge(s,0,v,-.05),edge(s,1,v,-.085),.16,wood);
        if(hip){
          const apex=[cx,peak+.065,cz+v*(d-hip)];
          const corner=edge(s,1,v,.026);
          face([apex,corner,[cx,peak-drop,cz+v*d]],wood);
        }
      }
    }
    if(hip)for(const s of [-1,1]){
      // Folded hood over the short end of each hipped roof.
      for(let row=0;row<rows;row++){
        const pt=(t,x,l)=>[cx+w*t*x,peak-drop*t+l,cz+s*(d-hip+hip*t)];
        if(row===0)face([pt(0,0,0),pt(1,1,0),pt(1,-1,0)],wood);
        const rowDepth=.075;
        const a=(row+.01)/rows,b=(row+1)/rows;
        const count=(row+1)*4;
        for(let i=0;i<count;i++){
          const left=2*i/count-1,right=left+2/count;
          const tip=pt(b,(left+right)/2,.08);
          tip[2]+=s*(rowDepth+rand()*.048);tip[1]-=.08;
          const c=rand()<.5?0xf19a36:0xffaf40;
          face([pt(a,left,.015),pt(a,right,.015),pt(b,right,.07),pt(b,left,.07)],c,1.12,[.5,.49,1.1,1.06]);

          face([pt(b,right,.07),tip,pt(b,left,.07)],c,1.13,[.95,1.21,.86]);
        }
      }
    }
    const length=d-hip+.11,r=small?.138:.21;
    function ridge(z0,z1,radius,c){
      const p=(i,z)=>[cx+radius*Math.cos(i*tau/8),peak+.165+radius*Math.sin(i*tau/8),cz+z];
      for(let i=0;i<8;i++){
        face([p(i,z0),p(i+1,z0),p(i+1,z1),p(i,z1)],c);
        if(z1===length)face([p(i,z1),p(i+1,z1),[cx,peak+.165,cz+z1]],oak);
      }
    }
    ridge(-length,length,r,wood);
    const bands=small?3:6;
    for(let j=0;j<bands;j++){
      const z=(length-.13)*(2*j/(bands-1)-1);
      ridge(z-.115,z+.115,r+.031,dark);
      for(const s of [-1,1])ridge(z+s*.045-.033,z+s*.045+.033,r+.057,rope);
    }
    for(const s of [-1,1]){
      box(cx,peak+.27,cz+s*(length-.043),r*1.55,r*2.07,.21,oak);
      box(cx,peak+.289,cz+s*(length+.069),r*1.07,r*1.01,.035,wood);
    }
  }

  // Raised floorboards, masonry shoes and mortised timber frames.
  box(-.75,.23,0,5.42,.46,front*2+.15,dark);
  for(let j=0;j<14;j++)box(-3.18+j*.415,.515,0,.402,.163,front*2+.54,oak,.87+rand()*.26);
  for(const x of [-3.08,-.36,1.87])for(const z of [-front,0,front]){
    box(x,.38,z,.5,.68,.51,0x865539);
    box(x,1.76,z,.32,2.67,.32,wood);
    for(const y of [.75,2.61]){
      box(x,y,z,.43,.175,.43,dark);
      box(x,y+.11,z,.46,.089,.46,oak);
    }
    for(let i=0;i<3;i++)box(x,2.77+i*.057,z,.39,.039,.39,rope);
    if(x===1.87)stick([x,2.16,z],[x-.77,2.98,z],.14,oak);
  }
  for(const s of [-1,1]){
    const z=front*s, gable=z-(rich?.57:0)*s;
    box(-1.76,1.67,z,2.62,2.28,.195,wood);
    box(-.62,2.97,z,5.52,.26,.29,dark);
    box(-.62,3.07,z,5.65,.104,.335,oak);
    face([[-3.45,2.96,gable],[2.55,2.96,gable],[-.39,top,gable]],dark);
    for(let j=-3;j<=3;j++){
      const h=(top-3.05)*(1-Math.abs(j)*.219);
      box(-.39+j*.595,3.03+h/2,gable,.124,h,.24,wood);
    }
    // Warm shuttered lattice windows on the enclosed guard room.
    const pane=(x,y,w,h,d,c)=>box(x,y,z+s*d,w,h,.121,c);
    pane(-1.72,1.75,1.73,1.04,.13,dark);
    for(const dx of [-.33,.33])for(const dy of [-.18,.18])
      pane(-1.72+dx,1.75+dy,.584,.292,.19,rich?0xffdd42:0xffbd34);
    for(const dy of [-.54,.55])pane(-1.72,1.75+dy,1.95,.173,.27,oak);
    for(const dx of [-.83,.83])pane(-1.72+dx,1.75,.153,1.07,.23,wood);
  }
  for(const x of [-3.06,-.36]){
    box(x,1.7,0,.153,2.34,front*2,wood);
    for(const z of [-1.53,1.53])box(x+.101,1.67,z,.119,2.12,.136,dark);
  }
  for(let j=0;j<3;j++){
    box(2.71+.28*j,.4-j*.123,1.25,.35,.18,2.11,oak);
    box(2.86+.28*j,.335-j*.123,1.25,.06,.074,2.12,dark);
  }
  for(const z of [.14,2.36])stick([2.51,.562,z],[3.49,.112,z],.141,wood);
  thatch(-.39,0,3.28,front+.58,top,top-2.76,rich?5:4,rich?33:30);

  // Armory lean-to on the right, open to the training yard.
  box(3.08,.153,-1.84,2.46,.29,2.97,wood);
  for(const z of [-3.02,-.65])for(const x of [2.18,3.87]){
    box(x,1.36,z,.19,2.39,.19,wood);
    box(x,.459,z,.34,.35,.34,dark);
    box(x,2.43,z,.26,.167,.26,oak);
    stick([x,1.99,z],[x+(x<3?.43:-.43),2.5,z],.113,oak);
  }
  box(3.05,1.08,-2.97,1.71,1.53,.12,dark);
  thatch(3.08,-1.85,1.27,1.57,3.45,.99,rich?3:2,13,true);

  // Folded crimson standards, with crossed blades on each face.
  function banner(x,y,z,size,turn=0){
    const p=(a,b,d=0)=>[x+size*(a*Math.cos(turn)+d*Math.sin(turn)),y+size*b,z+size*(d*Math.cos(turn)-a*Math.sin(turn))];
    stick(p(-.68,.07),p(.68,.07),.087,oak);
    for(let j=0;j<6;j++){
      const edge=(i,b)=>p(i/6-.5,b,.03*Math.cos(i*2.4));
      const bottom=i=>-.78-.25*(1-Math.abs(i-3)/3);
      face([edge(j,0),edge(j+1,0),edge(j+1,bottom(j+1)),edge(j,bottom(j))],red,1.25,[.7,1,.95,.75]);
      face([edge(j,bottom(j)),edge(j+1,bottom(j+1)),edge(j+1,bottom(j+1)+.052),edge(j,bottom(j)+.052)],brass);
    }
    for(const s of [-1,1]){
      const d=s<0?.071:.106;
      const q=(a,b)=>p(s*a,b,d);
      face([q(-.22,-.58),q(-.156,-.65),q(.34,-.21)],rope,1.5);
      stick(q(-.16,-.647),q(-.266,-.53),.044,brass);
      stick(q(-.192,-.59),q(-.311,-.687),.049,rope);
    }
  }
  const hanging=front+.81;
  for(const s of [-1,1])stick([-.23+s*.54,2.87,front],[-.23+s*.54,3.02,hanging],.071,wood);
  banner(-.23,3.02,hanging,1.21);
  banner(1.97,2.59,front+.225,.69,.49);
  box(3.47,3.49,-2.84,.103,3.55,.103,wood);
  lathe(3.47,-2.84,[[5.16,.031],[5.31,.137],[5.53,.012]],brass,7);
  banner(4.01,5.08,-2.84,.94);

  // Shield bosses, hammered rims, spearheads and carved weapon stands.
  function rack(x,z,side=false){
    const p=(u,y,v)=>side?[x+v,y,z-u]:[x+u,y,z+v];
    const y=side?.31:0;
    for(const s of [-1,1]){
      stick(p(s*.698,y,.26),p(s*.698,y+1.06,0),.109,oak);
      stick(p(s*.698,y,-.22),p(s*.698,y+1.06,0),.102,wood);
    }
    for(const h of [.24,.91])stick(p(-.81,y+h,0),p(.81,y+h,0),.122,oak);
    for(const u of [-.46,0,.46]){
      stick(p(u,y+.16,-.087),p(u,y+1.41,-.087),.059,dark);
      for(const s of [-1,1]){
        const a=p(u+s*.119,y+1.34,-.087),b=p(u,y+1.68,-.087);
        face([a,b,p(u,y+1.27,.018)],s>0?steel:iron);
        face([a,b,p(u,y+1.25,-.19)],steel);
      }
    }
    const shield=(i,r,v)=>{
      const [a,b]=circle(i,12);
      return p(.074+r*a,y+.57+r*b,v);
    };
    let prev;
    for(const [r,v,c] of [[.426,.108,dark],[.438,.17,iron],[.38,.22,steel],[.17,.298,wood],[.136,.318,brass],[.009,.383,iron]]){
      const row=Array.from({length:12},(_,i)=>shield(i,r,v));
      if(prev)for(let j=0;j<12;j++)face([prev[j],prev[(j+1)%12],row[(j+1)%12],row[j]],c);
      prev=row;
    }
  }
  rack(.834,front+.74);
  rack(3.96,-1.84,true);
  // A second shield and crossed spears sit under the lean-to.
  for(const s of [-1,1]){
    stick([3.68,.42,-2.37+s*.62],[3.68,2.39,-2.37-s*.62],.071,wood);
    const j=-2.37-s*.62;
    face([[3.68,2.37,j+.11],[3.68,2.37,j-.11],[3.68,2.72,j-s*.16]],steel);
  }
  for(const z of [-2.68,-1.11]){
    for(let i=0;i<10;i++){
      const p=(n,r,x)=>[x,1.02+Math.sin(n*tau/10)*r,z+Math.cos(n*tau/10)*r];
      face([p(i,.36,4.18),p(i+1,.36,4.18),p(i+1,.293,4.23),p(i,.293,4.23)],steel);
      face([p(i,.293,4.23),p(i+1,.293,4.23),p(i,0,4.34)],brass);
    }
  }
  // Supplies and the short pointed rear fence.
  for(let i=0;i<11;i++){
    const z=-2.95+i*.592,x=-3.97;
    box(x,.59,z,.17,1.16,.465,wood,.72+rand()*.34);
    for(const s of [-1,1])face([[x+s*.085,1.17,z-.232],[x+s*.085,1.17,z+.232],[x,1.49,z]],oak);
  }
  for(const y of [.38,.9])box(-4.05,y,0,.115,.14,6.49,dark);
  const f=front+.68;
  box(-1.78,.39,f,1.07,.764,.786,wood);
  for(const y of [.09,.754])box(-1.78,y,f,1.15,.12,.881,oak);
  for(const s of [-1,1])stick([-1.78+s*.493,.111,f+.41],[-1.78-s*.493,.73,f+.41],.087,oak);
  lathe(-2.99,f,[[0,.398],[.49,.51],[1,.421],[1.05,.36],[.97,.004]],wood,12);
  for(const y of [.179,.81])lathe(-2.99,f,[[y,.476],[y+.094,.484]],iron,12);
  lathe(-.689,f,[[0,.24],[.19,.413],[.46,.39],[.73,.212],[.79,.267],[.823,.183],[.59,.009]],0xee9b44,10);
  for(let j=0;j<18;j++){
    const x=j<10?-4.14:3.67,z=-3.32+rand()*(j<10?7.05:5.67);
    for(let i=0;i<7;i++){
      const [a,b]=circle(i,7),h=.21+rand()*.42;
      const mid=[x+.204*a,h,z+.204*b],q=[mid[0]+b*.115,h*.75,mid[2]-a*.115];
      face([[x,.02,z],q,mid],0x82942c);
      face([mid,q,[x+.45*a,h*.74,z+.45*b]],0xaeb12e);
    }
  }
  for(const x of [-3.88,-2.54,-.31,1.96,3.47]){
    const z=x>3?-.04:f+.3;
    for(let j=0;j<7;j++){
      const [a,b]=circle(j,7),h=.24+rand()*.31;
      const m=[x+a*.23,h,z+b*.23],q=[m[0]+.13*b,h*.77,m[2]-.13*a];
      face([[x,.025,z],m,q],0x8e9d27,1,[.48,1,.76]);
      face([m,q,[x+a*.47,h*.7,z+b*.47]],0xa8b22a);
    }
  }
  for(const x of [-2.99,-.689]){
    const r=x< -2?.421:.199;
    lathe(x,f,x< -2?[[1,r],[1.045,r*.81],[1.063,.001]]:[[.802,r],[.743,.01]],x< -2?(rich?rope:dark):dark,10);
  }
  return finish();
}
