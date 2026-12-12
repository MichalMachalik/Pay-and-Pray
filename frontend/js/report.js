import { tr, language, editorial } from './preferences.js?v=ca3f5881bf735e53';
import { $, safe, set, fmt, pct, renderSigned, setSentences } from './common.js?v=deee652cffe9a766';
import { setLatestNews, displayTopNews } from './news.js?v=bc2d4677a6bd7fd3';

function renderMarketSentiment(vxn,rsi,breadth,ndx){
  const root=$('sentiment-reason');
  if(!root)return;
  const snapshots=[vxn,rsi,breadth];
  const expected=snapshots.map(x=>x?.asOf||'').sort().pop();
  const metric=(name,snapshot,decimals,unit='')=>{
    if(!snapshot||!Number.isFinite(snapshot.value))return name+tr(' — (data nedostupná)');
    const day=snapshot.asOf;
    const date=String(day).split('-');
    const label=date.length===3?Number(date[2])+'. '+Number(date[1])+'.':String(day);
    return name+' '+fmt(snapshot.value,decimals)+unit+' ('+label+(expected&&day<expected?tr(' · starší závěr'):'')+')';
  };
  const figures=document.createElement('span');
  figures.className='market-snapshot-values';
  figures.textContent=metric('VXN',vxn,2);
  const commentary=document.createElement('span');
  commentary.className='market-snapshot-comment';
  commentary.textContent=metric('RSI14',rsi,2)+'; '+metric('MA50 breadth',breadth,1,' %')+'.';
  root.replaceChildren(figures,commentary);
}
// The distance-from-peak statistic is already displayed above the analysis.
const cleanAthReason=value=>{
  const original=String(value??'').trim();
  const cleaned=original.replace(/^\s*(?:(?:cash\s+)?NDX|Nasdaq(?:-100)?)[\s:]*[+−-]?\s*\d+(?:[.,]\d+)?\s*%\s*(?:od\s+(?:historického\s+)?maxima|pod\s+(?:historickým\s+)?maximem)\s*[;,.]?\s*/iu,'').trim();
  return cleaned||tr('Čeká na aktualizaci');
};
const displayScenario=value=>String(value??'—').split(/\s*\(/u)[0].replace(/(^|[^\p{L}\d])([+−-])(?=\s*\d)/gu,'$1').trim();

function render(d){d=d||{};set('updated',d.updatedAtPrague?safe(d.updatedAtPrague):tr('Čeká na data'));let n=d.ndx||{};// Cash NDX zůstává výhradně ve zdrojovém reportu pro dlouhodobé odhady.

let s=d.sentiment||{};set('sentiment',tr(String(s.label||'').replace(/\s*\(subjektivní hodnocení\)/giu,'').trim())||tr('Čeká na vyhodnocení'));$('sentiment').className='status '+(/medvěd|bear|zhorš/i.test(s.label||'')?'red':/býč|bull/i.test(s.label||'')?'green':'neutral');set('sentiment-reason',tr('Načítám ověřené ukazatele…'));setSentences('driver',editorial(d,'driver',tr('Zatím nezveřejněno')));$('driver').className=d.driver?'':'empty';
setLatestNews(d.news);
displayTopNews();

const macroText=String(editorial(d,'macro',tr('Zatím bez údajů')))
 .replace(/\s+(?:Reuters|Bloomberg)\s+(?=\d{1,2}:\d{2})/gu,' ')
 .replace(/Δ\s*(?=[+−-]?\d)/gu,'')
 .replace(/\s*\|\s*/gu,' · ');
renderSigned($('macro'),macroText);let f=d.forecast||{};set('forecast-ath',typeof f.athReturnPercent==='number'?pct(f.athReturnPercent):'—');const athGrowth=Number.isFinite(n.ath)&&Number.isFinite(n.value)&&n.value>0?
  (n.ath/n.value-1)*100:NaN;
set('forecast-ath-reason',tr('Odhad návratu na Maxima'));set('forecast-down',language()==='en'?displayScenario(f.downside||'—').replace(/\s+až\s+/gu,' to ').replace(/(\d),(\d)/g,'$1.$2'):displayScenario(f.downside||'—'));
const percentages=(String(f.downside||'').match(/\d+(?:[.,]\d+)?/g)||[]).map(v=>Number(v.replace(',','.')));
if(Number.isFinite(n.value)&&n.value>0&&percentages.length>=2&&percentages[0]>0&&percentages[1]>percentages[0]&&percentages[1]<=100){
  const upper=Math.round(n.value*(1-percentages[0]/100));
  const lower=Math.round(n.value*(1-percentages[1]/100));
  set('forecast-down-points',fmt(upper,0)+'–'+fmt(lower,0)+tr(' bodů NDX'));
}else{
  set('forecast-down-points',tr('Bodový rozsah zatím neověřen'));
}
set('forecast-down-reason',tr('Modelový 25. percentil · neověřený poslední scénář'));
const c=d.catalyst||{};
const timing=c.timePrague ? editorial(c,'timePrague') : null;
setSentences('catalyst',[c.event?editorial(c,'event'):null,timing].filter(Boolean).join(' • ')||tr('Zatím nezveřejněno'));
}

export { renderMarketSentiment, render };
