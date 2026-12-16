const integerSetting = (name, fallback, minimum, maximum) => {
  const parsed = Number.parseInt(process.env[name] ?? '', 10);
  if (!Number.isInteger(parsed)) return fallback;
  return Math.min(maximum, Math.max(minimum, parsed));
};

export const analysisConfig = {
  enginePath: process.env.RECKLESS_PATH || '',
  workers: integerSetting('MAX_ENGINE_WORKERS', 2, 1, 4),
  maxQueue: integerSetting('MAX_ENGINE_QUEUE', 12, 1, 100),
  depth: integerSetting('ENGINE_DEPTH', 16, 1, 40),
  moveTimeMs: integerSetting('ENGINE_MOVETIME_MS', 0, 0, 10000),
  timeoutMs: integerSetting('ENGINE_TIMEOUT_MS', 180000, 1000, 600000)
};
