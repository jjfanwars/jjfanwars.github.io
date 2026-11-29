const PL={name:'Home',R:600000,GM:9.81*600000**2,atmo:22000,day:21600};
const S=[{name:'Moon',R:200000,g:1.63,orbit:12e6,inc:.09,maxL:14},{name:'Rust',R:140000,g:1.1,orbit:30e6,inc:.06,maxL:14},{name:'Frost',R:90000,g:.6,orbit:52e6,inc:.045,maxL:13},{name:'Ember',R:120000,g:1.3,orbit:20e6,inc:.11,maxL:14,day:14400},{name:'Pebble',R:8000,g:.15,orbit:4e6,inc:.21,maxL:10}];
const rLEO=PL.R+80000, vLEO=Math.sqrt(PL.GM/rLEO);
console.log('Home: v_orb(80km)',vLEO.toFixed(0),'esc',Math.sqrt(2*PL.GM/rLEO).toFixed(0),'period(80km) s',(2*Math.PI*Math.sqrt(rLEO**3/PL.GM)).toFixed(0),'finest cell m', (PL.R*2/2**15/32*1.0).toFixed(2));
for(const b of S){b.GM=b.g*b.R*b.R; const per=2*Math.PI*Math.sqrt(b.orbit**3/PL.GM), soi=b.orbit*Math.pow(b.GM/PL.GM,.4);
 const dv=Math.sqrt(PL.GM*(2/rLEO-2/(rLEO+b.orbit)))-vLEO, at=(rLEO+b.orbit)/2, tt=Math.PI*Math.sqrt(at**3/PL.GM);
 const vo=Math.sqrt(b.GM/(b.R+10000)), ve=Math.sqrt(2*b.GM/b.R), vorb=Math.sqrt(PL.GM/b.orbit);
 const angFromHome=2*Math.atan(b.R/(b.orbit-PL.R))*180/Math.PI, homeFrom=2*Math.atan(PL.R/(b.orbit-b.R))*180/Math.PI;
 console.log(b.name.padEnd(7),'period d',(per/86400).toFixed(2),'soi km',(soi/1000).toFixed(0),'soi/R',(soi/b.R).toFixed(1),'TLI dv',dv.toFixed(0),'transfer h',(tt/3600).toFixed(1),'v_orb10km',vo.toFixed(0),'v_esc',ve.toFixed(0),'orbVel',vorb.toFixed(0),'ang from Home deg',angFromHome.toFixed(2),'Home seen deg',homeFrom.toFixed(1),'finest cell m',(b.R*2/2**b.maxL/32).toFixed(2), 'px@720p from Home', (angFromHome/70*720).toFixed(1));}
