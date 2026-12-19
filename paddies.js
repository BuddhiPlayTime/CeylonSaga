function beginPlanting(unit,job){
  const site=job.site;
  const facing=site.model.rotation.y;
  site.door={x:site.x+4*Math.round(Math.sin(facing)),z:site.z+4*Math.round(Math.cos(facing))};
  site.fields=[];
  for(let i=0;i<4;i++){
    const angle=i*Math.PI/2;
    const a=Math.round(Math.cos(angle)),b=Math.round(Math.sin(angle));
    const bed=new T.Group();
    bed.position.set(site.x+2*a+5*b,0,site.z+5*a-2*b);
    bed.rotation.y=angle;
    const crop=new T.Group();
    for(let row=-2;row<=2;row++)for(let col=-8;col<=8;col++){
      for(let k=-1;k<=1;k++){
        add(leaf,0xffffff,col*.53+k*.1,.38,row*.62,.105,.38+.06*Math.cos(row+col),.13,0,-k*.25);
      }
    }
    flush(crop);
    crop.position.y=-.05; // Root the rice at the terrain surface.
    crop.visible=false;
    crop.children[0].castShadow=false;
    bed.add(crop);
    scene.add(bed);
    site.fields.push({x:site.x+2*a+4*b,z:site.z+4*a-2*b,crop,growth:0});
  }
  renderer.shadowMap.needsUpdate=true;
  job.planting=1;
  job.duration=1.6;
  job.elapsed=0;
  if(unit)routeTo(unit,site.fields[0]);
}

function plantPaddy(unit,job,dt){
  const field=job.site.fields[job.planting-1];
  job.elapsed+=dt;
  unit.rotation.y=Math.atan2(field.crop.parent.position.x-field.x,field.crop.parent.position.z-field.z);
  unit.pose(.52*Math.sin(job.elapsed*6));
  if(job.elapsed<job.duration)return false;
  field.crop.visible=true;
  updateCrop(field);
  unit.pose(0);
  if(job.planting===4)return true;
  job.elapsed=0;
  job.planting++;
  routeTo(unit,job.site.fields[job.planting-1]);
  return false;
}

function updateCrop(field){
  field.crop.scale.y=.18+.82*field.growth;
  field.crop.children[0].material.color.setHex(0x64ac36)
    .lerp(new T.Color(0xf3bf35),field.growth**3);
}

function growPaddies(dt){
  let changed=false;
  for(const site of placed){
    if(!site.fields)continue;
    for(const field of site.fields){
      if(!field.crop.visible||field.growth>=1)continue;
      const stage=Math.floor(field.growth*24);
      field.growth=Math.min(1,field.growth+dt/16);
      if(Math.floor(field.growth*24)!==stage){
        updateCrop(field);
        changed=true;
      }
    }
  }
  return changed;
}

function harvestRice(unit,dt){
  const work=unit.work;
  if(!work.node){
    const field=work.camp.fields.find(f=>f.growth>=1&&!f.worker);
    if(!field){
      work.state='Waiting for rice';
      return;
    }
    const route=findRoute(unit,field);
    if(!route)return;
    work.node=field;
    field.worker=unit;
    work.state='Walking to paddy';
    work.timer=0;
    assignRoute(unit,route);
    return;
  }
  const field=work.node;
  work.state='Harvesting rice';
  unit.rotation.y=Math.atan2(field.crop.parent.position.x-field.x,field.crop.parent.position.z-field.z);
  work.timer+=dt;
  unit.pose(.54*Math.sin(work.timer*7));
  if(work.timer<3)return;
  unit.pose(0);
  // Return to the granary door, not the outer edge of the field.
  const route=findRoute(unit,work.camp.door);
  if(!route)return;
  field.growth=0;
  updateCrop(field);
  field.worker=null;
  work.node=null;
  work.carrying=true;
  work.state='Delivering 10 food';
  showRice(unit);
  assignRoute(unit,route);
}
function showRice(unit){
  if(!unit.rice){
    unit.rice=new T.Group();
    for(let k=-2;k<=2;k++){
      const sheaf=new T.Mesh(new T.CylinderGeometry(.14,.07,1.1,6),new T.MeshLambertMaterial({color:0xffc94d}));
      sheaf.position.set(k*.13,1.3,-.41);
      sheaf.rotation.z=-k*.15;
      unit.rice.add(sheaf);
    }
    unit.add(unit.rice);
  }
  unit.cargo=unit.rice;
  unit.cargo.visible=true;
}
