import {deadlineOf,persianDay} from './homework.js';
import {isExam,consented} from './student-policy.js';
import {courseKey} from './plan.js';
import {courseTitle} from './classes.js';
const DAY=86400000,SHIFT=210*60000;
export const REMINDER_HOUR=9;
const digits=value=>String(value??'').replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
export function tehranDate(at){return new Date(at+SHIFT).toISOString().slice(0,10);}
function stamp(value){const n=typeof value==='number'?value:Date.parse(value);return Number.isFinite(n)&&n>0?(n<1e12?n*1000:n):null;}
export function reminderWhen(item){
  if(item.kind==='assign'){const at=deadlineOf(item);return at===null?null:{at,dateOnly:false};}
  if(!isExam(item))return null;
  const at=stamp(item.startAt??item.timeopen);if(at!==null)return {at,dateOnly:false};
  const text=digits([item.dates,item.description,item.name].filter(Boolean).join(' '));
  const label=/(?:شروع|آغاز|باز\s*(?:می.?شود|شده|شدن)|تاریخ\s*(?:امتحان|آزمون)|opened|opens?|starts?|exam\s*date)\s*[:：]?\s*/i.exec(text);
  if(label){const at=deadlineOf({dates:'مهلت: '+text.slice(label.index+label[0].length)});if(at!==null)return {at,dateOnly:!/(?:\d{1,2}:\d{2})/.test(text.slice(label.index))};}
  const date=text.match(/\b(1[34]\d{2})[\/\-](\d{1,2})[\/\-](\d{1,2})(?:\s*(?:،|,)?\s*(?:ساعت\s*)?(\d{1,2}):(\d{2}))?/);
  if(!date)return null;
  const day=persianDay(Number(date[1]),Number(date[2]),Number(date[3]));if(day===null)return null;
  const hour=Number(date[4]??0),minute=Number(date[5]??0);if(hour>23||minute>59)return null;
  return {at:day+(hour*60+minute)*60000-SHIFT,dateOnly:date[4]===undefined};
}
export function tomorrowEvents(courses,rows,now=Date.now()){
  if(new Date(now+SHIFT).getUTCHours()<REMINDER_HOUR)return [];
  const tomorrow=tehranDate(now+DAY),events=[],seen=new Set();
  for(const course of courses){
    const key=courseKey(course),row=rows.get(key)??rows.get(String(course.id)),items=Array.isArray(row)?row:row?.value??[];
    for(const item of items){
      const id=key+':'+item.id;if(seen.has(id))continue;seen.add(id);
      const when=reminderWhen(item);if(!when||when.at<=now||tehranDate(when.at)!==tomorrow)continue;
      events.push({course,item,...when,day:tomorrow,key:id});
    }
  }
  return events.sort((a,b)=>a.at-b.at);
}
export function eligibleReminder(user,event){return !!user?.active&&consented(user.profile)&&!user.profile.paused&&user.profile.courses.includes(String(event.course.id));}
export function reminderReceipt(user,event){return 'deadlineReminder:'+user.tgId+':'+event.key+':'+event.day;}
export async function deliverReminderEvents({users,events,receipts=new Set(),max=20},io){
  let sent=0,failed=0;
  for(const initial of users)for(const event of events){
    if(!eligibleReminder(initial,event))continue;
    const key=reminderReceipt(initial,event);if(receipts.has(key))continue;
    if(sent+failed>=max)return {sent,failed,limited:true};
    const live=await io.load(initial.tgId);if(!eligibleReminder(live,event))continue;
    try{
      if(io.shouldSend&&!await io.shouldSend(live,event))continue;
      await io.send(live,event);await io.save(key,event);receipts.add(key);sent++;
    }catch(error){failed++;if(await io.onError(error,live))return {sent,failed,limited:true};break;}
  }
  return {sent,failed};
}
export function reminderText(event){
  const exam=event.item.kind!=='assign';
  // `-u-nu-latn`: Persian month names and the Persian calendar, ASCII digits.
  const when=new Intl.DateTimeFormat('fa-IR-u-nu-latn',{timeZone:'Asia/Tehran',year:'numeric',month:'long',day:'numeric',...(!event.dateOnly?{hour:'2-digit',minute:'2-digit'}:{})}).format(event.at);
  return ['⏰ یادآوری برای فردا',exam?'🗓 فردا امتحان دارید.':'📝 مهلت تحویل این تکلیف فرداست.',courseTitle(event.course.fullname),event.item.name,when,event.dateOnly?'ساعت در اطلاعات دانشگاه مشخص نشده است.':'زمان به وقت تهران',event.item.url,'/stop برای توقف اعلان‌های شخصی'].filter(Boolean).join('\n').slice(0,3900);
}
