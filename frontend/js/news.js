import { adjustNewsScore } from './financial.js?v=3d8e7c1547354aa8';
import { tr, editorial } from './preferences.js?v=ca3f5881bf735e53';
import { RULES, SOURCES } from './config.js?v=8abc07c7d9587472';
import { $, set, fmtShortPrague, rows, renderSigned, sentenceBreaks, link, safe } from './common.js?v=deee652cffe9a766';
import { fetchJSON } from './api.js?v=1e7a39c00a88f5c0';

// TOP 5 Nasdaq-100 a TOP 10 EU: společné 24hodinové okno a penalizace stáří.
const NEWS_WINDOW_MS=RULES.news.windowHours*3600000;
const NEWS_DECAY_REFERENCE_MS=RULES.news.decayHours*3600000;
const NEWS_TIME_PENALTY_WEIGHT=RULES.news.penaltyWeight;
// Vliv stari zvysen o dalsich 25 %: vaha 0.625 -> 0.78125.
// Zakladni dulezitost pro Nasdaq-100 se nemeni; za 24 h ji stari snizi maximalne o 39.0625 %.
const newsAdjustedScore=(base,ageMs)=>adjustNewsScore(base,ageMs,NEWS_WINDOW_MS,NEWS_DECAY_REFERENCE_MS,NEWS_TIME_PENALTY_WEIGHT);
const pragueClock=new Intl.DateTimeFormat('en-GB',{
  timeZone:'Europe/Prague',year:'numeric',month:'2-digit',
  day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
});
// All machine times are UTC. Old Prague-only rows remain readable unless DST is ambiguous.
function pragueTimestamp(value){
  const m=String(value||'').trim().match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s+(CET|CEST))?$/u);
  if(!m)return NaN;
  const [day,month,year,hour,minute]=m.slice(1,6).map(Number),second=Number(m[6]||0);
  if(day<1||day>31||month<1||month>12||hour>23||minute>59||second>59)return NaN;
  const localUtc=Date.UTC(year,month-1,day,hour,minute,second);
  const offsets=m[7]?[m[7]==='CEST'?2:1]:[1,2],matches=[];
  for(const hours of offsets){
    const instant=localUtc-hours*3600000;
    const parts=Object.fromEntries(pragueClock.formatToParts(new Date(instant)).filter(p=>p.type!=='literal').map(p=>[p.type,Number(p.value)]));
    if(parts.year===year&&parts.month===month&&parts.day===day&&parts.hour===hour&&parts.minute===minute)matches.push(instant);
  }
  return matches.length===1?matches[0]:NaN;
}
function newsTimestamp(x){
  if(x?.publicationTimeVerified!==true)return NaN;
  if(typeof x.publishedAtUtc==='string'&&/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/u.test(x.publishedAtUtc)){
    const utc=Date.parse(x.publishedAtUtc);
    if(!Number.isFinite(utc))return NaN;
    // The local string is display metadata. Check its minute against UTC if present.
    const local=String(x.publishedAtPrague||'').trim();
    if(local){
      const parts=Object.fromEntries(pragueClock.formatToParts(new Date(utc)).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
      const m=local.match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4}),?\s+(\d{1,2}):(\d{2})$/u);
      if(!m||[parts.day,parts.month,parts.year,parts.hour,parts.minute].some((v,i)=>Number(v)!==Number(m[i+1])))return NaN;
    }
    return utc;
  }
  return pragueTimestamp(x.publishedAtPrague);
}
let latestNews=[];
let latestEuNews=[],euNewsCheckedAt='',euNewsAttemptAt='',euNewsCommittedAt='',euNewsCheckStatus='',euNewsAvailable=false,euNewsRequestFailed=false;
function setLatestNews(items){latestNews=Array.isArray(items)?items:[];}
function trustedNewsUrl(url,label=''){
  try{
    const parsed=new URL(url),host=parsed.hostname.toLowerCase();
    if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.port||
      /(^|\.)(github\.com|github\.io|githubusercontent\.com|githubassets\.com|gitlab\.com)$/i.test(host))return false;
    const matches=domain=>host===domain||host.endsWith('.'+domain);
    for(const [domain,agency] of Object.entries(SOURCES.syndicatedDomains)){
      if(matches(domain))return new RegExp(agency,'i').test(label);
    }
    return SOURCES.newsDomains.some(matches);
  }catch{return false;}
}
function verifiedImportance(x,relevance){
  if(x?.[relevance]!==true||!Number.isInteger(x.importanceScore)||
    x.importanceScore<RULES.news.minScore||x.importanceScore>100||
    typeof x.title!=='string'||!x.title.trim()||typeof x.eventKey!=='string'||!x.eventKey.trim()||
    typeof x.source!=='string'||!x.source.trim()||!trustedNewsUrl(x.url,x.source)||
    (Array.isArray(x.sourceLinks)&&x.sourceLinks.some(ref=>!trustedNewsUrl(ref?.url,ref?.label))))return -1;
  return x.importanceScore;
}
function newsImportance(x){return verifiedImportance(x,'ndxRelevant');}
function euNewsImportance(x){return verifiedImportance(x,'euRelevant');}
function rankNews(items,limit,importance,now=Date.now()){
  const seen=new Set(),seenUrls=new Set();
  const fresh=items.filter(x=>x&&typeof x==='object').map(x=>{
    const at=newsTimestamp(x),base=importance(x),ageMs=now-at;
    return {item:x,at,base,score:newsAdjustedScore(base,ageMs),ageMs};
  })
    .filter(x=>Number.isFinite(x.at)&&x.at<=now&&x.ageMs<=NEWS_WINDOW_MS&&x.base>=RULES.news.minScore)
    .sort((a,b)=>b.score-a.score||b.at-a.at);
  const top=[];
  for(const x of fresh){
    const key=x.item.eventKey||x.item.url||x.item.title;
    if(seen.has(key)||(x.item.url&&seenUrls.has(x.item.url)))continue;
    seen.add(key);
    if(x.item.url)seenUrls.add(x.item.url);
    top.push(x);
    if(top.length===limit)break;
  }
  return top;
}
function renderRankedNews(rootId,top,emptyText){
  if(!$(rootId))return;
  rows(rootId,top,x=>{
    const el=document.createElement('div');el.className='news';
    const stamp=document.createElement('time');
    stamp.textContent=tr('Publikováno: ')+x.item.publishedAtPrague+tr(' Praha · Skóre ')+x.score+'/100';
    stamp.title=tr('Význam ')+x.base+tr('/100; stáří ')+(x.ageMs/3600000).toFixed(1)+tr(' h; váha stáří 78,125 %; maximální penalizace za 24 h 39,0625 %');
    el.append(stamp);
    const content=document.createElement('span');
    content.className='sentence-lines';
    // The title contains the complete sourced editorial summary; no length cap.
    renderSigned(content,sentenceBreaks(editorial(x.item,'title')));
    el.append(content);
    // Zdrojové odkazy jsou na samostatném řádku pod titulkem.
    const references=Array.isArray(x.item.sourceLinks)&&x.item.sourceLinks.length
      ?x.item.sourceLinks.slice(0,3)
      :(x.item.url?[{url:x.item.url,label:String(x.item.source||tr('Zdroj')).split(';')[0].trim()}]:[]);
    if(references.length){
      const sources=document.createElement('div');
      sources.className='news-links';
      references.forEach(ref=>{
        if(ref?.url){
          const a=link(ref.url,safe(ref.label||ref.source||tr('Zdroj')));
          sources.append(a);
        }
      });
      if(sources.childNodes.length)el.append(sources);
    }
    return el;
  });
  if(top.length===0){const el=$(rootId);el.className='empty';el.textContent=emptyText;}
}
function displayTopNews(){
  renderRankedNews('news',rankNews(latestNews,RULES.news.ndx.display,newsImportance),tr('Bez relevantních zpráv za posledních 24 hodin.'));
}
function displayEuNews(){
  const now=Date.now(),checked=Date.parse(euNewsCheckedAt);
  const newest=Math.max(0,...latestEuNews.map(newsTimestamp).filter(Number.isFinite));
  const inconsistent=euNewsCheckStatus!=='partial'&&Number.isFinite(checked)&&newest>checked+60000;
  const stale=!Number.isFinite(checked)||now-checked>RULES.freshness.sourceCheckMinutes*60000||checked>now+120000||inconsistent;
  const empty=!euNewsAvailable?tr('Zprávy EU zatím nedostupné.'):
    stale||euNewsRequestFailed?tr('Bez platných zpráv · novější zdrojová kontrola nedostupná.'):
    tr('Bez relevantních zpráv EU za posledních 24 hodin.');
  const top=rankNews(latestEuNews,RULES.news.eu.display,euNewsImportance,now);
  renderRankedNews('eu-news',top,empty);
  const newestDisplayed=Math.max(...top.map(x=>x.at));
  const publication=Number.isFinite(newestDisplayed)
    ?tr('Nejnovější zobrazená zpráva ')+fmtShortPrague(new Date(newestDisplayed).toISOString())+' · ':'';
  const complete=Number.isFinite(checked)?tr('Úplná kontrola ')+fmtShortPrague(euNewsCheckedAt):tr('Úplná kontrola nedoložena');
  const attemptLabel=euNewsCheckStatus==='unavailable'?tr('Poslední pokus o kontrolu'):tr('Dílčí kontrola');
  const attempt=Number.isFinite(Date.parse(euNewsAttemptAt))?' · '+attemptLabel+' '+fmtShortPrague(euNewsAttemptAt):
    Number.isFinite(Date.parse(euNewsCommittedAt))?tr(' · Obsah zapsán ')+fmtShortPrague(euNewsCommittedAt):'';
  set('eu-news-time',publication+complete+(euNewsCheckStatus==='partial'||euNewsCheckStatus==='unavailable'?attempt+tr(' · neúplné ověření'):inconsistent?tr(' · nesoulad času kontroly'):stale||euNewsRequestFailed?tr(' · aktualizace opožděná'):''));
}
let euNewsLoading=false;
async function loadEuNews(replay=false){
  if(euNewsLoading)return;
  euNewsLoading=true;
  try{
    const data=await fetchJSON('data/eu-news.json',replay),checked=Date.parse(data.checkedAtUtc);
    if(data.schemaVersion!==1||data.id!=='eu-market-news'||!Array.isArray(data.news)||
      data.news.length>RULES.news.eu.pool||(data.checkedAtUtc!==null&&!Number.isFinite(checked))||checked>Date.now()+120000)
      throw Error('Invalid EU news snapshot');
    const incomingVersion=Math.max(checked||0,Date.parse(data.lastAttemptAtUtc)||0,Date.parse(data.contentCommittedAtUtc)||0,...data.news.map(newsTimestamp).filter(Number.isFinite));
    const previousVersion=Math.max(Date.parse(euNewsCheckedAt)||0,Date.parse(euNewsAttemptAt)||0,Date.parse(euNewsCommittedAt)||0,...latestEuNews.map(newsTimestamp).filter(Number.isFinite));
    if(euNewsAvailable&&incomingVersion<previousVersion)throw Error('Older EU snapshot');
    latestEuNews=data.news;
    euNewsCheckedAt=data.checkedAtUtc;
    euNewsAttemptAt=data.lastAttemptAtUtc||'';
    euNewsCommittedAt=data.contentCommittedAtUtc||'';
    euNewsCheckStatus=data.checkStatus||'';
    euNewsAvailable=true;
    euNewsRequestFailed=false;
  }catch(err){euNewsRequestFailed=true;}
  finally{euNewsLoading=false;displayEuNews();}
}

export { newsTimestamp, pragueTimestamp, newsImportance, euNewsImportance, newsAdjustedScore, rankNews, trustedNewsUrl, renderRankedNews, setLatestNews, displayTopNews, displayEuNews, loadEuNews };
