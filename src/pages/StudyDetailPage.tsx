import React, { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useData } from '../context/DataContext';
import { ContactRole, STUDY_PHASES, StudyStatus } from '../types';
import {
  ArrowLeft,
  Building,
  CheckSquare,
  Square,
  Plus,
  UserPlus,
  Users,
  Trash2,
  Pencil,
  Check,
  X
} from 'lucide-react';

export const StudyDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    studies,
    milestones,
    contacts,
    updateStudy,
    deleteStudy,
    toggleMilestone,
    addMilestone,
    deleteMilestone,
    addContact,
    deleteContact
  } = useData();

  const study = studies.find((s) => s.id === id);

  // Study Name Edit State
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState('');

  // New Milestone State
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneDue, setNewMilestoneDue] = useState('');

  // New Contact State
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactRole, setContactRole] = useState<ContactRole>('CRA');
  const [contactOrg, setContactOrg] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');

  if (!study) {
    return (
      <div className="p-8 text-center text-slate-400 space-y-4">
        <p>존재하지 않는 과제입니다.</p>
        <Link to="/studies" className="text-blue-400 underline">과제 목록으로 돌아가기</Link>
      </div>
    );
  }

  const studyMilestones = milestones.filter((m) => m.study_id === study.id);
  const studyContacts = contacts.filter((c) => c.study_id === study.id);

  const progressPercent = study.site_total > 0 ? Math.round((study.site_closed / study.site_total) * 100) : 0;

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMilestoneTitle.trim()) return;

    await addMilestone({
      study_id: study.id,
      title: newMilestoneTitle,
      due_date: newMilestoneDue || undefined,
      done: false,
    });

    setNewMilestoneTitle('');
    setNewMilestoneDue('');
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim()) return;

    await addContact({
      study_id: study.id,
      name: contactName,
      role: contactRole,
      org: contactOrg || undefined,
      email: contactEmail || undefined,
      phone: contactPhone || undefined,
    });

    setContactName('');
    setContactOrg('');
    setContactEmail('');
    setContactPhone('');
    setIsContactModalOpen(false);
  };

  const ROLES: ContactRole[] = ['CRA', 'DM', 'Safety', 'PV', '통계', '의뢰자', '기타'];

  const handleSaveName = async () => {
    const trimmed = editedName.trim();
    if (trimmed && trimmed !== study.name) {
      await updateStudy(study.id, { name: trimmed });
    }
    setIsEditingName(false);
  };

  const handleDeleteStudy = async () => {
    if (!window.confirm(`"${study.name}" 과제를 삭제하시겠습니까?\n연결된 마일스톤과 담당자 정보도 함께 삭제됩니다.`)) return;
    await deleteStudy(study.id);
    navigate('/studies', { replace: true });
  };

  const phaseOptions: string[] = STUDY_PHASES.includes(study.phase as (typeof STUDY_PHASES)[number]) || !study.phase
    ? [...STUDY_PHASES]
    : [study.phase, ...STUDY_PHASES];

  return (
    <div className="space-y-8 pb-20 md:pb-6">
      {/* Top Bar with Back Button, Inline Title Edit & Delete */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => navigate('/studies')}
            className="p-2.5 bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 rounded-2xl transition shrink-0"
            title="과제 목록으로 돌아가기"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0 flex-1">
            <span className="text-xs text-blue-400 font-semibold tracking-wider uppercase">{study.phase || 'Phase N/A'}</span>
            {isEditingName ? (
              <div className="flex items-center gap-2 mt-1">
                <input
                  type="text"
                  value={editedName}
                  onChange={(e) => setEditedName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveName();
                    if (e.key === 'Escape') setIsEditingName(false);
                  }}
                  autoFocus
                  className="bg-slate-800 border border-blue-500 rounded-xl px-3 py-1 text-base sm:text-xl font-bold text-white focus:outline-none w-full max-w-md"
                />
                <button
                  onClick={handleSaveName}
                  className="p-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition"
                  title="이름 저장"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setIsEditingName(false)}
                  className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition"
                  title="취소"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-white truncate">{study.name}</h1>
                <button
                  onClick={() => {
                    setEditedName(study.name);
                    setIsEditingName(true);
                  }}
                  className="p-1.5 text-slate-500 hover:text-blue-400 hover:bg-slate-800 rounded-lg transition shrink-0"
                  title="과제명 수정"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        <button
          onClick={handleDeleteStudy}
          className="self-end sm:self-center px-3.5 py-2 bg-rose-950/50 hover:bg-rose-900/70 border border-rose-800/60 text-rose-300 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition shrink-0"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>과제 삭제</span>
        </button>
      </div>

      {/* Overview & Site Counter Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm text-slate-400">
              <Building className="w-4 h-4 text-slate-500" />
              <span className="text-slate-400 text-xs font-semibold">Sponsor:</span>
              <input
                key={`${study.id}-${study.sponsor ?? ''}`}
                type="text"
                defaultValue={study.sponsor || ''}
                onBlur={e => {
                  const val = e.target.value.trim();
                  if (val !== (study.sponsor || '')) updateStudy(study.id, { sponsor: val || undefined });
                }}
                placeholder="의뢰자명 입력"
                className="bg-slate-800 border border-slate-700 text-white text-sm font-semibold rounded-lg px-2.5 py-1 focus:outline-none focus:border-blue-500 min-w-[160px]"
              />
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-400">
              <span className="text-slate-400 text-xs font-semibold">Phase:</span>
              <select
                value={study.phase || ''}
                onChange={e => updateStudy(study.id, { phase: e.target.value })}
                className="bg-slate-800 border border-slate-700 text-white text-xs font-bold rounded-lg px-2.5 py-1 focus:outline-none focus:border-blue-500"
              >
                {phaseOptions.map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400">상태:</span>
            <select
              value={study.status}
              onChange={(e) => updateStudy(study.id, { status: e.target.value as StudyStatus })}
              className="bg-slate-800 border border-slate-700 text-xs font-bold text-white rounded-xl px-3 py-1.5 focus:outline-none"
            >
              <option value="Active">Active</option>
              <option value="Suspended">Suspended</option>
              <option value="Closed">Closed</option>
              <option value="Completed">Completed</option>
            </select>
          </div>
        </div>

        {/* Site Progress Adjuster */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-300">Site 진행 현황 ({study.site_closed} / {study.site_total} Closed)</span>
            <span className="text-blue-400 font-mono text-sm font-bold">{progressPercent}%</span>
          </div>

          <div className="w-full bg-slate-800 h-3 rounded-full overflow-hidden">
            <div
              className="bg-blue-500 h-full rounded-full transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-2">
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-400">Closed Site:</span>
              <button
                type="button"
                onClick={() => updateStudy(study.id, { site_closed: Math.max(0, study.site_closed - 1) })}
                className="w-7 h-7 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-bold"
                aria-label="Closed Site 감소"
              >
                -
              </button>
              <span className="text-xs font-mono font-bold text-white min-w-[20px] text-center">{study.site_closed}</span>
              <button
                type="button"
                onClick={() => updateStudy(study.id, { site_closed: Math.min(study.site_total, study.site_closed + 1) })}
                className="w-7 h-7 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-bold"
                aria-label="Closed Site 증가"
              >
                +
              </button>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-400">전체 Site:</span>
              <button
                type="button"
                onClick={() => updateStudy(study.id, { site_total: Math.max(0, study.site_total - 1) })}
                className="w-7 h-7 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-bold"
                aria-label="전체 Site 감소"
              >
                -
              </button>
              <span className="text-xs font-mono font-bold text-white min-w-[20px] text-center">{study.site_total}</span>
              <button
                type="button"
                onClick={() => updateStudy(study.id, { site_total: study.site_total + 1 })}
                className="w-7 h-7 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-bold"
                aria-label="전체 Site 증가"
              >
                +
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Grid Section: Milestones & Contacts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Customizable Milestones Checklist Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <CheckSquare className="w-5 h-5 text-emerald-400" />
              <h2 className="text-base font-bold text-white">마일스톤 체크리스트</h2>
            </div>
            <span className="text-xs text-slate-400">
              {studyMilestones.filter((m) => m.done).length} / {studyMilestones.length} 완료
            </span>
          </div>

          {/* New Milestone Input */}
          <form onSubmit={handleAddMilestone} className="flex gap-2">
            <input
              type="text"
              placeholder="새 마일스톤 (예: IRB 종료 보고)"
              value={newMilestoneTitle}
              onChange={(e) => setNewMilestoneTitle(e.target.value)}
              className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
            />
            <input
              type="date"
              value={newMilestoneDue}
              onChange={(e) => setNewMilestoneDue(e.target.value)}
              className="w-32 bg-slate-800 border border-slate-700 rounded-xl px-2 py-2 text-xs text-white focus:outline-none"
            />
            <button
              type="submit"
              className="p-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl transition"
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>

          {/* Milestones List */}
          <div className="space-y-2">
            {studyMilestones.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">등록된 마일스톤이 없습니다.</p>
            ) : (
              studyMilestones.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between p-3 bg-slate-950/60 border border-slate-800/80 rounded-2xl hover:border-slate-700 transition"
                >
                  <button
                    onClick={() => toggleMilestone(m.id)}
                    className="flex items-center gap-3 text-left flex-1"
                  >
                    {m.done ? (
                      <CheckSquare className="w-5 h-5 text-emerald-400 shrink-0" />
                    ) : (
                      <Square className="w-5 h-5 text-slate-600 shrink-0" />
                    )}
                    <span className={`text-xs font-semibold ${m.done ? 'line-through text-slate-500' : 'text-slate-200'}`}>
                      {m.title}
                    </span>
                  </button>

                  <div className="flex items-center gap-3">
                    {m.done && m.done_date && (
                      <span className="text-[11px] font-mono text-emerald-400/80">완료: {m.done_date}</span>
                    )}
                    {m.due_date && (
                      <span className="text-[11px] font-mono text-slate-500">Due: {m.due_date}</span>
                    )}
                    <button
                      onClick={() => deleteMilestone(m.id)}
                      className="p-1 text-slate-600 hover:text-rose-400 transition"
                      title="마일스톤 삭제"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Study Contacts Directory Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-indigo-400" />
              <h2 className="text-base font-bold text-white">과제 담당자 연락처</h2>
            </div>
            <button
              onClick={() => setIsContactModalOpen(true)}
              className="px-3 py-1.5 bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 font-semibold text-xs rounded-xl transition flex items-center gap-1"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>담당자 추가</span>
            </button>
          </div>

          <div className="space-y-3">
            {studyContacts.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">등록된 담당자 연락처가 없습니다.</p>
            ) : (
              studyContacts.map((c) => (
                <div
                  key={c.id}
                  className="p-3 bg-slate-950/60 border border-slate-800/80 rounded-2xl flex items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-indigo-300 text-[10px] font-bold">
                        {c.role}
                      </span>
                      <strong className="text-xs text-white">{c.name}</strong>
                      {c.org && <span className="text-[11px] text-slate-400">({c.org})</span>}
                    </div>
                    <div className="text-[11px] text-slate-400 flex flex-wrap gap-3">
                      {c.email && <span>📧 {c.email}</span>}
                      {c.phone && <span>📞 {c.phone}</span>}
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      if (window.confirm(`담당자 "${c.name}" 정보를 삭제하시겠습니까?`)) {
                        deleteContact(c.id);
                      }
                    }}
                    className="p-1.5 text-slate-600 hover:text-rose-400 transition"
                    title="담당자 삭제"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Add Contact Modal */}
      {isContactModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-6 shadow-2xl space-y-5">
            <h2 className="text-lg font-bold text-white border-b border-slate-800 pb-3">신규 담당자 등록</h2>
            <form onSubmit={handleAddContact} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">이름</label>
                <input
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="예: 홍길동 CRA"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">역할 (Role)</label>
                <select
                  value={contactRole}
                  onChange={(e) => setContactRole(e.target.value as ContactRole)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">소속 / 병원</label>
                <input
                  type="text"
                  value={contactOrg}
                  onChange={(e) => setContactOrg(e.target.value)}
                  placeholder="예: 서울대병원 임상시험센터"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">이메일</label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">전화번호</label>
                <input
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="010-0000-0000"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsContactModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium"
                >
                  취소
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold"
                >
                  저장
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
