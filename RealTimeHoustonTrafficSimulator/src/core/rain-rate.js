// The API requests inches. Current readings cover an interval, hourly rows one hour.
export function hourlyRate(amount,seconds=900){
  if(!Number.isFinite(amount)||amount<0)return null;
  return amount*3600/(Number.isFinite(seconds)&&seconds>0?seconds:900);
}
export function rainLevel(rate,code,fallback=0){
  if([71,73,75,77,85,86].includes(code))return 0;
  const base=Math.min(1,Math.max(0,fallback));
  if(!(rate>0))return base;
  const mm=rate*25.4;
  const visual=mm<.5?.09+.32*mm:mm<2.5?.25+.116*(mm-.5):
    mm<7.6?.482+.061*(mm-2.5):Math.min(1,.793+.013*(mm-7.6));
  // Preserve the feed's distinction between drizzle, rain, showers and storms.
  return Math.min(1,Math.max(base*.82,base*.23+visual*.77+(base===0?visual*.23:0)));
}
export function rainLabel(level){
  return level>=.94?'Downpour':level>=.76?'Heavy rain':level>=.475?'Moderate rain':level>=.29?'Light rain':level>.025?'Drizzle':'Dry';
}
export const rainPreviews={
  drizzle:[.18,.008],lightRain:[.36,.05],rain:[.62,.17],heavyRain:[.87,.42],downpour:[1,.95]
};
