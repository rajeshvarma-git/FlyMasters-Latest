import {deliverySound,resolveAlertSetting,inboxDefaults} from "./alerts.mjs";
import {jsonUpsert, withTransaction} from './db.mjs';

// The bell may coalesce a thread, but each distinct message gets one delivery.
export async function queueInboxEvent(client, user, event, title, link, branch=null) {
  if (!user || !event) return;
  const {rows:[recipient]}=await client.query(
    "SELECT role,branch_id FROM user_roles WHERE user_id=$1",[user]);
  branch ??= recipient?.branch_id ?? null;
  const settings=await resolveAlertSetting("inbox",{userId:user,branchId:branch,role:recipient?.role},client) || inboxDefaults;
  if(!settings.enabled || !settings.channels.some(channel=>["toast","banner"].includes(channel))) return;
  const sound=await deliverySound(settings,user,new Date(),client);
  if(sound===null)return;
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[JSON.stringify(['inbox',user,event])]);
  await client.query(`INSERT INTO alert_queue(user_id,branch_id,alert_type,title,link,sound,entity_type,entity_id)
    SELECT $1,$2,'inbox',$3,$4,$6,'inbox',$5 WHERE NOT EXISTS (
      SELECT 1 FROM alert_queue WHERE user_id=$1 AND entity_type='inbox' AND entity_id=$5
    )`,[String(user),branch,title,link,event,sound]);
}

export function inboxNotification(data, options={}) {
  const save=async client=>{
    const row=await jsonUpsert('notifications',data,{...options,client});
    const link=data.action_url.replace(/^\/(counselor|admin|telecaller)\//,'/');
    await queueInboxEvent(client,data.user_id,row.id,data.title,link,row.branch_id);
    return row;
  };
  return options.client ? save(options.client) : withTransaction(save);
}
