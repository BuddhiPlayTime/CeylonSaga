import {workshop,random} from './workshop.mjs';

// The gable faces +Z and the loading porch opens to +X at both levels.
export async function makeGranary(level){
  const rich=level===2,rand=random(821+level);
  const {face,box,beam,lathe,finish}=workshop(rand);
  const wood=rich?0xad4c24:0xc56a33,trim=rich?0xe58949:0xeb9850,
    dark=0x753118,rope=0xffc265,stone=0xac805d,top=rich?3.86:3.66;
  const bar=(a,b,r,c)=>beam(a,b,r,r,c);
  const cx=-.65,front=1.45;
  // Split plank deck, piers and side stairs.
  for(const x of [-1.96,.66,1.28])for(const z of [-1.65,0,front])
    box(x,.24,z,.22,.48,.23,dark);
  for(let i=0;i<13;i++)box(-2.16+i*.287,.47,-.12,.282,.15,3.57,wood,.93+rand()*.32);
  for(const z of [-.54,.52])bar([1.42,.44,z],[2.27,.055,z],.135,dark);
  for(let i=0;i<2;i++)box(1.78+i*.34,.35-i*.175,0,.32,.12,1.32,trim);
  for(let i=0;i<4;i++)box(2.22,.04,(i-1.5)*.34,.48+rand()*.36,.065,.324,0xe69b59);
  box(2.02,.42,-1.34,1.22,.16,1.26,wood);
  for(const x of [-1.98,.68])for(const z of [front,-1.67]){
    box(x,1.43,z,.235,2.17,.235,wood);
    box(x,.32,z,.342,.41,.342,rich?stone:dark);
    for(const y of [.67,2.04]){
      box(x,y,z,.3,.12,.3,wood);
      for(let j=0;j<(rich?3:1);j++)box(x,y+.06+j*.039,z,.318,.031,.318,rope);
    }
  }
  for(const z of [front,-1.67]){
    for(let i=0;i<11;i++)box(cx+(i-5)*.233,1.4,z-.055,.228,1.68,.1,wood,.7+.29*rand());
    face([[-2,2.16,z],[.7,2.16,z],[cx,top-.13,z]],wood);
    for(const y of [.73,1.63,2.22])box(cx,y,z,2.91,.14,.22,wood);
    box(cx,(top+2.15)/2,z,.218,top-2.15,.22,wood);
    for(const s of [-1,1])bar([cx,2.24,z+.044],[cx+s*.82,2.87,z+.044],.135,wood);
  }
  for(const x of [-1.93,.62]){
    for(let i=0;i<13;i++)box(x,1.4,-1.56+i*.241,.13,1.78,.235,wood,.75+.2*rand());
    for(const y of [.74,2.17])box(x,y,-.1,.19,.16,3.32,dark);
  }
  // Recessed glow and sunshade above the grain hatch.
  box(cx,1.34,1.51,1.07,.62,.14,dark);
  for(const s of [-1,1])box(cx+s*.2,1.31,1.59,.344,.4,.045,0xffb52a,2.26);
  box(cx,1.066,1.63,1.15,.105,.34,trim);
  for(let i=-5;i<=5;i++)bar([cx+i*.124,1.83,1.5],[cx+i*.124,1.59,1.96+rand()*.05],.122,trim);

  // Overlapping rows with split straw tips and darker roots.
  function thatch(x,y,width,drop,z0,z1,rows){
    const n=Math.ceil((z1-z0)*9);
    const pt=(t,i,h=0)=>[x+width*t,y-drop*t+.11*t*t+h,z0+(z1-z0)*i/n];
    for(let j=0;j<rows;j++)for(let i=0;i<n;i++){
      const u=j/rows,v=(j+1)/rows,light=.85+rand()*.45;
      const a=pt(u,i),b=pt(u,i+1),c=pt(v,i+1,.077),d=pt(v,i,.077);
      const quad=[a,b,c,d];
      if(width<0)quad.reverse();
      face(quad,rich?0xff9635:0xffaf37,light,width<0?[1,1,.65,.65]:[.65,.65,1,1]);
      face([d,c,pt(v,i+1,-.02),pt(v,i,-.02)],0xb3541c);
      const mid=pt(v,i+.52,.072);
      for(const [p,q,k] of [[d,mid,.21],[mid,c,.76]]){
        const tip=pt(v+(.045+rand()*.093)/Math.abs(width),i+k,.033);
        face(width>0?[p,q,tip]:[q,p,tip],0xffb449,light);
      }
    }
  }
  for(const s of [-1,1]){
    thatch(cx,top,s*1.99,1.7,-2.01,1.97,rich?6:5);
    bar([cx,top-.18,1.73],[cx+s*1.84,top-1.65,1.73],.14,wood);
  }
  thatch(.52,top-.91,2.19,.89,-2.02,-.52,4);
  for(const x of [1.43,2.42]){
    const height=top-1.05-(x-.52)*.39;
    box(x,height/2,-.86,.17,height,.17,wood);
    bar([x,.84*height,-.86],[x-.26,height+.09,-.86],.095,trim);
    box(x,.54,-.86,.28,.19,.28,trim);
    box(x,.24,-.86,.21,.48,.21,stone);
  }
  bar([cx,top, -2.14],[cx,top,2.09],.224,rich?wood:trim);
  for(const z of (rich?[-1.84,-.66,.61,1.86]:[-1.79,1.84]))
    for(let j=-1;j<=1;j++)box(cx,top,z+j*.048,.278,.278,.041,rope);

  for(const x of [-1.98,.68]){
    for(const y of [.58,2.14])box(x,y,front,.355,.098,.36,trim);
    box(x,.162,front,.397,.16,.398,stone);
    for(const s of [-1,1])box(x+s*.09,1.38,front+.119,.025,1.09,.02,trim,.7);
  }
  for(const x of [-1.73,.43])bar([x,1.69,1.52],[cx,2.19,1.54],.085,trim);
  for(const z of [-1.67,front])bar([.74,1.63,z],[1.16,2.12,z],.105,trim);
  for(let i=0;i<18;i++){
    const a=i*2.4,r=Math.sqrt(i)*.061;
    box(1.09+r*Math.cos(a),.957-r*.33,.89+r*Math.sin(a),.045,.032,.036,rope);
  }
  function crate(x,y,z){
    box(x,y,z,.55,.46,.51,wood);
    for(const s of [-1,1]){
      box(x,y+s*.2,z,.59,.073,.55,trim);
      bar([x-.22,y+s*.153,z+.265],[x+.22,y-s*.153,z+.265],.046,trim);
    }
  }
  crate(-.32,.28,2.09);
  for(let i=0;i<2;i++)crate(1.82,.75+.47*i,-1.08);
  function vessel(x,y,z,r){
    const color=rich?0xd66231:wood;
    const profile=rich?[[0,.6],[.12,.8],[.52,1],[.78,.91],[.91,.59],[1,.71],[1.12,.69],[1.13,.48],[1.05,.36],[1.1,0]]:
      [[0,.81],[.36,.98],[.78,1],[1.29,.84],[1.31,.72],[1.18,.68],[1.17,0]];
    lathe(x,z,profile.map(([h,w])=>[y+h*r*1.34,w*r]),color,12);
    if(!rich)for(let i=0;i<14;i++){
      const a=i*Math.PI/7,pt=(l,t)=>[x+l*r*Math.cos(a),y+t*r,z+l*r*Math.sin(a)];
      bar(pt(.85,.08),pt(1.01,.76),.013,dark);
      bar(pt(1.01,.76),pt(.85,1.69),.013,dark);
    }
    for(const h of rich?[.53,.61]:[.19,1.14]){
      const w=r*(rich?1.01:.949);
      lathe(x,z,[[y+h*r*1.34,w],[y+h*r*1.34+(rich?.024:.061),w]],rich?rope:dark,12);
    }
  }
  vessel(-1.26,.04,2.05,.34);
  vessel(2.34,.51,-1.41,.245);
  lathe(1.09,.89,[[.54,.23],[.78,.34],[.83,.35],[.84,.29]],trim,12);
  lathe(1.09,.89,[[.825,.305],[.918,.157],[.957,0]],0xffc440,12);
  // Thin scattered stones beside the entrance.
  for(let j=0;j<14;j++){
    const x=-2.34+rand()*3.65,z=2.35+rand()*.32;
    lathe(x,z,[[0,.105],[.067,.088],[.089,0]],stone,5);
  }
  // Small garden accents leave the farm plots and surrounding terrain open.
  for(const [x,z] of [[-2.3,1.64],[.59,2.01],[2.19,-2.07],[-2.34,-1.87]]){
    for(let i=0;i<13;i++){
      const a=i*2.4,h=.23+rand()*.38,r=.28+rand()*.34;
      const leaf=(l,b,y)=>[x+l*r*Math.cos(a)-b*Math.sin(a),y,z+l*r*Math.sin(a)+b*Math.cos(a)];
      const root=leaf(0,0,0),mid=leaf(.54,0,h),tip=leaf(1,0,h*.73);
      for(const s of [-1,1]){
        const edge=leaf(.49,s*.098,h-.066);
        face([root,mid,edge],0x739327);
        face([edge,mid,tip],s>0?0x8cab25:0xb1c534);
      }
    }
    for(let j=0;j<3;j++)box(x+rand()*.5,.042,z+.33*rand(),.16,.107,.13,stone);
  }
  return finish();
}
