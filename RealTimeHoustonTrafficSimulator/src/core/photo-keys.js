export function photoAction(e,photo){
 if(!photo||e.defaultPrevented||e.repeat||e.isComposing||e.altKey||e.metaKey||e.ctrlKey)return;
 const t=e.target;
 if(t?.isContentEditable||t?.closest?.('input,textarea,select,[role="textbox"],[contenteditable="true"]'))return;
 if(e.key==='<'||e.key===',')return 'prev';
 if(e.key==='>'||e.key==='.')return 'next';
}
