import {workshop,random,mix} from './workshop.mjs';

// Open-front cavalry yard, facing local +Z. All horses and fittings are
// architectural details, independent of trained units and their animation rigs.
export async function makeStable(level){
  const rich=level===2,rand=random(732+level);
  const {face,box,beam,lathe,finish}=workshop(rand);
  const teak=0xdb7b40,bark=0x884123,light=0xf59f56,gold=0xffc86a,iron=0x635550;
  const red=0xa12320,stone=0x97877b,hay=0xffbc38;
  const peak=rich?5.06:4.84;
  const tau=2*Math.PI;
  function pole(a,b,r,c){beam(a,b,r,r,c)}
  function ring(i,n){return [Math.cos(tau*i/n),Math.sin(tau*i/n)]}
  // Faceted brass ornaments, set proud of the fascia and bridles.
  function stud(x,y,z,r,c=gold){
    const edge=j=>[x+r*Math.sin(j*tau/8),y+r*Math.cos(j*tau/8),z];
    for(let j=0;j<8;j++)face([edge(j),edge(j+1),[x,y,z+r*.57]],c,1.36);
  }
  // Closed elliptical cross sections form the body, muzzle and arched neck.
  function horse(x,coat,mane,yaw,blaze){
    const co=Math.cos(yaw),si=Math.sin(yaw);
    const local=([a,y,z])=>{
      const lift=x<3?.02:-.09;
      return [x+.83*(a*co+z*si),.87*y+lift*Math.max(0,z+1),.83*(z*co-a*si)-.55];
    };
    function loft(profile,n,c,alongY=false){
      let prev;
      for(const [y,z,w,h,tint] of profile){
        const row=Array.from({length:n},(_,i)=>{
          const [a,b]=ring(i,n);
          return local([w*a,y+(alongY?0:b*h),z+(alongY?b*h:0)]);
        });
        if(prev)for(let i=0;i<n;i++){
          const j=(i+1)%n;
          face([prev[i],prev[j],row[j],row[i]],tint||c,1,[.86,.86,1,1]);
        }
        prev=row;
      }
    }
    loft([[1.24,-2.45,.16,.23],[1.26,-2,.46,.55],[1.42,-1.49,.45,.56],[1.47,-1.17,.35,.44],[1.52,-1.03,.02,.03]],8,coat);
    loft([[1.42,-1.36,.39,.46],[1.83,-1.02,.37,.46],[2.14,-.59,.32,.42],[2.45,-.25,.245,.34],[2.59,-.11,.17,.19]],8,coat,true);
    loft([[2.43,-.35,.135,.21],[2.42,-.04,.29,.365],[2.33,.19,.268,.32],[2.17,.38,.203,.233],[2.02,.56,.19,.18,mane],[1.98,.68,.148,.122,mane],[1.98,.69,.01,.01,mane]],9,coat);
    for(const s of [-1,1]){
      const p=(a,b,c)=>local([a*s,b,c]);
      const a=p(.105,2.62,-.076),b=p(.24,2.55,-.045),tip=p(.26,2.963,-.16);
      face([a,b,tip],mane);face([a,tip,p(.166,2.64,-.194)],coat);
      face([p(.13,2.63,-.061),p(.215,2.64,-.04),p(.23,2.87,-.117)],0xd88d67);
      const strap=rich?0xb72119:0xe49849;
      pole(p(.012,2.562,.288),p(.258,2.474,.165),.052,strap);
      pole(p(.26,2.45,.22),p(.262,2.439,.23),.029,0xffeeb2);
      face([p(.285,2.29,.135),p(.313,2.24,.135),p(.366,1.88,-.49),p(.358,1.94,-.49)],strap);
      face([p(.358,1.94,-.49),p(.366,1.88,-.49),p(.36,2.11,-.76)],gold);
      pole(p(.247,2.43,.23),p(.247,2.39,.282),.077,0x201316);
      pole(p(.13,2.045,.66),p(.126,2.063,.675),.052,0x201316);
      pole(p(.24,2.62,-.09),p(.287,2.29,.122),.045,bark);
      pole(p(.287,2.29,.122),p(.18,2.066,.543),.041,rich?red:bark);
      pole(p(.272,2.3,.14),p(.29,2.31,.14),.089,gold);
    }
    for(let j=-2;j<=2;j++){
      const a=.06*j;
      face([local([a-.061,2.68,.09]),local([a+.056,2.72,.044]),local([a-.05,2.54+.036*Math.abs(j),.31])],mane,1.33);
    }
    face([local([-.105,2.64,.16]),local([.105,2.64,.16]),local([0,2.34,.412])],blaze?0xffe8bf:mane);
    pole(local([-.18,2.195,.523]),local([.18,2.195,.523]),.055,rich?gold:light);
    for(let j=0;j<5;j++){
      const z=-.73+j*.144,y=2.24+j*.126;
      face([local([0,y,z]),local([-.14,y-.1,z+.14]),local([0,y+.15,z+.18])],mane);
      face([local([0,y+.15,z+.18]),local([.14,y-.1,z+.14]),local([0,y,z])],mane);
    }
  }
  // Hipped thatch. The long wing has a ridge along Z, the stables along X.
  function roof(x,z,w,d,y,height,vertical,rows){
    const inset=rich?d*.74:d*.58;
    const point=(a,b,h)=>vertical?[x+b,h,z-a]:[x+a,h,z+b];
    for(const side of [-1,1]){
      for(const end of [false,true]){
        const length=end?d:w;
        const at=(t,u,lift=0)=>{
          const along=(2*u-1)*side;
          const a=end?side*(w-inset*t):along*(w-inset*t);
          const b=end?-along*d*(1-t):side*d*(1-t);
          return point(a,b,y+t*height+lift);
        };
        const n=Math.ceil(length*(rich?9:8));
        for(let j=0;j<rows;j++){
          const t=j/rows,top=(j+1)/rows;
          const teeth=end?Math.ceil(n*(1-t)):n;
          for(let i=0;i<teeth;i++){
            const u=i/teeth,v=(i+1)/teeth;
            const a=at(t,u,.081),b=at(t,v,.081);
            const c=at(top,v),e=at(top,u);
            const tone=.85+rand()*.31;
            face(end&&j===rows-1?[a,b,c]:[a,b,c,e],0xffaf42,tone,[1,1,.62,.62]);
            const tip=at(t-(rich?.036:.061)*rand(),(u+v)/2,.004);
            face([a,tip,b],0xe5892d,tone);
            face([a,at(t,u,-.035),at(t,v,-.035),b],0xb25821);
          }
        }
        if(!rich)pole(at(0,0,.09),at(1,0,.09),.105,teak);
      }
    }
    const ridge=(a)=>point(a,0,y+height+.06);
    pole(ridge(inset-w),ridge(w-inset),.21,rich?light:teak);
    for(let i=-1;i<=1;i++){
      const a=i*(w-inset)*.83;
      pole(ridge(a-.055),ridge(a+.055),.265,gold);
    }
  }
  function post(x,z,h){
    box(x,h/2,z,.21,h,.21,teak);
    box(x,.175,z,.36,.35,.36,stone);
    box(x,.39,z,.29,.12,.29,bark);
    box(x,h-.15,z,.29,.15,.29,light);
  }
  // Raised central tack room, recessed doorway and boarded loft.
  box(-.85,.21,-2.62,2.44,.42,2.8,stone);
  box(-.85,1.97,-2.64,2.3,3.16,2.68,0xffbd78);
  for(const x of [-1.96,.26])for(const z of [-3.94,-1.27])post(x,z,3.74);
  for(let i=0;i<4;i++)box(-.85,2.69+i*.25,-2.62,2.42,.235,2.82,teak,.76+.24*rand());
  for(const y of [2.53,3.61])box(-.85,y,-2.62,2.61,.16,3,bark);
  box(-.85,1.16,-1.27,.93,1.72,.12,0x532916);
  for(const x of [-1.34,-.36])box(x,1.14,-1.17,.115,1.74,.16,teak);
  box(-.85,2,-1.13,1.22,.16,.23,bark);
  box(-.85,.23,-1,1.08,.25,.5,stone);
  roof(-.85,-2.62,1.85,1.55,3.65,peak-3.65,true,rich?4:2);
  // Open stalls and hay barn.
  for(const x of [.57,2.37,4.17])for(const z of [-4,-1.28])post(x,z,2.62);
  for(const x of [-4.65,-2.52])for(const z of [-3.92,-1.05,1.92])post(x,z,2.62);
  for(let i=0;i<7;i++){
    box(2.37,.49+i*.31,-4,3.6,.3,.13,teak,.8);
    box(-4.65,.49+i*.31,-1, .14,.3,5.96,teak,.83);
  }
  for(const y of [.62,1.22,2.52]){
    box(2.37,y,-1.24,3.88,.16,.16,teak);
    for(const x of [.57,2.37,4.17])box(x,y,-2.6,.14,.15,2.7,bark);
    box(-2.52,y,-1,.15,.16,6,teak);
    box(-3.58,y,1.92,2.34,.16,.15,bark);
  }
  for(const x of [1.47,3.27]){
    horse(x,x<2?0xac5e35:0xd8894d,0x482316,x<2?.11:-.21,true);
    for(const s of [-1,1])for(const z of [-2.2,-1.49])box(x+s*.22,.49,z,.15,.98,.16,bark);
  }
  roof(2.37,-2.64,2.21,1.82,2.56,1.05,false,rich?4:2);
  roof(-3.57,-1,3.54,1.58,2.56,1.17,true,rich?5:3);
  function fence(x,z,dx,dz,n){
    for(let i=0;i<=n;i++){
      const a=x+i*dx,b=z+i*dz;
      post(a,b,1.03);
      if(i)for(const h of [.48,.84])pole([a,h,b],[a-dx,h,b-dz],.133,teak);
    }
  }
  fence(-4.65,4.42,1.32,0,5);
  fence(4.94,-3.46,0,1.29,5);
  fence(-4.65,1.92,0,1.25,1);
  for(const [x,z] of [[-1.77,-.56],[-2.09,.04],[3.69,-.52]]){
    lathe(x,z,[[0,.28],[.36,.35],[.72,.29],[.73,.24],[.62,.23],[.61,0]],teak,10);
    for(const y of [.13,.55])lathe(x,z,[[y,.325],[y+.061,.33]],iron,10);
  }
  box(1.96,.41,-.43,1.58,.33,.63,bark);
  box(1.96,.59,-.43,1.49,.03,.56,0x54b6bc);
  for(const s of [-1,1]){
    box(1.96+s*.78,.59,-.43,.09,.14,.74,light);
    box(1.96,.59,-.43+s*.32,1.6,.14,.09,light);
    box(1.96+s*.56,.19,-.43,.15,.38,.57,teak);
  }
  for(const [y,r] of [[0,.73],[.68,.59]])
    lathe(-3.36,3.24,[[y,r*.86],[y+.24,r],[y+.57,r*.86],[y+.77,r*.52],[y+.85,0]],hay,13);
  // Loose straw around the cut edges of the stacked bundles.
  for(const [y,r] of [[0,.73],[.68,.59]])for(let i=0;i<92;i++){
    const angle=tau*rand(),h=.23+.39*rand(),radius=r*(1.11-h*.42);
    const strand=(a,b,k)=>[-3.36+k*Math.cos(a),y+b,3.24+k*Math.sin(a)];
    face([strand(angle,h,radius),strand(angle+.075,h,radius),
      strand(angle+.04,h-.19,radius+.14)],rand()<.5?hay:0xf19425,1.16);
  }
  for(let i=0;i<5;i++)box(-1.2+i*.175,1.16,-1.193,.163,1.46,.04,bark,.51+rand()*.22);
  stud(-.57,1.12,-1.15,.048);
  for(const x of [1.47,3.27,-3.58])for(const s of [-1,1]){
    const z=x<0?1.92:-1.28,a=x+s*(x<0?1.065:.9);
    pole([a,1.88,z],[a-s*.56,2.51,z],.128,teak);
    stud(a,1.92,z+.115,.045);
  }
  for(const x of [-1.96,.26])for(const y of [2.56,3.54])
    box(x,y,-1.24,.31,.1,.33,rich?gold:light);
  // Leather saddle and scarlet blanket on a trestle.
  for(const z of [1.89,3.26])for(const s of [-1,1])
    pole([.2+s*.44,0,z],[.2,1.04,z],.15,teak);
  box(.2,1.04,2.57,.38,.24,1.84,bark);
  for(const s of [-1,1]){
    pole([.2+s*.19,1.03,2.04],[.2+s*.19,1.03,3.06],.37,red);
    for(const z of [2.16,2.94])pole([.2,1.23,z],[.2+s*.39,.89,z],.081,gold);
  }
  stud(.2,1.05,3.51,.094);
  return finish();
}
