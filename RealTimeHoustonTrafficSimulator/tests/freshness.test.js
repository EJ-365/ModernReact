import test from 'node:test'
import assert from 'node:assert/strict'
import {modelTime,currentRSS} from '../src/feeds/freshness.js'
test('Houston intervals use winter and summer offsets independent of browser location',()=>{
 for(const [time,h,offset] of [['2026-12-16T13:15',19,-21600],['2026-07-16T13:15',18,-18000]]){
 const at=Date.parse(time.slice(0,11)+h+':15Z')
 const row={current:{time},utc_offset_seconds:offset}
 assert.equal(modelTime(row,at+600000),at)
 for(const age of [-600000,1800000])assert.throws(()=>modelTime(row,at+age))
 }
})
test('expired traffic data and HTML errors cannot replace a current bulletin',()=>{
 const now=Date.now()
 const xml='<rss><channel><pubDate>'+new Date(now).toUTCString()+'</pubDate></channel></rss>'
 assert.equal(currentRSS(xml,now),xml)
 assert.throws(()=>currentRSS(xml,now+660000))
 assert.throws(()=>currentRSS('<html>oops</html>'))
})
