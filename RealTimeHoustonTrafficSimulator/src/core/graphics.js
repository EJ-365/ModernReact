// Request one small context on the real scene canvas. Back off between
// creation failures so the browser can finish reclaiming a previous tab.
export async function requestGraphics(canvas,aa,sleep=ms=>new Promise(r=>setTimeout(r,ms))){
 canvas.width=canvas.height=1;
 for(const delay of [0,900,3000]){
   if(delay)await sleep(delay);
   try{
     const gl=canvas.getContext('webgl2',{alpha:false,depth:true,stencil:false,
       antialias:aa&&!delay,powerPreference:'default',preserveDrawingBuffer:false});
     if(gl&&!gl.isContextLost())return gl;
   }catch{}
 }
 return null;
}
