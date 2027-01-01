import { FEE_NOTE_STAFF } from "../../../shared/feeNote.mjs";
import { filterSchools } from "@shared/schoolSearch.mjs";
import { applicationField } from "@shared/applicationFields.mjs";
import { RankedChoices } from "@shared/RankedChoices";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useAuth } from "@counselor/context/AuthContext";
import { addShortlist, startApplicationFromShortlist, useLocalStore, type LocalShortlist } from "@counselor/lib/store";
import { Badge } from "@counselor/components/ui/Badge";
import { Link } from "react-router-dom";
import { api } from "@counselor/lib/api";
import { leadsToRank, orderByStudentRanking, type RankedChoice, type RankingByLead } from "@counselor/lib/shortlistOrder";
import { Button } from "@counselor/components/ui/Button";
import { Card } from "@counselor/components/ui/Card";
import { Input, Label, Select, Textarea } from "@counselor/components/ui/Field";

interface CatalogCountry {
  name: string;
  university_count: number;
  program_count: number;
}

interface CatalogUniversity {
  university_id?: string;
  name: string;
  location: string;
  program_count: number;
}

interface CatalogDegree {
  name: string;
  program_count: number;
}

interface CatalogProgram {
  fee?: string;
  id: string;
  university_name: string;
  program_name: string;
  course?: string;
  specialization?: string;
  country?: string;
  location?: string;
  city?: string;
  degree?: string;
}

const PAGE_SIZE = 20;

type ShortlistGroupId = "accepted" | "waiting" | "applied" | "declined";

const SHORTLIST_GROUPS: { id: ShortlistGroupId; label: string; hint?: string; badge: string; badgeText: string }[] = [
  { id: "accepted", label: "Accepted by student — start the application", badge: "approved", badgeText: "Accepted ✓" },
  { id: "waiting", label: "Waiting for the student", hint: "The student sees Give Consent and Not interested on each of these.", badge: "pending", badgeText: "Waiting" },
  { id: "applied", label: "Application started", badge: "uploaded", badgeText: "Applied" },
  { id: "declined", label: "Declined by student", badge: "rejected", badgeText: "Declined ✗" },
];

function shortlistGroup(item: LocalShortlist): ShortlistGroupId {
  const status = String(item.status || "").toLowerCase();
  if (status === "applied" || item.application_id) return "applied";
  if (status === "declined" || item.student_decision === "declined") return "declined";
  if (item.student_consent || status === "consented") return "accepted";
  return "waiting";
}

export default function Shortlists() {
  const { user } = useAuth();
  const store = useLocalStore();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [catalogError, setCatalogError] = useState("");

  const [countries, setCountries] = useState<CatalogCountry[]>([]);
  const [universities, setUniversities] = useState<CatalogUniversity[]>([]);
  const [degrees, setDegrees] = useState<CatalogDegree[]>([]);
  const [programs, setPrograms] = useState<{ rows: CatalogProgram[]; total: number }>({ rows: [], total: 0 });

  const [country, setCountry] = useState("");
  const [schoolQuery, setSchoolQuery] = useState("");
  const visibleSchools: typeof universities = filterSchools(universities, schoolQuery);
  const [university, setUniversity] = useState("");
  const [degree, setDegree] = useState("");
  const [programId, setProgramId] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);

  const leads = store.leads.filter((lead) => lead.assigned_counselor_id === user?.id);
  const students = useMemo(
    () =>
      [...leads].sort((a, b) => {
        const aPortal = a.entity_type === "student" || a.lead_source === "student_site" ? 0 : 1;
        const bPortal = b.entity_type === "student" || b.lead_source === "student_site" ? 0 : 1;
        return aPortal - bPortal;
      }),
    [leads],
  );
  const items = store.shortlists.filter((item) => item.counselor_id === user?.id);
  const leadFor = (item: LocalShortlist) =>
    store.leads.find(
      (row) =>
        row.user_id === item.student_id ||
        row.id === item.student_id ||
        (item.student_email && row.email && row.email.toLowerCase() === String(item.student_email).toLowerCase()),
    );
  const leadIdOf = (item: LocalShortlist) => leadFor(item)?.id || "";
  // The cards follow each student's own order. It is loaded here, so nobody has to press Show ranking first.
  const [ranking, setRanking] = useState<RankingByLead>({});
  const rankedLeads = leadsToRank(items, leadIdOf).join(",");
  useEffect(() => {
    let active = true;
    for (const leadId of rankedLeads ? rankedLeads.split(",") : []) {
      api<{ choices: RankedChoice[] }>(`/case/lead/${encodeURIComponent(leadId)}/preferences`)
        .then((result) => { if (active) setRanking((known) => ({ ...known, [leadId]: result.choices || [] })); })
        // Without the ranking the cards simply stay as they were. The panel on each card reports its own failure.
        .catch(() => undefined);
    }
    return () => { active = false; };
  }, [rankedLeads]);
  const [startingId, setStartingId] = useState("");
  const [startError, setStartError] = useState("");

  const [courses,setCourses] = useState<Record<string,string>>({});
  const [intakes,setIntakes] = useState<Record<string,string>>({});
  const startApplication = async (item: LocalShortlist) => {
    setStartError("");
    setStartingId(item.id);
    try {
      await startApplicationFromShortlist(item.id, (intakes[item.id] || "").trim(), courses[item.id]?.trim());
    } catch (err: any) {
      setStartError(err?.message || "Could not start the application.");
    } finally {
      setStartingId("");
    }
  };
  const school = universities.find(row => row.name === university);
  const schoolOnly = school?.program_count === 0 && school.university_id;
  const selectedProgram: CatalogProgram | null = schoolOnly
    ? {id:schoolOnly,university_name:university,program_name:"",country,location:school?.location}
    : programs.rows.find(row=>row.id===programId) || null;

  useEffect(() => {
    void api<CatalogCountry[]>("/university-catalog/countries")
      .then(setCountries)
      .catch((err: Error) => setCatalogError(err.message));
  }, []);

  useEffect(() => {
    if (!country) {
      setUniversities([]);
      return;
    }
    void api<CatalogUniversity[]>(`/university-catalog/universities?country=${encodeURIComponent(country)}`)
      .then(setUniversities)
      .catch((err: Error) => setCatalogError(err.message));
  }, [country]);

  useEffect(() => {
    if (!country || !university) {
      setDegrees([]);
      return;
    }
    const params = new URLSearchParams({ country, university });
    void api<CatalogDegree[]>(`/university-catalog/degrees?${params.toString()}`)
      .then(setDegrees)
      .catch((err: Error) => setCatalogError(err.message));
  }, [country, university]);

  useEffect(() => {
    if (!country || !university || !degree) {
      setPrograms({ rows: [], total: 0 });
      return;
    }
    const params = new URLSearchParams({
      country,
      university,
      degree,
      limit: String(PAGE_SIZE),
      offset: String(page * PAGE_SIZE),
    });
    if (query.trim()) params.set("q", query.trim());
    void api<{ rows: CatalogProgram[]; total: number }>(`/university-programs?${params.toString()}`)
      .then((result) => {
        setPrograms(result);
        if (programId && !result.rows.some((row) => row.id === programId)) {
          setProgramId("");
        }
      })
      .catch((err: Error) => setCatalogError(err.message));
  }, [country, university, degree, query, page, programId]);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user || !selectedProgram) return;
    setError("");
    setSaving(true);
    const form = e.currentTarget;
    const data = new FormData(form);
    const studentId = String(data.get("studentId"));
    const selected = students.find((lead) => String(lead.user_id) === studentId || String(lead.id) === studentId);
    const courseName =
      [selectedProgram.program_name, selectedProgram.course, selectedProgram.specialization].filter(Boolean).join(" · ") ||
      String(data.get("course") || "");
    const location =
      [selectedProgram.city, selectedProgram.country || country].filter(Boolean).join(", ") || selectedProgram.location || "";
    try {
      await addShortlist({
        student_id: String(selected?.user_id || selected?.id || studentId),
        student_email: selected?.email || "",
        counselor_id: user.id,
        university_name: selectedProgram.university_name || university,
        course_name: courseName,
        location,
        counselor_notes: String(data.get("notes") || ""),
        university_id: selectedProgram.id,
      });
      form.reset();
      setCountry("");
      setUniversity("");
      setDegree("");
      setProgramId("");
      setQuery("");
      setPage(0);
    } catch (err: any) {
      setError(err?.message || "Could not add this university to the shortlist.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div>
        <h1 className="text-2xl font-bold">University shortlist</h1>
        <p className="text-slate-600">
          Browse the admin university catalog, then propose programs to an assigned student.
        </p>
        {catalogError ? (
          <Card className="mt-4 border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">{catalogError}</Card>
        ) : null}
        <Card className="mt-4 p-5">
          {students.length === 0 ? (
            <p className="text-sm text-slate-600">
              No assigned students yet. Open My Students or wait for a student portal signup to appear, then try again.
            </p>
          ) : countries.length === 0 ? (
            <p className="text-sm text-slate-600">
              No universities in the catalog yet. Ask an admin to upload CSV files under Admin → Universities.
            </p>
          ) : (
            <form className="space-y-3" onSubmit={onSubmit}>
              <div>
                <Label>Student</Label>
                <Select name="studentId" required>
                  <option value="">Select a student portal account</option>
                  {students.map((lead) => (
                    <option key={`${lead.user_id || lead.id}-${lead.email || ""}`} value={lead.user_id || lead.id}>
                      {lead.first_name} {lead.last_name}
                      {lead.email ? ` · ${lead.email}` : ""}
                      {lead.entity_type === "student" || lead.lead_source === "student_site" ? " (Student portal)" : " (Lead)"}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Country</Label>
                <Select
                  required
                  value={country}
                  onChange={(event) => {
                    setCountry(event.target.value);
                    setSchoolQuery("");
                    setUniversity("");
                    setDegree("");
                    setProgramId("");
                    setPage(0);
                  }}
                >
                  <option value="">Choose a country</option>
                  {countries.map((item) => (
                    <option key={item.name} value={item.name}>
                      {item.name} ({item.university_count} universities)
                    </option>
                  ))}
                </Select>
              </div>
              {country ? (
                <div>
                  <Label>Search universities</Label>
                  <Input type="search" aria-label="Search universities" placeholder="Name or city"
                    value={schoolQuery} onChange={e => {
                      setSchoolQuery(e.target.value);
                      setUniversity("");
                      setDegree("");
                      setProgramId("");
                      setPage(0);
                    }} />
                  <p role="status" className="text-sm">{visibleSchools.length} options in {country}</p>
                  <Select
                    required
                    value={university}
                    onChange={(event) => {
                      setUniversity(event.target.value);
                      setDegree("");
                      setProgramId("");
                      setPage(0);
                    }}
                  >
                    <option value="">Choose a university</option>
                    {visibleSchools.map((item) => (
                      <option key={item.name} value={item.name}>
                        {item.name} ({item.program_count} programs)
                      </option>
                    ))}
                  </Select>
                </div>
              ) : null}
              {schoolOnly && <label>Course or area of interest
                <Input name="course" required placeholder="Program details pending confirmation" />
              </label>}
              {university && !schoolOnly ? (
                <div>
                  <Label>Degree type</Label>
                  <Select
                    required
                    value={degree}
                    onChange={(event) => {
                      setDegree(event.target.value);
                      setProgramId("");
                      setPage(0);
                    }}
                  >
                    <option value="">Choose a degree type</option>
                    {degrees.map((item) => (
                      <option key={item.name} value={item.name}>
                        {item.name} ({item.program_count} programs)
                      </option>
                    ))}
                  </Select>
                </div>
              ) : null}
              {degree ? (
                <>
                  <div>
                    <Label>Search programs</Label>
                    <Input
                      placeholder="Filter by course or specialization..."
                      value={query}
                      onChange={(event) => {
                        setQuery(event.target.value);
                        setPage(0);
                      }}
                    />
                  </div>
                  <div>
                    <Label>Program</Label>
                    <Select required value={programId} onChange={(event) => setProgramId(event.target.value)}>
                      <option value="">Choose a program</option>
                      {programs.rows.map((item) => (
                        <option key={item.id} value={item.id}>
                          {[item.program_name, item.course, item.specialization].filter(Boolean).join(" · ")}
                        </option>
                      ))}
                    </Select>
                    {programs.total > PAGE_SIZE ? (
                      <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={page === 0}
                          onClick={() => setPage((value) => Math.max(0, value - 1))}
                        >
                          Previous
                        </Button>
                        <span>
                          Page {page + 1} of {Math.ceil(programs.total / PAGE_SIZE)}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={(page + 1) * PAGE_SIZE >= programs.total}
                          onClick={() => setPage((value) => value + 1)}
                        >
                          Next
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </>
              ) : null}
              {selectedProgram ? (
                <Card className="bg-slate-50 p-3 text-sm">
                  <p className="font-semibold">{selectedProgram.university_name}</p>
                  {selectedProgram.fee && <p>Fee: {selectedProgram.fee}. <span className="text-slate-500">{FEE_NOTE_STAFF}</span></p>}
                  <p className="text-slate-600">
                    {[selectedProgram.program_name, selectedProgram.course, selectedProgram.specialization]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <p className="mt-1 text-slate-500">
                    {selectedProgram.location ||
                      [selectedProgram.city, selectedProgram.country || country].filter(Boolean).join(", ")}
                  </p>
                </Card>
              ) : null}
              <div>
                <Label>Notes</Label>
                <Textarea name="notes" placeholder="Why this university fits the student" />
              </div>
              {error ? <p className="text-sm text-red-600">{error}</p> : null}
              <Button type="submit" disabled={saving || !selectedProgram}>
                {saving ? "Saving..." : "Add to shortlist"}
              </Button>
            </form>
          )}
        </Card>
      </div>
      <div className="space-y-5">
        {startError ? <Card className="border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{startError}</Card> : null}
        {items.length === 0 ? (
          <Card className="p-4 text-sm text-slate-600">
            No shortlists yet. Pick a program from the admin catalog and it will appear here and in the student portal.
            Universities your students pick themselves show up here too.
          </Card>
        ) : null}
        {SHORTLIST_GROUPS.map((group) => {
          const rows = orderByStudentRanking(items.filter((item) => shortlistGroup(item) === group.id), leadIdOf, ranking);
          if (!rows.length) return null;
          return (
            <div key={group.id} className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                {group.label} ({rows.length})
              </h2>
              {group.hint ? <p className="-mt-2 text-xs text-slate-500">{group.hint}</p> : null}
              {rows.map((item) => {
                const lead = leadFor(item);
                return (
                  <Card key={item.id} className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold">{item.university_name}</p>
                        <p className="text-sm">{[item.course_name, item.location].filter(Boolean).join(" · ")}</p>
                        <p className="text-xs text-slate-500">
                          For {lead ? `${lead.first_name} ${lead.last_name}` : "student"}
                          {lead?.email ? ` · ${lead.email}` : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {item.source === "student" ? <Badge value="student">Student's own pick</Badge> : null}
                        <Badge value={group.badge}>{group.badgeText}</Badge>
                      </div>
                    </div>
                    {group.id === "accepted" && lead && item.student_id &&
                      (lead.user_id === item.student_id || lead.id === item.student_id) && (
                        <RankedChoices leadId={lead.id} request={api} collapsed />
                      )}
                    {item.counselor_notes ? <p className="mt-2 text-sm text-slate-600">{item.counselor_notes}</p> : null}
                    {group.id === "accepted" ? (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {!applicationField(item.course_name) && <label className="text-sm">Course (required)
                          <Input required maxLength={200} value={courses[item.id] || ""} onChange={e=>setCourses({...courses,[item.id]:e.target.value})} />
                        </label>}
                        <label className="text-sm">Intake (blank uses student preference)
                          <Input placeholder="e.g. September 2027" value={intakes[item.id] || ""} onChange={e=>setIntakes({...intakes,[item.id]:e.target.value})} />
                        </label>
                        <Button size="sm" disabled={Boolean(startingId) || !(applicationField(item.course_name) || applicationField(courses[item.id]))} onClick={() => void startApplication(item)}>
                          {startingId === item.id ? "Starting…" : "Start application"}
                        </Button>
                        <span className="text-xs text-slate-500">
                          {item.application_start_requested_at
                            ? "The student gave consent and asked you to start this application."
                            : "The student accepted this. You run the application from here."}
                        </span>
                      </div>
                    ) : null}
                    {group.id === "applied" ? (
                      <p className="mt-2 text-xs text-slate-500">
                        Track it under <Link to="/applications" className="font-medium text-sky-700 underline">Applications</Link>.
                      </p>
                    ) : null}
                  </Card>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
