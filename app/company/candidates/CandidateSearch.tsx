'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search, MapPin, CheckCircle, X, MessageSquare, Send, ArrowUpDown } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import Select from '@/components/ui/Select';

interface Candidate {
  id: string;
  user_id: string;
  full_name: string;
  phone: string | null;
  whatsapp: string | null;
  location: string | null;
  skills: string[];
  portfolio_url: string | null;
  linkedin_url: string | null;
  github_url: string | null;
  cv_url: string | null;
  verified: boolean;
  profile_score: number | null;
  created_at?: string | null;
  updated_at?: string | null;
}

type SortKey = 'score' | 'newest' | 'name' | 'verified' | 'applicants';

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'score', label: 'Best profile' },
  { value: 'newest', label: 'Newest' },
  { value: 'name', label: 'Name A-Z' },
  { value: 'verified', label: 'Verified first' },
  { value: 'applicants', label: 'Applicants first' },
];

interface CompanyJob {
  id: string;
  title: string;
}

interface ExistingInvite {
  candidate_id: string;
  job_id: string;
  status: string;
}

function ScoreBadge({ score }: { score: number | null }) {
  if (score === null || score === undefined) return null;

  let color = 'bg-slate-100 text-slate-600';
  if (score >= 80) color = 'bg-green-100 text-green-700';
  else if (score >= 60) color = 'bg-blue-100 text-blue-700';
  else if (score >= 40) color = 'bg-amber-100 text-amber-700';

  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-bold ${color}`}>
      {score}%
    </span>
  );
}

export default function CandidateSearch({
  companyId,
  initialCandidates,
  applicantCandidateIds = [],
  companyJobs = [],
  existingInvites = [],
}: {
  companyId: string;
  initialCandidates: Candidate[];
  applicantCandidateIds?: string[];
  companyJobs?: CompanyJob[];
  existingInvites?: ExistingInvite[];
}) {
  const [searchSkills, setSearchSkills] = useState('');
  const [searchLocation, setSearchLocation] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('score');
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [invites, setInvites] = useState(existingInvites);
  const [showInvite, setShowInvite] = useState(false);
  const [inviteJobId, setInviteJobId] = useState(companyJobs[0]?.id ?? '');
  const [inviteMessage, setInviteMessage] = useState('');
  const [sendingInvite, setSendingInvite] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const applicantSet = new Set(applicantCandidateIds);

  function invitesFor(candidateId: string) {
    return invites.filter((i) => i.candidate_id === candidateId);
  }

  async function sendInvite() {
    if (!selectedCandidate || !inviteJobId) return;
    setSendingInvite(true);
    setInviteError('');
    const supabase = createClient();
    if (!supabase) {
      setInviteError('Unable to connect to database.');
      setSendingInvite(false);
      return;
    }
    // company_id is NOT NULL and the RLS check runs company_can_operate() on
    // it, so leaving it out fails as a row-level security violation.
    const { error } = await supabase.from('job_invites').insert({
      company_id: companyId,
      job_id: inviteJobId,
      candidate_id: selectedCandidate.id,
      message: inviteMessage.trim() || null,
    });
    setSendingInvite(false);
    if (error) {
      setInviteError(error.code === '23505' ? 'You already invited this candidate to that job.' : error.message);
      return;
    }
    setInvites((prev) => [...prev, { candidate_id: selectedCandidate.id, job_id: inviteJobId, status: 'pending' }]);
    setShowInvite(false);
    setInviteMessage('');
  }

  const filtered = initialCandidates.filter((c) => {
    const skillMatch =
      !searchSkills ||
      c.skills?.some((skill) =>
        skill.toLowerCase().includes(searchSkills.toLowerCase())
      ) ||
      c.full_name.toLowerCase().includes(searchSkills.toLowerCase());

    const locationMatch =
      !searchLocation ||
      (c.location &&
        c.location.toLowerCase().includes(searchLocation.toLowerCase()));

    return skillMatch && locationMatch;
  });

  // Sorting is client-side: the page already loads every candidate this
  // company may see (RLS decides that), so re-ordering needs no new query.
  // Ties always fall back to profile score, then name, so the order is stable.
  const byScore = (a: Candidate, b: Candidate) => (b.profile_score ?? -1) - (a.profile_score ?? -1);
  const byName = (a: Candidate, b: Candidate) => a.full_name.localeCompare(b.full_name, 'en-ZA', { sensitivity: 'base' });
  const joined = (c: Candidate) => Date.parse(c.created_at ?? '') || 0;
  const sorted = [...filtered].sort((a, b) => {
    let primary = 0;
    if (sortBy === 'newest') primary = joined(b) - joined(a);
    else if (sortBy === 'name') primary = byName(a, b);
    else if (sortBy === 'verified') primary = Number(b.verified) - Number(a.verified);
    else if (sortBy === 'applicants') primary = Number(applicantSet.has(b.id)) - Number(applicantSet.has(a.id));
    return primary || byScore(a, b) || byName(a, b);
  });

  return (
    <>
      {/* Search Filters */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by skills or name..."
            value={searchSkills}
            onChange={(e) => setSearchSkills(e.target.value)}
            className="block w-full rounded-xl border border-slate-200 pl-10 pr-4 py-3 text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none bg-white"
          />
        </div>
        <div className="relative">
          <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Filter by location..."
            value={searchLocation}
            onChange={(e) => setSearchLocation(e.target.value)}
            className="block w-full rounded-xl border border-slate-200 pl-10 pr-4 py-3 text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none bg-white"
          />
        </div>
      </div>

      {/* Sort + results count */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
        <p className="text-sm text-slate-500">
          {filtered.length} candidate{filtered.length !== 1 ? 's' : ''} found
        </p>
        <div role="group" aria-label="Sort candidates" className="flex flex-wrap items-center gap-1.5">
          <span className="flex items-center gap-1 text-xs font-bold uppercase text-slate-400 mr-1">
            <ArrowUpDown className="w-3.5 h-3.5" aria-hidden />
            Sort by
          </span>
          {SORT_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setSortBy(opt.value)}
              aria-pressed={sortBy === opt.value}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                sortBy === opt.value
                  ? 'bg-brand-600 border-brand-600 text-white'
                  : 'bg-white border-slate-200 text-slate-600 hover:border-brand-300 hover:text-brand-700'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Candidate Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm px-6 py-16 text-center">
          <div className="mx-auto w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mb-4">
            <Search className="w-6 h-6 text-slate-400" />
          </div>
          <h3 className="text-lg font-bold text-slate-900 mb-1">
            No candidates found
          </h3>
          <p className="text-sm text-slate-500">
            Try adjusting your search filters to find matching candidates.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sorted.map((candidate) => (
            <div
              key={candidate.id}
              onClick={() => {
                setSelectedCandidate(candidate);
                setShowInvite(false);
                setInviteError('');
                setInviteMessage('');
              }}
              className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 hover:shadow-md hover:border-brand-200 transition-all cursor-pointer"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900 truncate">
                      {candidate.full_name}
                    </h3>
                    {candidate.verified && (
                      <CheckCircle className="w-4 h-4 text-brand-600 shrink-0" />
                    )}
                  </div>
                  {candidate.location && (
                    <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3 h-3" />
                      {candidate.location}
                    </p>
                  )}
                  <span className={`inline-flex mt-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                    applicantSet.has(candidate.id) ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'
                  }`}>
                    {applicantSet.has(candidate.id) ? 'Applied to your jobs' : 'Open to offers'}
                  </span>
                </div>
                <ScoreBadge score={candidate.profile_score} />
              </div>

              {/* Skills */}
              {candidate.skills && candidate.skills.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {candidate.skills.slice(0, 5).map((skill, idx) => (
                    <span
                      key={idx}
                      className="inline-flex px-2 py-0.5 rounded-md bg-slate-100 text-xs font-medium text-slate-600"
                    >
                      {skill}
                    </span>
                  ))}
                  {candidate.skills.length > 5 && (
                    <span className="inline-flex px-2 py-0.5 rounded-md bg-slate-100 text-xs font-medium text-slate-400">
                      +{candidate.skills.length - 5} more
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Candidate Detail Modal */}
      {selectedCandidate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-900">
                Candidate Profile
              </h2>
              <button
                onClick={() => setSelectedCandidate(null)}
                className="p-1 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-brand-100 flex items-center justify-center">
                  <span className="text-lg font-bold text-brand-600">
                    {selectedCandidate.full_name.charAt(0).toUpperCase()}
                  </span>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-900">
                      {selectedCandidate.full_name}
                    </h3>
                    {selectedCandidate.verified && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-100 text-xs font-bold text-brand-700">
                        <CheckCircle className="w-3 h-3" />
                        Verified
                      </span>
                    )}
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-bold ${
                      applicantSet.has(selectedCandidate.id) ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'
                    }`}>
                      {applicantSet.has(selectedCandidate.id) ? 'Applied to your jobs' : 'Open to offers'}
                    </span>
                  </div>
                  {selectedCandidate.location && (
                    <p className="text-sm text-slate-500 flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {selectedCandidate.location}
                    </p>
                  )}
                </div>
              </div>

              {selectedCandidate.profile_score !== null && (
                <div>
                  <span className="text-xs font-bold text-slate-400 uppercase">
                    Profile Score
                  </span>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="flex-1 bg-slate-100 rounded-full h-2">
                      <div
                        className="bg-brand-600 h-2 rounded-full transition-all"
                        style={{
                          width: `${selectedCandidate.profile_score}%`,
                        }}
                      />
                    </div>
                    <span className="text-sm font-bold text-slate-700">
                      {selectedCandidate.profile_score}%
                    </span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-xs font-bold text-slate-400 uppercase">
                    Phone
                  </span>
                  <p className="text-slate-900">{selectedCandidate.phone || '-'}</p>
                </div>
                <div>
                  <span className="text-xs font-bold text-slate-400 uppercase">
                    WhatsApp
                  </span>
                  <p className="text-slate-900">
                    {selectedCandidate.whatsapp || '-'}
                  </p>
                </div>
              </div>

              {selectedCandidate.skills &&
                selectedCandidate.skills.length > 0 && (
                  <div>
                    <span className="text-xs font-bold text-slate-400 uppercase">
                      Skills
                    </span>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {selectedCandidate.skills.map((skill, idx) => (
                        <span
                          key={idx}
                          className="inline-flex px-2.5 py-1 rounded-md bg-slate-100 text-xs font-medium text-slate-700"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

              <div className="flex gap-3 pt-2">
                <Link
                  href={`/company/messages?candidateId=${selectedCandidate.id}`}
                  className="inline-flex items-center gap-1.5 text-sm text-brand-600 font-medium hover:underline"
                >
                  <MessageSquare className="w-4 h-4" />
                  Message
                </Link>
                {selectedCandidate.portfolio_url && (
                  <a
                    href={selectedCandidate.portfolio_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-brand-600 font-medium hover:underline"
                  >
                    View Portfolio
                  </a>
                )}
                {selectedCandidate.linkedin_url && (
                  <a
                    href={selectedCandidate.linkedin_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-brand-600 font-medium hover:underline"
                  >
                    LinkedIn
                  </a>
                )}
                {selectedCandidate.github_url && (
                  <a
                    href={selectedCandidate.github_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-brand-600 font-medium hover:underline"
                  >
                    GitHub
                  </a>
                )}
                {selectedCandidate.cv_url && (
                  <a
                    href={selectedCandidate.cv_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-brand-600 font-medium hover:underline"
                  >
                    Download CV
                  </a>
                )}
              </div>

              {/* Invite to apply -- only meaningful with an active job to invite to */}
              {companyJobs.length > 0 && (
                <div className="pt-2 border-t border-slate-100">
                  {!showInvite ? (
                    <button
                      type="button"
                      onClick={() => setShowInvite(true)}
                      className="inline-flex items-center gap-1.5 text-sm text-brand-600 font-medium hover:underline"
                    >
                      <Send className="w-4 h-4" />
                      Invite to apply
                    </button>
                  ) : (
                    <div className="space-y-2">
                      <Select
                        label="Invite to apply for"
                        labelClassName="block text-xs font-bold text-slate-400 uppercase mb-1"
                        triggerClassName="py-2 rounded-lg border-slate-300"
                        value={inviteJobId}
                        onChange={setInviteJobId}
                        options={companyJobs.map((job) => ({ value: job.id, label: job.title }))}
                      />
                      <textarea
                        value={inviteMessage}
                        onChange={(e) => setInviteMessage(e.target.value)}
                        placeholder="Optional message"
                        rows={2}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 outline-none"
                      />
                      {inviteError && <p className="text-red-600 text-xs">{inviteError}</p>}
                      {invitesFor(selectedCandidate.id).some((i) => i.job_id === inviteJobId) && (
                        <p className="text-amber-600 text-xs">Already invited to this job.</p>
                      )}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={sendInvite}
                          disabled={sendingInvite || invitesFor(selectedCandidate.id).some((i) => i.job_id === inviteJobId)}
                          className="px-3 py-1.5 text-xs font-bold bg-brand-600 text-white rounded-lg hover:bg-brand-700 disabled:opacity-50"
                        >
                          {sendingInvite ? 'Sending...' : 'Send invite'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowInvite(false)}
                          className="px-3 py-1.5 text-xs font-bold text-slate-500 hover:text-slate-700"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-100">
              <button
                onClick={() => setSelectedCandidate(null)}
                className="w-full bg-slate-100 text-slate-700 px-4 py-2.5 rounded-xl text-sm font-bold hover:bg-slate-200 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
