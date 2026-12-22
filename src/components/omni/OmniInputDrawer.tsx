import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  CreditCard,
  Plus,
  ShieldCheck,
  Sparkles,
  Split,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import { useDopamineStage } from '../dopamine/DopamineStageProvider';
import { simulatePurchaseDecision } from '../../domain/creditDebitEngine';
import { buildSplitEditorSummary } from '../../domain/familyPoolViewHelpers';
import { addMonthsToMonthKey } from '../../domain/occurrenceProjection';
import {
  SplitPaymentEditor,
  type SplitPaymentDraftLeg,
} from './SplitPaymentEditor';
import {
  parseOmniInputText,
  type OmniEntryKind,
} from '../../domain/omniInputParser';
import {
  calculateShiftNetBreakdown,
  resolveEffectiveTaxRate,
} from '../../domain/taxShiftEngine';
import { resolveHouseholdPartners } from '../../domain/unifiedLedger';
import type {
  Cents,
  ISODate,
  PaymentMethod,
  PurchaseSplit,
  ShiftLifecycleStatus,
  ShiftType,
  ViewScope,
} from '../../types/finance';
import {
  formatBRL,
  parseBRLInput,
  safeAdd,
  safeSub,
  splitInstallmentCents,
} from '../../utils/currency';

type DrawerTab = 'expense' | 'income' | 'medical_shift' | 'transfer_pot';

interface SplitDraftRow {
  id: string;
  categoryId: string;
  rawAmount: string;
  paidForScope: ViewScope;
}

const PLACEHOLDER_BY_PROFILE = {
  medical_shift:
    'Ex: Mercado 185,40 crédito casal ou Plantão Santa Casa 2000 noturno',
  college_mode:
    'Ex: Bandejão 18,50 pix ou Livros 240,00 crédito 3x casal',
  individual_solo: 'Ex: Mercado 185,40 crédito 2x ou Salário 6500',
  couple_standard:
    'Ex: Mercado 240,50 crédito 2x 50/50 ou Salário 6500',
} as const;

function mapEntryKindToTab(kind?: OmniEntryKind): DrawerTab {
  if (kind === 'income') return 'income';
  if (kind === 'medical_shift') return 'medical_shift';
  if (kind === 'internal_transfer' || kind === 'pot_movement') {
    return 'transfer_pot';
  }
  return 'expense';
}

function defaultHoursForShiftType(type: ShiftType): number {
  switch (type) {
    case 'full_24h':
      return 24;
    case 'outpatient_procedure':
      return 6;
    case 'night_12h':
    case 'day_12h':
    default:
      return 12;
  }
}

export const OmniInputDrawer: React.FC = () => {
  const { state, snapshot } = useFinanceData();
  const { isOmniOpen, omniInitialKind, closeOmni, referenceDate, targetMonth } =
    useFinanceUI();
  const {
    addTransaction,
    addInstallmentPurchase,
    addMedicalShift,
    recordPotMovement,
  } = useFinanceActions();
  const { emitEvent } = useDopamineStage();

  const nlpInputRef = useRef<HTMLInputElement | null>(null);
  const { partnerA, partnerB } = useMemo(
    () => resolveHouseholdPartners(state.household),
    [state.household],
  );
  const isSolo = state.household.profileMode === 'individual_solo';
  const defaultAccount = useMemo(
    () =>
      state.accounts.find((a) => !a.isVaultAccount) ?? state.accounts[0],
    [state.accounts],
  );
  const nonVaultAccounts = useMemo(
    () => state.accounts.filter((a) => !a.isVaultAccount),
    [state.accounts],
  );
  const allAccounts = state.accounts;

  const knownHospitals = useMemo(() => {
    const names = new Set<string>();
    for (const shift of state.medicalShifts) {
      if (shift.hospitalName) names.add(shift.hospitalName);
    }
    return Array.from(names);
  }, [state.medicalShifts]);

  // Form State
  const [rawCommand, setRawCommand] = useState('');
  const [activeTab, setActiveTab] = useState<DrawerTab>('expense');
  const [showMoreTabs, setShowMoreTabs] = useState(false);

  const [description, setDescription] = useState('');
  const [rawAmount, setRawAmount] = useState('');
  const [categoryId, setCategoryId] = useState(
    state.categories[0]?.id ?? 'cat_food',
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [creditCardId, setCreditCardId] = useState<string>(
    state.creditCards[0]?.id ?? '',
  );
  const [accountId, setAccountId] = useState<string>(defaultAccount?.id ?? '');
  const [targetAccountId, setTargetAccountId] = useState<string>(
    allAccounts[1]?.id ?? allAccounts[0]?.id ?? '',
  );
  const [date, setDate] = useState<ISODate>(referenceDate);
  const [scope, setScope] = useState<ViewScope>(snapshot.effectiveScope);
  const [paidByUid, setPaidByUid] = useState<string>(partnerA?.uid ?? '');
  const [installmentCount, setInstallmentCount] = useState<number>(1);

  // PurchaseSplit State
  const [isSplitEnabled, setIsSplitEnabled] = useState(false);
  const [splitRows, setSplitRows] = useState<SplitDraftRow[]>([]);
  // Divisão entre bancos (splitPayments)
  const [isBankSplitEnabled, setIsBankSplitEnabled] = useState(false);
  const [bankSplitLegs, setBankSplitLegs] = useState<SplitPaymentDraftLeg[]>(
    [],
  );

  // Medical Shift State
  const [hospitalName, setHospitalName] = useState('');
  const [shiftType, setShiftType] = useState<ShiftType>('night_12h');
  const [shiftStatus, setShiftStatus] =
    useState<ShiftLifecycleStatus>('completed_pending');

  // Transfer / Pot Submode
  const [transferSubMode, setTransferSubMode] = useState<
    'account_transfer' | 'pot_contribution'
  >('account_transfer');
  const [targetPotId, setTargetPotId] = useState<string>(
    state.pots[0]?.id ?? '',
  );

  const [formError, setFormError] = useState<string | null>(null);

  // Reset form cleanly whenever drawer opens
  useEffect(() => {
    if (!isOmniOpen) return;
    setRawCommand('');
    setActiveTab(mapEntryKindToTab(omniInitialKind));
    setShowMoreTabs(omniInitialKind === 'medical_shift');
    setDescription('');
    setRawAmount('');
    setCategoryId(state.categories[0]?.id ?? 'cat_food');
    setPaymentMethod(state.creditCards.length > 0 ? 'pix' : 'debit');
    setCreditCardId(state.creditCards[0]?.id ?? '');
    setAccountId(defaultAccount?.id ?? '');
    setTargetAccountId(allAccounts[1]?.id ?? allAccounts[0]?.id ?? '');
    setDate(referenceDate);
    setScope(isSolo ? 'partnerA' : snapshot.effectiveScope);
    setPaidByUid(partnerA?.uid ?? '');
    setInstallmentCount(1);
    setIsSplitEnabled(false);
    setSplitRows([]);
    setIsBankSplitEnabled(false);
    setBankSplitLegs([]);
    setHospitalName(knownHospitals[0] ?? '');
    setShiftType('night_12h');
    setShiftStatus('completed_pending');
    setTransferSubMode(
      omniInitialKind === 'pot_movement'
        ? 'pot_contribution'
        : 'account_transfer',
    );
    setTargetPotId(state.pots[0]?.id ?? '');
    setFormError(null);

    const timer = window.setTimeout(() => {
      nlpInputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [
    isOmniOpen,
    omniInitialKind,
    referenceDate,
    isSolo,
    snapshot.effectiveScope,
    state.categories,
    state.creditCards,
    state.pots,
    defaultAccount?.id,
    allAccounts,
    partnerA?.uid,
    knownHospitals,
  ]);

  // Parser NLP em tempo real
  const parsedDraft = useMemo(
    () => parseOmniInputText(rawCommand, state, snapshot.effectiveScope),
    [rawCommand, state, snapshot.effectiveScope],
  );

  const handleCommandChange = (nextText: string) => {
    setRawCommand(nextText);
    setFormError(null);
    if (!nextText.trim()) return;

    const draft = parseOmniInputText(nextText, state, snapshot.effectiveScope);
    const nextTab = mapEntryKindToTab(draft.entryKind);
    setActiveTab(nextTab);
    if (nextTab === 'medical_shift') {
      setShowMoreTabs(true);
    }
    if (draft.entryKind === 'pot_movement') {
      setTransferSubMode('pot_contribution');
    } else if (draft.entryKind === 'internal_transfer') {
      setTransferSubMode('account_transfer');
    }

    if (draft.description) setDescription(draft.description);
    if (draft.amountCents > 0) {
      setRawAmount((draft.amountCents / 100).toFixed(2).replace('.', ','));
    }
    setCategoryId(draft.suggestedCategoryId);
    setPaymentMethod(draft.paymentMethod);
    if (draft.suggestedCreditCardId) {
      setCreditCardId(draft.suggestedCreditCardId);
    }
    if (draft.suggestedAccountId) {
      setAccountId(draft.suggestedAccountId);
    }
    setScope(isSolo ? 'partnerA' : draft.scope);
    setInstallmentCount(draft.installmentCount);
    if (draft.hospitalName) setHospitalName(draft.hospitalName);
    if (draft.shiftType) setShiftType(draft.shiftType);
  };

  const amountCents: Cents = useMemo(
    () => Math.max(0, parseBRLInput(rawAmount)),
    [rawAmount],
  );

  // Simulação em tempo real de parcelamento Nx + teto (CreditDebitEngine)
  const installmentPreview = useMemo(() => {
    if (
      activeTab !== 'expense' ||
      paymentMethod !== 'credit' ||
      installmentCount < 2 ||
      amountCents <= 0 ||
      !creditCardId
    ) {
      return null;
    }

    const slices = splitInstallmentCents(amountCents, installmentCount);
    const simulation = simulatePurchaseDecision({
      description: description || 'Nova compra',
      totalAmountCents: amountCents,
      installmentCount,
      creditCardId,
      cashDiscountPercent: 0,
      purchaseDate: date,
      targetMonth,
      scope: isSolo ? 'partnerA' : scope,
      household: state.household,
      creditCards: state.creditCards,
      installments: state.installments,
      monthlyNetIncomeBaseCents: snapshot.credit.monthlyNetIncomeBaseCents,
    });

    return {
      firstSliceCents: slices[0] ?? 0,
      simulation,
    };
  }, [
    activeTab,
    paymentMethod,
    installmentCount,
    amountCents,
    creditCardId,
    description,
    date,
    targetMonth,
    isSolo,
    scope,
    state.household,
    state.creditCards,
    state.installments,
    snapshot.credit.monthlyNetIncomeBaseCents,
  ]);

  // Prévia em tempo real de Plantão Médico (TaxShiftEngine)
  const shiftPreview = useMemo(() => {
    if (activeTab !== 'medical_shift') return null;
    const taxRate = resolveEffectiveTaxRate(state.household.settings);
    const hours = defaultHoursForShiftType(shiftType);
    return {
      taxRate,
      hours,
      breakdown: calculateShiftNetBreakdown({
        grossAmountCents: amountCents,
        durationHours: hours,
        taxRate,
      }),
    };
  }, [activeTab, state.household.settings, shiftType, amountCents]);

  // Cálculos de Rateio Misto (PurchaseSplit)
  const splitTotals = useMemo(() => {
    const allocatedCents = splitRows.reduce(
      (acc, row) => safeAdd(acc, Math.max(0, parseBRLInput(row.rawAmount))),
      0,
    );
    const remainingCents = safeSub(amountCents, allocatedCents);
    return {
      allocatedCents,
      remainingCents,
      isExactMatch:
        !isSplitEnabled ||
        (splitRows.length >= 2 && amountCents > 0 && remainingCents === 0),
    };
  }, [amountCents, isSplitEnabled, splitRows]);

  const handleToggleSplit = (enabled: boolean) => {
    setIsSplitEnabled(enabled);
    setFormError(null);
    if (enabled && splitRows.length === 0) {
      const halfA = amountCents > 0 ? Math.round(amountCents * 0.7) : 0;
      const halfB = amountCents > 0 ? safeSub(amountCents, halfA) : 0;
      const altCategory =
        state.categories.find((c) => c.id !== categoryId)?.id ?? categoryId;

      setSplitRows([
        {
          id: 'split_1',
          categoryId,
          rawAmount: halfA > 0 ? (halfA / 100).toFixed(2).replace('.', ',') : '',
          paidForScope: isSolo ? 'partnerA' : 'couple',
        },
        {
          id: 'split_2',
          categoryId: altCategory,
          rawAmount: halfB > 0 ? (halfB / 100).toFixed(2).replace('.', ',') : '',
          paidForScope: 'partnerA',
        },
      ]);
    }
  };

  // Divisão entre bancos (splitPayments)
  const validBankIds = useMemo(
    () => new Set(nonVaultAccounts.map((a) => a.id)),
    [nonVaultAccounts],
  );
  const canSplitByBank =
    nonVaultAccounts.length >= 2 &&
    (activeTab === 'income' ||
      (activeTab === 'expense' &&
        paymentMethod !== 'credit' &&
        installmentCount === 1));
  const effectiveBankSplit = canSplitByBank && isBankSplitEnabled;
  const bankSplitSummary = useMemo(
    () =>
      effectiveBankSplit
        ? buildSplitEditorSummary(
            amountCents,
            bankSplitLegs.map((l) => ({
              accountId: l.accountId,
              amountCents: Math.max(0, parseBRLInput(l.rawAmount)),
            })),
            validBankIds,
          )
        : null,
    [amountCents, bankSplitLegs, effectiveBankSplit, validBankIds],
  );
  const handleToggleBankSplit = () => {
    setFormError(null);
    const next = !isBankSplitEnabled;
    setIsBankSplitEnabled(next);
    if (next && bankSplitLegs.length === 0 && nonVaultAccounts.length >= 2) {
      const a0 = accountId || nonVaultAccounts[0].id;
      const a1 =
        nonVaultAccounts.find((a) => a.id !== a0)?.id ?? nonVaultAccounts[1].id;
      const halfA = amountCents > 0 ? Math.round(amountCents / 2) : 0;
      const halfB = amountCents > 0 ? safeSub(amountCents, halfA) : 0;
      setBankSplitLegs([
        {
          id: 'bank_leg_1',
          accountId: a0,
          rawAmount: halfA > 0 ? (halfA / 100).toFixed(2).replace('.', ',') : '',
        },
        {
          id: 'bank_leg_2',
          accountId: a1,
          rawAmount: halfB > 0 ? (halfB / 100).toFixed(2).replace('.', ',') : '',
        },
      ]);
    }
  };

  if (!isOmniOpen) return null;

  const canShowMedicalTab =
    snapshot.visibilityFlags.showMedicalModule || showMoreTabs;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (amountCents <= 0) {
      setFormError('Informe um valor maior que R$ 0,00.');
      return;
    }

    const effectiveScope: ViewScope = isSolo ? 'partnerA' : scope;

    if (activeTab === 'medical_shift') {
      const cleanHospital = hospitalName.trim();
      if (!cleanHospital) {
        setFormError('Informe o nome do hospital ou clínica.');
        return;
      }

      const [yStr, mStr, dStr] = date.split('-');
      const nextMonth = addMonthsToMonthKey(`${yStr}-${mStr}`, 1);
      const expectedPaymentDate: ISODate = `${nextMonth}-${dStr ?? '15'}`;

      addMedicalShift({
        hospitalName: cleanHospital,
        date,
        shiftType,
        durationHours: defaultHoursForShiftType(shiftType),
        grossAmountCents: amountCents,
        expectedPaymentDate,
        status: shiftStatus,
        doctorUid: paidByUid || partnerA?.uid || 'u_owner',
        deductionsOrGlosasCents: 0,
        targetAccountId:
          shiftStatus === 'paid_reconciled' ? accountId : undefined,
      });
      if (shiftStatus === 'paid_reconciled') {
        emitEvent('SHIFT_RECEIVED', {
          amountCents,
          label: cleanHospital,
          referenceDate,
        });
      } else {
        emitEvent('SHIFT_REGISTERED', {
          amountCents,
          label: cleanHospital,
          isPendingShift: true,
          referenceDate,
        });
      }
      closeOmni();
      return;
    }

    if (activeTab === 'transfer_pot') {
      if (transferSubMode === 'account_transfer') {
        if (!accountId || !targetAccountId || accountId === targetAccountId) {
          setFormError(
            'Selecione contas de origem e destino diferentes para a transferência.',
          );
          return;
        }
        addTransaction({
          type: 'internal_transfer',
          description: description.trim() || 'Transferência entre contas',
          amountCents,
          date,
          categoryId: state.categories[0]?.id ?? 'cat_moradia',
          paymentMethod: 'transfer',
          accountId,
          targetAccountId,
          paidByUid: paidByUid || partnerA?.uid || 'u_owner',
          scope: effectiveScope,
          isSettled: true,
          triageStatus: 'verified',
          importedFrom: rawCommand.trim() ? 'nlp' : 'manual',
        });
        closeOmni();
        return;
      }

      if (!targetPotId) {
        setFormError('Selecione o pote de destino nos 3 Potes.');
        return;
      }

      recordPotMovement({
        potId: targetPotId,
        type: 'contribution',
        amountCents,
        date,
        linkedAccountId: accountId || undefined,
        justification: description.trim() || 'Aporte rápido via Omni-Input',
      });
      emitEvent('QUICK_LOG_ADDED', {
        amountCents,
        label: description.trim() || 'Aporte nos Potes',
        referenceDate,
      });
      closeOmni();
      return;
    }

    if (activeTab === 'income') {
      if (effectiveBankSplit && bankSplitSummary && !bankSplitSummary.isBalanced) {
        setFormError(bankSplitSummary.statusLabel);
        return;
      }
      addTransaction({
        type: 'income',
        description: description.trim() || 'Receita',
        amountCents,
        date,
        categoryId,
        paymentMethod: paymentMethod === 'credit' ? 'pix' : paymentMethod,
        accountId:
          effectiveBankSplit && bankSplitSummary?.normalizedLegs[0]
            ? bankSplitSummary.normalizedLegs[0].accountId
            : accountId || defaultAccount?.id,
        ...(effectiveBankSplit && bankSplitSummary?.isBalanced
          ? { splitPayments: bankSplitSummary.normalizedLegs }
          : {}),
        paidByUid: paidByUid || partnerA?.uid || 'u_owner',
        scope: effectiveScope,
        isSettled: true,
        triageStatus: 'verified',
        importedFrom: rawCommand.trim() ? 'nlp' : 'manual',
      });
      emitEvent('QUICK_LOG_ADDED', {
        amountCents,
        label: description.trim() || 'Receita',
        referenceDate,
      });
      closeOmni();
      return;
    }

    // Aba Despesa / Parcelado
    const cleanDesc = description.trim() || 'Despesa';

    if (
      paymentMethod === 'credit' &&
      installmentCount >= 2 &&
      !isSplitEnabled
    ) {
      if (!creditCardId) {
        setFormError('Selecione um cartão de crédito para o parcelamento.');
        return;
      }
      addInstallmentPurchase({
        description: cleanDesc,
        totalAmountCents: amountCents,
        installmentCount,
        purchaseDate: date,
        creditCardId,
        categoryId,
        paidByUid: paidByUid || partnerA?.uid || 'u_owner',
        scope: effectiveScope,
      });
      emitEvent('QUICK_LOG_ADDED', {
        amountCents,
        label: cleanDesc,
        referenceDate,
      });
      closeOmni();
      return;
    }

    let builtSplits: PurchaseSplit[] | undefined;
    if (isSplitEnabled) {
      if (!splitTotals.isExactMatch) {
        setFormError(
          `Ajuste os valores da divisão por categoria até zerar a diferença (${formatBRL(splitTotals.remainingCents)}).`,
        );
        return;
      }
      builtSplits = splitRows.map((row, idx) => ({
        id: `sp_${idx}_${Date.now()}`,
        categoryId: row.categoryId,
        amountCents: Math.max(0, parseBRLInput(row.rawAmount)),
        paidForScope: isSolo ? 'partnerA' : row.paidForScope,
      }));
    }

    if (paymentMethod === 'credit' && !creditCardId) {
      setFormError('Cadastre ou selecione um cartão de crédito.');
      return;
    }
    if (effectiveBankSplit && bankSplitSummary && !bankSplitSummary.isBalanced) {
      setFormError(bankSplitSummary.statusLabel);
      return;
    }

    addTransaction({
      type: 'expense',
      description: cleanDesc,
      amountCents,
      date,
      categoryId: builtSplits?.[0]?.categoryId ?? categoryId,
      paymentMethod,
      accountId:
        paymentMethod === 'credit'
          ? undefined
          : effectiveBankSplit && bankSplitSummary?.normalizedLegs[0]
            ? bankSplitSummary.normalizedLegs[0].accountId
            : accountId || defaultAccount?.id,
      ...(effectiveBankSplit && bankSplitSummary?.isBalanced
        ? { splitPayments: bankSplitSummary.normalizedLegs }
        : {}),
      creditCardId: paymentMethod === 'credit' ? creditCardId : undefined,
      paidByUid: paidByUid || partnerA?.uid || 'u_owner',
      scope: effectiveScope,
      splits: builtSplits,
      isSettled: paymentMethod !== 'credit',
      triageStatus: 'verified',
      importedFrom: rawCommand.trim() ? 'nlp' : 'manual',
    });
    emitEvent('QUICK_LOG_ADDED', {
      amountCents,
      label: cleanDesc,
      referenceDate,
    });
    closeOmni();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="omni-drawer-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
    >
      <div
        className="fixed inset-0"
        onClick={closeOmni}
        aria-hidden="true"
      />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full sm:max-w-xl max-h-[90vh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl"
      >
        {/* Cabeçalho Fixo */}
        <div className="px-5 sm:px-6 pt-5 pb-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-[var(--pop-pink)] text-[#141518] flex items-center justify-center shrink-0">
              <Plus className="w-5 h-5 stroke-[2.5]" />
            </span>
            <div>
              <h2
                id="omni-drawer-title"
                className="font-editorial text-lg sm:text-xl font-bold text-[var(--text-primary)]"
              >
                Omni-Input Rápido
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Digite em português natural ou preencha abaixo em até 3 cliques
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeOmni}
            aria-label="Fechar Omni-Input"
            className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corpo Rolável */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">

        {/* Campo Inteligente de Linguagem Natural */}
        <div className="space-y-2.5">
          <label
            htmlFor="omni-nlp-input"
            className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--pop-pink)]" />
            <span>Comando Rápido</span>
          </label>
          <input
            ref={nlpInputRef}
            id="omni-nlp-input"
            type="text"
            value={rawCommand}
            onChange={(e) => handleCommandChange(e.target.value)}
            placeholder={
              PLACEHOLDER_BY_PROFILE[state.household.profileMode]
            }
            className="w-full min-h-[52px] px-4 rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] text-sm sm:text-base font-medium text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--pop-pink)]"
          />

          {rawCommand.trim().length > 0 &&
            parsedDraft.confidenceTags.length > 0 && (
              <div
                aria-label="Reconhecimento em tempo real"
                className="flex flex-wrap items-center gap-1.5"
              >
                {parsedDraft.confidenceTags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--pop-lime)] text-[#141518]"
                  >
                    {tag}
                  </span>
                ))}
                {parsedDraft.amountCents > 0 && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold tabular-nums bg-[var(--pop-cobalt)] text-white">
                    {formatBRL(parsedDraft.amountCents)}
                  </span>
                )}
              </div>
            )}
        </div>

        {/* Abas de Modo de Lançamento */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => setActiveTab('expense')}
            className={`flex-1 min-h-[38px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'expense'
                ? 'bg-[var(--pop-lime)] text-[#141518]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Despesa / Parcelado
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('income')}
            className={`flex-1 min-h-[38px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'income'
                ? 'bg-[var(--pop-emerald)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Receita
          </button>

          {canShowMedicalTab ? (
            <button
              type="button"
              onClick={() => setActiveTab('medical_shift')}
              className={`flex-1 min-h-[38px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                activeTab === 'medical_shift'
                  ? 'bg-[var(--pop-violet)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Stethoscope className="w-3.5 h-3.5" />
              <span>Plantão Médico</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => setActiveTab('transfer_pot')}
            className={`flex-1 min-h-[38px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
              activeTab === 'transfer_pot'
                ? 'bg-[var(--pop-cobalt)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Transferência / Pote</span>
          </button>

          {!canShowMedicalTab && (
            <button
              type="button"
              onClick={() => {
                setShowMoreTabs(true);
                setActiveTab('medical_shift');
              }}
              className="min-h-[38px] px-2.5 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
            >
              + Mais opções
            </button>
          )}
        </div>

        {/* Campos Principais */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {activeTab === 'medical_shift' ? (
            <div className="sm:col-span-2 space-y-1.5">
              <label
                htmlFor="omni-hospital"
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                Hospital ou Clínica
              </label>
              <input
                id="omni-hospital"
                list="junto-hospitals-list"
                type="text"
                value={hospitalName}
                onChange={(e) => setHospitalName(e.target.value)}
                placeholder="Ex: Hospital São Lucas"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
              />
              <datalist id="junto-hospitals-list">
                {knownHospitals.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>
          ) : (
            <div className="sm:col-span-2 space-y-1.5">
              <label
                htmlFor="omni-description"
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                Descrição
              </label>
              <input
                id="omni-description"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  activeTab === 'income'
                    ? 'Ex: Salário, Plantão extra, Reembolso'
                    : activeTab === 'transfer_pot'
                      ? 'Ex: Reserva para o Escudo'
                      : 'Ex: Supermercado, Farmácia, Notebook'
                }
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
              />
            </div>
          )}

          {/* Valor Monetário */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="omni-amount"
                className="text-xs font-semibold text-[var(--text-secondary)]"
              >
                {activeTab === 'medical_shift'
                  ? 'Valor Bruto (R$)'
                  : 'Valor (R$)'}
              </label>
              <span className="text-xs font-bold text-[var(--pop-emerald)] tabular-nums">
                {formatBRL(amountCents)}
              </span>
            </div>
            <input
              id="omni-amount"
              type="text"
              inputMode="decimal"
              value={rawAmount}
              onChange={(e) => setRawAmount(e.target.value)}
              placeholder="0,00"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-base font-bold tabular-nums text-[var(--text-primary)]"
            />
          </div>

          {/* Data */}
          <div className="space-y-1.5">
            <label
              htmlFor="omni-date"
              className="block text-xs font-semibold text-[var(--text-secondary)]"
            >
              Data
            </label>
            <input
              id="omni-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm tabular-nums text-[var(--text-primary)]"
            />
          </div>
        </div>

        {/* Controles específicos: PLANTÃO MÉDICO */}
        {activeTab === 'medical_shift' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="omni-shift-type"
                  className="block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Tipo de Plantão
                </label>
                <select
                  id="omni-shift-type"
                  value={shiftType}
                  onChange={(e) => setShiftType(e.target.value as ShiftType)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                >
                  <option value="day_12h">12h Diurno</option>
                  <option value="night_12h">12h Noturno</option>
                  <option value="full_24h">24h Completo</option>
                  <option value="outpatient_procedure">
                    Ambulatório / Procedimento
                  </option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="omni-shift-status"
                  className="block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Situação do Repasse
                </label>
                <select
                  id="omni-shift-status"
                  value={shiftStatus}
                  onChange={(e) =>
                    setShiftStatus(e.target.value as ShiftLifecycleStatus)
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                >
                  <option value="scheduled">Agendado</option>
                  <option value="completed_pending">
                    Realizado — A Receber
                  </option>
                  <option value="paid_reconciled">Já Recebido (Caixa)</option>
                </select>
              </div>
            </div>

            {shiftStatus === 'paid_reconciled' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="omni-shift-account"
                  className="block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Conta Creditada
                </label>
                <select
                  id="omni-shift-account"
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                >
                  {nonVaultAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {shiftPreview && amountCents > 0 && (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5 grid grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-[var(--text-secondary)] block">
                    Imposto ({(shiftPreview.taxRate * 100).toFixed(1).replace('.', ',')}%)
                  </span>
                  <strong className="text-sm font-bold text-[var(--pop-marigold)] tabular-nums">
                    {formatBRL(shiftPreview.breakdown.taxReservedCents)}
                  </strong>
                </div>
                <div>
                  <span className="text-[var(--text-secondary)] block">
                    Líquido Estimado
                  </span>
                  <strong className="text-sm font-bold text-[var(--pop-emerald)] tabular-nums">
                    {formatBRL(shiftPreview.breakdown.netAmountCents)}
                  </strong>
                </div>
                <div>
                  <span className="text-[var(--text-secondary)] block">
                    Valor / Hora
                  </span>
                  <strong className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                    {formatBRL(shiftPreview.breakdown.netHourlyRateCents)}/h
                  </strong>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Controles específicos: TRANSFERÊNCIA / POTE */}
        {activeTab === 'transfer_pot' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTransferSubMode('account_transfer')}
                className={`flex-1 min-h-[40px] px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  transferSubMode === 'account_transfer'
                    ? 'bg-[var(--pop-cobalt)] text-white border-transparent'
                    : 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                }`}
              >
                Entre Contas
              </button>
              <button
                type="button"
                onClick={() => setTransferSubMode('pot_contribution')}
                className={`flex-1 min-h-[40px] px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  transferSubMode === 'pot_contribution'
                    ? 'bg-[var(--pop-violet)] text-white border-transparent'
                    : 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                }`}
              >
                Guardar nos 3 Potes
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="omni-from-acc"
                  className="block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Conta de Origem
                </label>
                <select
                  id="omni-from-acc"
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                >
                  {allAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({formatBRL(acc.currentBalanceCents)})
                    </option>
                  ))}
                </select>
              </div>

              {transferSubMode === 'account_transfer' ? (
                <div className="space-y-1.5">
                  <label
                    htmlFor="omni-to-acc"
                    className="block text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Conta de Destino
                  </label>
                  <select
                    id="omni-to-acc"
                    value={targetAccountId}
                    onChange={(e) => setTargetAccountId(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                  >
                    {allAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({formatBRL(acc.currentBalanceCents)})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label
                    htmlFor="omni-to-pot"
                    className="block text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Pote de Destino
                  </label>
                  <select
                    id="omni-to-pot"
                    value={targetPotId}
                    onChange={(e) => setTargetPotId(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                  >
                    {state.pots.map((pot) => (
                      <option key={pot.id} value={pot.id}>
                        {pot.name} ({formatBRL(pot.balanceCents)})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3 flex items-center gap-2.5 text-xs text-[var(--text-secondary)]">
              <ShieldCheck className="w-4 h-4 text-[var(--pop-cobalt)] shrink-0" />
              <span>
                Não altera o gasto do mês (soma zero entre seus saldos e potes).
              </span>
            </div>
          </div>
        )}

        {/* Controles específicos: DESPESA / PARCELADO / RECEITA */}
        {(activeTab === 'expense' || activeTab === 'income') && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Categoria */}
              <div className="space-y-1.5">
                <label
                  htmlFor="omni-category"
                  className="block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Categoria
                </label>
                <select
                  id="omni-category"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                >
                  {state.categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Meio de pagamento */}
              <div className="space-y-1.5">
                <label
                  htmlFor="omni-payment-method"
                  className="block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Meio de Pagamento
                </label>
                <select
                  id="omni-payment-method"
                  value={paymentMethod}
                  onChange={(e) => {
                    const next = e.target.value as PaymentMethod;
                    setPaymentMethod(next);
                    if (next !== 'credit') {
                      setInstallmentCount(1);
                    }
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                >
                  <option value="pix">Pix</option>
                  <option value="debit">Débito</option>
                  {activeTab === 'expense' && state.creditCards.length > 0 && (
                    <option value="credit">Cartão de Crédito</option>
                  )}
                  <option value="transfer">Transferência</option>
                  <option value="boleto">Boleto</option>
                  <option value="cash">Dinheiro</option>
                </select>
              </div>

              {/* Conta ou Cartão */}
              {paymentMethod === 'credit' && activeTab === 'expense' ? (
                <div className="space-y-1.5">
                  <label
                    htmlFor="omni-card"
                    className="block text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Cartão de Crédito
                  </label>
                  <select
                    id="omni-card"
                    value={creditCardId}
                    onChange={(e) => setCreditCardId(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                  >
                    {state.creditCards.map((card) => (
                      <option key={card.id} value={card.id}>
                        {card.name}
                        {card.lastFourDigits ? ` •••• ${card.lastFourDigits}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              ) : !effectiveBankSplit ? (
                <div className="space-y-1.5">
                  <label
                    htmlFor="omni-account"
                    className="block text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Conta Bancária
                  </label>
                  <select
                    id="omni-account"
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                  >
                    {nonVaultAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              {/* Parcelamento 1x a 24x */}
              {activeTab === 'expense' &&
                paymentMethod === 'credit' &&
                !isSplitEnabled && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="omni-installments"
                      className="block text-xs font-semibold text-[var(--text-secondary)]"
                    >
                      Parcelamento (1x a 24x)
                    </label>
                    <select
                      id="omni-installments"
                      value={installmentCount}
                      onChange={(e) =>
                        setInstallmentCount(Number.parseInt(e.target.value, 10))
                      }
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm tabular-nums text-[var(--text-primary)]"
                    >
                      {Array.from({ length: 24 }, (_, idx) => idx + 1).map(
                        (n) => (
                          <option key={n} value={n}>
                            {n === 1 ? 'À vista (1x)' : `${n}x no cartão`}
                          </option>
                        ),
                      )}
                    </select>
                  </div>
                )}
            </div>

            {/* Simulação instantânea de parcelamento e Teto */}
            {installmentPreview && (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                    <CreditCard className="w-4 h-4 text-[var(--pop-cobalt)]" />
                    <span className="tabular-nums">
                      {installmentCount}x de{' '}
                      {formatBRL(installmentPreview.firstSliceCents)}
                    </span>
                  </span>
                  <span
                    className={`text-xs font-bold ${
                      installmentPreview.simulation.verdict === 'blocked'
                        ? 'text-[var(--pop-coral)]'
                        : installmentPreview.simulation.verdict === 'warning'
                          ? 'text-[var(--pop-marigold)]'
                          : 'text-[var(--pop-emerald)]'
                    }`}
                  >
                    {installmentPreview.simulation.verdict === 'blocked'
                      ? 'Ultrapassa Teto'
                      : installmentPreview.simulation.verdict === 'warning'
                        ? 'Perto do Teto'
                        : 'Cabe no Teto'}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-snug">
                  {installmentPreview.simulation.humanHeadline} (máx.{' '}
                  <span className="tabular-nums font-semibold">
                    {installmentPreview.simulation.maxProjectedCommitmentPercent
                      .toFixed(1)
                      .replace('.', ',')}
                    %
                  </span>{' '}
                  vs. teto de {installmentPreview.simulation.capPercent}%).
                </p>
              </div>
            )}

            {/* Escopo (Oculto em individual_solo) */}
            {!isSolo && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-[var(--text-secondary)]">
                    Divisão / Escopo
                  </span>
                  <div
                    role="group"
                    aria-label="Escopo do lançamento"
                    className="flex items-center p-1 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]"
                  >
                    {(
                      [
                        { value: 'couple', label: 'Casal' },
                        {
                          value: 'partnerA',
                          label: partnerA?.name.split(' ')[0] ?? 'Parceiro A',
                        },
                        {
                          value: 'partnerB',
                          label: partnerB?.name.split(' ')[0] ?? 'Parceiro B',
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setScope(opt.value)}
                        aria-pressed={scope === opt.value}
                        className={`flex-1 min-h-[36px] px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          scope === opt.value
                            ? 'bg-[var(--pop-lime)] text-[#141518]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {partnerB && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="omni-paid-by"
                      className="block text-xs font-semibold text-[var(--text-secondary)]"
                    >
                      Quem pagou / recebeu
                    </label>
                    <select
                      id="omni-paid-by"
                      value={paidByUid}
                      onChange={(e) => setPaidByUid(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                    >
                      {partnerA && (
                        <option value={partnerA.uid}>{partnerA.name}</option>
                      )}
                      {partnerB && (
                        <option value={partnerB.uid}>{partnerB.name}</option>
                      )}
                    </select>
                  </div>
                )}
              </div>
            )}

            {/* Toggle Divisão entre bancos (splitPayments) */}
            {canSplitByBank && (
              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  onClick={handleToggleBankSplit}
                  aria-pressed={effectiveBankSplit}
                  data-testid="omni-bank-split-toggle"
                  className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                    effectiveBankSplit
                      ? 'bg-[var(--pop-cobalt)] text-white border-transparent'
                      : 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                  }`}
                >
                  <Split className="w-4 h-4" />
                  <span>
                    {activeTab === 'income'
                      ? 'Entrou em mais de um banco?'
                      : 'Saiu de mais de um banco?'}
                  </span>
                </button>

                {effectiveBankSplit && (
                  <SplitPaymentEditor
                    totalAmountCents={amountCents}
                    accounts={nonVaultAccounts}
                    legs={bankSplitLegs}
                    modeLabel={activeTab === 'income' ? 'income' : 'expense'}
                    onChange={setBankSplitLegs}
                  />
                )}
              </div>
            )}

            {/* Toggle Divisão por categoria (PurchaseSplit) */}
            {activeTab === 'expense' && installmentCount === 1 && (
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleSplit(!isSplitEnabled)}
                    aria-pressed={isSplitEnabled}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                      isSplitEnabled
                        ? 'bg-[var(--pop-pink)] text-[#141518] border-transparent'
                        : 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                    }`}
                  >
                    <Split className="w-4 h-4" />
                    <span>Dividir compra por categorias</span>
                  </button>

                  {isSplitEnabled && (
                    <span
                      className={`text-xs font-bold tabular-nums ${
                        splitTotals.remainingCents === 0 && amountCents > 0
                          ? 'text-[var(--pop-emerald)]'
                          : 'text-[var(--pop-coral)]'
                      }`}
                    >
                      Restante: {formatBRL(splitTotals.remainingCents)}
                    </span>
                  )}
                </div>

                {isSplitEnabled && (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5 space-y-2.5">
                    {splitRows.map((row, idx) => (
                      <div
                        key={row.id}
                        className="grid grid-cols-12 gap-2 items-center"
                      >
                        <select
                          aria-label={`Categoria da parcela ${idx + 1}`}
                          value={row.categoryId}
                          onChange={(e) =>
                            setSplitRows((prev) =>
                              prev.map((r) =>
                                r.id === row.id
                                  ? { ...r, categoryId: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          className="col-span-5 min-h-[38px] px-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
                        >
                          {state.categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>

                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label={`Valor do item ${idx + 1}`}
                          value={row.rawAmount}
                          onChange={(e) =>
                            setSplitRows((prev) =>
                              prev.map((r) =>
                                r.id === row.id
                                  ? { ...r, rawAmount: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          placeholder="0,00"
                          className="col-span-3 min-h-[38px] px-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
                        />

                        {!isSolo && (
                          <select
                            aria-label={`Escopo do item ${idx + 1}`}
                            value={row.paidForScope}
                            onChange={(e) =>
                              setSplitRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? {
                                        ...r,
                                        paidForScope: e.target
                                          .value as ViewScope,
                                      }
                                    : r,
                                ),
                              )
                            }
                            className="col-span-3 min-h-[38px] px-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
                          >
                            <option value="couple">Casal</option>
                            <option value="partnerA">
                              {partnerA?.name.split(' ')[0] ?? 'Parceiro A'}
                            </option>
                            <option value="partnerB">
                              {partnerB?.name.split(' ')[0] ?? 'Parceiro B'}
                            </option>
                          </select>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            setSplitRows((prev) =>
                              prev.length > 2
                                ? prev.filter((r) => r.id !== row.id)
                                : prev,
                            )
                          }
                          disabled={splitRows.length <= 2}
                          aria-label={`Remover linha ${idx + 1}`}
                          className="col-span-1 min-h-[38px] inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--pop-coral)] disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={() =>
                        setSplitRows((prev) => [
                          ...prev,
                          {
                            id: `split_${Date.now()}`,
                            categoryId,
                            rawAmount: '',
                            paidForScope: isSolo ? 'partnerA' : 'couple',
                          },
                        ])
                      }
                      className="min-h-[34px] px-3 rounded-lg text-xs font-semibold text-[var(--pop-cobalt)] hover:bg-[var(--bg-surface)] transition-colors cursor-pointer"
                    >
                      + Adicionar linha de divisão
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {formError && (
          <p
            role="alert"
            className="rounded-xl border border-[var(--pop-coral)]/50 bg-[var(--pop-coral)]/10 px-3.5 py-2.5 text-xs font-semibold text-[var(--pop-coral)]"
          >
            {formError}
          </p>
        )}
        </div>

        {/* Rodapé Fixo de Confirmação */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={closeOmni}
            className="min-h-[44px] px-4 rounded-full bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-sm font-semibold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={
              (isSplitEnabled && !splitTotals.isExactMatch) ||
              Boolean(
                effectiveBankSplit &&
                  bankSplitSummary &&
                  !bankSplitSummary.isBalanced,
              )
            }
            className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] font-bold text-sm inline-flex items-center gap-2 hover:brightness-95 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {activeTab === 'medical_shift'
                ? 'Salvar Plantão'
                : activeTab === 'transfer_pot'
                  ? transferSubMode === 'pot_contribution'
                    ? 'Aportar no Pote'
                    : 'Registrar Transferência'
                  : installmentCount >= 2 && paymentMethod === 'credit'
                    ? `Parcelar em ${installmentCount}x`
                    : 'Confirmar Lançamento'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};
