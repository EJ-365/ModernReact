import { modelTime } from './freshness.js'
// Tries a second transport for invalid JSON, stale model data or an unavailable proxy.
export async function weatherRows(url,request,preferDirect=false){
 const suffix=url.slice(url.indexOf('/v1/forecast?'))
 const paths=['/api/openmeteo'+suffix,'https://api.open-meteo.com'+suffix]
 if(preferDirect)paths.reverse()
 for(const path of paths){
  try{
   const response=await request(path,{cache:'no-store'},6000)
   if(!response.ok)continue
   const json=await response.json()
   const rows=Array.isArray(json)?json:[json]
   if(!rows.length)continue
   for(const row of rows){
    modelTime(row)
    if(!Number.isFinite(row.current.temperature_2m)||!Number.isFinite(row.current.weather_code))throw Error('Invalid reading')
   }
   return json
  }catch{}
 }
 throw Error('Weather unavailable')
}
