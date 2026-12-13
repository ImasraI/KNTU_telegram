const SHIFT=210*60000;
const months=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
const calendar=new Intl.DateTimeFormat('en-u-ca-persian',{timeZone:'Asia/Tehran',year:'numeric',month:'numeric',day:'numeric'}),dateCache=new Map();
export function persianDay(year,month,day){
  const key=year+'-'+month+'-'+day;if(dateCache.has(key))return dateCache.get(key);
  let low=Math.floor(Date.UTC(year+621,0,1)/86400000),high=Math.floor(Date.UTC(year+622,11,31)/86400000),found=null;
  const target=year*10000+month*100+day;
  while(low<=high){const mid=Math.floor((low+high)/2),parts=Object.fromEntries(calendar.formatToParts(mid*86400000+43200000).filter(p=>['year','month','day'].includes(p.type)).map(p=>[p.type,Number(p.value)]));const value=parts.year*10000+parts.month*100+parts.day;
    if(value===target){found=mid*86400000;break;}if(value<target)low=mid+1;else high=mid-1;}
  if(dateCache.size>1000)dateCache.clear();dateCache.set(key,found);return found;
}
const english=['january','february','march','april','may','june','july','august','september','october','november','december'];
const gregorianFa=['ژانویه','فوریه','مارس','آوریل','مه','ژوئن','ژوئیه','اوت','سپتامبر','اکتبر','نوامبر','دسامبر'];
const normal=value=>String(value??'').replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\u200e\u200f]/g,' ').replace(/\s+/g,' ').trim();
export function dateTime(value,endOfDay=false){
  const text=normal(value).replace(new RegExp('(?<![\\p{L}])('+gregorianFa.join('|')+')(?![\\p{L}])','gu'),name=>english[gregorianFa.indexOf(name)]);
  const iso=text.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})/i);
  if(iso){const stamp=Date.parse(iso[0]);return Number.isFinite(stamp)?stamp:null;}
  let match=text.match(new RegExp('(\\d{1,2})\\s+('+months.join('|')+')\\s+(\\d{4})')),day=null;
  if(match)day=persianDay(Number(match[3]),months.indexOf(match[2])+1,Number(match[1]));
  else{
    const names=english.map(name=>name.slice(0,3)+'(?:'+name.slice(3)+')?').join('|');
    const dmy=text.match(new RegExp('\\b(\\d{1,2})\\s+('+names+')\\.?\\s*,?\\s*(\\d{4})','i'));
    const mdy=text.match(new RegExp('\\b('+names+')\\.?\\s+(\\d{1,2}),?\\s+(\\d{4})','i'));
    const numeric=text.match(/\b((?:1[34]|19|20)\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
    let year,month,date;
    if(dmy){year=Number(dmy[3]);month=english.findIndex(name=>name.startsWith(dmy[2].slice(0,3).toLowerCase()))+1;date=Number(dmy[1]);}
    else if(mdy){year=Number(mdy[3]);month=english.findIndex(name=>name.startsWith(mdy[1].slice(0,3).toLowerCase()))+1;date=Number(mdy[2]);}
    else if(numeric){year=Number(numeric[1]);month=Number(numeric[2]);date=Number(numeric[3]);}
    if(year){if(year<1700)day=persianDay(year,month,date);else{const stamp=Date.UTC(year,month-1,date),check=new Date(stamp);if(check.getUTCFullYear()===year&&check.getUTCMonth()===month-1&&check.getUTCDate()===date)day=stamp;}}
  }
  if(day===null)return null;
  const time=text.match(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM|صبح|عصر|شب|ظهر|ب\.ظ|ق\.ظ)?/i);
  let hour=time?Number(time[1]):endOfDay?23:0,minute=time?Number(time[2]):endOfDay?59:0,second=time?Number(time[3]??0):0;
  if(time?.[4]){const marker=time[4].toLowerCase();if(hour===12)hour=0;if(['pm','عصر','شب','ظهر','ب.ظ'].includes(marker))hour+=12;}
  if(hour>23||minute>59||second>59)return null;
  let shift=/\b(?:UTC|GMT)\b/i.test(text)?0:SHIFT;
  const offset=text.match(/(?:UTC|GMT)\s*([+-])(\d{2}):?(\d{2})/i);if(offset)shift=(offset[1]==='-'?-1:1)*(Number(offset[2])*60+Number(offset[3]))*60000;
  return day+(hour*3600+minute*60+second)*1000-shift;
}
export function schedule(value){
  if(value&&typeof value==='object'&&value.v===1)return {v:1,parts:Object.fromEntries(Object.entries(value.parts??{}).map(([key,item])=>[key,typeof item==='string'?(dateTime(item,key==='due')??normal(item).toLowerCase()):item]).sort())};
  const text=normal(value),parts={},label=/(opened|opens?|starts?|due(?:\s*date)?|deadline|closes?|closed|باز\s*(?:شده|می.?شود|شدن)|مهلت(?:\s*تحویل)?|موعد(?:\s*تحویل)?|شروع|آغاز|پایان|بسته\s*می.?شود)\s*[:：]?\s*/gi;
  const labels=[...text.matchAll(label)];
  for(let i=0;i<labels.length;i++){
    const found=labels[i],raw=text.slice(found.index+found[0].length,labels[i+1]?.index??text.length).trim();
    const key=/due|deadline|مهلت|موعد/i.test(found[1])?'due':/close|پایان|بسته/i.test(found[1])?'close':'open';
    parts[key]=dateTime(raw,key==='due')??normal(raw).toLowerCase();
  }
  return {v:1,parts:labels.length?Object.fromEntries(Object.entries(parts).sort()):text?{text:text.toLowerCase()}:{}};
}
export function sameSchedule(a,b){
  const left=schedule(a).parts,right=schedule(b).parts,shared=Object.keys(left).filter(key=>Object.hasOwn(right,key));
  if(!shared.length)return JSON.stringify(left)===JSON.stringify(right);
  // Missing fields are a narrower account view, not a changed date.
  return shared.every(key=>left[key]===right[key]);
}
// `-u-nu-latn`: Persian month names and the Persian calendar, ASCII digits.
const formatter=new Intl.DateTimeFormat('fa-IR-u-nu-latn',{timeZone:'Asia/Tehran',year:'numeric',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function displaySchedule(value){
  const parts=schedule(value).parts;if(!Object.keys(parts).length)return '';
  if(Object.hasOwn(parts,'text')||Object.values(parts).every(value=>typeof value!=='number'))return String(value??'');
  const labels={open:'شروع',due:'مهلت',close:'پایان'};
  return ['open','due','close'].filter(key=>Object.hasOwn(parts,key)).map(key=>labels[key]+': '+(typeof parts[key]==='number'?formatter.format(parts[key]):parts[key])).join('\n');
}
