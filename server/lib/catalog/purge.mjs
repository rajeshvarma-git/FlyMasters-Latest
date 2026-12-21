import {randomUUID} from 'node:crypto';
import {transaction,reject} from './pipeline.mjs';
import {auditOn} from '../auth.mjs';

export async function purgeImport(pool,req){
  const id=req.params.id;
  return transaction(pool,async db=>{
    const job=(await db.query(`SELECT id FROM catalog_imports WHERE id=$1 AND status='applied'
      AND applied_at < now()-interval '14 days' AND purged_at IS NULL FOR UPDATE`,[id])).rows[0];
    if(!job) reject('Only unpurged imports applied over 14 days ago are eligible.');
    const bytes=Number((await db.query('SELECT sum(pg_column_size(content)) n FROM catalog_files WHERE import_id=$1',[id])).rows[0].n);
    if(!bytes) reject('No raw file content remains.');
    if(req.body?.dryRun===true){
      const preview=randomUUID();
      await auditOn(db,req,'catalog.purge.preview','catalog_import',id,{bytes,preview});
      return {bytes,preview};
    }
    const match=await db.query(`SELECT 1 FROM audit_log WHERE actor_id=$1 AND entity_id=$2
      AND action='catalog.purge.preview' AND detail->>'preview'=$3 AND detail->>'bytes'=$4
      AND created_at>now()-interval '10 minutes'`,[req.user.id,id,req.body?.preview,String(bytes)]);
    if(!match.rowCount || req.body?.confirm!==true) reject('Run a fresh preview and explicitly confirm.');
    await db.query('DELETE FROM catalog_files WHERE import_id=$1',[id]);
    await db.query('UPDATE catalog_imports SET purged_at=now() WHERE id=$1',[id]);
    await auditOn(db,req,'catalog.purge','catalog_import',id,{bytes});
    return {bytes,purged:true};
  });
}
