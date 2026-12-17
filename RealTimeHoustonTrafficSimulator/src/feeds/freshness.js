export function modelTime(row,now=Date.now()){
  const iso=row.current?.time
  const at=Date.parse(iso+'Z')-row.utc_offset_seconds*1000
  if(!Number.isFinite(at)||at>now+120000||now-at>=1800000)throw Error('Weather outside current interval')
  return at
}
export function currentRSS(xml,now=Date.now()){
  if(!/<rss\b/i.test(xml)||!/<\/channel>/i.test(xml))throw Error('Invalid RSS')
  const stamp=xml.split(/<item\b/i)[0].match(/<pubDate>(.*?)<\/pubDate>/i)
  if(stamp){
    const at=Date.parse(stamp[1])
    if(!Number.isFinite(at)||at>now+120000||now-at>600000)throw Error('Expired traffic bulletin')
  }
  return xml
}
