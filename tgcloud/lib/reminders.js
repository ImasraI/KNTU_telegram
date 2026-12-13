import {api,fetch} from 'sdk';
import {DATABASE_KEY} from './database-secret.js';
import {assignmentReminderAllowed} from './reminder-submissions.js';
import {db,eq,inArray,sql} from './database.js';
import {subscriptions,snapshots} from '../schema.js';
import {getSetting,putSetting} from './settings.js';
import {courseKey} from './plan.js';
import {tomorrowEvents,deliverReminderEvents,reminderText,tehranDate,REMINDER_HOUR} from './reminder-policy.js';
export async function sendTomorrowReminders({now=Date.now(),max=20}={}){
  if(new Date(now+210*60000).getUTCHours()<REMINDER_HOUR)return {sent:0,failed:0};
  const until=now+120000;
  const claim=await db.run(sql`INSERT INTO leases(key,until) VALUES('deadline-reminders',${until}) ON CONFLICT(key) DO UPDATE SET until=excluded.until WHERE leases.until<${now}`);
  if(!claim.rowsAffected)return {sent:0,failed:0,busy:true};
  let sent=0,failed=0;
  try{
    const courses=(await getSetting('courses'))??[],keys=[...new Set(courses.flatMap(c=>[courseKey(c),String(c.id)]))],rows=[];
    for(let i=0;i<keys.length;i+=100)rows.push(...await db.select().from(snapshots).where(inArray(snapshots.key,keys.slice(i,i+100))).all());
    const events=tomorrowEvents(courses,new Map(rows.map(row=>[row.key,row])),now);if(!events.length)return {sent,failed};
    const users=await db.select().from(subscriptions).all();
    const suffix='%:'+tehranDate(now+86400000);
    const receipts=new Set((await db.all(sql`SELECT key FROM settings WHERE key LIKE 'deadlineReminder:%' AND key LIKE ${suffix}`)).map(row=>row.key));
    const personalStates=new Map();
    const result=await deliverReminderEvents({users,events,receipts,max},{
      load:id=>db.select().from(subscriptions).where(eq(subscriptions.tgId,id)).get(),
      shouldSend:async(live,event)=>{
        if(event.item.kind!=='assign')return true;
        const key=live.tgId+':'+event.course.id+':'+event.item.id;
        if(!personalStates.has(key)){
          const response=await fetch('https://kntu-shared-bot.arsamalaei90.workers.dev/personal-homework',{
            method:'POST',headers:{Authorization:'Bearer '+DATABASE_KEY,'Content-Type':'application/json'},
            body:JSON.stringify({userId:live.tgId,refs:[{courseId:event.course.id,itemId:event.item.id}]})
          });
          if(!response.ok)throw new Error('REMINDER_SUBMISSION_UNAVAILABLE');
          personalStates.set(key,await response.json());
        }
        return assignmentReminderAllowed(personalStates.get(key),event,Date.now());
      },
      send:async(live,event)=>{
        const lease=await db.get(sql`SELECT until FROM leases WHERE key='deadline-reminders'`);
        if(lease?.until!==until||Date.now()>=until)throw new Error('REMINDER_LEASE_EXPIRED');
        await api.sendMessage({chat_id:live.tgId,text:reminderText(event),link_preview_options:{is_disabled:true}});
      },
      save:(key,event)=>putSetting(key,{sentAt:now,when:event.at}),
      onError:async(error,live)=>{
        if(error?.code===403)await db.update(subscriptions).set({active:false}).where(eq(subscriptions.tgId,live.tgId)).run();
        return error?.code===429||error?.message==='REMINDER_LEASE_EXPIRED';
      },
    });
    await putSetting('reminderStatus',{checkedAt:new Date(now).toISOString(),...result});
    return result;
  }finally{await db.run(sql`UPDATE leases SET until=0 WHERE key='deadline-reminders' AND until=${until}`);}
}
