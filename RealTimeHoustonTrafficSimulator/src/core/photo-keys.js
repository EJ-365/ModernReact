export function photoAction(e,photo,arrows=false){
 if(!photo||e.defaultPrevented||e.repeat||e.isComposing||e.altKey||e.metaKey||e.ctrlKey)return;
 const t=e.target;
 if(t?.isContentEditable||t?.closest?.('input,textarea,[role="textbox"],[contenteditable="true"]'))return;
 if(t?.tagName==='SELECT'&&t.id!=='stillSize')return;
 if(e.key==='<'||e.key===','||e.code==='Comma'||e.key==='MediaTrackPrevious')return 'prev';
 if(e.key==='>'||e.key==='.'||e.code==='Period'||e.key==='MediaTrackNext')return 'next';
 if(arrows&&t?.tagName!=='SELECT'){
  if(e.key==='ArrowLeft')return 'prev';
  if(e.key==='ArrowRight')return 'next';
 }
}
