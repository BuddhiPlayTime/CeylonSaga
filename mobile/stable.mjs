import {workshop,random,mix} from './workshop.mjs';

// Open-front cavalry yard, facing local +Z. All horses and fittings are
// architectural details, independent of trained units and their animation rigs.
export async function makeStable(level){
  const rich=level===2,rand=random(732+level);
  const {face,box,beam,lathe,finish}=workshop(rand);
  const teak=0xdb7b40,bark=0x884123,light=0xf59f56,gold=0xffc86a,iron=0x635550;
  const red=0xa12320,stone=0x97877b,hay=0xffbc38;
  const peak=rich?5.05:4.68, eaves=3.04;
  const tau=2*Math.PI;
  function pole(a,b,r,c){beam(a,b,r,r,c)}
  function ring(i,n){return [Math.cos(tau*i/n),Math.sin(tau*i/n)]}
  // Faceted brass ornaments, set proud of the fascia and bridles.
  function stud(x,y,z,r,c=gold){
    const edge=j=>[x+r*Math.sin(j*tau/8),y+r*Math.cos(j*tau/8),z];
    for(let j=0;j<8;j++)face([edge(j),edge(j+1),[x,y,z+r*.57]],c,1.36);
  }
  // Packed earth with a worn center and patches of grass at the paling.
  for(let i=0;i<40;i++){
    function rim(j){
      const f=x=>Math.sign(x)*Math.abs(x)**.37;
      const [x,z]=ring(j,40);
      return [4.86*f(x),.022,4.72*f(z)];
    }
    face([[0,.033,.15],rim(i),rim(i+1)],0x998652,1,[.98,.74,.74]);
  }
  box(0,.12,-2,8.96,.24,4.5,stone);
  box(0,.27,-2,8.82,.15,4.38,bark);
  for(let j=0;j<12;j++)box(0,.37,-4+j*.356,8.74,.08,.34,teak,.8+rand()*.25);
  for(let i=0;i<8;i++)box(0,.52+i*.32,-4.06,8.65,.293,.14,teak,.65+rand()*.36);
  for(const x of [-4.2,-1.4,1.4,4.2]){
    for(const z of [-4,0]){
      box(x,1.72,z,.255,2.88,.255,teak);
      box(x,.54,z,.41,.43,.41,stone);
      for(const y of [.82,2.8]){
        box(x,y,z,.331,.2,.331,bark);
        box(x,y+.05,z,.35,.064,.35,rich?gold:light);
      }
      for(const s of [-1,1])if(Math.abs(x+s*.56)<4.5)
        pole([x,2.4,z],[x+s*.61,3.04,z],.129,light);
    }
    for(let i=0;i<4;i++)box(x,.58+i*.31,-2,.14,.291,4,teak);
    box(x,1.74,-2,.21,.135,4.15,light);
    if(Math.abs(x)>4){
      for(let i=1;i<=8;i++)box(x,2.41,-i*.44,.14,1.21,.115,teak);
      for(const s of [-1,1])pole([x,-.01+eaves,-2+s*2.42],[x,peak,-2],.2,light);
      face([[x,3,-4.13],[x,3,.13],[x,peak,-2]],bark);
    }
  }
  for(const z of [-4,0])box(0,eaves,z,9.13,.23,.27,bark);

  // Closed elliptical cross sections form the body, muzzle and arched neck.
  function horse(x,coat,mane,yaw,blaze){
    const co=Math.cos(yaw),si=Math.sin(yaw);
    const local=([a,y,z])=>{
      const lift=x<0?.09:x>0?-.125:0;
      return [x+1.09*(a*co+z*si),y+lift*Math.max(0,z+1),z*co-a*si+1.11];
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
  for(const i of [-1,0,1]){
    const x=i*2.8;
    horse(x,[0xbb622d,0xc8793e,0x995329][i+1],[0x59311d,0x753d21,0x472419][i+1],-i*.27,true);
    for(const s of [-1,1]){
      box(x+s*1.19,1.04,.289,.084,1.03,.075,bark);
      for(const y of [.64,1.43])stud(x+s*1.19,y,.348,.055);
    }
    for(let j=0;j<7;j++)box(x+(j-3)*.353,.99,.135,.339,1.14,.13,teak,.82+rand()*.35);
    for(const y of [.56,1.53])box(x,y,.23,2.55,.14,.16,light);
    for(const s of [-1,1]){
      pole([x, .59,.23],[x+s*1.15,1.49,.23],.106,bark);
      box(x+s*1.11,1.51,.33,.21,.087,.06,iron);
    }
  }
  // Both imported tiers use straw, with deeper honey shadows on the upper tier.
  const straw=rich?[0xffbb56,0xf59e3f]:[0xffc451,0xffae37];
  // The main roof is layered in courses with lifted tips and a darker cut edge.
  function roof(w,d,z,y,h,rows,cols,tiled){
    for(const side of [-1,1]){
      const p=(x,t,lift)=>[x,y+h*(1-t)-.17*Math.sin(t*Math.PI)+lift+
        (tiled?.31:.13)*Math.pow(Math.abs(x/w),6)*t,z+side*d*t];
      // Follow the upturned corners and sag so the lining stays under the tiles.
      for(let i=0;i<8;i++)for(let j=0;j<3;j++){
        const x=w*(i/4-1),next=x+w/4,t=j/3,end=(j+1)/3;
        face([p(x,t,-.11),p(next,t,-.11),p(next,end,-.11),p(x,end,-.11)],bark);
      }
      for(let r=0;r<rows;r++)for(let j=0;j<cols;j++){
        const span=2*w/cols,x=-w+(j+.5)*span;
        const a=r/rows,b=(r+1)/rows+(tiled?.03:.019+rand()*.061);
        const crest=p(x,a,.022),end=p(x,b,tiled?.188:.22+rand()*.06);
        const tint=rand()<.32?straw[0]:straw[1];
        const brightness=(rich?.98:1.15)+rand()*.31;
        for(const s of [-1,1]){
          const q=p(x+s*span*.54,b-(tiled?.004:.047),tiled?.104:.147);
          face([p(x+s*span*.54,a,.002),crest,end,q],tint,brightness,[.55,.76,1.26,.94],.078);
          if(!tiled&&side===1){
            const f=.35+rand()*.4;
            const root=mix(crest,p(x+s*span*.54,a,.04),f);
            const tip=mix(end,q,f);
            face([mix(root,tip,.28),mix(end,q,f-.27),
              [tip[0]+.015,tip[1]-.085,tip[2]+side*(.04+rand()*.079)]],0xffcc69,1,[.51,1.16,.74]);
          }
          face([q,end,addY(end,-.14),addY(q,-.119)],tint,tiled?.69:.48);
        }
      }
      for(const s of [-1,1])pole(p(s*w,0,.07),p(s*w,1,.024),.15,rich?gold:teak);
    }
    function addY([a,b,c],v){return [a,b+v,c]}
    // Rounded clay ridge caps and bound ridge pole.
    const ridge=(x,i,r)=>[x,y+h+.125+r*Math.sin(tau*i/8),z+r*Math.cos(tau*i/8)];
    for(let i=0;i<8;i++)face([ridge(-w-.14,i,.165),ridge(w+.14,i,.165),
      ridge(w+.14,i+1,.165),ridge(-w-.14,i+1,.165)],tiled?light:teak);
    for(const s of [-1,1]){
      pole([s*w,y+h+.12,z],[s*(w+.29),y+h+.47,z],.15,tiled?gold:light);
      pole([s*(w+.29),y+h+.47,z],[s*(w+.32),y+h+.68,z],.092,tiled?gold:light);
    }
    for(let x=-w+.22;x<w;x+=.91)box(x,y+h+.136,z,.088,.267,.29,gold);

  }
  roof(4.62,2.35,-2,eaves,peak-eaves,5,rich?23:26,rich);
  if(rich){
    roof(1.77,1.38,-1.73,4.51,1.16,3,10,true);
    box(0,4.14,-.51,3.06,.77,.18,bark);
    for(let i=-6;i<=6;i++)box(i*.225,4.17,-.37,.095,.72,.13,light);
    for(const x of [-4.22,4.22]){
      pole([x,.14,3.74],[x,2.81,3.74],.089,teak);
      box(x,2.24,3.74,.54,.95,.069,red);
      box(x,2.66,3.74,.68,.078,.112,gold);
      for(const s of [-1,1])pole([x,2.02,3.796],[x+s*.17,2.28,3.796],.065,gold);
    }
  }
  // A projecting carved gable gives the upgraded roof a distinct skyline.
  if(rich){
    const apex=[0,5.49,.88];
    face([[-1.69,3.59,.88],[1.69,3.59,.88],apex],0xad5e2f);
    for(const s of [-1,1]){
      const tip=[s*1.74,3.55,.88];
      for(let j=0;j<6;j++){
        const a=mix(apex,tip,j/6),b=mix(apex,tip,(j+1)/6);
        face([a,b,[b[0],b[1],-1.25],[a[0],a[1],-1.25]],j%2?straw[1]:straw[0],1,[1.2,.86,.61,.94]);
        pole([b[0],b[1]+.047,.91],[b[0],b[1]+.047,-1.25],.075,light);
      }
      pole(apex,tip,.15,gold);
      pole([0,5.17,.97],[s*1.28,3.73,.97],.074,light);
      pole([s*1.33,3.69,.93],[s*1.77,3.81,.93],.106,gold);
      for(let j=0;j<3;j++)pole([s*(.27+j*.22),3.68,.94],[s*(.47+j*.22),3.92,.94],.064,gold);
    }
    box(0,3.62,.875,3.48,.137,.21,teak);
    stud(0,4.213,.975,.29);
    for(let j=0;j<12;j++){
      const pt=(i,r)=>[r*Math.sin(i*tau/12),4.213+r*Math.cos(i*tau/12),.99];
      face([pt(j-.36,.326),pt(j+.36,.326),pt(j,.521)],gold,1.4);
    }
  }
  // Brass horseshoe sign hangs over the central stall.
  for(const s of [-1,1])pole([s*.62,3.11,0],[s*.62,3.34,.97],.102,bark);
  box(0,3.27,.968,1.58,.73,.13,bark);
  for(const y of [2.93,3.62])box(0,y,1.04,1.65,.062,.09,light);
  function arc(i){
    const a=i*Math.PI/8;
    return [.245*Math.sin(a),3.314-.249*Math.cos(a),1.085];
  }
  for(let i=-5;i<5;i++)pole(arc(i),arc(i+1),.084,gold);
  for(const s of [-1,1]){
    for(const z of [1.65,3.74]){
      box(s*4.2,.69,z,.212,1.37,.212,teak);
      box(s*4.2,1.26,z,.253,.105,.255,light);
    }
    for(const y of [.45,1.03]){
      box(s*4.2,y,1.895,.154,.152,3.81,teak);
      box(s*2.91,y,3.74,2.63,.151,.146,teak);
    }
    for(const z of [.08,1.72])pole([s*4.22,.46,z],[s*4.22,1.03,z+1.91],.106,light);
    box(s*1.6,.75,3.74,.24,1.48,.24,teak);
    box(s*1.6,1.42,3.74,.31,.16,.31,rich?gold:light);
    pole([s*1.64,1.02,3.74],[s*4.17,.42,3.74],.108,light);
  }
  // Oil lamps on the two stall dividers.
  for(const x of [-1.4,1.4]){
    pole([x,2.78,.07],[x,2.78,.64],.074,bark);
    pole([x,2.78,.57],[x,2.52,.57],.036,iron);
    lathe(x,.57,[[2.07,.049],[2.15,.19],[2.43,.135],[2.51,.06]],0xffbd47,7);
    lathe(x,.57,[[2.4,.218],[2.55,.061]],rich?gold:teak,7);
    lathe(x,.57,[[2.02,.03],[2.133,.19]],iron,7);
    for(const s of [-1,1])pole([x+s*.123,2.43,.65],[x+s*.15,2.14,.675],.032,bark);
  }
  // Sandstone pavers, scattered straw, and polished gate hardware.
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      const x=1.6*s,z=3.74;
      lathe(x,z,[[1.46+i*.068,.167-i*.036],[1.528+i*.068,.13-i*.036]],rich?gold:light,6);
    }
    for(const x of [1.6,4.2])for(const y of [.46,1.03])
      box(s*x,y,3.87,.25,.081,.065,rich?gold:light);
    for(const x of [1.4,4.2])box(x*s,1.57,.14,.29,.087,.073,gold);
  }
  const scatter=random(2621);
  for(let i=0;i<16;i++){
    const x=(i%3-1)*.72+scatter()*.16-.08,z=.84+Math.floor(i/3)*.67;
    const r=.21+scatter()*.14;
    lathe(x,z,[[.028,r],[.076,r*.88],[.092,.01]],i%3?0xaf9380:0xbba28b,6);
  }
  for(let i=0;i<75;i++){
    const x=-3.98+scatter()*6.71,z=.45+scatter()*3.11;
    face([[x,.044,z],[x+.046,.044,z-.021],[x+scatter()*.22,.051,z+scatter()*.3-.12]],hay);
  }
  // Water trough, feed barrels and bound sheaves.
  box(3.41,.41,2.06,.97,.74,2.21,bark);
  box(3.41,.78,2.06,.84,.035,2.04,0x75aaa7);
  for(const s of [-1,1]){
    box(3.41+s*.463,.8,2.06,.123,.16,2.27,light);
    box(3.41,.8,2.06+s*1.074,.95,.16,.127,light);
  }
  for(const [x,z,r] of [[-3.55,1.16,.45],[-2.65,1.28,.34]]){
    lathe(x,z,[[.04,r*.83],[.54,r],[1,r*.89],[1,r*.68],[.82,.01]],teak,10);
    for(const y of [.21,.81])lathe(x,z,[[y,r*.953],[y+.089,r*.97]],iron,10);
  }
  for(const [x,y] of [[-3.56,.37],[-2.52,.37],[-3.06,1.04]]){
    box(x,y,2.64,.98,.646,1.23,hay);
    for(const s of [-1,1])box(x,y,2.64+s*.317,1.01,.675,.069,bark);
    for(let i=0;i<10;i++){
      const a=x+rand()*.89-.45;
      face([[a,y+.32,2.12],[a+.075,y+.325,2.12],[a+.12,y+.371,3.28]],0xffd566);
    }
  }
  for(let i=0;i<28;i++){
    const s=i%2?1:-1,x=s*(4.48+rand()*.14),z=-4.06+rand()*8.21;
    for(let j=0;j<7;j++){
      const [dx,dz]=ring(j,7),h=.13+rand()*.48;
      face([[x,.04,z],[x+dx*.19-dz*.154,h*.45,z+dz*.19+dx*.154],[x+dx*.49,h,z+dz*.49]],j%2?0x9cb43b:0x698b27,1,[.41,.8,1.19]);
    }
  }
  for(const s of [-1,1]){
    for(let j=0;j<4;j++){
      const x=s*(2.2+j*.57),z=4.03+rand()*.2;
      for(let i=0;i<6;i++){
        const [dx,dz]=ring(i,6),h=.17+rand()*.31;
        const a=[x,.042,z],b=[x+.16*dx,h,z+.16*dz],c=[x+.36*dx,h*.7,z+.36*dz];
        const q=[b[0]+dz*.115,h*.73,b[2]-dx*.115];
        face([a,b,q],0x769a29);
        face([q,b,c],0xb3c644);
      }
    }
  }
  for(let i=0;i<5;i++){
    const z=1.38+rand()*1.34,x=3.12+rand()*.45;
    face([[x,.806,z],[x+.16,.806,z-.023],[x+.06,.806,z+.04]],0x9be4d0);
  }
  // Small paddock planting and flowers around the entrance.
  for(const s of [-1,1])for(const x of [1.94,4.15]){
    for(let j=0;j<9;j++){
      const [a,b]=ring(j,9),h=.3+rand()*.39;
      const root=[s*x,.04,4.18],mid=[s*x+a*.22,h,4.18+b*.22],tip=[s*x+a*.55,h*.69,4.18+b*.55];
      for(const k of [-1,1]){
        const q=[mid[0]+b*.142*k,h*.76,mid[2]-a*.142*k];
        face([root,mid,q],0x729326,1,[.29,1.24,.84]);
        face([q,mid,tip],k>0?0xa5c52d:0x85ad27);
      }
    }
    for(let j=0;j<3;j++){
      const cx=s*x+rand()*.44-.22,cz=4.08+rand()*.29;
      const petal=i=>[cx+.154*Math.sin(i*tau/5),.62,cz+.154*Math.cos(i*tau/5)];
      for(let i=0;i<5;i++)face([[cx,.48,cz],petal(i),petal(i+1)],j===0?gold:0xff3820,1.4);
    }
  }
  return finish();
}
