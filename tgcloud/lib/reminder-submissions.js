// Unconnected students still receive course reminders. Connected students only
// receive assignment reminders when their own recent VC state confirms undone.
export function assignmentReminderAllowed(personal,event,now=Date.now()){
  if(personal?.error)return false;
  if(personal?.available===false)return true;
  const state=personal?.states?.[event.course.id+':'+event.item.id];
  return state?.done===false&&Number.isFinite(state.at)&&state.at<=now&&now-state.at<=300000;
}
