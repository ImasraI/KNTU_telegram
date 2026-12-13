import test from 'node:test';
import assert from 'node:assert/strict';
import {assignmentReminderAllowed} from '../tgcloud/lib/reminder-submissions.js';
import {deliverReminderEvents} from '../tgcloud/lib/reminder-policy.js';
const event={course:{id:84},item:{id:7299,kind:'assign'},key:'84:7299',day:'2026-12-14'};
const now=1800000000000;
test('private assignment reminders respect fresh personal VC submission state',()=>{
  const state=(done,at=now)=>({available:true,states:{'84:7299':{done,at}}});
  assert.equal(assignmentReminderAllowed(state(true),event,now),false);
  assert.equal(assignmentReminderAllowed(state(false),event,now),true);
  assert.equal(assignmentReminderAllowed(state(null),event,now),false);
  assert.equal(assignmentReminderAllowed(state(false,now-300001),event,now),false);
  assert.equal(assignmentReminderAllowed({available:true,states:{}},event,now),false);
  assert.equal(assignmentReminderAllowed({available:false},event,now),true);
  assert.equal(assignmentReminderAllowed({available:false,error:true},event,now),false);
});
test('suppressed reminders get no receipt and can be retried later',async()=>{
  const user={tgId:1,active:true,profile:{confirmed:true,courses:['84']}};
  let sends=0,saves=0,checks=0;
  await deliverReminderEvents({users:[user],events:[event]}, {
    load:async()=>user,shouldSend:async()=>{checks++;return false;},
    send:async()=>sends++,save:async()=>saves++,onError:async()=>false
  });
  assert.equal(checks,1);assert.equal(sends,0);assert.equal(saves,0);
});
