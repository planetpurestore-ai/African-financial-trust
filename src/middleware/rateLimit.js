import { createHash } from 'node:crypto';
import { config } from '../config.js';
import { tooMany } from '../lib/errors.js';

const buckets = new Map();
function hit(key, windowMs) {
  const now=Date.now();let bucket=buckets.get(key);
  if(!bucket||bucket.reset<=now){bucket={count:0,reset:now+windowMs};buckets.set(key,bucket);}
  bucket.count+=1;return {count:bucket.count,reset:bucket.reset};
}
async function hitShared(key,windowMs){
  if(!config.rateLimitStore.url||!config.rateLimitStore.token){
    if(config.rateLimitStore.required)throw new Error('Shared rate limiting is required but Upstash credentials are missing');
    return hit(key,windowMs);
  }
  const redisKey='aft:rate:'+createHash('sha256').update(String(key)).digest('hex');
  const script="local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]); end; return {n,redis.call('PTTL',KEYS[1])}";
  const response=await fetch(config.rateLimitStore.url.replace(/\/$/,'')+'/pipeline',{
    method:'POST',headers:{authorization:'Bearer '+config.rateLimitStore.token,'content-type':'application/json'},
    body:JSON.stringify([['EVAL',script,'1',redisKey,String(windowMs)]]),signal:AbortSignal.timeout(3000),
  });
  if(!response.ok)throw new Error('Shared rate-limit service returned HTTP '+response.status);
  const payload=await response.json();const result=payload?.[0]?.result;const count=Number(result?.[0]);const ttl=Number(result?.[1]);
  if(!Number.isFinite(count)||count<1||!Number.isFinite(ttl))throw new Error('Shared rate-limit service returned an invalid response');
  return {count,reset:Date.now()+Math.max(ttl,0)};
}
setInterval(()=>{const now=Date.now();for(const [key,bucket] of buckets)if(bucket.reset<=now)buckets.delete(key);},60_000).unref();

export function rateLimit({windowMs=config.rateLimit.windowMs,max=config.rateLimit.max,keyFn}={}){
 return async(req,res,next)=>{
  try{const key=keyFn?keyFn(req):req.auth?.apiKeyId||req.auth?.user?.id||req.ip;const {count,reset}=await hitShared(String(key),windowMs);
   res.setHeader('x-ratelimit-limit',String(max));res.setHeader('x-ratelimit-remaining',String(Math.max(max-count,0)));res.setHeader('x-ratelimit-reset',String(Math.ceil(reset/1000)));
   if(count>max)return next(tooMany());return next();
  }catch(error){return next(error);}
 };
}
export async function loginRateLimit(req,_res,next){
 try{const key='login:'+req.ip+':'+String(req.body?.email||'').toLowerCase();const {count}=await hitShared(key,15*60_000);if(count>config.rateLimit.loginMax)return next(tooMany('Too many sign-in attempts; try again later'));return next();}
 catch(error){return next(error);}
}
export function resetRateLimits(){buckets.clear();}
