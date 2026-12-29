import {workshop,random} from '../workshop.mjs';

export async function makePalace(){
  const rand=random(1743);
  const {face,box,beam,lathe,finish}=workshop(rand);
  const stone=0xb87e57,sand=0xffc882,cream=0xffdf9e,wood=0xad4623,
    dark=0x682919,gold=0xffb84e,ridge=0xf3763c,red=0xbb4425;
  const rail=(a,b,r,c)=>beam(a,b,r,r,c);
  // Hips and courses share a curved profile. Each corner lifts above the eave.
  function roof(x,z,w,d,y,h,inset,rows,turn=false){
    const world=(a,b,c)=>turn?[x+b,c,z-a]:[x+a,c,z+b];
    const tip=Math.min(.15,d*.12);
    for(const s of [-1,1])for(const end of [false,true]){
      const point=(t,u,v=0)=>{
        const a=(w-inset*t)*s,b=d*(1-t)*s;
        return world(end?a:a*u,end?-b*u:b,y+h*t*(.76+.24*t)+tip*u**4*(1-t)+v);
      };
      for(let j=0;j<rows;j++){
        const t=j/rows,k=(j+1)/rows;
        const count=end?4:6;
        for(let i=0;i<count;i++){
          const a=i*2/count-1,b=(i+1)*2/count-1;
          const p=point(t,a,.038),q=point(t,b,.038),r=point(k,b),l=point(k,a);
          face(k===1&&(end||inset===w)?[p,q,r]:[p,q,r,l],0xff632f,1.04+.12*rand(),[1,1,.84,.84]);
          face([p,point(t,a,-.012),point(t,b,-.012),q],red);
          if(!j)rail(point(0,a,-.046),point(0,b,-.046),.102,dark);
        }
      }
      for(const u of [-1,1])if(!end){
        for(let j=0;j<3;j++)rail(point(j/3,u,.068),point((j+1)/3,u,.068),.099,ridge);
        rail(point(0,u,.068),point(-.059,u,.22),.096,ridge);
      }
    }
    if(w>inset){
      const peak=(a,v=0)=>world(a,0,y+h+.08+v);
      rail(peak(inset-w),peak(w-inset),.145,ridge);
      for(const s of [-1,1])rail(peak(s*(w-inset)),peak(s*(w-inset+.113),.139),.11,ridge);
    }
  }
  // Plinth, paved forecourt and processional stairs.
  for(const [y,w,h,d,c] of [[.16,13.6,.32,7.78,stone],[.41,13.35,.2,7.6,0xd79a67],[.66,13.11,.3,7.46,stone],[.86,13,.12,7.4,0xe7b182]])
    box(0,y,-.85,w,h,d,c);
  for(let i=0;i<9;i++){
    const h=(i+1)*.102;
    box(0,h/2,4.59-i*.218,2.46,h,.235,stone);
    box(0,h-.026,4.61-i*.218,2.48,.058,.23,sand);
  }
  function crest(x,y,z,r){
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5;
      const pt=(t,k)=>[x+Math.cos(t)*r*k,y+Math.sin(t)*r*k,z];
      face([pt(a,.48),pt(a+.31,1),pt(a+.628,.48)],gold,1.4);
      face([pt(a,.48),pt(a+.628,.48),[x,y,z+.08]],cream);
    }
  }
  for(const s of [-1,1]){
    const X=a=>s*a;
    rail([X(1.46),.45,4.56],[X(1.46),1.36,2.72],.43,stone);
    rail([X(1.46),.73,4.56],[X(1.46),1.64,2.72],.31,sand);
    box(X(1.46),.35,4.44,.63,.7,.6,stone);
    box(X(1.46),.77,4.44,.43,.16,.41,sand);
    for(const [y,h,c] of [[1.07,.3,red],[1.48,.52,sand],[1.78,.105,cream]]){
      box(X(3.87),y,2.58,4.92,h,.25,c);
      box(X(6.28),y,-.95,.24,h,7.08,c);
    }
    for(const [a,b] of [[1.46,2.58],[3.84,2.58],[6.27,2.58],[6.27,-.9],[6.27,-4.32]]){
      box(X(a),1.35,b,.39,1.02,.4,stone);
      box(X(a),1.89,b,.49,.14,.48,sand);
      box(X(a),1.99,b,.33,.065,.33,cream);
    }
    for(const a of [2.63,5.06])crest(X(a),1.47,2.72,.225);
    // Side galleries and projecting guard pavilions.
    const x=X(5.25);
    box(x,1.58,-1.26,1.23,1.32,5.95,sand);
    box(x,2.51,-1.26,1.31,.68,5.98,dark);
    for(const a of [4.61,5.89])for(const b of [-4,-2.63,-1.25,.1,1.6])
      box(X(a),2.05,b,.12,2.23,.14,wood);
    for(const y of [2.21,2.76])box(x,y,-1.26,1.48,.125,6.21,wood);
    for(let j=-1;j<=1;j++)box(x+j*.102,1.77,1.73,.063,.31,.048,dark);
    for(let j=-3;j<=3;j++)box(x+j*.17,2.49,1.75,.053,.52,.062,wood);
    roof(x,-1.37,3.32,.93,2.93,.74,.66,3,true);
    roof(x,1.16,.96,.97,2.94,.79,.96,3);
    for(const z of [-3.46,-.28]){
      box(X(3.55),1.47,z,2.38,1.1,.89,sand);
      box(X(3.55),2.22,z,2.44,.41,.89,dark);
      for(let j=0;j<5;j++)box(X(2.62+.48*j),1.74,z+.48,.089,1.56,.105,wood);
      roof(X(3.57),z,1.37,.69,2.49,.49,.32,2);
    }
  }
  box(0,1.1,-1.35,5.36,.36,5.45,stone);
  box(0,1.31,-1.35,5.46,.13,5.54,sand);
  box(0,1.04,1.61,2.37,.25,.47,stone);
  box(0,1.21,1.44,2.34,.17,.35,sand);
  box(0,2.44,-1.93,4.65,2.15,3.94,wood);
  for(const x of [-2.25,-1.34,1.34,2.25]){
    lathe(x,1.09,[[1.36,.31],[1.53,.31],[1.58,.22],[1.75,.19],[1.86,.23],[1.94,.16],[2.94,.16],[3.04,.24],[3.14,.24],[3.26,.33],[3.47,.34]],wood,8);
    for(const y of [1.86,3.05])box(x,y,1.09,.43,.064,.43,0xe4863d);
  }
  for(const s of [-1,1]){
    box(s*.45,2.34,.078,.87,1.93,.11,dark);
    for(const y of [1.58,2.93])box(s*.45,y,.16,.84,.086,.064,gold);
    crest(s*.19,2.19,.165,.13);
  }
  for(const [w,d,y,h,n] of [[3.1,2.89,3.49,1.13,5],[2.32,2.06,4.97,.91,4],[1.76,1.52,6.18,.87,4]]){
    box(0,y-.17,-1.29,w*1.68,.42,d*1.68,dark);
    for(let i=-4;i<=4;i++)box(i*w*.19,y-.16,-1.29+d*.843,.111,.4,.096,wood);
    roof(0,-1.29,w,d,y,h,w*.38,n);
  }
  // Ornate pediment above the entrance.
  const peak=[0,4.27,1.86];
  face([[-1.75,3.4,1.86],[1.75,3.4,1.86],peak],0xf59944);
  for(const s of [-1,1]){
    const end=[s*1.81,3.43,1.86];
    for(let i=0;i<4;i++){
      const slope=(t,z)=>[s*1.81*t,4.29-.86*t+(1.86-z)*.15,z];
      const a=i/4,b=(i+1)/4;
      const strip=[slope(a,1.86),slope(b,1.86),slope(b,.52+b*.86),slope(a,.52+a*.86)];
      face(s>0?strip:strip.reverse(),0xf45828,1,[1,.88,.88,1]);
    }
    rail(peak,end,.124,ridge);
    for(let j=1;j<=3;j++)crest(s*j*.34,3.83-j*.091,1.88,.22-j*.036);
  }
  rail(peak,[0,4.5,.52],.12,ridge);
  crest(0,3.82,1.89,.327);
  box(0,3.43,1.85,3.6,.093,.12,gold);
  // Sandakada pahana at the foot of the existing stairs.
  const granite=0xc79867,cut=0x95623d,light=0xf6cd90;
  const arc=(a,r,y)=>[r*Math.cos(a),y,4.721+r*Math.sin(a)];
  const bands=[[0,.39,granite],[.39,.445,light],[.445,.49,cut],[.49,.79,granite],[.79,.85,light],[.85,.9,cut],[.9,1.115,granite],[1.115,1.16,light],[1.16,1.215,cut]];
  for(let i=0;i<48;i++){
    const a=i*Math.PI/48,b=(i+1)*Math.PI/48;
    for(const [r,R,c] of bands){
      const y=c===light?.093:c===cut?.069:.081;
      const pts=[arc(a,r,y),arc(b,R,y),arc(a,R,y)];
      if(r)pts.splice(1,0,arc(b,r,y));
      face(pts,c);
      face([arc(a,R,.04),arc(b,R,.04),arc(b,R,y),arc(a,R,y)],cut);
    }
    face([arc(a,1.215,-.04),arc(b,1.215,-.04),arc(b,1.215,.07),arc(a,1.215,.07)],granite);
  }
  for(const [n,r,R] of [[9,.05,.375],[16,.512,.77],[30,.91,1.108]]){
    for(let i=0;i<n;i++){
      const a=(i+.5)*Math.PI/n,t=.43*Math.PI/n;
      const v=arc(a,r,.089),w=arc(a,R,.091),m=arc(a,(r+R)/2,.128);
      for(const s of [-1,1]){
        const edge=arc(a+s*t,(r+R)/2,.089);
        face(s>0?[v,edge,m]:[m,edge,v],light);
        face(s>0?[m,edge,w]:[w,edge,m],sand);
      }
    }
  }
  // Arched guardstones with recessed panels and raised lotus relief.
  for(const s of [-1,1]){
    const x=s*1.53;
    box(x,.095,4.83,.79,.19,.56,stone);
    box(x,.228,4.83,.74,.085,.51,sand);
    function slab(w,y,z,c){
      const pts=[[x-w,.26,z],[x+w,.26,z]];
      for(let j=0;j<=12;j++){
        const a=j*Math.PI/12;
        pts.push([x+w*Math.cos(a),y+w*1.28*Math.sin(a),z]);
      }
      for(let j=0;j<pts.length;j++){
        const a=pts[j],b=pts[(j+1)%pts.length];
        face([[x,.74,z],a,b],c);
        face([a,[a[0],a[1],4.73],[b[0],b[1],4.73],b],stone);
      }
    }
    slab(.347,1.04,4.98,granite);
    slab(.302,1.035,5,light);
    slab(.259,1.03,5.02,cut);
    slab(.225,1.017,5.04,granite);
    crest(x,1.08,5.06,.18);
    for(const t of [-1,1]){
      rail([x,.4,5.07],[x+t*.155,.76,5.07],.062,light);
      rail([x+t*.155,.76,5.07],[x,.88,5.07],.05,sand);
    }
    rail([x,.36,5.07],[x,.976,5.07],.051,light);
    box(x,.348,5.04,.5,.103,.135,sand);
  }
  return finish();
}
