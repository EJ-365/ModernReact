// A single repeatable sheet per existing material. Rows run bottom up from grade.
export function frontStyle(kind,name,span,seed){
  if(/church|temple|museum|school|library|community center|pavilion/i.test(name))return 0;
  if(/bank|credit union|office|hotel|inn & suites/i.test(name))return 1;
  if(kind==='stone')return seed<.46?0:1;
  if(/house|residence|apartments/i.test(name))return 2;
  if(/market|cafe|coffee|store|lounge|restaurant/i.test(name))return 3;
  if(span<16)return seed<.7?2:0;
  return Math.floor(seed*4);
}

export function drawFronts(ctx,kind,night,hash){
  const low=kind==='low', styles=low?4:2, rows=low?4:13;
  const h=512/(rows*styles),w=64;
  for(let s=0;s<styles;s++)for(let f=0;f<rows;f++)for(let b=0;b<8;b++){
    const Y=512-(s*rows+f+1)*h,X=b*w;
    const box=(color,x,y,a,d)=>{ctx.fillStyle=color;ctx.fillRect(X+x*w,Y+y*h,a*w,d*h)};
    const r=hash(721*s+93*f+b*13),shop=s===3&&!f,office=s===1;
    const door=!f && b%4===1;
    const width=shop?.92:office?.89:s===2?.46:.63;
    const left=(1-width)/2,top=shop?.24:office?.14:.2;
    const depth=door?.99-top:shop?.68:office?.65:.59;
    box(night?'#141c27':'#faf6f0',0,0,1.01,1.01);
    if(!night){
      if(!office)for(let j=0;j<8;j++){
        box('#00000013',0,j/8,1,.021);
        box('#00000010',(j%2)*.21,j/8,.018,.125);
      }
      box('#00000036',0,0,1,.08);
      box('#fffdf7',0,0,1,.032);
      box('#00000044',left-.032,top-.04,width+.064,depth+.084);
      box('#fffdf7',left-.052,top+depth,width+.104,.045);
      const g=ctx.createLinearGradient(0,Y+top*h,0,Y+(top+depth)*h);
      g.addColorStop(0,r<.38?'#bed5df':'#94b6c8');
      g.addColorStop(.52,'#658095');g.addColorStop(1,'#324555');
      box(g,left,top,width,depth);
      if(r<.35&&!shop&&!door)box('#d7cfc0aa',left,top,width,.13+r*.6);
    }else if(r<(shop?.64:office?.17:.245)){
      box(office?'#738193':r<.12?'#a48059':'#846647',left,top,width,depth);
    }
    const frame=night?'#17202b':'#354252';
    box(frame,.484,top,.032,depth);
    box(frame,left,top+depth*.27,width,.046);
    if(door)box(frame,.25,.36,.5,.05);
    if(shop){
      box('#192d35',0,.105,1,.16);
      box(night?'#735439':'#eac695',0,.11,1,.04);
      box('#00000066',0,.265,1,.065);
    }
  }
}
