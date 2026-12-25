// Display only. Document reconciliation owns the persisted status.
export function documentStatusLabel(code,required=true,savedLabel=""){
  switch(code){
    case 'approved': case 'accepted': return 'Accepted';
    case 'rejected': case 'resubmit': return 'Needs a fix';
    case 'under_review': case 'uploaded': return 'In review';
    case 'not_required': return 'Not required';
    case 'available': return 'Already with us';
    case 'requested': case 'pending': return required?'To upload':'Optional';
    default: return savedLabel || 'Status unavailable';
  }
}
