import {temple} from './temple.mjs';
import {workshop,random} from '../workshop.mjs';
import {strawRoof} from './thatch.mjs';

export async function makeLumberCamp(level){
  const rich=level===2,rand=random(424+level);
  const {face,beam,box,lathe,finish}=workshop(rand);
  const ulu=temple(face,beam,box,rand);
  const bar=(a,b,r,c)=>beam(a,b,r,r,c);
  const wood=rich?0xbf5826:0xae5429,trim=rich?0xed843e:0xdb863f,
    bark=0x82391c,rope=0xffbb55,rock=rich?0xc39471:0xb18b69;
  const peak=rich?3.06:3.26,front=1.08;
  // Paving joints and two shallow steps.
  box(0,.15,-.59,3.66,.29,3.69,rock);
  for(let i=0;i<7;i++)for(let j=0;j<7;j++)
    box((i-3)*.515,.315,-.59+(j-3)*.52,.509,.089,.515,0xe3a673,.84+.22*rand());
  for(let i=0;i<2;i++)box(.37,.097+i*.135,1.66-i*.27,.93,.147,.32,rock,1.35);
  for(const x of [-1.5,-.47,1.5])for(const z of [front,-2.09]){
    box(x,1.17,z,.178,1.63,.178,wood);
    for(const [y,r,h,c] of [[.467,.38,.23,rock],[.6,.42,.06,rock],[.68,.28,.1,trim],[1.83,.26,.15,trim],[1.98,.314,.14,wood]])
      box(x,y,z,r,h,r,c);
    const dir=z>0?-1:1;
    bar([x,1.49,z],[x,2,z+.47*dir],.103,wood);
    for(const sign of [-1,1])if(Math.abs(x+sign*.46)<1.8)
      bar([x,1.48,z],[x+sign*.46,1.89,z],.087,trim);
    if(rich)for(const y of [.74,1.74])box(x,y,z,.218,.046,.218,rope);
  }
  for(const z of [front,-2.09]){
    box(0,1.963,z,3.13,.185,.207,wood);
    box(0,(peak+2)/2,z,.18,peak-2,.197,wood);
    for(const s of [-1,1])bar([0,peak-.21,z],[s*1.95,1.71,z],.151,trim);
  }
  for(const s of [-1,1]){
    box(s*1.5,1.92,-.5,.15,.15,3.87,bark);
    box(s*1.5,.51,-.5,.15,.18,3.05,trim);
  }
  for(let i=0;i<6;i++){
    box(-.994,.77+i*.22,.99,.95,.215,.099,wood,.77+rand()*.3);
    box(-1.49,.77+i*.22,-.51,.113,.215,2.97,wood,.78+rand()*.23);
  }
  // Exposed roundwood, bark facets and concentric cut ends.
  function log(x,y,z,length,r,alongZ=false,bind=false){
    const pos=(a,b,c)=>alongZ?[x-c,y+b,z+a]:[x+a,y+b,z+c];
    const point=(a,i,k)=>pos(a,r*k*Math.cos(i*Math.PI/5),r*k*Math.sin(i*Math.PI/5));
    const h=length/2;
    for(let i=0;i<10;i++){
      face([point(-h,i,1),point(-h,i+1,1),point(h,i+1,1),point(h,i,1)],i%3?wood:trim,.85+rand()*.28);
      for(const s of [-1,1]){
        const a=s*h;
        const end=[point(a,i,1),point(a,i+1,1),point(a,i+1,.83),point(a,i,.83)];
        if(s<0)end.reverse();
        face(end,bark);
        const p=point(a,i,.83),q=point(a,i+1,.83),center=pos(a,0,0);
        face(s>0?[p,q,center]:[q,p,center],0xffb458);
        if(bind)for(const shift of [-.044,.01]){
          const t=a*.61+shift;
          face([point(t,i,1.09),point(t,i+1,1.09),point(t+.043,i+1,1.09),point(t+.043,i,1.09)],rope);
        }
      }
    }
  }
  for(const [y,z] of [[.19,2.23],[.19,2.59],[.5,2.41]])log(-.96,y,z,1.92+rand()*.12,.182,false,true);
  for(let j=0;j<3;j++)for(let i=0;i<3-j;i++)
    log(.04+i*.363+j*.18,.56+j*.317,-1.17,2.13,.184,true);
  const thatch=strawRoof(face,rand,rich);
  for(const s of [-1,1])thatch(0,peak,s*2.04,peak-1.74,-2.48,1.56,rich?6:5);
  log(0,peak,-.47,4.39,.122,true,true);
  for(const z of [-2.33,-.47,1.4])for(let i=-1;i<=1;i++)box(0,peak,z+i*.042,.269,.269,.034,rope);
  // A-frame saw bench beside the shop.
  for(const z of [-1.58,.41]){
    for(const s of [-1,1])bar([2.32+s*.33,.028,z],[2.32-s*.104,.78,z],.122,wood);
    box(2.32,.31,z,.506,.087,.117,trim);
    box(2.32,.61,z,.104,.103,.182,bark);
  }
  box(2.32,.221,-.59,.24,.116,2.28,trim);
  box(2.32,.607,-.59,.07,.163,2.09,0xbfc5c4);
  for(let i=0;i<22;i++){
    const z=-1.52+i*.087;
    face([[2.32,.54,z],[2.32,.485,z+.045],[2.32,.54,z+.087]],0x818388);
  }
  // Splitting block and iron axe.
  const x=1.67,z=2.03;
  for(let i=-1;i<=1;i++)box(x+i*.258,.063,z+.074,.17,.099,1.04,trim);
  lathe(x,z,[[.114,.418],[.227,.341],[.49,.291],[.51,.259]],bark,11);
  lathe(x,z,[[.51,.261],[.519,0]],0xffb457,11);
  for(let i=0;i<7;i++){
    const a=i*.898;
    bar([x+.39*Math.cos(a),.155,z+.39*Math.sin(a)],[x+.27*Math.cos(a),.47,z+.27*Math.sin(a)],.069,wood);
  }
  bar([x-.03,.608,z],[x+.174,1.196,z],.063,trim);
  beam([x-.146,.53,z],[x+.062,.661,z],.135,.072,0x575055);
  bar([x-.181,.519,z],[x-.065,.514,z],.047,0xcccebf);
  lathe(-.986,1.31,[[.36,.151],[.46,.211],[.586,.213],[.676,.13],[.72,.169],[.749,.12],[.66,.092],[.63,0]],0xd47635,11);
  for(let i=0;i<12;i++){
    const pt=j=>[-.986+.119*Math.cos(j*Math.PI/6),1.24+.119*Math.sin(j*Math.PI/6),1.111];
    bar(pt(i),pt(i+1),.037,rope);
  }
  for(const s of [-1,1]){
    bar([0,2.01,front],[s*.81,2.44,front],.085,wood);
    for(const y of [1.81,1.88])box(s*1.5,y,front,.311,.035,.31,rope);
  }
  for(let i=0;i<6;i++)box(-2.31+rand()*.14,.13,-1.95+i*.553,.52,.27+rand()*.42,.49,rock,.72+rand()*.3);
  for(const [a,b] of [[-2.41,.92],[-2.56,-1.28],[2.43,-2.13],[-.25,1.51]]){
    for(let i=0;i<13;i++){
      const angle=i*2.4,r=.23+.31*rand(),h=.23+.31*rand();
      const p=(l,w,y)=>[a+l*r*Math.cos(angle)-w*Math.sin(angle),y+(a<-2?.27:0),b+l*r*Math.sin(angle)+w*Math.cos(angle)];
      for(const s of [-1,1])face([p(0,0,0),p(.5,s*.087,h*.87),p(1,0,h*.61),p(.46,0,h)],s>0?0x95af25:0x627c16);
    }
  }
  for(let i=0;i<12;i++)box(.33+rand()*.69,.03,1.89+rand()*.83,.124,.045,.117,rock);
  for(const s of [-1,1]){
    const x=0,y=peakY(),z=1.49;
    beam([x,y+.04,z],[x+s*2,y-1.51,z],.135,.15,0x80351a);
    box(x+s*1.46,y-1.65,z,.17,.4,.155,0xb24e1a);
    for(let j=1;j<5;j++)box(x+s*j*.245,y-1.33,z,.116,.25,.1,0x9d481e);
    box(x,y-1.49,z,3.81,.145,.145,0x72311a);
    ulu.carved(x+s*.86,y-1.47,z+.08,.128);
  }
  function peakY(){return peak}
  ulu.carved(0,peak-.88,1.58,.29);
  return finish();
}
