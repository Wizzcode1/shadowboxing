export type { PoseEventType } from './pose-event-type';
export { runDetector, type PoseDetector, type PoseEvent } from './detector';
export {
  registerDetector,
  createDetector,
  listDetectors,
  type DetectorContext,
  type DetectorFactory,
} from './detector-registry';
export {
  DEFAULT_EVAL_CONFIG,
  resolveEvalConfig,
  type EvalConfig,
  type MatchingOptions,
  type MetricTargets,
} from './eval/config';
export {
  DETECTABLE_LABELS,
  evaluate,
  isNeutralScenario,
  mergeEvaluations,
  type DetectableLabel,
  type EvaluateOptions,
  type EvaluationResult,
  type LabelMetrics,
  type LatencyStats,
} from './eval/evaluate';
