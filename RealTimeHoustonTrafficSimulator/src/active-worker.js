import {routeTiles} from './active-route.js';
self.onmessage=async({data:{start,goal,base}})=>{
 try{
   const route=await routeTiles(start,goal,async path=>{
     const response=await fetch(base+path);
     if(!response.ok)throw Error('Street data unavailable');
     return response.json();
   });
   self.postMessage(route);
 }catch(e){self.postMessage({error:e.message})}
};
