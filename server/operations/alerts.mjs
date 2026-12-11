export function createAlerts({now=Date.now,cooldownMs=900000,notify=()=>{}}={}){
 const states=new Map();
 function evaluate(key,active,{severity='warning',afterMs=0}={}){
  const time=now(),previous=states.get(key);if(!active){if(previous?.active){previous.active=false;previous.recoveredAt=new Date(time).toISOString();}return;}
  const s=previous?.active?previous:{key,severity,active:true,since:time,count:0,lastNotified:null};s.count++;
  if(time-s.since>=afterMs&&(s.lastNotified===null||time-s.lastNotified>=cooldownMs)){s.lastNotified=time;notify({key,severity,count:s.count});}
  states.set(key,s);if(states.size>40)states.delete(states.keys().next().value);
 }
 return {evaluate,snapshot:()=>[...states.values()].map(s=>({...s,since:new Date(s.since).toISOString(),lastNotified:s.lastNotified===null?null:new Date(s.lastNotified).toISOString()}))};
}
