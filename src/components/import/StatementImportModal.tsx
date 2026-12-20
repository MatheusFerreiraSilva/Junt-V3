import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  FileSpreadsheet,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import { useDopamineStage } from '../dopamine/DopamineStageProvider';
import {
  generateSampleStatementCSV,
  parseBankStatementFile,
  type ImportedStatementCandidate,
  type StatementImportPreview,
} from '../../domain/statementImportParser';
import { resolveHouseholdPartners } from '../../domain/unifiedLedger';
import type { ViewScope } from '../../types/finance';
import { formatBRL } from '../../utils/currency';

type ImportStep = 1 | 2;

export const StatementImportModal: React.FC = () => {
  const { state } = useFinanceData();
  const { isImportOpen, setImportOpen, viewScope, referenceDate } =
    useFinanceUI();
  const { importStatementCandidates } = useFinanceActions();
  const { emitEvent } = useDopamineStage();

  const isSolo = state.household.profileMode === 'individual_solo';
  const { partnerA, partnerB } = resolveHouseholdPartners(state.household);
  const firstOperAccountId =
    state.accounts.find((a) => !a.isVaultAccount)?.id ??
    state.accounts[0]?.id ??
    '';

  const [step, setStep] = useState<ImportStep>(1);
  const [fileName, setFileName] = useState<string | undefined>(undefined);
  const [rawContent, setRawContent] = useState('');
  const [destinationMode, setDestinationMode] = useState<'account' | 'card'>(
    'account',
  );
  const [targetAccountId, setTargetAccountId] =
    useState<string>(firstOperAccountId);
  const [targetCreditCardId, setTargetCreditCardId] = useState<string>(
    state.creditCards[0]?.id ?? '',
  );
  const [defaultScope, setDefaultScope] = useState<ViewScope>(
    isSolo ? 'partnerA' : viewScope,
  );
  const [preview, setPreview] = useState<StatementImportPreview | null>(null);
  const [candidates, setCandidates] = useState<ImportedStatementCandidate[]>(
    [],
  );
  const [convertInstallments, setConvertInstallments] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isImportOpen) return;
    setStep(1);
    setErrorMsg(null);
    setTargetAccountId(firstOperAccountId);
    setTargetCreditCardId(state.creditCards[0]?.id ?? '');
    setDefaultScope(isSolo ? 'partnerA' : viewScope);
  }, [
    isImportOpen,
    firstOperAccountId,
    state.creditCards,
    isSolo,
    viewScope,
  ]);

  const effectiveCardId =
    destinationMode === 'card' && targetCreditCardId
      ? targetCreditCardId
      : undefined;
  const effectiveAccId =
    destinationMode === 'account' ? targetAccountId : firstOperAccountId;

  const selectedCount = useMemo(
    () => candidates.filter((c) => c.selected).length,
    [candidates],
  );
  const duplicateCount = useMemo(
    () => candidates.filter((c) => c.isDuplicate).length,
    [candidates],
  );
  const hasInstallments = useMemo(
    () => candidates.some((c) => Boolean(c.installmentInfo)),
    [candidates],
  );

  if (!isImportOpen) return null;

  const runParseAndAdvance = (contentToParse: string, name?: string) => {
    setErrorMsg(null);
    const parsed = parseBankStatementFile({
      fileName: name,
      content: contentToParse,
      state,
      targetAccountId: effectiveAccId,
      targetCreditCardId: effectiveCardId,
      defaultScope: isSolo ? 'partnerA' : defaultScope,
      fallbackDate: referenceDate,
    });

    if (parsed.candidates.length === 0) {
      setErrorMsg(
        parsed.warnings[0] ??
          'Não foi possível identificar lançamentos neste texto ou arquivo.',
      );
      return;
    }

    setPreview(parsed);
    setCandidates(parsed.candidates);
    setStep(2);
  };

  const handleFilePicked = async (file: File) => {
    try {
      const text = await file.text();
      setFileName(file.name);
      setRawContent(text);
      runParseAndAdvance(text, file.name);
    } catch {
      setErrorMsg('Não foi possível ler o arquivo selecionado.');
    }
  };

  const handleUseSampleCSV = () => {
    const csv = generateSampleStatementCSV(state.household.profileMode);
    const sampleName = `extrato-exemplo-${state.household.profileMode}.csv`;
    setFileName(sampleName);
    setRawContent(csv);
    runParseAndAdvance(csv, sampleName);
  };

  const handleToggleCandidate = (id: string) => {
    setCandidates((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, selected: !item.selected } : item,
      ),
    );
  };

  const handleChangeCandidateCategory = (id: string, categoryId: string) => {
    setCandidates((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, suggestedCategoryId: categoryId } : item,
      ),
    );
  };

  const handleChangeCandidateType = (
    id: string,
    type: ImportedStatementCandidate['type'],
  ) => {
    setCandidates((prev) =>
      prev.map((item) => (item.id === id ? { ...item, type } : item)),
    );
  };

  const handleConfirmImport = () => {
    if (selectedCount === 0 || !preview) return;
    importStatementCandidates({
      candidates,
      format: preview.format,
      targetAccountId: effectiveAccId,
      targetCreditCardId: effectiveCardId ?? state.creditCards[0]?.id,
      convertInstallmentsToSinglePurchase: convertInstallments,
    });
    const blockedDuplicates = candidates.filter(
      (c) => c.isDuplicate && !c.selected,
    ).length;
    const summaryLabel =
      blockedDuplicates > 0
        ? `${selectedCount} lançamentos organizados · ${blockedDuplicates} repetidos barrados`
        : `${selectedCount} lançamentos organizados no seu mês`;
    emitEvent('BANK_RECONCILED', {
      entityId: `import_${preview.format}_${fileName ?? 'extrato'}`,
      label: summaryLabel,
      referenceDate,
    });
    setImportOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="statement-import-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-3xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-[var(--pop-lime)] text-[#141518] inline-flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2
                id="statement-import-title"
                className="font-editorial text-lg font-bold text-[var(--text-primary)] truncate"
              >
                Importar Extrato ou Fatura (CSV / OFX)
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {step === 1
                  ? 'Etapa 1 de 2 · Carregue o arquivo ou teste com extrato exemplo'
                  : 'Etapa 2 de 2 · Revise categorias e duplicidades bloqueadas'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setImportOpen(false)}
            aria-label="Fechar importação de extrato"
            className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {step === 1 && (
            <>
              {/* Dropzone & Exemplo */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleFilePicked(file);
                }}
                className={`rounded-3xl border-2 border-dashed p-5 text-center space-y-3 transition-colors ${
                  isDragging
                    ? 'border-[var(--pop-lime)] bg-[var(--pop-lime)]/10'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface-elevated)]/60'
                }`}
              >
                <div className="flex justify-center">
                  <Upload className="w-7 h-7 text-[var(--pop-cobalt)]" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    Arraste seu extrato bancário ou fatura (.csv, .ofx, .txt)
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Compatível com Nubank, Inter, Itaú, Bradesco, XP e C6 — tudo processado localmente no seu navegador.
                  </p>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.ofx,.txt,.json"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFilePicked(f);
                    e.target.value = '';
                  }}
                  className="hidden"
                  aria-label="Selecionar arquivo de extrato CSV ou OFX"
                />

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] hover:border-[var(--pop-lime)] cursor-pointer inline-flex items-center gap-2"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Escolher Arquivo</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleUseSampleCSV}
                    data-testid="use-sample-csv-button"
                    className="min-h-[42px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold cursor-pointer inline-flex items-center gap-2 hover:brightness-105"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Testar com Extrato CSV de Exemplo</span>
                  </button>
                </div>
              </div>

              {/* Conta / Cartão Destino e Escopo */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bento-subcard p-4 space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    Destino dos Lançamentos
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDestinationMode('account')}
                      aria-pressed={destinationMode === 'account'}
                      className={`flex-1 min-h-[36px] rounded-full text-xs font-bold border cursor-pointer ${
                        destinationMode === 'account'
                          ? 'bg-[var(--pop-cobalt)] text-white border-[var(--pop-cobalt)]'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                      }`}
                    >
                      Conta Bancária
                    </button>
                    {state.creditCards.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setDestinationMode('card')}
                        aria-pressed={destinationMode === 'card'}
                        className={`flex-1 min-h-[36px] rounded-full text-xs font-bold border cursor-pointer ${
                          destinationMode === 'card'
                            ? 'bg-[var(--pop-violet)] text-white border-[var(--pop-violet)]'
                            : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                        }`}
                      >
                        Fatura de Cartão
                      </button>
                    )}
                  </div>

                  {destinationMode === 'account' ? (
                    <select
                      aria-label="Conta bancária de destino"
                      value={targetAccountId}
                      onChange={(e) => setTargetAccountId(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      {state.accounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} ({acc.institution})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      aria-label="Cartão de crédito de destino"
                      value={targetCreditCardId}
                      onChange={(e) => setTargetCreditCardId(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      {state.creditCards.map((card) => (
                        <option key={card.id} value={card.id}>
                          {card.name}
                          {card.lastFourDigits ? ` •••• ${card.lastFourDigits}` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="bento-subcard p-4 space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    Escopo Padrão
                  </p>
                  {isSolo ? (
                    <p className="text-xs text-[var(--text-secondary)] pt-1">
                      Perfil Individual Solo ativo — lançamentos entram diretamente no seu espaço ({partnerA?.name ?? 'Você'}).
                    </p>
                  ) : (
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'couple', label: 'Casal' },
                          {
                            id: 'partnerA',
                            label: partnerA?.name.split(' ')[0] ?? 'Parceiro A',
                          },
                          {
                            id: 'partnerB',
                            label: partnerB?.name.split(' ')[0] ?? 'Parceiro B',
                          },
                        ] as Array<{ id: ViewScope; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setDefaultScope(opt.id)}
                          aria-pressed={defaultScope === opt.id}
                          className={`min-h-[38px] px-2 rounded-xl text-xs font-bold border cursor-pointer truncate ${
                            defaultScope === opt.id
                              ? 'bg-[var(--pop-lime)] text-[#141518] border-black/15'
                              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Colar texto manualmente */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-[var(--text-secondary)]">
                  Ou cole linhas de CSV / OFX manualmente:
                </label>
                <textarea
                  rows={4}
                  value={rawContent}
                  onChange={(e) => setRawContent(e.target.value)}
                  placeholder="Ex.: 12/12/2026;PADARIA ESTACAO;-42,90"
                  className="w-full rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] p-3 text-xs font-mono text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60"
                />
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-2xl bg-[var(--pop-coral)]/15 border border-[var(--pop-coral)]/40 px-4 py-3 text-xs font-semibold text-[var(--pop-coral)] flex items-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </>
          )}

          {step === 2 && preview && (
            <>
              {/* Faixa de Resumo & Deduplicação */}
              <div className="bento-subcard p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold tabular-nums">
                  <span className="px-3 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                    {preview.totalLines} linhas lidas
                  </span>
                  <span className="px-3 py-1 rounded-full bg-[var(--pop-emerald)]/15 border border-[var(--pop-emerald)]/35 text-[var(--text-emerald)]">
                    {selectedCount} selecionadas
                  </span>
                  <span
                    data-testid="import-duplicate-summary"
                    className={`px-3 py-1 rounded-full border ${
                      duplicateCount > 0
                        ? 'bg-[var(--pop-coral)]/15 border-[var(--pop-coral)]/40 text-[var(--pop-coral)]'
                        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {duplicateCount}{' '}
                    {duplicateCount === 1
                      ? 'duplicidade bloqueada automaticamente'
                      : 'duplicidades bloqueadas automaticamente'}
                  </span>
                </div>

                {fileName && (
                  <span className="text-[11px] font-semibold text-[var(--text-secondary)] truncate max-w-[220px]">
                    {fileName}
                  </span>
                )}
              </div>

              {hasInstallments && (
                <label className="bento-subcard px-4 py-3 flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={convertInstallments}
                    onChange={(e) => setConvertInstallments(e.target.checked)}
                    className="w-4 h-4 accent-[var(--pop-lime)] rounded"
                  />
                  <span className="text-xs text-[var(--text-secondary)]">
                    Converter parcelas identificadas (ex.: <strong className="text-[var(--text-primary)]">1/4</strong>) em <strong className="text-[var(--text-primary)]">Parcelamento Único</strong> no cartão para projeção dos próximos meses (Lei #5).
                  </span>
                </label>
              )}

              {/* Lista Revisável */}
              <ul className="space-y-2.5" data-testid="import-candidates-list">
                {candidates.map((item) => {
                  const amountColor =
                    item.type === 'income'
                      ? 'text-[var(--text-emerald)]'
                      : item.type === 'internal_transfer'
                        ? 'text-[var(--pop-cobalt)]'
                        : 'text-[var(--pop-coral)]';

                  return (
                    <li
                      key={item.id}
                      className={`rounded-2xl border p-3.5 transition-colors ${
                        item.isDuplicate
                          ? 'bg-[var(--pop-coral)]/5 border-[var(--pop-coral)]/35'
                          : item.selected
                            ? 'bg-[var(--bg-surface-elevated)] border-[var(--border-strong)]'
                            : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] opacity-65'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={item.selected}
                            aria-label={`Selecionar ${item.description}`}
                            onClick={() => handleToggleCandidate(item.id)}
                            className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer ${
                              item.selected
                                ? 'bg-[var(--pop-lime)] border-black/20 text-[#141518]'
                                : 'bg-[var(--bg-surface)] border-[var(--border-strong)] text-transparent'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>

                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] font-bold text-[var(--text-secondary)] tabular-nums">
                                {item.date.split('-').reverse().join('/')}
                              </span>
                              <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                                {item.description}
                              </span>
                              {item.installmentInfo && (
                                <span className="px-2 py-0.5 rounded-full bg-[var(--pop-violet)]/15 border border-[var(--pop-violet)]/35 text-[10px] font-bold text-[var(--pop-violet)] tabular-nums">
                                  Parc {item.installmentInfo.current}/{item.installmentInfo.total}
                                </span>
                              )}
                              {item.isDuplicate && (
                                <span
                                  data-testid="import-duplicate-badge"
                                  className="px-2.5 py-0.5 rounded-full bg-[var(--pop-coral)] text-white text-[10px] font-bold inline-flex items-center gap-1"
                                >
                                  <AlertTriangle className="w-3 h-3" />
                                  <span>Possível duplicidade já lançada</span>
                                </span>
                              )}
                            </div>

                            {item.duplicateReason && (
                              <p className="text-[11px] text-[var(--pop-coral)] font-medium">
                                {item.duplicateReason}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 sm:justify-end shrink-0">
                          <select
                            aria-label={`Tipo de ${item.description}`}
                            value={item.type}
                            onChange={(e) =>
                              handleChangeCandidateType(
                                item.id,
                                e.target.value as ImportedStatementCandidate['type'],
                              )
                            }
                            className="min-h-[34px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)]"
                          >
                            <option value="expense">Saída</option>
                            <option value="income">Entrada</option>
                            <option value="internal_transfer">Transferência</option>
                          </select>

                          <select
                            aria-label={`Categoria de ${item.description}`}
                            value={item.suggestedCategoryId}
                            onChange={(e) =>
                              handleChangeCandidateCategory(item.id, e.target.value)
                            }
                            className="min-h-[34px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)] max-w-[155px]"
                          >
                            {state.categories.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.name}
                              </option>
                            ))}
                          </select>

                          <span
                            className={`text-sm font-bold tabular-nums whitespace-nowrap min-w-[92px] text-right ${amountColor}`}
                          >
                            {item.type === 'income' ? '+' : item.type === 'expense' ? '-' : ''}
                            {formatBRL(item.amountCents)}
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3">
          {step === 1 ? (
            <>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-secondary)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!rawContent.trim()}
                onClick={() => runParseAndAdvance(rawContent, fileName)}
                className="min-h-[42px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                Analisar Extrato
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Trocar Arquivo</span>
              </button>

              <button
                type="button"
                disabled={selectedCount === 0}
                onClick={handleConfirmImport}
                data-testid="confirm-import-button"
                className="min-h-[42px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed tabular-nums"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  Importar {selectedCount}{' '}
                  {selectedCount === 1 ? 'Lançamento' : 'Lançamentos'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
