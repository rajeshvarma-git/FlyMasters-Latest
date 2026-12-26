import {jsonUpsert, withTransaction} from './db.mjs';

// The bell may coalesce a thread, but each distinct message gets one delivery.
export async function queueInboxEvent(client, user, event, title, link, branch=null) {
  if (!user || !event) return;
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[JSON.stringify(['inbox',user,event])]);
  await client.query(`INSERT INTO alert_queue(user_id,branch_id,alert_type,title,link,sound,entity_type,entity_id)
    SELECT $1,$2,'inbox',$3,$4,'chime','inbox',$5 WHERE NOT EXISTS (
      SELECT 1 FROM alert_queue WHERE user_id=$1 AND entity_type='inbox' AND entity_id=$5
    ) AND NOT EXISTS (SELECT 1 FROM staff_availability WHERE user_id=$1 AND mute_until>now())`,[String(user),branch,title,link,event]);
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
