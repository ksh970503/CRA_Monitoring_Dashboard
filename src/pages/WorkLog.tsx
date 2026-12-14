import React, { useState, useMemo } from 'react';
import { useData } from '../context/DataContext';
import { WorkLog, WorkType } from '../types';
import { exportWorkLogsToExcel } from '../lib/exportExcel';
import {
  FileSpreadsheet,
  Plus,
  Trash2,
  BarChart3,
  AlertCircle,
  Filter,
  Pencil,
  X,
  Save,
  CalendarClock,
  Check,
  CheckCircle2
} from 'lucide-react';
import { format, differenceInCalendarDays, parseISO } from 'date-fns';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell
} from 'recharts';

const WORK_TYPES: WorkType[] = [
  'CRA', 'PL', 'Client communication', 'Meeting', 'Admin', 'IRB', 'Monitoring', 'Report', '기타'
];

const COLORS = ['#2563eb', '#3b82f6', '#60a5fa', '#f59e0b', '#10b981', '#8b5cf6', '#ec4899', '#64748b'];

// ----- 공통 로그 폼 상태 초기값 -----
function emptyForm(todayStr: string) {
  return {
    date: todayStr,
    studyId: '',
    workType: 'CRA' as WorkType,
    content: '',
    hours: 1,
    needsFollowup: false,
    nextAction: '',
    dueDate: todayStr,
  };
}

export const WorkLogPage: React.FC = () => {
  const { workLogs, studies, addWorkLog, updateWorkLog, completePlannedWorkLog, deleteWorkLog } = useData();

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const [form, setForm] = useState(emptyForm(todayStr));

  // 수정 모드
  const [editingId, setEditingId] = useState<string | null>(null);
  const [movedToast, setMovedToast] = useState<string | null>(null);

  // Month filter state (default current YYYY-MM)
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));

  const showToast = (msg: string) => {
    setMovedToast(msg);
    window.setTimeout(() => setMovedToast(null), 3500);
  };

  // ---- 폼 헬퍼 ----
  const setField = <K extends keyof typeof form>(key: K, value: typeof form[K]) =>
    setForm(prev => ({ ...prev, [key]: value }));

  const openEdit = (log: WorkLog) => {
    setEditingId(log.id);
    setForm({
      date: log.date,
      studyId: log.study_id || '',
      workType: log.work_type,
      content: log.content,
      hours: log.hours,
      needsFollowup: log.needs_followup,
      nextAction: log.next_action || '',
      dueDate: log.due_date || todayStr,
    });
    // 스크롤 맨 위로
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setForm(emptyForm(todayStr));
  };

  const editingTarget = editingId ? workLogs.find(w => w.id === editingId) : null;
  const isFutureDate = form.date > todayStr;
  const willSaveAsPlan = editingId
    ? (isFutureDate || Boolean(editingTarget?.is_planned))
    : isFutureDate;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.content.trim()) return;

    const payload = {
      date: form.date,
      study_id: form.studyId || null,
      work_type: form.workType,
      content: form.content.trim(),
      hours: Number(form.hours) || 1,
      needs_followup: form.needsFollowup,
      next_action: form.needsFollowup ? form.nextAction.trim() : undefined,
      due_date: form.needsFollowup ? form.dueDate : undefined,
      is_planned: willSaveAsPlan,
    };

    if (editingId) {
      await updateWorkLog(editingId, payload);
      setEditingId(null);
      if (!editingTarget?.is_planned && willSaveAsPlan) {
        showToast('미래 날짜로 변경되어 업무 계획으로 이동했습니다.');
      }
    } else {
      await addWorkLog(payload);
      if (willSaveAsPlan) {
        showToast('업무 계획에 등록되었습니다. 완료 시 체크하면 업무일지로 이동합니다.');
      }
    }
    setForm(emptyForm(todayStr));
  };

  const handleCompletePlan = async (plan: WorkLog) => {
    await completePlannedWorkLog(plan.id);
    const recordedDate = plan.date > todayStr ? todayStr : plan.date;
    setSelectedMonth(recordedDate.slice(0, 7));
    showToast(
      plan.date > todayStr
        ? `완료 처리되어 오늘(${todayStr}) 업무일지로 이동했습니다.`
        : `완료 처리되어 ${recordedDate} 업무일지로 이동했습니다.`
    );
  };

  const handleDelete = async (id: string, isPlan: boolean = false) => {
    if (!window.confirm(isPlan ? '이 업무 계획을 삭제하시겠습니까?' : '이 업무일지를 삭제하시겠습니까?')) return;
    if (editingId === id) cancelEdit();
    await deleteWorkLog(id);
  };

  // Planned work items (all uncompleted plans, sorted by soonest date first)
  const plannedLogs = useMemo(
    () =>
      workLogs
        .filter(log => Boolean(log.is_planned))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [workLogs]
  );

  // Filter completed logs by selected month (sorted newest first)
  const filteredLogs = useMemo(
    () =>
      workLogs
        .filter(log => !log.is_planned && log.date.startsWith(selectedMonth))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [workLogs, selectedMonth]
  );

  const getPlanDdayBadge = (planDate: string) => {
    const diff = differenceInCalendarDays(parseISO(planDate), parseISO(todayStr));
    if (diff < 0) {
      return (
        <span className="px-2 py-0.5 rounded-md bg-rose-950/70 text-rose-300 border border-rose-800/60 text-[10px] font-bold font-mono">
          D+{Math.abs(diff)} 지연
        </span>
      );
    }
    if (diff === 0) {
      return (
        <span className="px-2 py-0.5 rounded-md bg-amber-950/70 text-amber-300 border border-amber-800/60 text-[10px] font-bold">
          오늘 예정
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-md bg-indigo-950/70 text-indigo-300 border border-indigo-800/60 text-[10px] font-bold font-mono">
        D-{diff}
      </span>
    );
  };

  // Aggregate monthly hours by WorkType for Recharts
  const chartData = useMemo(() => {
    const map: Record<string, number> = {};
    WORK_TYPES.forEach(t => (map[t] = 0));
    filteredLogs.forEach(log => {
      if (map[log.work_type] !== undefined) map[log.work_type] += Number(log.hours || 0);
      else map[log.work_type] = Number(log.hours || 0);
    });
    return Object.keys(map)
      .map(type => ({ name: type, hours: Number(map[type].toFixed(1)) }))
      .filter(item => item.hours > 0);
  }, [filteredLogs]);

  const totalMonthlyHours = useMemo(
    () => Number(filteredLogs.reduce((acc, curr) => acc + Number(curr.hours || 0), 0).toFixed(1)),
    [filteredLogs]
  );

  const isEditing = editingId !== null;

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/90 border border-slate-800 p-4 sm:p-6 rounded-3xl shadow-xl backdrop-blur-md">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">업무일지 작성 & 월별 집계</h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            일일 업무 기록 및 유형별 소요시간 분석 (Follow-up 설정 시 Issue 자동 연동)
          </p>
        </div>
        <button
          onClick={() => exportWorkLogsToExcel(filteredLogs, selectedMonth)}
          disabled={filteredLogs.length === 0}
          className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-2xl shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2 transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] shrink-0"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>엑셀 내보내기 ({selectedMonth})</span>
        </button>
      </div>

      {/* Toast Notice */}
      {movedToast && (
        <div className="p-3.5 rounded-2xl bg-emerald-950/70 border border-emerald-700/70 text-emerald-200 text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-lg">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{movedToast}</span>
        </div>
      )}

      {/* Work Log Entry / Edit Form Card */}
      <div className={`border rounded-3xl p-4 sm:p-6 shadow-xl space-y-5 backdrop-blur-sm card-spring ${
        isEditing
          ? 'bg-amber-950/20 border-amber-700/60'
          : willSaveAsPlan
            ? 'bg-indigo-950/25 border-indigo-700/60'
            : 'bg-slate-900/90 border-slate-800'
      }`}>
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            {isEditing ? (
              <><Pencil className="w-5 h-5 text-amber-400" /> {editingTarget?.is_planned ? '업무 계획 수정 중' : '업무일지 수정 중'}</>
            ) : willSaveAsPlan ? (
              <><CalendarClock className="w-5 h-5 text-indigo-400" /> 새 업무 계획 작성</>
            ) : (
              <><Plus className="w-5 h-5 text-blue-400" /> 새 업무일지 작성</>
            )}
          </h2>
          {isEditing && (
            <button
              onClick={cancelEdit}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-xl transition"
            >
              <X className="w-3.5 h-3.5" /> 취소
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">날짜</label>
              <input
                type="date"
                value={form.date}
                onChange={e => setField('date', e.target.value)}
                className={`w-full h-[42px] bg-slate-950 border rounded-xl px-3.5 text-sm text-white focus:outline-none ${
                  isFutureDate ? 'border-indigo-500 focus:border-indigo-400' : 'border-slate-700 focus:border-blue-500'
                }`}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">과제 선택 (선택)</label>
              <select
                value={form.studyId}
                onChange={e => setField('studyId', e.target.value)}
                className="w-full h-[42px] bg-slate-950 border border-slate-700 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-blue-500 truncate"
              >
                <option value="">공통 / 과제 지정 안 함</option>
                {studies.map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">
                {willSaveAsPlan ? '예상 소요시간 (시간)' : '소요시간 (시간)'}
              </label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="24"
                value={form.hours}
                onChange={e => setField('hours', Number(e.target.value))}
                className="w-full h-[42px] bg-slate-950 border border-slate-700 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-blue-500"
                required
              />
            </div>
          </div>

          {isFutureDate && (
            <div className="p-3 rounded-2xl bg-indigo-950/60 border border-indigo-700/60 text-xs text-indigo-200 flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-indigo-400 shrink-0" />
              <span>
                미래 날짜(<strong>{form.date}</strong>)가 선택되어 <strong>업무 계획</strong>으로 등록됩니다. 나중에 체크박스를 체크하면 업무일지로 이동합니다.
              </span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1.5">업무 유형</label>
            <div className="flex flex-wrap gap-1.5">
              {WORK_TYPES.map(type => (
                <button
                  type="button"
                  key={type}
                  onClick={() => setField('workType', type)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all duration-150 active:scale-95 ${
                    form.workType === type
                      ? willSaveAsPlan
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                        : 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                      : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">
              {willSaveAsPlan ? '예정된 업무 내용' : '오늘 한 일 내용'}
            </label>
            <textarea
              value={form.content}
              onChange={e => setField('content', e.target.value)}
              placeholder={
                willSaveAsPlan
                  ? '예: 서울대병원 정기 모니터링 방문 및 ISF 점검 예정...'
                  : '예: 서울대병원 Site Visit & SDV 진행, SAE 보고서 2건 검토...'
              }
              rows={3}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 resize-none"
              required
            />
          </div>

          {/* Follow-up Section */}
          <div className="p-4 bg-slate-950/70 border border-slate-800/80 rounded-2xl space-y-3">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.needsFollowup}
                onChange={e => setField('needsFollowup', e.target.checked)}
                className="w-4 h-4 rounded bg-slate-900 border-slate-600 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm font-bold text-amber-400 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" /> Follow-up 필요 ({willSaveAsPlan ? '완료 체크 시 Issue 자동 등록' : 'Check 시 Issue 자동 등록'})
              </span>
            </label>

            {form.needsFollowup && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Next Action</label>
                  <input
                    type="text"
                    value={form.nextAction}
                    onChange={e => setField('nextAction', e.target.value)}
                    placeholder="예: 이상반응 보고서 서명 회수 및 CRC 확인"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                    required={form.needsFollowup}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Due Date (마감일)</label>
                  <input
                    type="date"
                    value={form.dueDate}
                    onChange={e => setField('dueDate', e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                    required={form.needsFollowup}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className={`w-full sm:w-auto px-6 py-3 font-bold text-sm rounded-xl shadow-lg transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] flex items-center gap-2 justify-center ${
                isEditing
                  ? 'bg-amber-600 hover:bg-amber-500 text-white shadow-amber-600/30'
                  : willSaveAsPlan
                    ? 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-600/30'
                    : 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/30'
              }`}
            >
              {isEditing ? (
                <><Save className="w-4 h-4" /> 수정 저장</>
              ) : willSaveAsPlan ? (
                <><CalendarClock className="w-4 h-4" /> 업무 계획 저장</>
              ) : (
                '업무일지 저장'
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Planned Work (업무 계획) Section */}
      <div className="bg-slate-900/90 border border-indigo-900/60 rounded-3xl p-4 sm:p-6 shadow-xl space-y-4 backdrop-blur-sm card-spring">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <CalendarClock className="w-5 h-5 text-indigo-400" />
            <h2 className="text-base font-bold text-white">업무 계획 ({plannedLogs.length}건)</h2>
          </div>
          <span className="text-xs text-slate-400">
            체크박스를 체크하면 완료되어 <strong className="text-blue-300">업무일지</strong>로 자동 이동합니다
          </span>
        </div>

        {plannedLogs.length === 0 ? (
          <div className="p-6 text-center text-slate-500 bg-slate-950/40 rounded-2xl text-xs">
            예정된 업무 계획이 없습니다. 위 작성 폼에서 미래 날짜를 선택해 저장해 보세요.
          </div>
        ) : (
          <div className="space-y-3">
            {plannedLogs.map(plan => (
              <div
                key={plan.id}
                className={`p-4 border rounded-2xl flex items-start justify-between gap-3 card-spring ${
                  editingId === plan.id
                    ? 'bg-amber-950/20 border-amber-700/60'
                    : 'bg-indigo-950/20 border-indigo-800/40 hover:border-indigo-600/60'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => handleCompletePlan(plan)}
                    className="mt-0.5 w-6 h-6 rounded-lg border-2 border-indigo-400/70 bg-slate-950 hover:bg-emerald-600 hover:border-emerald-500 text-transparent hover:text-white flex items-center justify-center transition-all shrink-0 cursor-pointer active:scale-90"
                    title="완료 체크하여 업무일지로 이동"
                    aria-label={`${plan.content} 완료 체크`}
                  >
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </button>

                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {getPlanDdayBadge(plan.date)}
                      <span className="px-2.5 py-0.5 rounded-lg bg-indigo-600/30 text-indigo-300 font-bold text-xs">
                        {plan.work_type}
                      </span>
                      <span className="text-xs font-semibold text-slate-400">{plan.studies?.name || '공통'}</span>
                      <span className="text-xs font-mono text-slate-400">• 예정일 {plan.date}</span>
                      <span className="text-xs font-bold text-slate-300">예상 {plan.hours}시간</span>
                    </div>
                    <p className="text-xs sm:text-sm font-medium text-white">{plan.content}</p>
                    {plan.needs_followup && (
                      <div className="text-xs text-amber-300 bg-amber-950/40 px-3 py-1 rounded-xl border border-amber-800/40 inline-flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span>완료 시 Follow-up: {plan.next_action} (Due: {plan.due_date})</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => editingId === plan.id ? cancelEdit() : openEdit(plan)}
                    className={`p-2 rounded-xl transition active:scale-90 ${
                      editingId === plan.id
                        ? 'text-amber-400 bg-amber-950/30 hover:bg-amber-900/50'
                        : 'text-slate-500 hover:text-blue-400 hover:bg-slate-800'
                    }`}
                    title={editingId === plan.id ? '수정 취소' : '수정'}
                  >
                    {editingId === plan.id ? <X className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(plan.id, true)}
                    className="p-2 text-slate-500 hover:text-rose-400 hover:bg-slate-800 rounded-xl transition active:scale-90"
                    title="삭제"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Monthly Summary & Bar Chart */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-4 sm:p-6 shadow-xl space-y-6 backdrop-blur-sm card-spring">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <BarChart3 className="w-5 h-5 text-indigo-400" />
            <h2 className="text-base sm:text-lg font-bold text-white">월별 업무 유형별 소요시간 집계</h2>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="month"
                value={selectedMonth}
                onChange={e => setSelectedMonth(e.target.value)}
                className="bg-transparent text-xs font-bold text-white focus:outline-none"
              />
            </div>
            <span className="text-xs text-slate-400">
              총 소요시간: <strong className="text-blue-400 text-sm">{totalMonthlyHours}시간</strong>
            </span>
          </div>
        </div>

        {chartData.length === 0 ? (
          <div className="p-8 text-center text-slate-500 bg-slate-950/40 rounded-2xl text-xs">
            {selectedMonth} 월에 기록된 업무 데이터가 없습니다.
          </div>
        ) : (
          <div className="h-64 w-full pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px', color: '#fff' }}
                  formatter={(value: any) => [`${value} 시간`, '소요시간']}
                />
                <Bar dataKey="hours" radius={[8, 8, 0, 0]}>
                  {chartData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Work Log History List */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-4 sm:p-6 shadow-xl space-y-4 backdrop-blur-sm card-spring">
        <h2 className="text-base font-bold text-white">업무일지 목록 ({filteredLogs.length}건)</h2>

        {filteredLogs.length === 0 ? (
          <div className="p-8 text-center text-slate-500 bg-slate-950/40 rounded-2xl text-xs">
            이 달의 기록된 업무일지가 없습니다.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredLogs.map(log => (
              <div
                key={log.id}
                className={`p-4 border rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 card-spring ${
                  editingId === log.id
                    ? 'bg-amber-950/20 border-amber-700/60'
                    : 'bg-slate-950/60 border-slate-800/80'
                }`}
              >
                <div className="space-y-1.5 min-w-0 pr-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-lg bg-blue-600/30 text-blue-300 font-bold text-xs">
                      {log.work_type}
                    </span>
                    <span className="text-xs font-semibold text-slate-400">{log.studies?.name || '공통'}</span>
                    <span className="text-xs font-mono text-slate-500">• {log.date}</span>
                    <span className="text-xs font-bold text-slate-300">{log.hours}시간</span>
                  </div>
                  <p className="text-xs sm:text-sm font-medium text-white">{log.content}</p>
                  {log.needs_followup && (
                    <div className="text-xs text-amber-300 bg-amber-950/40 px-3 py-1 rounded-xl border border-amber-800/40 inline-flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>Next Action: {log.next_action} (Due: {log.due_date})</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                  <button
                    onClick={() => editingId === log.id ? cancelEdit() : openEdit(log)}
                    className={`p-2 rounded-xl transition active:scale-90 ${
                      editingId === log.id
                        ? 'text-amber-400 bg-amber-950/30 hover:bg-amber-900/50'
                        : 'text-slate-500 hover:text-blue-400 hover:bg-slate-800'
                    }`}
                    title={editingId === log.id ? '수정 취소' : '수정'}
                  >
                    {editingId === log.id ? <X className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={() => handleDelete(log.id)}
                    className="p-2 text-slate-500 hover:text-rose-400 hover:bg-slate-800 rounded-xl transition active:scale-90"
                    title="삭제"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
