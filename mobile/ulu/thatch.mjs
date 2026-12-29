import {temple} from './temple.mjs';
export function strawRoof(face,rand){
 const {slope}=temple(face,null,null,rand);
 return (x,y,w,h,a,b,rows)=>{
  const pt=(t,u,r)=>[x+w*t,y-h*t+.1*t*t+r,a+(b-a)*u];
  slope(pt,Math.ceil((b-a)*3.7),rows,w<0)
 }
}