// Per-student tracking is separate from the shared academic catalogue.
import {dateTime,schedule} from './dates.js';
import {isExam} from './student-policy.js';
export {persianDay} from './dates.js';
export function deadlineOf(item){
  if(item?.dueAt!=null){const stamp=typeof item.dueAt==='number'?item.dueAt:Date.parse(item.dueAt);if(Number.isFinite(stamp)&&stamp>0)return stamp<1e12?stamp*1000:stamp;}
  const text=String(item?.dates??''),label=/(?:مهلت(?:\s*تحویل)?|موعد(?:\s*تحویل)?|due(?:\s*date)?|پایان)\s*[:：]?\s*/i.exec(text);
  if(!label)return null;
  const tail=text.slice(label.index+label[0].length);
  return dateTime(tail,true);
}
export const HOMEWORK_PERIODS=['upcoming','past','past_undone','past_done','all','unknown'];
export function isExpiredAssignment(item,now=Date.now()) {
  if(item?.kind!=='assign')return false;
  const due=deadlineOf(item)??schedule(item.dates).parts.due;
  return typeof due==='number'&&due<=now;
}
export function isPublicCourseActivity(item,now=Date.now()) {
  if(item?.kind==='assign')return !isExpiredAssignment(item,now);
  return item?.kind==='quiz'||(['forum','page','label'].includes(item?.kind)&&isExam(item));
}
export function homeworkState(item,completed,now=Date.now()){
  const dueAt=deadlineOf(item);return {dueAt:dueAt===null?null:new Date(dueAt).toISOString(),done:typeof completed==='boolean'?completed:null,period:dueAt===null?'unknown':dueAt>now?'upcoming':'past',completionSource:'vc'};
}
export function matchesHomework(item,period='upcoming'){
  return period==='all'||period===item.period||(period==='past_done'&&item.period==='past'&&item.done===true)||(period==='past_undone'&&item.period==='past'&&item.done===false);
}
