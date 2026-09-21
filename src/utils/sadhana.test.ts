import { describe, expect, it } from 'vitest';
import type { SadhanaBlock, SadhanaPhase, SadhanaPractice } from '@/types';
import {
  resolveSadhanaPractice,
  SADHANA_VARIANT_SLOT,
  sadhanaTotalSeconds,
} from '@/utils/sadhana';

const blocks: SadhanaBlock[] = [
  { id: 'a', title: 'A', durationSeconds: 60, audioUrl: '/a.mp3' },
  { id: 'b', title: 'B', durationSeconds: 120, audioUrl: '/b.mp3' },
  { id: 'c', title: 'C', durationSeconds: 30, audioUrl: '/c.mp3' },
];

const practice: SadhanaPractice = {
  id: 'test',
  title: 'Test',
  phases: [
    { id: 'a' },
    // как в sadhana.json: alternatives без id
    { alternatives: ['b', 'c'] } as SadhanaPhase,
    { id: 'c', durationSeconds: 45 },
  ],
};

describe('sadhana phase resolve with alternatives', () => {
  it('defaults alternative slot to first option', () => {
    const { phases, slots } = resolveSadhanaPractice(practice, blocks);
    expect(slots[1]?.selectedBlockId).toBe('b');
    expect(phases.map((p) => p.sourceBlockId ?? p.id)).toContain('b');
    expect(slots[1]?.alternatives?.map((a) => a.blockId)).toEqual(['b', 'c']);
  });

  it('honors blockChoices for alternative slot', () => {
    const { slots, phases } = resolveSadhanaPractice(practice, blocks, { 1: 'c' });
    expect(slots[1]?.selectedBlockId).toBe('c');
    expect(phases.some((p) => p.sourceBlockId === 'c' || p.id === 'c')).toBe(true);
  });

  it('uses custom alternative labels from schema', () => {
    const labeled: SadhanaPractice = {
      id: 'labeled',
      title: 'Labeled',
      phases: [
        { id: 'a' },
        {
          alternatives: [
            { id: 'b', label: 'Beta custom', description: 'Short B' },
            { id: 'c', label: 'Gamma custom' },
          ],
        },
      ],
    };
    const { slots } = resolveSadhanaPractice(labeled, blocks);
    expect(slots[1]?.alternatives).toEqual([
      { blockId: 'b', label: 'Beta custom', description: 'Short B' },
      { blockId: 'c', label: 'Gamma custom', description: undefined },
    ]);
  });

  it('resolves root practice alternatives into full variant', () => {
    const shell: SadhanaPractice = {
      id: 'shell',
      title: 'Shell',
      alternatives: [
        { id: 'v1', label: 'Variant one' },
        { id: 'v2', label: 'Variant two' },
      ],
    };
    const v1: SadhanaPractice = {
      id: 'v1',
      hidden: true,
      title: 'V1',
      phases: [{ id: 'a' }],
    };
    const v2: SadhanaPractice = {
      id: 'v2',
      hidden: true,
      title: 'V2',
      phases: [{ id: 'b' }],
    };
    const ctx = {
      practicesById: { v1, v2 },
      allChoices: {},
    };

    const defaultResolved = resolveSadhanaPractice(shell, blocks, {}, ctx);
    expect(defaultResolved.practiceAlternatives?.map((a) => a.blockId)).toEqual(['v1', 'v2']);
    expect(defaultResolved.selectedPracticeVariantId).toBe('v1');
    expect(defaultResolved.slots).toHaveLength(1);
    expect(defaultResolved.slots[0]?.label).toBe('A');

    const picked = resolveSadhanaPractice(
      shell,
      blocks,
      { [SADHANA_VARIANT_SLOT]: 'v2' },
      ctx,
    );
    expect(picked.selectedPracticeVariantId).toBe('v2');
    expect(picked.slots[0]?.label).toBe('B');
    expect(picked.practiceAlternatives).toBeDefined();
  });

  it('uses phase title alias for slot label over block title', () => {
    const silenceBlocks: SadhanaBlock[] = [
      { id: 'silence', title: 'Тишина', durationSeconds: 300 },
      { id: 'silence-8-minutes', title: 'Тишина', durationSeconds: 480 },
      { id: 'sahaj', title: 'Сахадж', durationSeconds: 1200 },
    ];
    const bells: SadhanaPractice = {
      id: 'bells',
      title: 'Bells',
      phases: [
        { id: 'sahaj', title: 'Сахадж' },
        { id: 'silence-8-minutes', title: 'Саньям (сутры)' },
        { id: 'silence', durationSeconds: 60, title: 'Лечь' },
      ],
    };
    const { slots } = resolveSadhanaPractice(bells, silenceBlocks);
    expect(slots.map((s) => s.label)).toEqual(['Сахадж', 'Саньям (сутры)', 'Лечь']);
  });

  it('uses phase title override instead of block title', () => {
    const silence: SadhanaBlock = {
      id: 'silence',
      title: 'Тишина',
      durationSeconds: 300,
    };
    const custom: SadhanaPractice = {
      id: 'custom',
      title: 'Custom',
      phases: [
        { id: 'silence', durationSeconds: 60, title: 'Лечь' },
        { id: 'silence-8-minutes', title: 'Саньям (сутры)' },
      ],
    };
    const extra: SadhanaBlock[] = [
      ...blocks,
      silence,
      { id: 'silence-8-minutes', title: 'Тишина', durationSeconds: 480 },
    ];
    const { slots, phases } = resolveSadhanaPractice(custom, extra);
    expect(slots[0]?.label).toBe('Лечь');
    expect(slots[1]?.label).toBe('Саньям (сутры)');
    expect(phases[0]?.label).toBe('Лечь');
    expect(phases[1]?.label).toBe('Саньям (сутры)');
  });

  it('sums durations with overrides', () => {
    const { totalSeconds, hasUnknown } = sadhanaTotalSeconds(practice, blocks, { 1: 'c' });
    // a=60 + c=30 (from block, override duration on phase id c is 45 for slot 2)
    // slot0 a=60, slot1 c=30, slot2 c with durationSeconds 45
    expect(hasUnknown).toBe(false);
    expect(totalSeconds).toBe(60 + 30 + 45);
  });
});
