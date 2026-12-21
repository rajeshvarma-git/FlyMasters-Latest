export default {
  admin:['admin','/api/state'],
  branch:['branch_head','/api/state'],
  counselor:['counselor','/api/counselor/state'],
  leads:['telecaller','/api/telecaller/state'],
  hr:['accountant','/api/hr/state'],
  partner:['partner','/api/partner/referrals'],
  universities:['student','/__local_db?table=universities&offset=0'],
  chat:['student','/api/case/me/unread'],
  inbox:['counselor','/api/case/inbox'],
  documents:['student','/__local_db?table=documents']
};
