export type { PoseEventType } from './pose-event-type';
export { runDetector, type PoseDetector, type PoseEvent } from './detector';
export {
  calibrate,
  calibrateFromRecording,
  type Calibration,
  type CalibrationFailureReason,
  type CalibrationQuality,
  type CalibrationResult,
  type CalibrationWarning,
  type ImageDimensions,
  type PixelPoint,
} from './calibration/calibration';
export {
  DEFAULT_CALIBRATION_CONFIG,
  resolveCalibrationConfig,
  type CalibrationConfig,
} from './calibration/config';
export { extractFeatures, FEATURE_KEYS, type FeatureKey, type Features } from './features/features';
export {
  DEFAULT_FEATURE_CONFIG,
  resolveFeatureConfig,
  type FeatureConfig,
  type FeatureConfigOverrides,
  type OneEuroParams,
} from './features/config';
export { OneEuroFilter } from './features/one-euro';
export { createFeatureSmoother, type FeatureSmoother } from './features/smoother';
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
