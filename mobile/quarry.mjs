import {workshop,random} from './workshop.mjs';
import {strawRoof} from './thatch.mjs';

export async function makeQuarry(level){
  const rich=level===2,rand=random(905+level);
  // Work in displayed units, retaining the game's scale and level two yaw.
  const {face,box,beam,lathe,finish}=workshop(rand,1/1.44);
  const wood=0xc1642b,light=0xf28d3b,bark=0x84401f,iron=0x564941,
    rope=0xffbc55,stone=0xc09b91,cut=0xe1bdb0;
  const bar=(a,b,r,c)=>beam(a,b,r,r,c);
  // Bevelled ledges with independent corner fractures and tilted upper faces.
  function block(x,y,z,w,h,d,c,rough=false){
    const b=rough?.31:.12,lean=rough?rand()*.18-.09:0;
    const rim=[[-1+b,1],[1-b,1],[1,1-b],[1,b-1],[1-b,-1],[b-1,-1],[-1,b-1],[-1,1-b]];
    const ring=(r,v)=>rim.map(([a,k])=>{
      const f=r+(rough?rand()*.22-.10:0);
      return [x+w*.5*(a*f+lean*v),y+h*v*(1+lean*k),z+d*.5*k*f];
    });
    let prev=ring(1,0);
    for(const row of [ring(.96,1-b*.64),ring(1-b,1)]){
      for(let i=0;i<8;i++){
        const j=(i+1)%8;
        face([prev[i],prev[j],row[j],row[i]],c,.91+.16*rand(),[.71,.71,1,1]);
      }
      prev=row;
    }
    for(let i=0;i<8;i++)face([prev[i],prev[(i+1)%8],[x,y+h,z]],c,1.08);
  }
  const ledge=(x,z,w,h,d)=>block(x,-.035,z,w,h,d,stone,true);
  for(let i=0;i<7;i++){
    const x=-3.43+i*1.01;
    ledge(x,-3.58+.25*rand(),1.39,2.07+rand()*.59,1.98);
    ledge(x,-2.35+.28*rand(),1.32,.87+rand()*.49,1.47);
  }
  for(const s of [-1,1])for(let i=0;i<3;i++)
    ledge(s*2.48,-2.34+i*.79,.95,1.88-i*.46,1.11);
  ledge(-1.62,-1.38,1.06,.92,1.23);
  ledge(-3.73,-2.03,1.18,1.55,1.93);
  // Mason's open bay and bench.
  const X=-2.69,peak=rich?3.44:3.19;
  for(const x of [X-1,X+1])for(const z of [-.87,1.97]){
    block(x,0,z,.62,.43,.62,stone);
    box(x,.48,z,.51,.12,.51,cut);
    box(x,1.35,z,.244,1.68,.244,wood);
    for(const y of [.64,2.03]){
      box(x,y,z,.33,.15,.33,bark);
      box(x,y+.066,z,.354,.052,.354,light);
    }
    bar([x,1.66,z],[(X+x)/2,2.09,z],.132,(rich?light:wood));
    bar([x,1.65,z],[x,2.09,z+(z>0?-.55:.55)],.13,wood);
  }

  for(const z of [-.87,1.97]){
    box(X,2.105,z,2.31,.179,.19,wood);
    if(!rich){
      box(X,2.63,z,.167,.92,.161,bark);
      for(const s of [-1,1])bar([X,3.02,z],[X+s*1.4,1.89,z],.151,(rich?light:wood));
    }
  }
  for(const s of [-1,1])box(X+s,2.07,.55,.159,.165,3.42,bark);
  box(X,.53,1.14,1.46,.13,1.09,wood);
  for(const x of [X-.54,X+.54])box(x,.25,1.14,.14,.5,.82,bark);
  block(X,.593,1.14,.85,.38,.65,cut);
  if(!rich){
    const roof=strawRoof(face,rand,false);
    for(const s of [-1,1])roof(X,peak,s*1.53,1.33,-1.45,2.61,4);
  }else{
    // Mitred corners on the four slopes of the upgraded thatch.
    for(const s of [-1,1])for(const end of [true,false]){
      const p=(t,u,v=0)=>{
        const a=s*1.61*t,b=s*(1.23+.91*t);
        return [X+(end?-a*u:a),peak-1.52*t+.12*t*t+v,.55+(end?b:b*u)];
      };
      for(let i=0;i<6;i++){
        const t=i/6,k=(i+1)/6,n=end?3*(i+1):Math.ceil(21+13*t);
        for(let j=0;j<n;j++){
          const u=j*2/n-1,v=(j+1)*2/n-1;
          const a=p(t,u),b=p(t,v),c=p(k,v,.091),d=p(k,u,.091);
          const shade=.82+rand()*.36;
          face(i===0&&end?[a,c,d]:[a,b,c,d],0xd8792e,shade,[.64,.64,1,1]);
          face([d,c,p(k,v,-.018),p(k,u,-.018)],0x8b3c18);
          face([d,c,p(k+.034*rand(),(u+v)/2,.036)],0xfba63c,shade);
        }
      }
    }
  }
  const length=rich?1.36:2.19;
  box(X,peak,.55,.25,.23,length*2,wood);
  for(const z of [.55-length*.85,.55,.55+length*.85])
    for(const d of [-.05,0,.05])box(X,peak,z+d,.281,.271,.043,rope);
  // Spoked wheels and pulley sheaves in the YZ plane.
  function wheel(x,y,z,r){
    const pt=(i,f,offset)=>[x+offset,y+Math.cos(i*Math.PI/6)*r*f,z+Math.sin(i*Math.PI/6)*r*f];
    for(let i=0;i<12;i++){
      face([pt(i,1,-.057),pt(i+1,1,-.057),pt(i+1,1,.057),pt(i,1,.057)],bark);
      for(const s of [-.057,.057])face([pt(i,1,s),pt(i+1,1,s),pt(i+1,.75,s),pt(i,.75,s)],light);
      if(i%4===0)bar(pt(i,.84,0),pt(i+6,.84,0),r*.157,wood);
    }
    box(x,y,z,.164,r*.48,r*.48,iron);
  }
  // Braced derrick, suspended stone and four sling legs.
  const x=1.23,z=-3.45,H=rich?4.72:4.05;
  block(x,2.01,z,1.4,.49,1.31,stone,true);
  box(x,2.53,z,1.36,.24,1.22,wood);
  box(x,(H+2.53)/2,z,.32,H-2.53,.33,wood);
  for(const s of [-1,1])bar([x+s*.61,2.54,z],[x,H-.19,z],.174,wood);
  box(x,H-.18,-1.98,.263,.255,3.92,light);
  bar([x,2.66,z],[x,H-.26,-1.89],.153,bark);
  for(const a of [-3.35,-1.19,-.29])for(const b of [-.054,0,.054])
    box(x,H-.18,a+b,.311,.306,.045,rope);
  wheel(x,H-.476,-.28,.216);
  const load=rich?1.58:1.33;
  bar([x,H-.49,-.28],[x,load+.97,-.28],.046,bark);
  block(x,load,-.28,.86,.497,.695,cut);
  box(x,load-.036,-.28,.97,.078,.76,bark);
  for(const s of [-1,1])for(const t of [-1,1]){
    const corner=[x+s*.43,load+.46,-.28+t*.343];
    bar([x,load+.982,-.28],corner,.04,wood);
    bar(corner,[corner[0],load-.069,corner[2]],.039,wood);
  }
  // Curved ochre canvas over the tool bin.
  for(const x of [3.24,4.51])for(const z of [-1.61,-.42])box(x,.67,z,.114,1.34,.114,wood);
  for(const x of [3.24,4.51])box(x,1.35,-1,.13,.148,1.57,wood);
  const cloth=(i,z)=>[3.16+.18*i,1.407-.206*Math.sin(i*Math.PI/8),z];
  for(let i=0;i<8;i++){
    face([cloth(i,-.29),cloth(i+1,-.29),cloth(i+1,-1.77),cloth(i,-1.77)],0xffab3d);
    face([cloth(i,-.29),[3.25+i*.18,cloth(i,-.29)[1]-.145,-.29],cloth(i+1,-.29)],0xe48624);
  }
  box(3.81,.245,-.74,.696,.48,.506,wood);
  for(const s of [-1,1]){
    bar([3.81,.43,-.74],[3.81+s*.179,.935,-.74],.074,light);
    box(3.81+s*.179,.916,-.74,.224,.166,.137,iron);
  }
  lathe(2.91,.13,[[0,.24],[.29,.38],[.34,.4],[.36,.32]],light,10);
  block(2.91,.252,.13,.43,.23,.38,cut,true);
  // Hand cart and pallet of dressed stone.
  box(1.5,.433,2.92,.99,.13,1.039,wood);
  for(const s of [-1,1]){
    box(1.5+s*.385,.52,3.27,.104,.125,1.93,light);
    wheel(1.5+s*.556,.341,2.84,.34);
  }
  block(1.5,.498,2.885,.65,.42,.76,cut);
  box(-1.55,.139,3.91,1.86,.152,1.12,wood);
  for(const a of [-1.98,-1.14]){
    block(a,.22,3.91,.817,.346,.974,cut);
    block(a,.568,3.91,.68,.277,.641,cut);
  }
  for(const [a,b,y] of [[-4,1.85,0],[-4,-3.61,2.32],[2.65,-3.53,2.25],[4.15,-2.25,0],[-.73,-3.16,2.25],[.75,4.35,0],[3.88,1.4,0],[-1.03,1.56,0]]){
    block(a,y,b,.56,.464,.573,stone,true);
    for(let i=0;i<12;i++){
      const angle=i*2.4,h=.34+rand()*.42,r=.38+.29*rand();
      const p=(l,w,v)=>[a+l*r*Math.cos(angle)-w*Math.sin(angle),y+v,b+l*r*Math.sin(angle)+w*Math.cos(angle)];
      for(const s of [-1,1])face([p(0,0,0),p(.56,s*.119,h*.87),p(1,0,h*.63),p(.46,0,h)],s>0?0x9eb226:0x637d17);
    }
  }
  // Scattered quarry spoil and splintered stone near the working face.
  for(const [a,b,y] of [[-3.48,-2.61,2.12],[-2.6,-3.57,2.26],[2.82,-3.9,2.14],
    [-.78,-1.26,0],[1.98,.21,0],[3.97,1.32,0],[-3.99,1.01,0],[-1.08,1.64,0],[.81,4.32,0]]){
    for(let i=0;i<4;i++){
      const r=(.19+rand()*.38)*(i?.63:1);
      block(a+.84*rand()-.42,y,b+.63*rand()-.27,r,r*(.47+rand()*.59),r*.93,i%2?stone:cut,true);
    }
  }
  for(const s of [-1,1]){
    bar([X+s,1.57,1.98],[X+s*.58,2.08,1.98],.104,light);
    box(X+s,1.96,1.98,.29,.064,.302,rope);
    box(3.82,.44+s*.028,-.474,.741,.068,.077,light);
  }
  for(const a of [-1.01,-1.63,-2.05])box(a,.066,3.92,.145,.133,1.19,bark);
  return finish();
}
