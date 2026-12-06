import { terminalDownsidePct } from './financial.js?v=3d8e7c1547354aa8';
import { tr } from './preferences.js?v=ca3f5881bf735e53';
import { RULES } from './config.js?v=8abc07c7d9587472';
import { $, set, fmt, fmtShortPrague } from './common.js?v=deee652cffe9a766';
import { fetchJSON } from './api.js?v=1e7a39c00a88f5c0';

// Evidence-based downside band: option-implied 25th-percentile terminal NDX.
// This is NOT a price target, a prediction of the next local low, or a
// calibrated real-world probability. The QQQ forward P/E and earnings shock
// scenarios are independent fundamental checks, not additional hidden weights.
const RISK_Z25=RULES.risk.z25;
const downsideTerminalPct=(annualVolPct,months)=>terminalDownsidePct(annualVolPct,months,RISK_Z25);
function cashObservationDate(ndx){
  const t=String(ndx?.asOf||'').trim();
  const iso=t.match(/^(\d{4})-(\d{2})-(\d{2})\b/);
  const cz=t.match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})\b/);
  const candidate=iso?iso[0]:(cz?cz[3]+'-'+cz[2].padStart(2,'0')+'-'+cz[1].padStart(2,'0'):'');
  if(!candidate)return '';
  const d=new Date(candidate+'T00:00:00Z');
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===candidate?candidate:'';
}
function rsiState(value){
  return !Number.isFinite(value)||value<0||value>100?[tr('Čeká na ověřený závěr'),'']:
    value<30?[tr('Přeprodaný trh'),'green']:
    value>70?[tr('Překoupený trh'),'red']:
    value<50?[tr('Mírná převaha poklesové dynamiky'),'']:
    value>50?[tr('Převaha růstové dynamiky'),'']:
    [tr('Vyrovnaná dynamika'),''];
}
function vxnState(value){
  return !Number.isFinite(value)||value<=0?[tr('Čeká na ověřená data'),'']:
    value<20?[tr('Nízká očekávaná volatilita'),'green']:
    value<30?[tr('Střední očekávaná volatilita'),'']:
    value<40?[tr('Zvýšená očekávaná volatilita'),'amber']:
    [tr('Vysoký stres / očekávaná volatilita'),'red'];
}
function renderIndicator(id,value,asOf,ndx){
  const isRsi=id==='rsi',valid=Number.isFinite(value)&&value>=0&&(isRsi?value<=100:value>0);
  const valueId=isRsi?'oversold-raw-rsi':'vxn-value';
  const el=$(valueId),pointer=$(id+'-pointer'),track=$(id+'-track');
  const state=(isRsi?rsiState:vxnState)(valid?value:NaN);
  set(valueId,valid?fmt(value,isRsi?1:2)+(isRsi?' / 100':''):'—');
  if(el)el.className='indicator-value'+(state[1]?' '+state[1]:'');
  if(pointer){pointer.style.display=valid?'block':'none';pointer.style.left=valid?Math.max(0,Math.min(100,value/(isRsi?100:60)*100))+'%':'0%'}
  if(track)track.setAttribute('aria-label',valid?(isRsi?'RSI(14) ':'VXN ')+fmt(value,2)+'; '+state[0]:tr('Bez ověřených dat'));
  set(id+'-state',state[0]);
  const cashDate=cashObservationDate(ndx),stale=valid&&cashDate&&asOf<cashDate&&ndx?.isDailyClose===true;
  set(id+'-date',valid?asOf+' · '+(stale?tr('Starší závěr · '):'')+(isRsi?tr('14 seancí (Wilder)'):tr('30denní implikovaná volatilita')):tr('Data zatím nedostupná'));
}

async function loadRiskModel(ndx, replay=false){
  let sentimentSnapshot=null;
  set('forecast-down-reason',tr('Modelový 25. percentil · poslední scénář, nová kontrola neověřena'));
  renderIndicator('vxn',NaN,'',ndx);
  if($('vxn-change'))$('vxn-change').hidden=true;
  try{
    const risk=await fetchJSON('data/risk-model.json',replay),market=risk.market||{},spec=risk.model||{};
    const volatility=Number(market.vxnPct);
    const observed=Date.parse(String(market.vxnAsOf||'')+'T23:59:59Z');
    const age=Date.now()-observed;
    if(risk.schemaVersion!==1||risk.id!=='ndx-evidence-volatility-v1'||
       !Number.isFinite(volatility)||volatility<8||volatility>100||
       !Number.isFinite(observed)||age < -48*3600000||
       age>7*86400000)
      throw new Error('missing, invalid or stale volatility snapshot');
    renderIndicator('vxn',volatility,market.vxnAsOf,ndx);
    sentimentSnapshot={value:volatility,asOf:market.vxnAsOf};
    const source=$('vxn-source-link'),change=$('vxn-change');
    if(source){
      const url=String(market.vxnSource||'');
      const allowed=/^https:\/\/(?:www\.cboe\.com|fred\.stlouisfed\.org|finance\.yahoo\.com)\//i.test(url);
      source.href=allowed?url:'https://www.cboe.com/data/quotes/VXN/dashboard';
      source.textContent=allowed&&/fred\.stlouisfed\.org/i.test(url)?'FRED':allowed&&/finance\.yahoo\.com/i.test(url)?'Yahoo Finance':'Cboe';
    }
    if(change){
      const delta=market.vxnChangePercent;
      change.hidden=typeof delta!=='number'||!Number.isFinite(delta);
      if(!change.hidden){change.textContent=fmt(Math.abs(delta),2)+' %';change.className='indicator-change '+(delta>0?'red':delta<0?'green':'');change.title=tr('Denní změna VXN');}
    }
    if(spec.percentile!==25||
       !Array.isArray(spec.months)||spec.months[0]!==1||spec.months[1]!==3)
      throw new Error('missing, invalid or stale volatility snapshot');
    if(!Number.isFinite(ndx?.value)||ndx.value<=1000)throw new Error('cash NDX quote unavailable');
    const oneMonth=downsideTerminalPct(volatility,1);
    const threeMonths=downsideTerminalPct(volatility,3);
    const first=Math.round(oneMonth),last=Math.round(threeMonths);
    if(!(first>0&&last>first&&last<75))throw new Error('invalid downside quantiles');
    // Lower terminal-price quartile based solely on observable VXN volatility.
    // Latest cash NDX is taken from the report, never futures data.
    set('forecast-down',fmt(first,0)+tr(' až ')+fmt(last,0)+' %');
    const checked=Date.parse(market.vxnCheckedAtUtc||''),stale=!Number.isFinite(checked)||Date.now()-checked>RULES.freshness.sourceCheckMinutes*60000;
    set('forecast-down-reason',tr('Modelový 25. percentil koncové ceny · VXN ')+market.vxnAsOf+(stale?tr(' · starší kontrola'):''));

    set('forecast-down-points',
        fmt(Math.round(ndx.value*(1-oneMonth/100)),0)+'–'+
        fmt(Math.round(ndx.value*(1-threeMonths/100)),0)+tr(' bodů NDX'));
    // Caption is intentionally concise; technical model assumptions remain
    // verifiable in data/risk-model.json and on the marker's hover title.
  }catch(error){

    // Keep the last authored scenario, but never silently represent it as fresh.
    set('forecast-down-reason',tr('Modelový 25. percentil · poslední scénář, aktuální vstupy neověřeny'));
  }
  return sentimentSnapshot;
}
// RSI reports actual price pressure; it never claims a trade is safe.
async function loadOversold(ndx, replay=false){
  const marker=$('oversold-pointer');
  try{
    const d=await fetchJSON('data/oversold.json',replay);
    const rsi=d.value, observed=Date.parse(String(d.asOf||'')+'T23:59:59Z');
    const age=Date.now()-observed, t=d.technicalOversold;
    if(d.schemaVersion!==1||d.instrument!=='^NDX'||d.indicator!=='RSI'||
       d.period!==14||typeof rsi!=='number'||!Number.isFinite(rsi)||
       rsi<0||rsi>100||!Number.isFinite(observed)||age < -48*3600000||
       age>7*86400000||!t||!Number.isFinite(t.score)||
       t.score<0||t.score>100||t.referenceSessions!==252||
       !t.percentiles||!['rsi14','priceToMA20','return5Sessions']
         .every(key=>typeof t.percentiles[key]==='number'&&
               Number.isFinite(t.percentiles[key])&&t.percentiles[key]>=0&&
               t.percentiles[key]<=100))
      throw new Error('missing or stale historical extremity');
    const score=t.score;
    // Historical technical-extremity score; not probability or completed selloff.
    set('oversold-rsi',fmt(score,1)+' / 100');
    $('oversold-rsi').className=score>=75?'red':'neutral';
    if(marker){
      marker.style.left=Math.max(1,Math.min(99,score))+'%';
      marker.title=tr('Historická přeprodanost, vzorek ')+t.referenceSessions+tr(' seancí');
    }
    const plain=(x)=>Number.isFinite(x)?fmt(Math.abs(x),1)+' %':'—';
    renderIndicator('rsi',rsi,d.asOf,ndx);
    set('oversold-ma20',plain(d.ma20DistancePct));
    $('oversold-ma20').className=d.ma20DistancePct<0?'red':d.ma20DistancePct>0?'green':'neutral';
    $('oversold-ma20').title='NDX '+plain(d.ma20DistancePct)+(d.ma20DistancePct<0?tr(' pod'):tr(' nad'))+tr(' 20denním průměrem');
    set('oversold-ma50',plain(d.ma50DistancePct));
    $('oversold-ma50').className=d.ma50DistancePct<0?'red':d.ma50DistancePct>0?'green':'neutral';
    $('oversold-ma50').title='NDX '+plain(d.ma50DistancePct)+(d.ma50DistancePct<0?tr(' pod'):tr(' nad'))+tr(' 50denním průměrem');
    return {value:rsi,asOf:d.asOf};
    }catch(err){
    set('oversold-rsi','—');
    renderIndicator('rsi',NaN,'',ndx);
    set('oversold-ma20','—');
    set('oversold-ma50','—');
    if(marker)marker.style.left='0%';
    return null;
  }
}
async function loadBreadth(ndx, replay=false){
  const bar=$('breadth-positive'),track=$('breadth-track');
  try {
    const d=await fetchJSON('data/breadth.json',replay),date=Date.parse(String(d.asOf||'')+'T23:59:59Z');
    const above=d.abovePct,below=d.belowPct,eligible=d.eligibleSecurities;
    const validCounts=Number.isInteger(eligible)&&eligible>=95&&eligible<=120&&
      Number.isInteger(d.aboveCount)&&Number.isInteger(d.atOrBelowCount)&&
      d.aboveCount+d.atOrBelowCount===eligible&&
      Math.abs(d.aboveCount/eligible*100-above)<=0.11&&
      Math.abs(d.atOrBelowCount/eligible*100-below)<=0.11;
    if(d.schemaVersion!==1||d.id!=='ndx-ma50-breadth'||d.feedStatus!=='published'||
       !Number.isFinite(date)||Date.now()-date > 7*86400000||
       Date.now()-date < -48*3600000||
       !Number.isFinite(above)||!Number.isFinite(below)||above<0||below<0||
       above>100||below>100||Math.abs(above+below-100)>0.11||
       !validCounts)throw new Error('missing or stale breadth data');
    set('breadth-above',fmt(above,1)+' %');
    set('breadth-below',fmt(below,1)+' %');
    if(bar)bar.style.width=above+'%';
    if(track)track.setAttribute('aria-label',
      d.aboveCount+tr(' z ')+eligible+tr(' akciových tříd nad MA50; ')+
      d.atOrBelowCount+tr(' pod nebo na MA50; data ')+d.asOf);
    set('breadth-asof',d.asOf+' · '+d.aboveCount+'/'+eligible+tr(' nad MA50'));
    if(track)track.classList.remove('is-unavailable');
    const source=$('breadth-source-link');
    if(source){
      const label=/StockCharts/i.test(d.source||'')?'StockCharts':/Nasdaq.*Yahoo/i.test(d.source||'')?'Nasdaq / Yahoo Finance':/StockCurry/i.test(d.source||'')?'StockCurry':tr('Zdroj');
      source.textContent=label;
      source.href=typeof d.sourceUrl==='string'&&/^https:\/\//.test(d.sourceUrl)?d.sourceUrl:'./data/breadth.json';
      source.title=d.source||tr('Datový zdroj');
    }
    const expected=ndx?.isDailyClose===true?cashObservationDate(ndx):'',stale=Boolean(expected&&d.asOf<expected);
    const checked=d.checkedAtUtc?fmtShortPrague(d.checkedAtUtc):'';
    const detail=$('breadth-freshness');
    if(detail){
      detail.className='breadth-freshness'+(stale?' stale':'');
      detail.textContent=(stale?tr('Starší data · čeká na závěr ')+expected:tr('Denní závěr; ne intradenní data'))+
        (checked?tr(' · kontrola ')+checked:'');
    }
    return {value:above,asOf:d.asOf};
  } catch(err){
    set('breadth-above','—');
    set('breadth-below','—');
    set('breadth-asof',tr('Šířka trhu: zdroj chybí nebo je zastaralý'));
    if(bar)bar.style.width='0%';
    if(track){track.setAttribute('aria-label',tr('Neověřená šířka trhu'));track.classList.add('is-unavailable')}
    set('breadth-freshness',tr('Novější ověřená data zatím nedostupná'));
    return null;
  }
}

export { downsideTerminalPct, cashObservationDate, rsiState, vxnState, renderIndicator, loadRiskModel, loadOversold, loadBreadth };
