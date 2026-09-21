export type MeditationType = 'audio' | 'video';

export type BackgroundScene = 'ganga' | 'sea' | 'none';

export type MeditationLanguage = 'en' | 'ru' | 'hi' | 'multi';

export interface Meditation {
  id: string;
  type: MeditationType;
  title: string;
  description?: string;
  durationSeconds: number;
  mediaUrl: string;
  backgroundScene?: BackgroundScene;
  isOfflinePrecached?: boolean;
  language: MeditationLanguage;
}

export type SessionMode = 'guided' | 'timer' | 'custom' | 'sadhana' | 'custom-practice';

export type PracticeTab = 'meditations' | 'sadhana';

/** id блока или объект с кастомным названием для UI. */
export type SadhanaPhaseAlternativeRef =
  | string
  | {
      id: string;
      /** Название альтернативы на экране выбора (иначе title блока). */
      label?: string;
      description?: string;
    };

export interface SadhanaPhase {
  id?: string;
  /** Кастомное название в списке фаз (alias: `title`). */
  label?: string;
  /** Alias для `label` в practice.phases JSON. */
  title?: string;
  durationSeconds?: number;
  audioUrl?: string;
  /** Основной трек фазы (alias в JSON: `startAudioUrl`) */
  startAudioUrl?: string;
  startingAudioUrl?: string;
  finishingAudioUrl?: string;
  /**
   * Ссылка на переиспользуемый блок из `sadhana.json` (alias: `preset`).
   * Если указано — параметры аудио/длительности берутся из блока.
   */
  blockId?: string;
  preset?: string;
  /** Альтернативные блоки — пользователь выбирает один (первый — по умолчанию). */
  alternatives?: SadhanaPhaseAlternativeRef[];
  /** @deprecated используйте `alternatives` */
  altId?: string;
}

export interface SadhanaPractice {
  id: string;
  title: string;
  description?: string;
  /** Не показывать в хабе — только как вариант другой practice. */
  hidden?: boolean;
  /** Варианты всей садханы — свайп на setup-экране, id других practice. */
  alternatives?: SadhanaPhaseAlternativeRef[];
  phases?: SadhanaPhase[];
}

export interface SadhanaBlockIncludes {
  blocks: string[];
}

export interface SadhanaBlock {
  id: string;
  title: string;
  description?: string;
  audioUrl?: string;
  /** Основной трек фазы (alias в JSON: `startAudioUrl`) */
  startAudioUrl?: string;
  startingAudioUrl?: string;
  durationSeconds?: number;
  finishingAudioUrl?: string;
  /** Составной блок — разворачивается в последовательность вложенных блоков. */
  includes?: SadhanaBlockIncludes;
}

export interface SadhanaPhaseAlternative {
  blockId: string;
  label: string;
  description?: string;
}

export interface SadhanaPhaseSlot {
  slotIndex: number;
  label: string;
  durationSeconds?: number;
  hasUnknownDuration: boolean;
  alternatives?: SadhanaPhaseAlternative[];
  selectedBlockId: string;
  phaseCount: number;
  /** Куда писать выбор альтернативы (practiceId + slot в её phases). */
  choicesPracticeId?: string;
  choicesSlotIndex?: number;
}

export interface SadhanaCatalog {
  practices: SadhanaPractice[];
  blocks: SadhanaBlock[];
}

/** Шаг пользовательской практики (экземпляр блока из каталога). */
export interface CustomPracticeStep {
  instanceId: string;
  blockId: string;
  label?: string;
  description?: string;
  durationSeconds?: number;
  /** false — не проигрывать, даже если есть в блоке */
  playMainAudio?: boolean;
  playStartingAudio?: boolean;
  playFinishingAudio?: boolean;
}

export interface CustomPractice {
  id: string;
  title: string;
  description?: string;
  steps: CustomPracticeStep[];
  updatedAt: number;
  /** Черновик в конструкторе — не показывается в списке сохранённых до «Сохранить». */
  isDraft?: boolean;
}

export interface MeditationSession {
  mode: SessionMode;
  meditationId?: string;
  sadhanaId?: string;
  customPracticeId?: string;
  targetDurationSeconds: number;
  startedAt: number | null;
  pausedAt: number | null;
  progressSeconds: number;
  isCompleted: boolean;
  sadhanaPhaseIndex?: number;
  sadhanaPhaseProgress?: number;
  timerRunning?: boolean;
  guidedAudioSeconds?: number;
}

export type VideoScene = 'welcome' | 'picker' | 'session';

export type Locale = 'en' | 'ru';

export type MoodId = 'calm' | 'grateful' | 'peaceful' | 'energized' | 'tired';
