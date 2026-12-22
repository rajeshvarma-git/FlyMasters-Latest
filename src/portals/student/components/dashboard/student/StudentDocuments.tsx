import {FileGuidance} from '../../../redesign/Review';
import {documentRows} from '../../../redesign/documentRows.mjs';
import {Link} from 'react-router-dom';
import { useState, useEffect } from 'react';
import { useAuth } from '@student/hooks/useAuth';
import { supabase } from '@student/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@student/components/ui/card';
import { Button } from '@student/components/ui/button';
import { Badge } from '@student/components/ui/badge';
import { Progress } from '@student/components/ui/progress';
import { useToast } from '@student/hooks/use-toast';
import { 
  FileText, 
  Upload,
  CheckCircle,
  AlertCircle,
  Clock,
  Download,
  Trash2,
  Lock
} from 'lucide-react';
import { validateDocumentFile } from '@student/lib/documentTypeValidation';
import { notifyCounselorsOfStudentDocument } from '@student/lib/notifyCounselorsOfStudentDocument';
import { normalizeCountry } from '@student/lib/universityRecommendations';
import { filterDocumentChecklistsForProfile, normalizeDegreeLevel } from '@student/lib/documentChecklistMatching';
import { fetchAssignedChecklists, type AssignedChecklist, type AssignedChecklistResponse } from '@student/lib/crmApi';

interface Document {
  id: string;
  document_type: string;
  file_name: string;
  file_path: string;
  status: string;
  created_at: string;
  admin_comments: string | null;
  expiry_date: string | null;
  request_id: string | null;
}

interface DocumentChecklist {
  id: string;
  document_type: string;
  description: string;
  is_required: boolean;
  max_file_size_mb: number;
  allowed_file_types: string[];
  // Present only when this list came from an activated CRM checklist.
  already_available?: boolean;
  country?: string;
  request_id?: string | null;
  status?: string;
  rejection_reason?: string;
  next_step_note?: string;
  // Set when the counselor aimed this document at named students.
  student_ids?: string[] | null;
}

interface DocumentRequest {
  id: string;
  document_type: string;
  description: string;
  is_mandatory: boolean;
  max_file_size_mb: number;
  allowed_file_types: string[];
  status: string;
}

const MIN_UPLOAD_SIZE_MB = 20;

/** The counselor's document-upload authorization for this student (read-only here). */
interface UploadAuthorization {
  enabled: boolean;
  scope: 'all' | 'selected' | null;
  document_types: string[];
}

const sameType = (a?: string | null, b?: string | null) =>
  String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

const withPracticalUploadLimit = <T extends { max_file_size_mb?: number | null }>(item: T): T => ({
  ...item,
  max_file_size_mb: Math.max(item.max_file_size_mb || 0, MIN_UPLOAD_SIZE_MB),
});

export function StudentDocuments() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [documents, setDocuments] = useState<Document[]>([]);
  const [versions,setVersions] = useState<(Document & {document_id:string;reviewed_at?:string})[]>([]);
  const [uploadErrorText,setUploadErrorText] = useState("");
  const [checklist, setChecklist] = useState<DocumentChecklist[]>([]);
  const [requests, setRequests] = useState<DocumentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{ [key: string]: number }>({});
  const [profileSummary, setProfileSummary] = useState<{ countries: string[]; degreeLevel: string }>({
    countries: [],
    degreeLevel: '',
  });
  /**
   * CRM 2.6.2: when a counsellor has activated a country checklist for this
   * student, that is the list shown here — pinned to the version live when
   * it was activated, with the counsellor's status and notes on each item.
   * The profile-derived checklist below stays as the fallback for students
   * with nothing activated yet.
   */
  const [assigned, setAssigned] = useState<AssignedChecklist[]>([]);
  /**
   * Whether the counselor has enabled uploads for this student. Missing,
   * unreadable or disabled all mean "not enabled": nothing is assumed. The
   * server enforces the same rule, so this only decides what the page shows.
   */
  const [uploadAuth, setUploadAuth] = useState<UploadAuthorization>({ enabled: false, scope: null, document_types: [] });

  useEffect(() => {
    if (user) {
      fetchAllData();
      const poll = window.setInterval(() => {
      if (document.hidden) return;
        void fetchDocuments(true);
        void fetchAssignedChecklist();
        void fetchUploadAuthorization();
      }, 30000);
      return () => window.clearInterval(poll);
    }
  }, [user]);

  const fetchAssignedChecklist = async (): Promise<AssignedChecklistResponse> => {
    try {
      const data = await fetchAssignedChecklists();
      setAssigned(data.activated ? data.checklists : []);
      if (data.activated) {
        // Feed the existing checklist UI the same shape it already expects.
        setChecklist(
          data.checklists.flatMap(list => list.items.map(item=>({...item,country:'country' in item ? item.country : list.country}))) as unknown as DocumentChecklist[],
        );
      }
      return data;
    } catch (error: any) {
      setAssigned([]);
      // A student with no CRM record yet is normal, not an error to shout about.
      console.error('Could not load the assigned checklist:', error?.message || error);
      return { activated: false, checklists: [] };
    }
  };

  const fetchAllData = async (silent = false) => {
    if (!silent) setLoading(true);
    const assignedData = await fetchAssignedChecklist();
    await Promise.all([
      fetchDocuments(),
      fetchDocumentRequests(),
      fetchUploadAuthorization(),
      // Once a checklist is activated, that replaces the profile-derived one.
      assignedData.activated ? Promise.resolve() : fetchChecklistFromProfile(),
    ]);
    if (!silent) setLoading(false);
  };

  const fetchUploadAuthorization = async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from('student_document_upload_authorizations')
      .select('enabled, scope, document_types')
      .eq('student_id', user.id)
      .maybeSingle();
    if (error || !data || data.enabled !== true) {
      setUploadAuth({ enabled: false, scope: null, document_types: [] });
      return;
    }
    setUploadAuth({
      enabled: true,
      scope: data.scope === 'selected' ? 'selected' : 'all',
      document_types: Array.isArray(data.document_types) ? data.document_types : [],
    });
  };

  const fetchDocuments = async (silent = false) => {
    if (!user) return;
    
    try {
      const { data, error } = await supabase
        .from('documents')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const previous = await supabase.from('document_versions').select('*').eq('user_id',user.id).order('created_at',{ascending:false});
      setVersions((previous.data || []) as any);
      const rows = (Array.isArray(data) ? data : [])
        .filter((doc) => doc && typeof doc === 'object' && doc.archived !== true);
      // Loading a page must not reject documents or write review decisions.
      setDocuments(rows);
    } catch (error: any) {
      console.error('Error fetching documents:', error);
      if (!silent) {
        toast({
          title: 'Error',
          description: error?.message || 'Failed to load documents',
          variant: 'destructive'
        });
      }
    }
  };

  const fetchChecklistFromProfile = async () => {
    if (!user) return;
    
    try {
      const [leadResult, profileResult, appsResult, shortlistsResult, checklistResult] = await Promise.all([
        supabase
          .from('student_leads')
          .select('preferred_countries, preferences')
          .eq('user_id', user.id)
          .maybeSingle(),
        supabase
          .from('profiles')
          .select('interested_countries, target_degree')
          .eq('user_id', user.id)
          .maybeSingle(),
        supabase
          .from('applications')
          .select('university_id')
          .eq('user_id', user.id),
        supabase
          .from('university_shortlists')
          .select('university_id, student_id, student_email, email'),
        supabase
          .from('document_checklists')
          .select('*')
          .eq('is_active', true)
          .order('display_order', { ascending: true }),
      ]);

      const lead = leadResult.data;
      const profile = profileResult.data;
      const extras = ((lead?.preferences as Record<string, any> | null) || {});
      const rawCountries = (lead?.preferred_countries || extras.interested_countries || profile?.interested_countries || []) as string[];
      const countries = Array.from(new Set(rawCountries.map((item) => normalizeCountry(item)).filter(Boolean)));
      const degreeLevel = normalizeDegreeLevel(
        extras.target_degree || (profile as { target_degree?: string } | null)?.target_degree || ''
      );

      const universityIds = Array.from(new Set([
        ...(appsResult.data || []).map((row) => row.university_id).filter(Boolean),
        ...(shortlistsResult.data || [])
          .filter((row) =>
            String(row.student_id) === String(user.id) ||
            (user.email && (row.student_email === user.email || row.email === user.email))
          )
          .map((row) => row.university_id)
          .filter(Boolean),
      ])) as string[];

      setProfileSummary({ countries, degreeLevel });

      if (checklistResult.error) throw checklistResult.error;

      const matched = filterDocumentChecklistsForProfile(checklistResult.data || [], {
        countries,
        degreeLevel,
        universityIds,
      });

      setChecklist(matched.map(withPracticalUploadLimit));
    } catch (error: any) {
      console.error('Error fetching checklist:', error);
      setChecklist([]);
    }
  };

  const fetchDocumentRequests = async () => {
    if (!user) return;
    
    try {
      const { data, error } = await supabase
        .from('document_requests')
        .select('*')
        .eq('student_id', user.id)
        .in('status', ['pending', 'uploaded'])
        .order('created_at', { ascending: false });

      if (error) throw error;
      setRequests((data || []).map(withPracticalUploadLimit));
    } catch (error: any) {
      console.error('Error fetching document requests:', error);
    }
  };

  const uploadFile = async (file: File, documentType: string, requestId?: string) => {
    if (!user) return;

    if (complete(documentType) || !canUploadType(documentType)) {
      toast({
        title: 'Uploads are not enabled yet',
        description: 'Your counselor must enable uploads for this document first. Please contact your assigned counselor.',
        variant: 'destructive'
      });
      return;
    }

    const checklistItem = checklist.find(item => sameType(item.document_type, documentType));
    const requestItem = requests.find(req => req.id === requestId);
    const maxSizeMb = assigned.length && checklistItem?.max_file_size_mb || Math.max(
      checklistItem?.max_file_size_mb || 0,
      requestItem?.max_file_size_mb || 0,
      MIN_UPLOAD_SIZE_MB
    );
    const maxSize = maxSizeMb * 1024 * 1024;
    const allowedTypes = checklistItem?.allowed_file_types || requestItem?.allowed_file_types || ['pdf', 'jpg', 'jpeg', 'png'];

    setUploadErrorText("");
    // Validate file
    if (file.size > maxSize) {
      setUploadErrorText(`Maximum file size for ${documentType} is ${maxSize/1048576} MB.`);
      toast({
        title: 'File too large',
        description: `Maximum file size is ${maxSize / 1024 / 1024}MB`,
        variant: 'destructive'
      });
      return;
    }

    const fileExt = file.name.split('.').pop()?.toLowerCase();
    if (!fileExt || !allowedTypes.some(type => type.toLowerCase().replace(/^\./, '').replace(/^jpeg$/, 'jpg') === fileExt.replace(/^jpeg$/, 'jpg'))) {
      setUploadErrorText(`Choose a ${allowedTypes.join(', ')} file for ${documentType}.`);
      toast({
        title: 'Invalid file type',
        description: `Allowed types: ${allowedTypes.join(', ')}`,
        variant: 'destructive'
      });
      return;
    }

    const match = validateDocumentFile(documentType, file.name, file.type);
    if (match.ok === false) {
      toast({
        title: 'Wrong document',
        description: match.reason,
        variant: 'destructive'
      });
      return;
    }

    setUploading(documentType);
    setUploadProgress({ ...uploadProgress, [documentType]: 0 });
    
    try {
      const fileName = `${user.id}/${documentType}_${Date.now()}.${fileExt}`;
      
      const { error: uploadError } = await supabase.storage
        .from('documents')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      setUploadProgress({ ...uploadProgress, [documentType]: 50 });

      const existing = documents.find(doc => sameType(doc.document_type, documentType));

      const submittedAt = new Date().toISOString();
      const savedId = existing?.id || crypto.randomUUID();
      const payload = {
        file_name: file.name,
        file_path: fileName,
        file_size: file.size,
        mime_type: file.type,
        status: 'uploaded',
        archived: false,
        reviewed_at: null,
        reviewed_by: null,
        admin_comments: null,
        request_id: requestId || existing?.request_id || null,
        updated_at: submittedAt,
      };
      const savedDoc: Document = {
        id: savedId,
        document_type: documentType,
        file_name: file.name,
        file_path: fileName,
        status: 'uploaded',
        created_at: existing?.created_at || submittedAt,
        admin_comments: null,
        expiry_date: existing?.expiry_date || null,
        request_id: payload.request_id,
      };

      if (existing) {
        const { error: dbError } = await supabase
          .from('documents')
          .update(payload)
          .eq('id', existing.id);
        if (dbError) throw dbError;
      } else {
        const { error: dbError } = await supabase
          .from('documents')
          .insert({
            id: savedId,
            user_id: user.id,
            document_type: documentType,
            created_at: submittedAt,
            ...payload,
          });
        if (dbError) throw dbError;
      }

      setDocuments((prev) => {
        const withoutCurrent = prev.filter((doc) => doc.id !== savedId && !sameType(doc.document_type, documentType));
        return [savedDoc, ...withoutCurrent];
      });

      setUploadProgress({ ...uploadProgress, [documentType]: 100 });

      try {
        await notifyCounselorsOfStudentDocument(user, documentType, file.name);
      } catch (notifyError) {
        console.error('Document notification failed:', notifyError);
      }

      toast({
        title: 'Document submitted',
        description: `${documentType} was sent to your counselor for review.`
      });

      await fetchAllData(true);
    } catch (error: any) {
      const message = String(error?.message || 'Upload failed');
      setUploadErrorText(message);
      toast({
        title: 'Upload failed',
        description: message.includes('reach') || message.includes('timed out')
          ? 'Could not save the file on the server. Check your connection and try again.'
          : message,
        variant: 'destructive'
      });
    } finally {
      setUploading(null);
      const newProgress = { ...uploadProgress };
      delete newProgress[documentType];
      setUploadProgress(newProgress);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, documentType: string, requestId?: string) => {
    const file = e.target.files?.[0];
    if (file) {
      uploadFile(file, documentType, requestId);
    }
    e.target.value = '';
  };

  const downloadFile = async (document: Document) => {
    try {
      const { data, error } = await supabase.storage
        .from('documents')
        .download(document.file_path);

      if (error) throw error;

      const url = URL.createObjectURL(data);
      const a = window.document.createElement('a');
      a.href = url;
      a.download = document.file_name;
      a.click();
      URL.revokeObjectURL(url);
    } catch (error: any) {
      toast({
        title: 'Download failed',
        description: error.message,
        variant: 'destructive'
      });
    }
  };

  const deleteDocument = async (document: Document) => {
    if (document.status==='accepted' || document.status==='approved' || complete(document.document_type) || !canUploadType(document.document_type)) {
      toast({
        title: 'Not enabled',
        description: 'Your counselor has not enabled changes to this document.',
        variant: 'destructive'
      });
      return;
    }
    if (document.status === 'rejected') {
      toast({
        title: 'Cannot delete',
        description: 'Rejected documents stay on file. Please re-upload a corrected version.',
        variant: 'destructive'
      });
      return;
    }

    try {
      const { error: dbError } = await supabase
        .from('documents')
        .delete()
        .eq('id', document.id);

      if (dbError) throw dbError;

      const { error: storageError } = await supabase.storage
        .from('documents')
        .remove([document.file_path]);

      if (storageError) throw storageError;

      toast({
        title: 'Document deleted',
        description: 'The document has been removed successfully.'
      });

      await fetchAllData();
    } catch (error: any) {
      setUploadErrorText(error.message || 'Delete failed');
      toast({
        title: 'Delete failed',
        description: error.message,
        variant: 'destructive'
      });
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'accepted':
      case 'approved':
        return <Badge className="bg-success/10 text-success border-success/20"><CheckCircle className="w-3 h-3 mr-1" />Accepted</Badge>;
      case 'rejected':
        return <Badge variant="destructive" className="bg-destructive/10 border-destructive/20"><AlertCircle className="w-3 h-3 mr-1" />Rejected</Badge>;
      default:
        return <Badge variant="outline" className="bg-success/10 text-success border-success/20"><CheckCircle className="w-3 h-3 mr-1" />Submitted</Badge>;
    }
  };

  // Upload permission, in the same terms the server uses: a document request
  // the counselor sent, a document the counselor aimed at this student by name,
  // or the counselor's upload authorization (all applicable, or chosen types).
  const namedForMe = (item: DocumentChecklist) => Array.isArray(item.student_ids) && item.student_ids.length > 0;
  function canUploadType(documentType: string) {
    if (requests.some((req) => sameType(req.document_type, documentType))) return true;
    if (checklist.some((item) => namedForMe(item) && sameType(item.document_type, documentType))) return true;
    if (!uploadAuth.enabled) return false;
    return uploadAuth.scope !== 'selected' || uploadAuth.document_types.some((type) => sameType(type, documentType));
  }
  // Activated lists are visible even when the upload controls are locked.
  const shownChecklist = assigned.length || uploadAuth.enabled ? checklist : checklist.filter(namedForMe);

  const model = documentRows(shownChecklist,requests,documents);
  const sections = model.sections as Map<string, (DocumentChecklist & {file?:Document;complete:boolean;label:string;needsFix:boolean})[]>;
  const locked = !uploadAuth.enabled && !model.rows.length;
  const complete = (type:string) => model.rows.some(row=>sameType(row.document_type,type) && row.complete);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-4 md:space-y-6 min-w-0 max-w-full">
      {uploadErrorText && <p role="alert" className="rounded bg-red-50 p-3 text-red-800">{uploadErrorText}</p>}
      <h1 className="text-2xl font-bold">My documents</h1>
      {model.rows.length>0 && <>
        <section className="fm-panel space-y-3" aria-label="Document progress">
          <div className="flex flex-wrap justify-between gap-2">
            <strong>{model.done} of {model.total} required done</strong>
            <span>{model.rows.length-model.total} optional</span>
          </div>
          <Progress value={model.percent} aria-label="Approved or waived" />
          <p className="fm-help">{model.percent}% approved or waived</p>
        </section>
            {Array.from(sections,([title,items])=><section key={title} className="space-y-3">
              <h3 className="fm-section">{title}</h3>
              {items.map((item) => {
              const uploadedDoc = item.file;
              const isUploaded = !!uploadedDoc;
              const uploadsEnabled = !item.complete && canUploadType(item.document_type);

              return (
                <div
                  key={[item.country,item.id].join("-")}
                  className="fm-panel flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-medium text-sm md:text-base break-words">{item.document_type}</h4>
                      <span className="fm-chip" data-tone={item.complete?'success':item.label==='Needs a fix'?'danger':'neutral'}>{item.label}</span>
                    </div>
                    <p className="text-xs md:text-sm text-muted-foreground mt-1 break-words">{item.description}</p>

                    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-4 text-xs text-muted-foreground mt-2">
                      <span>Max size: {item.max_file_size_mb}MB</span>
                      <span>Types: {item.allowed_file_types.join(', ')}</span>
                    </div>

                    {item.already_available && (
                      <div className="mt-2 flex items-start gap-2 rounded-md bg-violet-50 p-2 text-xs text-violet-800">
                        <CheckCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>Already uploaded for another country — you don't need to send this again.</span>
                      </div>
                    )}
                    {!item.complete && (!isUploaded || item.needsFix) &&
                      <FileGuidance enabled={uploadsEnabled} reason={item.rejection_reason || uploadedDoc?.admin_comments}/>}
                    {item.next_step_note && (
                      <div className="mt-2 flex items-start gap-2 rounded-md bg-muted/40 p-2 text-xs">
                        <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                        <span><span className="font-medium">Next: </span>{item.next_step_note}</span>
                      </div>
                    )}

                    {uploadedDoc && (
                      <div className="flex flex-col gap-2 mt-3">
                        <div className="flex flex-wrap items-center gap-2">

                          <span className="text-xs text-muted-foreground break-all">
                            {uploadedDoc.file_name}
                          </span>
                        </div>
                        {uploadedDoc.admin_comments && (
                          <div className="flex items-start gap-2 p-2 bg-muted/30 rounded-md">
                            <AlertCircle className="w-4 h-4 text-warning mt-0.5 shrink-0" />
                            <span className="text-xs text-muted-foreground break-words">
                              <strong>Counselor Note:</strong> {uploadedDoc.admin_comments}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {uploadedDoc && versions.some(v=>v.document_id===uploadedDoc.id) && <details className="my-2 text-sm">
                      <summary>Earlier versions</summary>
                      {versions.filter(v=>v.document_id===uploadedDoc.id).map(v=><div key={v.id} className="py-2">
                        <button className="underline" onClick={()=>downloadFile(v)}>{v.file_name}</button> · {v.status}
                        <p>{v.admin_comments}</p>
                        <p>Uploaded {new Date(v.created_at).toLocaleString()}{v.reviewed_at && " · Reviewed "+new Date(v.reviewed_at).toLocaleString()}</p>
                      </div>)}
                    </details>}
                    {uploading === item.document_type && uploadProgress[item.document_type] !== undefined && (
                      <div className="mt-3">
                        <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                          <span>Uploading...</span>
                          <span>{uploadProgress[item.document_type]}%</span>
                        </div>
                        <Progress value={uploadProgress[item.document_type]} className="h-2" />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-2 w-full sm:w-auto sm:shrink-0">
                    {isUploaded && !item.needsFix && (
                      <div className="flex gap-2 w-full sm:w-auto">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => downloadFile(uploadedDoc)}
                          className="flex-1 sm:flex-none hover:bg-primary/10"
                        >
                          <Download className="w-4 h-4 sm:mr-0 mr-2" />
                          <span>Download</span>
                        </Button>
                        {uploadsEnabled && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => deleteDocument(uploadedDoc)}
                            className="flex-1 sm:flex-none hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2 className="w-4 h-4 sm:mr-0 mr-2" />
                            <span>Delete</span>
                          </Button>
                        )}
                      </div>
                    )}
                    {!item.complete && !uploadsEnabled && isUploaded && !item.needsFix && item.status !== "not_required" && (
                      <div className="flex items-center gap-2 rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground sm:max-w-[220px]" data-testid="upload-not-enabled">
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        <span>Uploads for this document are not enabled yet. Contact your assigned counselor.</span>
                      </div>
                    )}
                    {uploadsEnabled && (
                    <div className="relative w-full sm:w-auto">
                      <input
                        type="file"
                        aria-label={`Choose file for ${item.document_type}`}
                        id={`file-${item.document_type}`}
                        accept={item.allowed_file_types.map(type => /^(jpg|jpeg)$/i.test(type) ? '.jpg,.jpeg' : `.${type}`).join(',')}
                        onChange={(e) => handleFileUpload(e, item.document_type, item.request_id || undefined)}
                        className="sr-only" tabIndex={-1}
                        disabled={uploading === item.document_type}
                      />
                      <Button
                        size="sm"
                        disabled={uploading === item.document_type}
                        onClick={()=>document.getElementById(`file-${item.document_type}`)?.click()}
                        className="w-full sm:w-auto fm-primary"
                      >
                        <Upload className="w-4 h-4 mr-2" />
                        {uploading === item.document_type
                          ? 'Uploading...'
                          : isUploaded && !item.needsFix
                            ? 'Replace'
                            : item.needsFix
                              ? 'Re-upload'
                              : 'Upload'}
                      </Button>
                    </div>
                    )}
                  </div>
                </div>
              );
            })}</section>)}
      </>}
      {locked && <section className="fm-panel text-center space-y-4" data-testid="documents-not-enabled">
        <Lock aria-hidden className="mx-auto" />
        <h2 className="fm-section">Uploads open after your shortlist</h2>
        <p>Your counselor will open your checklist once you agree on your shortlist.</p>
        <Link className="fm-action" to="/student/shortlists">Finish my shortlist</Link>
      </section>}

      {/* Documents already on file stay visible (download only) when uploads are not enabled. */}
      {locked && documents.length > 0 && (
        <Card className="glass-card overflow-hidden">
          <CardHeader className="p-4 md:p-6">
            <CardTitle className="text-base md:text-lg">Documents on file</CardTitle>
            <CardDescription className="text-xs md:text-sm">Documents you already submitted. Changes are not enabled right now.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 p-4 pt-0 md:p-6 md:pt-0">
            {documents.map((doc) => (
              <div key={doc.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/20 p-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium break-words">{doc.document_type}</p>
                  <p className="text-xs text-muted-foreground break-all">{doc.file_name}</p>
                  <div className="mt-1">{getStatusBadge(doc.status)}</div>
                </div>
                <Button variant="outline" size="sm" onClick={() => downloadFile(doc)}>
                  <Download className="w-4 h-4 mr-2" />Download
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {uploadAuth.enabled && !model.rows.length && (
        <Card className="glass-card">
          <CardContent className="p-12 text-center">
            <FileText className="w-16 h-16 text-muted-foreground mx-auto mb-4 opacity-50" />
            <h3 className="text-xl font-semibold mb-2">
              {profileSummary.countries.length === 0 ? 'Complete Your Profile First' : 'No Required Documents Yet'}
            </h3>
            <p className="text-muted-foreground">
              {profileSummary.countries.length === 0
                ? 'Add your interested countries and degree level on My Profile to see required documents.'
                : `No document requirements have been configured yet for ${profileSummary.countries.join(', ')}${profileSummary.degreeLevel ? ` (${profileSummary.degreeLevel})` : ''}. Your counselor will add them from the admin portal.`}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
