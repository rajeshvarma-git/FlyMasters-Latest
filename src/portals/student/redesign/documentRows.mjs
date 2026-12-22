import {documentSummary} from '../../../shared/documentSummary.mjs';

const key = value => value.trim().toLowerCase();
const common = 'Needed for every country';
export function documentRows(items, requests, files) {
  const rows = documentSummary(items.map(item=>({
    ...item, country:item.country?.trim() || 'All countries'
  })));
  const byType = new Map(rows.map(row => [key(row.document_type),row]));
  for (const req of requests) {
    const type = key(req.document_type);
    let row = byType.get(type);
    if (!row) {
      row = {...req, status:'pending', is_required:false};
      rows.push(row);
      byType.set(type,row);
    }
    row.is_required ||= !!req.is_mandatory;
    row.allowed_file_types ||= ['pdf','jpg','png'];
    row.request_id ||= req.id;
    row.description ||= req.description;
  }
  const sections = new Map([[common,[]]]);
  let total=0, done=0;
  for (const row of rows) {
    const matches=files.filter(file=> key(file.document_type)===key(row.document_type)
      || (row.request_id && file.request_id===row.request_id));
    row.file=matches.find(file=>['approved','accepted'].includes(file.status))
      || matches.find(file=>file.id && file.id===row.document_id)
      || matches[0];
    const approved = ['approved','accepted'].includes(row.file?.status) || ['approved','accepted'].includes(row.status);
    row.complete=approved || row.status==='not_required' || !!row.already_available;
    const rejected = row.status==='resubmit' || row.status==='rejected' || row.file?.status==='rejected';
    row.needsFix = !row.complete && rejected;
    if (row.needsFix) row.rejection_reason ||= row.file?.admin_comments;
    row.label=approved?'Accepted':row.already_available?'Already with us':
      row.complete?'Not required':row.needsFix?'Needs a fix':
      row.status_label || (row.file || ['uploaded','under_review'].includes(row.status)?'In review':row.is_required?'To upload':'Optional');
    if(row.is_required){total++; if(row.complete)done++;}
    const countries=(row.country || '').split(',').map(c=>c.trim());
    const title=countries.some(c=>!c || /^(all|all countries|common)$/i.test(c))?common:countries.join(' and ')+' only';
    if(!sections.has(title))sections.set(title,[]);
    sections.get(title).push(row);
  }
  if(!sections.get(common).length)sections.delete(common);
  return {rows,sections,total,done,percent:total?Math.round(100*done/total):0};
}
