import React, { useState, useMemo } from 'react';
import { useData } from '../context/DataContext';
import { EMAIL_TEMPLATE_CATEGORIES, EmailTemplate } from '../types';
import {
  Mail,
  Plus,
  Copy,
  Check,
  Search,
  Star,
  Pencil,
  Trash2,
  X,
  SlidersHorizontal,
  CopyPlus,
  CheckCircle2
} from 'lucide-react';

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function extractPlaceholders(subject: string | undefined, body: string): string[] {
  const combined = `${subject || ''}\n${body}`;
  const regex = /\{\{\s*([^{}]+?)\s*\}\}/g;
  const found: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(combined)) !== null) {
    const key = match[1].trim();
    if (key && !found.includes(key)) {
      found.push(key);
    }
  }
  return found;
}

function applyPlaceholders(text: string, values: Record<string, string>): string {
  return text.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (full, rawKey: string) => {
    const key = rawKey.trim();
    const val = values[key];
    return val && val.trim() ? val : full;
  });
}

export const EmailTemplatesPage: React.FC = () => {
  const {
    emailTemplates,
    studies,
    addEmailTemplate,
    updateEmailTemplate,
    deleteEmailTemplate,
    togglePinEmailTemplate,
  } = useData();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('전체');
  const [pinnedOnly, setPinnedOnly] = useState(false);

  // Copy feedback state
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Inline placeholder fill state per template id
  const [openVarTemplateId, setOpenVarTemplateId] = useState<string | null>(null);
  const [varValuesById, setVarValuesById] = useState<Record<string, Record<string, string>>>({});

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<EmailTemplate | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>('모니터링');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [isPinned, setIsPinned] = useState(false);

  const triggerCopy = async (text: string, key: string, message: string) => {
    const ok = await copyTextToClipboard(text);
    if (!ok) {
      setToastMsg('복사에 실패했습니다. 텍스트를 직접 선택해 복사해 주세요.');
      window.setTimeout(() => setToastMsg(null), 3000);
      return;
    }
    setCopiedKey(key);
    setToastMsg(message);
    window.setTimeout(() => {
      setCopiedKey(prev => (prev === key ? null : prev));
    }, 2000);
    window.setTimeout(() => {
      setToastMsg(prev => (prev === message ? null : prev));
    }, 2800);
  };

  const openAddModal = () => {
    setEditingTemplate(null);
    setTitle('');
    setCategory(selectedCategory !== '전체' ? selectedCategory : '모니터링');
    setSubject('');
    setBody('');
    setIsPinned(false);
    setIsModalOpen(true);
  };

  const openEditModal = (t: EmailTemplate) => {
    setEditingTemplate(t);
    setTitle(t.title);
    setCategory(t.category || '기타');
    setSubject(t.subject || '');
    setBody(t.body);
    setIsPinned(Boolean(t.is_pinned));
    setIsModalOpen(true);
  };

  const handleDuplicate = async (t: EmailTemplate) => {
    await addEmailTemplate({
      title: `${t.title} (복사본)`,
      category: t.category,
      subject: t.subject,
      body: t.body,
      is_pinned: false,
    });
    setToastMsg(`"${t.title}" 양식을 복제했습니다.`);
    window.setTimeout(() => setToastMsg(null), 2500);
  };

  const handleDelete = async (t: EmailTemplate) => {
    if (!window.confirm(`"${t.title}" 메일 양식을 삭제하시겠습니까?`)) return;
    await deleteEmailTemplate(t.id);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;

    const payload = {
      title: title.trim(),
      category: category.trim() || '기타',
      subject: subject.trim() || undefined,
      body: body.trimEnd(),
      is_pinned: isPinned,
    };

    if (editingTemplate) {
      await updateEmailTemplate(editingTemplate.id, payload);
    } else {
      await addEmailTemplate(payload);
    }
    setIsModalOpen(false);
  };

  const setTemplateVar = (templateId: string, varName: string, value: string) => {
    setVarValuesById(prev => ({
      ...prev,
      [templateId]: {
        ...(prev[templateId] || {}),
        [varName]: value,
      },
    }));
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { 전체: emailTemplates.length };
    EMAIL_TEMPLATE_CATEGORIES.forEach(c => {
      counts[c] = 0;
    });
    emailTemplates.forEach(t => {
      const cat = t.category || '기타';
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return counts;
  }, [emailTemplates]);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...emailTemplates]
      .filter(t => {
        if (pinnedOnly && !t.is_pinned) return false;
        if (selectedCategory !== '전체' && (t.category || '기타') !== selectedCategory) return false;
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          (t.subject || '').toLowerCase().includes(q) ||
          t.body.toLowerCase().includes(q) ||
          (t.category || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (Boolean(a.is_pinned) !== Boolean(b.is_pinned)) {
          return a.is_pinned ? -1 : 1;
        }
        return (b.updated_at || b.created_at || '').localeCompare(a.updated_at || a.created_at || '');
      });
  }, [emailTemplates, searchQuery, selectedCategory, pinnedOnly]);

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/90 border border-slate-800 p-4 sm:p-6 rounded-3xl shadow-xl backdrop-blur-md">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2.5">
            <Mail className="w-6 h-6 text-blue-400 shrink-0" />
            <span>자주 쓰는 메일 양식</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            양식을 저장해 두고 본문이나 버튼을 클릭하면 클립보드에 바로 복사됩니다
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="px-5 py-3 bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm rounded-2xl shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] shrink-0 cursor-pointer"
        >
          <Plus className="w-5 h-5 stroke-[2.5]" />
          <span>새 메일 양식 추가</span>
        </button>
      </div>

      {/* Floating / Inline Copy Toast */}
      {toastMsg && (
        <div className="fixed bottom-20 md:bottom-6 right-4 md:right-8 z-50 px-4 py-3 rounded-2xl bg-emerald-950/95 border border-emerald-600/80 text-emerald-200 text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-2xl shadow-emerald-950/80 backdrop-blur-md">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Search & Category Filter Bar */}
      <div className="bg-slate-900/90 border border-slate-800 p-4 rounded-3xl shadow-xl space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="양식 이름, 메일 제목, 본문 내용 검색..."
              className="w-full bg-slate-950 border border-slate-700 rounded-2xl pl-10 pr-9 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                title="검색어 지우기"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setPinnedOnly(prev => !prev)}
            className={`px-4 py-2.5 rounded-2xl text-xs font-bold border flex items-center justify-center gap-1.5 transition shrink-0 cursor-pointer ${
              pinnedOnly
                ? 'bg-amber-500/20 border-amber-500/70 text-amber-300'
                : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Star className={`w-4 h-4 ${pinnedOnly ? 'fill-amber-400 text-amber-400' : ''}`} />
            <span>즐겨찾기만</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {['전체', ...EMAIL_TEMPLATE_CATEGORIES].map(cat => {
            const count = categoryCounts[cat] || 0;
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-slate-200'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Templates Grid */}
      {filteredTemplates.length === 0 ? (
        <div className="p-12 text-center bg-slate-900/90 border border-slate-800 rounded-3xl space-y-3">
          <Mail className="w-8 h-8 text-slate-600 mx-auto" />
          <p className="text-sm font-semibold text-slate-300">
            {emailTemplates.length === 0
              ? '등록된 메일 양식이 아직 없습니다.'
              : '검색 조건에 맞는 메일 양식이 없습니다.'}
          </p>
          <p className="text-xs text-slate-500">
            우측 상단의 &ldquo;새 메일 양식 추가&rdquo; 버튼으로 자주 쓰는 메일을 등록해 보세요.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredTemplates.map(template => {
            const placeholders = extractPlaceholders(template.subject, template.body);
            const varValues = varValuesById[template.id] || {};
            const renderedSubject = template.subject ? applyPlaceholders(template.subject, varValues) : '';
            const renderedBody = applyPlaceholders(template.body, varValues);
            const isVarOpen = openVarTemplateId === template.id;

            const bodyCopyKey = `body-${template.id}`;
            const subjectCopyKey = `subject-${template.id}`;
            const allCopyKey = `all-${template.id}`;

            return (
              <div
                key={template.id}
                className={`bg-slate-900/90 border rounded-3xl p-5 shadow-xl flex flex-col justify-between gap-4 card-spring ${
                  template.is_pinned ? 'border-amber-700/50' : 'border-slate-800'
                }`}
              >
                <div className="space-y-3">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2.5 py-0.5 rounded-lg bg-blue-600/20 text-blue-300 border border-blue-500/30 text-[11px] font-bold">
                          {template.category || '기타'}
                        </span>
                        {placeholders.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setOpenVarTemplateId(isVarOpen ? null : template.id)}
                            className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 transition cursor-pointer ${
                              isVarOpen
                                ? 'bg-indigo-600/30 border-indigo-500 text-indigo-200'
                                : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-indigo-500/60 hover:text-indigo-300'
                            }`}
                            title="중괄호 변수를 입력해 바로 치환 복사"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            <span>변수 채우기 ({placeholders.length})</span>
                          </button>
                        )}
                      </div>
                      <h2 className="text-base font-bold text-white leading-snug break-keep">
                        {template.title}
                      </h2>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => togglePinEmailTemplate(template.id)}
                        className={`p-1.5 rounded-xl transition cursor-pointer ${
                          template.is_pinned
                            ? 'text-amber-400 bg-amber-950/40 hover:bg-amber-900/50'
                            : 'text-slate-500 hover:text-amber-300 hover:bg-slate-800'
                        }`}
                        title={template.is_pinned ? '즐겨찾기 해제' : '상단 고정 (즐겨찾기)'}
                      >
                        <Star className={`w-4 h-4 ${template.is_pinned ? 'fill-amber-400' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicate(template)}
                        className="p-1.5 text-slate-500 hover:text-indigo-300 hover:bg-slate-800 rounded-xl transition cursor-pointer"
                        title="양식 복제"
                      >
                        <CopyPlus className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(template)}
                        className="p-1.5 text-slate-500 hover:text-blue-400 hover:bg-slate-800 rounded-xl transition cursor-pointer"
                        title="수정"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(template)}
                        className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-slate-800 rounded-xl transition cursor-pointer"
                        title="삭제"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Optional Quick-Fill Variables Panel */}
                  {isVarOpen && placeholders.length > 0 && (
                    <div className="p-3 bg-indigo-950/30 border border-indigo-800/60 rounded-2xl space-y-2.5">
                      <div className="flex items-center justify-between text-[11px] text-indigo-300 font-semibold">
                        <span>변수를 입력하면 아래 제목·본문에 즉시 반영됩니다</span>
                        {Object.keys(varValues).length > 0 && (
                          <button
                            type="button"
                            onClick={() => setVarValuesById(prev => ({ ...prev, [template.id]: {} }))}
                            className="text-slate-400 hover:text-white underline cursor-pointer"
                          >
                            초기화
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {placeholders.map(varName => (
                          <div key={varName}>
                            <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">
                              {varName}
                            </label>
                            {varName === '과제명' && studies.length > 0 ? (
                              <select
                                value={varValues[varName] || ''}
                                onChange={e => setTemplateVar(template.id, varName, e.target.value)}
                                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-400"
                              >
                                <option value="">과제 선택...</option>
                                {studies.map(s => (
                                  <option key={s.id} value={s.name}>{s.name}</option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type="text"
                                value={varValues[varName] || ''}
                                onChange={e => setTemplateVar(template.id, varName, e.target.value)}
                                placeholder={`{{${varName}}}`}
                                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-400"
                              />
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Subject Line (Click to Copy Subject) */}
                  {template.subject && (
                    <button
                      type="button"
                      onClick={() => triggerCopy(renderedSubject, subjectCopyKey, `"${template.title}" 메일 제목이 복사되었습니다!`)}
                      className="w-full text-left px-3.5 py-2.5 rounded-2xl bg-slate-950/80 border border-slate-800 hover:border-blue-500/60 transition flex items-center justify-between gap-2 group cursor-pointer"
                      title="클릭하여 메일 제목만 복사"
                    >
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mr-2">제목</span>
                        <span className="text-xs font-semibold text-slate-200 break-all">{renderedSubject}</span>
                      </div>
                      <span className={`shrink-0 text-[11px] font-semibold flex items-center gap-1 ${
                        copiedKey === subjectCopyKey ? 'text-emerald-400' : 'text-slate-500 group-hover:text-blue-400'
                      }`}>
                        {copiedKey === subjectCopyKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  )}

                  {/* Body Preview (Click Anywhere to Copy Body Immediately!) */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => triggerCopy(renderedBody, bodyCopyKey, `"${template.title}" 본문이 클립보드에 복사되었습니다!`)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        triggerCopy(renderedBody, bodyCopyKey, `"${template.title}" 본문이 클립보드에 복사되었습니다!`);
                      }
                    }}
                    className={`relative p-4 rounded-2xl border transition cursor-pointer group ${
                      copiedKey === bodyCopyKey
                        ? 'bg-emerald-950/30 border-emerald-600/70'
                        : 'bg-slate-950/60 border-slate-800/80 hover:border-blue-500/60 hover:bg-slate-950'
                    }`}
                    title="클릭하면 본문이 바로 복사됩니다"
                  >
                    <pre className="text-xs text-slate-300 whitespace-pre-wrap break-words font-sans leading-relaxed max-h-48 overflow-y-auto pr-1">
                      {renderedBody}
                    </pre>
                    <span className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded-lg text-[10px] font-bold transition ${
                      copiedKey === bodyCopyKey
                        ? 'bg-emerald-600 text-white opacity-100'
                        : 'bg-slate-800/90 text-slate-300 opacity-0 group-hover:opacity-100'
                    }`}>
                      {copiedKey === bodyCopyKey ? '복사됨!' : '클릭해 복사'}
                    </span>
                  </div>
                </div>

                {/* Copy Action Footer */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => triggerCopy(renderedBody, bodyCopyKey, `"${template.title}" 본문이 클립보드에 복사되었습니다!`)}
                    className={`flex-1 min-w-[120px] py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-[0.98] cursor-pointer ${
                      copiedKey === bodyCopyKey
                        ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/30'
                        : 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/25'
                    }`}
                  >
                    {copiedKey === bodyCopyKey ? (
                      <><Check className="w-4 h-4" /> 본문 복사됨!</>
                    ) : (
                      <><Copy className="w-4 h-4" /> 본문 복사</>
                    )}
                  </button>

                  {template.subject && (
                    <>
                      <button
                        type="button"
                        onClick={() => triggerCopy(renderedSubject, subjectCopyKey, `"${template.title}" 제목이 복사되었습니다!`)}
                        className={`py-2.5 px-3.5 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer ${
                          copiedKey === subjectCopyKey
                            ? 'bg-emerald-950/60 border-emerald-600 text-emerald-300'
                            : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                        }`}
                      >
                        {copiedKey === subjectCopyKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>제목 복사</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          triggerCopy(
                            `제목: ${renderedSubject}\n\n${renderedBody}`,
                            allCopyKey,
                            `"${template.title}" 제목 + 본문이 복사되었습니다!`
                          )
                        }
                        className={`py-2.5 px-3.5 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer ${
                          copiedKey === allCopyKey
                            ? 'bg-emerald-950/60 border-emerald-600 text-emerald-300'
                            : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                        }`}
                      >
                        {copiedKey === allCopyKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>전체 복사</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Template Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in duration-150 my-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Mail className="w-5 h-5 text-blue-400" />
                <h2 className="text-lg font-bold text-white">
                  {editingTemplate ? '메일 양식 수정' : '새 메일 양식 추가'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-400 mb-1">양식 이름</label>
                  <input
                    type="text"
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    placeholder="예: 정기 모니터링 방문(IMV) 일정 안내"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">카테고리</label>
                  <select
                    value={category}
                    onChange={e => setCategory(e.target.value)}
                    className="w-full h-[42px] bg-slate-950 border border-slate-700 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-blue-500"
                  >
                    {EMAIL_TEMPLATE_CATEGORIES.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">메일 제목 양식 (선택)</label>
                <input
                  type="text"
                  value={subject}
                  onChange={e => setSubject(e.target.value)}
                  placeholder="예: [{{과제명}}] {{기관명}} 모니터링 방문 일정 안내 ({{방문일}})"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-400">메일 본문</label>
                  <span className="text-[11px] text-indigo-300">
                    팁: {'{{기관명}}'}, {'{{담당자}}'} 처럼 쓰면 복사 전 자동 채우기 지원
                  </span>
                </div>
                <textarea
                  value={body}
                  onChange={e => setBody(e.target.value)}
                  placeholder="자주 사용하는 메일 본문을 붙여넣으세요..."
                  rows={10}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 leading-relaxed"
                  required
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={e => setIsPinned(e.target.checked)}
                  className="w-4 h-4 rounded bg-slate-900 border-slate-600 text-amber-500 focus:ring-amber-500"
                />
                <span className="text-xs font-semibold text-amber-300 flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  상단 고정 (자주 쓰는 양식 즐겨찾기)
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-sm font-medium hover:bg-slate-700 cursor-pointer"
                >
                  취소
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold shadow-lg shadow-blue-600/30 cursor-pointer"
                >
                  {editingTemplate ? '수정 저장' : '양식 저장'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
