import type {
  SadhanaBlock,
  SadhanaPhase,
  SadhanaPhaseAlternative,
  SadhanaPhaseAlternativeRef,
  SadhanaPhaseSlot,
  SadhanaPractice,
} from '@/types';

export type NormalizedPhaseAlternative = {
  blockId: string;
  label?: string;
  description?: string;
};

function blocksById(blocks: readonly SadhanaBlock[]): Record<string, SadhanaBlock> {
  return Object.fromEntries(blocks.map((b) => [b.id, b]));
}

function phaseDisplayLabel(phase: Pick<SadhanaPhase, 'label' | 'title'>): string | undefined {
  return phase.label ?? phase.title;
}

type AudioFields = Pick<
  SadhanaPhase,
  'audioUrl' | 'startAudioUrl' | 'startingAudioUrl' | 'finishingAudioUrl'
>;

function pickMainAudioUrl(...sources: Array<AudioFields | undefined>): string | undefined {
  for (const s of sources) {
    if (!s) continue;
    if (s.audioUrl) return s.audioUrl;
    if (s.startAudioUrl) return s.startAudioUrl;
  }
  return undefined;
}

function pickStartingAudioUrl(...sources: Array<AudioFields | undefined>): string | undefined {
  for (const s of sources) {
    if (!s) continue;
    if (s.startingAudioUrl) return s.startingAudioUrl;
  }
  return undefined;
}

function pickFinishingAudioUrl(...sources: Array<AudioFields | undefined>): string | undefined {
  for (const s of sources) {
    if (!s) continue;
    if (s.finishingAudioUrl) return s.finishingAudioUrl;
  }
  return undefined;
}

function refToAlternative(entry: SadhanaPhaseAlternativeRef): NormalizedPhaseAlternative {
  if (typeof entry === 'string') return { blockId: entry };
  return {
    blockId: entry.id,
    label: entry.label,
    description: entry.description,
  };
}

/** Альтернативы фазы с опциональными кастомными названиями. null — фиксированный блок. */
export function normalizePhaseAlternatives(phase: SadhanaPhase): NormalizedPhaseAlternative[] | null {
  if (phase.alternatives?.length) {
    const items = phase.alternatives.map(refToAlternative);
    const ids = items.map((item) => item.blockId);
    if (phase.id && !ids.includes(phase.id)) {
      items.unshift({ blockId: phase.id, label: phase.label });
    }
    return items.length > 1 ? items : null;
  }
  if (phase.altId) {
    const items: NormalizedPhaseAlternative[] = [];
    if (phase.id) items.push({ blockId: phase.id, label: phase.label });
    if (!items.some((item) => item.blockId === phase.altId)) {
      items.push({ blockId: phase.altId! });
    }
    return items.length > 1 ? items : null;
  }
  return null;
}

export function getPhaseAlternativeIds(phase: SadhanaPhase): string[] | null {
  const items = normalizePhaseAlternatives(phase);
  return items?.map((item) => item.blockId) ?? null;
}

function resolveBlockRef(phase: SadhanaPhase): string | undefined {
  return phase.blockId ?? phase.preset ?? phase.id;
}

function resolveSingleBlock(
  block: SadhanaBlock,
  overrides: SadhanaPhase,
): ResolvedSadhanaPhase {
  return {
    id: overrides.id || block.id,
    label: phaseDisplayLabel(overrides) || block.title,
    durationSeconds: overrides.durationSeconds ?? block.durationSeconds,
    audioUrl: pickMainAudioUrl(overrides, block),
    startingAudioUrl: pickStartingAudioUrl(overrides, block),
    finishingAudioUrl: pickFinishingAudioUrl(overrides, block),
    sourceBlockId: block.id,
  };
}

export type ResolvedSadhanaPhase = Required<Pick<SadhanaPhase, 'id' | 'label'>> &
  Pick<SadhanaPhase, 'durationSeconds' | 'audioUrl' | 'startingAudioUrl' | 'finishingAudioUrl'> & {
    sourceBlockId?: string;
    slotIndex?: number;
  };

export function expandBlockPhases(
  blockId: string,
  byId: Record<string, SadhanaBlock>,
  overrides: SadhanaPhase = { id: blockId },
  visited = new Set<string>(),
): ResolvedSadhanaPhase[] {
  const block = byId[blockId];
  if (!block) {
    return [
      {
        id: overrides.id || blockId,
        label: phaseDisplayLabel(overrides) ?? blockId,
        durationSeconds: overrides.durationSeconds,
        audioUrl: pickMainAudioUrl(overrides),
        startingAudioUrl: pickStartingAudioUrl(overrides),
        finishingAudioUrl: pickFinishingAudioUrl(overrides),
        sourceBlockId: blockId,
      },
    ];
  }

  const subIds = block.includes?.blocks;
  if (subIds?.length) {
    if (visited.has(blockId)) return [resolveSingleBlock(block, overrides)];
    visited.add(blockId);

    const expanded: ResolvedSadhanaPhase[] = [];
    for (const subId of subIds) {
      expanded.push(...expandBlockPhases(subId, byId, { id: subId }, visited));
    }

    if (block.finishingAudioUrl && expanded.length > 0) {
      const last = expanded[expanded.length - 1]!;
      last.finishingAudioUrl =
        pickFinishingAudioUrl(overrides, block) ?? last.finishingAudioUrl;
    }

    visited.delete(blockId);
    return expanded;
  }

  return [resolveSingleBlock(block, overrides)];
}

export type ResolveSadhanaContext = {
  practicesById?: Record<string, SadhanaPractice>;
  allChoices?: Record<string, Record<number, string>>;
};

function buildAlternativeMeta(
  items: NormalizedPhaseAlternative[],
  byId: Record<string, SadhanaBlock>,
  practicesById?: Record<string, SadhanaPractice>,
): SadhanaPhaseAlternative[] {
  return items.map(({ blockId, label, description }) => {
    const block = byId[blockId];
    const nested = practicesById?.[blockId];
    return {
      blockId,
      label: label ?? nested?.title ?? block?.title ?? blockId,
      description: description ?? nested?.description ?? block?.description,
    };
  });
}

export function practicesByIdFrom(
  practices: readonly SadhanaPractice[],
): Record<string, SadhanaPractice> {
  return Object.fromEntries(practices.map((p) => [p.id, p]));
}

function slotDuration(
  phases: ResolvedSadhanaPhase[],
): { durationSeconds?: number; hasUnknown: boolean } {
  let total = 0;
  let hasUnknown = false;
  for (const p of phases) {
    if (typeof p.durationSeconds === 'number' && Number.isFinite(p.durationSeconds)) {
      total += p.durationSeconds;
    } else if (p.audioUrl) {
      hasUnknown = true;
    } else {
      hasUnknown = true;
    }
  }
  return { durationSeconds: hasUnknown ? undefined : total, hasUnknown };
}

/** Слот для выбора корневого варианта practice (choices[practiceId][-1]). */
export const SADHANA_VARIANT_SLOT = -1;

function normalizePracticeAlternatives(
  practice: SadhanaPractice,
): NormalizedPhaseAlternative[] | null {
  if (!practice.alternatives?.length) return null;
  const items = practice.alternatives.map(refToAlternative);
  return items.length > 1 ? items : null;
}

export interface ResolvedSadhanaPractice {
  phases: ResolvedSadhanaPhase[];
  slots: SadhanaPhaseSlot[];
  practiceAlternatives?: SadhanaPhaseAlternative[];
  selectedPracticeVariantId?: string;
}

export function resolveSadhanaPractice(
  practice: SadhanaPractice,
  blocks: readonly SadhanaBlock[] = [],
  blockChoices: Record<number, string> = {},
  context: ResolveSadhanaContext = {},
): ResolvedSadhanaPractice {
  const byId = blocksById(blocks);
  const { practicesById, allChoices } = context;
  const practiceAltItems = normalizePracticeAlternatives(practice);

  if (practiceAltItems) {
    const selectedVariantId =
      blockChoices[SADHANA_VARIANT_SLOT] || practiceAltItems[0]!.blockId;
    const variantPractice = practicesById?.[selectedVariantId];
    const practiceAlternatives = buildAlternativeMeta(practiceAltItems, byId, practicesById);

    if (!variantPractice) {
      return {
        phases: [],
        slots: [],
        practiceAlternatives,
        selectedPracticeVariantId: selectedVariantId,
      };
    }

    const variantChoices = allChoices?.[selectedVariantId] ?? {};
    const resolved = resolveSadhanaPhasesInner(
      variantPractice,
      blocks,
      variantChoices,
      context,
    );

    return {
      ...resolved,
      practiceAlternatives,
      selectedPracticeVariantId: selectedVariantId,
    };
  }

  return resolveSadhanaPhasesInner(practice, blocks, blockChoices, context);
}

function resolveSadhanaPhasesInner(
  practice: SadhanaPractice,
  blocks: readonly SadhanaBlock[],
  blockChoices: Record<number, string>,
  context: ResolveSadhanaContext,
): ResolvedSadhanaPractice {
  const byId = blocksById(blocks);
  const { practicesById } = context;
  const phases: ResolvedSadhanaPhase[] = [];
  const slots: SadhanaPhaseSlot[] = [];
  let displaySlotIndex = 0;

  for (const [slotIndex, phase] of (practice.phases ?? []).entries()) {
    const altItems = normalizePhaseAlternatives(phase);
    const altIds = altItems?.map((item) => item.blockId);
    const selectedBlockId =
      (altIds && blockChoices[slotIndex]) || (altIds ? altIds[0]! : resolveBlockRef(phase));
    if (!selectedBlockId) continue;

    const expanded = expandBlockPhases(selectedBlockId, byId, {
      ...phase,
      id: phase.id || selectedBlockId,
    }).map((p) => ({ ...p, slotIndex: displaySlotIndex }));

    phases.push(...expanded);

    const { durationSeconds, hasUnknown } = slotDuration(expanded);
    const primaryLabel =
      expanded.length === 1
        ? expanded[0]!.label
        : (byId[selectedBlockId]?.title ?? selectedBlockId);

    slots.push({
      slotIndex: displaySlotIndex,
      label: phaseDisplayLabel(phase) ?? primaryLabel,
      durationSeconds,
      hasUnknownDuration: hasUnknown,
      alternatives: altItems ? buildAlternativeMeta(altItems, byId, practicesById) : undefined,
      selectedBlockId,
      phaseCount: expanded.length,
      choicesPracticeId: practice.id,
      choicesSlotIndex: slotIndex,
    });
    displaySlotIndex += 1;
  }

  return { phases, slots };
}

export function resolveSadhanaPhases(
  practice: SadhanaPractice,
  blocks: readonly SadhanaBlock[] = [],
  blockChoices: Record<number, string> = {},
  context: ResolveSadhanaContext = {},
): ResolvedSadhanaPhase[] {
  return resolveSadhanaPractice(practice, blocks, blockChoices, context).phases;
}

export function sadhanaTotalSeconds(
  practice: SadhanaPractice,
  blocks: readonly SadhanaBlock[] = [],
  blockChoices: Record<number, string> = {},
  context: ResolveSadhanaContext = {},
): { totalSeconds: number; hasUnknown: boolean } {
  const { phases } = resolveSadhanaPractice(practice, blocks, blockChoices, context);
  let total = 0;
  let unknown = false;
  for (const p of phases) {
    if (typeof p.durationSeconds === 'number' && Number.isFinite(p.durationSeconds)) {
      total += p.durationSeconds;
    } else if (p.audioUrl) {
      unknown = true;
    } else {
      unknown = true;
    }
  }
  return { totalSeconds: total, hasUnknown: unknown };
}

export function formatPhaseDuration(seconds: number): string {
  const min = Math.round(seconds / 60);
  if (min < 60) return `${min} мин`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m > 0 ? `${h} ч ${m} мин` : `${h} ч`;
}

export function collectPhaseMediaUrls(
  phases: ReadonlyArray<
    Pick<SadhanaPhase, 'audioUrl' | 'startingAudioUrl' | 'finishingAudioUrl'>
  >,
): string[] {
  const urls: string[] = [];
  for (const p of phases) {
    if (p.audioUrl) urls.push(p.audioUrl);
    if (p.startingAudioUrl) urls.push(p.startingAudioUrl);
    if (p.finishingAudioUrl) urls.push(p.finishingAudioUrl);
  }
  return [...new Set(urls)];
}

function collectBlockMediaUrls(
  blockId: string,
  byId: Record<string, SadhanaBlock>,
  visited = new Set<string>(),
): string[] {
  const block = byId[blockId];
  if (!block) return [];

  const subIds = block.includes?.blocks;
  if (subIds?.length) {
    if (visited.has(blockId)) return [];
    visited.add(blockId);
    const urls = subIds.flatMap((id) => collectBlockMediaUrls(id, byId, visited));
    if (block.finishingAudioUrl) urls.push(block.finishingAudioUrl);
    visited.delete(blockId);
    return [...new Set(urls)];
  }

  return collectPhaseMediaUrls([
    {
      audioUrl: block.audioUrl ?? block.startAudioUrl,
      startingAudioUrl: block.startingAudioUrl,
      finishingAudioUrl: block.finishingAudioUrl,
    },
  ]);
}

export function sadhanaPracticeMediaUrls(
  practice: SadhanaPractice,
  blocks: readonly SadhanaBlock[] = [],
  blockChoices: Record<number, string> = {},
): string[] {
  return collectPhaseMediaUrls(resolveSadhanaPhases(practice, blocks, blockChoices));
}

/** Все URL для офлайн-кеша: объединение медиа всех альтернативных блоков. */
export function sadhanaPracticeAllMediaUrls(
  practice: SadhanaPractice,
  blocks: readonly SadhanaBlock[] = [],
  context: ResolveSadhanaContext = {},
): string[] {
  const byId = blocksById(blocks);
  const { practicesById } = context;
  const urls: string[] = [];

  const practiceAlts = normalizePracticeAlternatives(practice);
  if (practiceAlts) {
    for (const { blockId } of practiceAlts) {
      const nested = practicesById?.[blockId];
      if (nested) urls.push(...sadhanaPracticeAllMediaUrls(nested, blocks, context));
    }
    return [...new Set(urls)];
  }

  for (const phase of practice.phases ?? []) {
    const altIds = getPhaseAlternativeIds(phase);
    const ref = resolveBlockRef(phase);
    const refs: string[] = altIds ?? (ref ? [ref] : []);
    for (const refId of refs) {
      urls.push(...collectBlockMediaUrls(refId, byId));
    }
  }

  return [...new Set(urls)];
}

export function phaseListSummary(phases: SadhanaPhase[]): string {
  return phases
    .map((p) => {
      const s = p.durationSeconds;
      const dur = typeof s === 'number' ? formatPhaseDuration(s) : '…';
      return `${p.label ?? p.id} (${dur})`;
    })
    .join(' · ');
}
