import type { components } from '../src/api/schema';

// The data the mocked hub answers with: one small, believable installation.
type S = components['schemas'];

const SHA = 'a'.repeat(40);

export const me: S['Me'] = {
  user: { sub: 'user-1', username: 'ada@example.com', name: 'Ada Admin', email: 'ada@example.com' },
  role: 'admin',
  mustChangePassword: false,
  csrfToken: 'csrf-e2e',
  expiresAt: '2030-01-01T00:00:00.000Z',
};

export const repoSummary = (repoId: string): S['RepoSummary'] => ({
  repoId,
  host: 'github',
  gitUrl: `https://github.com/acme/${repoId}.git`,
  trackedBranch: 'main',
  enabled: true,
  localOnly: false,
  reviewPromptUrl: null,
  recommendedPrompt: false,
  deletedAt: null,
  purgeAt: null,
  brain: {
    state: 'fresh',
    version: 3,
    commitSha: 'abcdef1234567890',
    updatedAt: '2026-11-10T10:00:00.000Z',
  },
});

export const scan = (over: Partial<S['ScanJob']> = {}): S['ScanJob'] => ({
  repoId: 'host',
  sha: SHA,
  type: 'full',
  status: 'succeeded',
  attempts: 1,
  createdAt: '2026-11-10T10:00:00.000Z',
  updatedAt: '2026-11-10T10:05:00.000Z',
  ...over,
});

export const repoDetail = (repoId: string): S['RepoDetail'] => ({
  ...repoSummary(repoId),
  scannedAt: '2026-11-10T10:05:00.000Z',
  counts: { exposes: 4, consumes: 2, problems: 2 },
  stack: {
    packages: [
      {
        path: '',
        languages: ['typescript'],
        runtimes: ['node'],
        frameworks: ['react'],
        bundler: 'vite',
        federation: 'module-federation',
        packageManager: 'pnpm',
        extractors: ['react-components', 'module-federation'],
      },
    ],
    unsupported: ['deployment-config'],
  },
  recentScans: [
    scan({ repoId }),
    scan({
      repoId,
      sha: 'b'.repeat(40),
      status: 'dead',
      attempts: 3,
      error: { code: 'GIT_CLONE_FAILED', message: 'Could not clone the repo' },
    }),
  ],
});

export const repoConfig = (repoId: string): S['RepoConfig'] => ({
  repoId,
  file: {
    state: 'invalid',
    commitSha: 'abcdef1234567890abcdef1234567890abcdef12',
    readAt: '2026-11-12T10:00:00.000Z',
    errors: [{ path: 'gate.mode', message: 'Invalid option' }],
    warnings: [{ path: '', message: 'Unknown key: colour' }],
  },
  override: { updatedAt: '2026-11-12T11:00:00.000Z', updatedBy: 'user:ada@example.com' },
  settings: [
    {
      key: 'gate.mode',
      label: 'Gate Mode',
      description: 'Advisory reviews never fail the check.',
      kind: 'choice',
      options: ['advisory', 'blocking'],
      default: 'advisory',
      value: 'blocking',
      source: 'repo-override',
      platformValue: 'advisory',
      platformSource: 'default',
    },
    {
      key: 'gate.timeoutMinutes',
      label: 'Wait for a Verdict',
      description: 'How long a blocking review may wait, in minutes.',
      kind: 'integer',
      default: 15,
      value: 45,
      source: 'repo-override',
      platformValue: 15,
      platformSource: 'default',
    },
    {
      key: 'gate.failOn',
      label: 'Fail the Check On',
      description: 'The verdicts that fail the check.',
      kind: 'list',
      default: ['breaks_now', 'inrepo_high'],
      value: ['breaks_now', 'inrepo_high'],
      source: 'default',
      platformValue: ['breaks_now', 'inrepo_high'],
      platformSource: 'default',
    },
    {
      key: 'limits.maxTokensPerRun',
      label: 'Token Budget per Run',
      description: 'The most tokens, input and output together, that one review may spend.',
      kind: 'integer',
      default: 1000000,
      value: 250000,
      source: 'hard-limit',
      platformValue: 250000,
      platformSource: 'custom',
    },
    {
      key: 'limits.blockedPaths',
      label: 'Blocked Paths',
      description: 'Files whose content is never sent to a model.',
      kind: 'list',
      default: ['**/.env'],
      value: [
        '**/.env',
        '**/.env.*',
        '**/*.pem',
        '**/*.key',
        '**/id_rsa*',
        '**/credentials*.json',
        '**/secrets/**',
      ],
      source: 'hard-limit',
      platformValue: ['**/.env'],
      platformSource: 'default',
    },
  ],
});
export const platformSettings = (): S['PlatformSettings'] => ({
  groups: [
    {
      id: 'scanning',
      label: 'Scanning',
      description: 'How the workers clone and read repos.',
      settings: [
        {
          key: 'scan.concurrency',
          label: 'Scans at Once per Worker',
          description: 'How many scans one worker process runs at the same time.',
          kind: 'integer',
          min: 1,
          max: 32,
          default: 2,
          value: 2,
          source: 'default',
          applies: 'live',
        },
        {
          key: 'scan.jobTimeoutMs',
          label: 'Longest Scan',
          description: 'The longest a single scan may run before it is stopped.',
          kind: 'integer',
          unit: 'milliseconds',
          min: 1000,
          default: 600000,
          value: 600000,
          source: 'default',
          applies: 'live',
        },
      ],
    },
    {
      id: 'merge-gate',
      label: 'Merge Gate',
      description: 'What a review does to a pull request by default.',
      settings: [
        {
          key: 'gate.mode',
          label: 'Gate Mode',
          description: 'Advisory reviews never fail the check.',
          kind: 'choice',
          options: ['advisory', 'blocking'],
          default: 'advisory',
          value: 'advisory',
          source: 'default',
          applies: 'live',
        },
        {
          key: 'gate.overrideLabel',
          label: 'Override Label',
          description: 'The label that lets a blocked change through.',
          kind: 'text',
          default: 'cross-repo-ack',
          value: 'cross-repo-ack',
          source: 'default',
          applies: 'live',
        },
      ],
    },
    {
      id: 'git',
      label: 'Git Hosts',
      description: 'Where repos may be cloned from.',
      settings: [
        {
          key: 'git.allowedHosts',
          label: 'Allowed Git Hosts',
          description: 'The hosts repos may be cloned from.',
          kind: 'list',
          default: ['github.com'],
          value: ['github.com'],
          source: 'default',
          applies: 'restart',
        },
      ],
    },
  ],
  deployment: [
    {
      env: 'PORT',
      label: 'Port',
      description: 'The port the hub listens on.',
      value: '3000',
      set: false,
    },
    {
      env: 'ADMIN_TOKEN',
      label: 'Admin Token',
      description: 'A token for scripts.',
      value: null,
      set: true,
    },
  ],
  updatedAt: null,
  updatedBy: null,
});

export const review: S['ReviewSummary'] = {
  repo: 'host',
  pr: 7,
  headSha: SHA,
  headRef: 'feat/remove-card',
  baseRef: 'main',
  status: 'succeeded',
  verdict: 'breaks-now',
  findings: 1,
  durationMs: 4_000,
  createdAt: '2026-11-10T10:00:00.000Z',
  updatedAt: '2026-11-10T10:05:00.000Z',
  finishedAt: '2026-11-10T10:05:00.000Z',
};

const { findings: count, ...reviewBase } = review;
void count;
export const reviewDetail: S['ReviewDetail'] = {
  ...reviewBase,
  findings: [
    {
      fingerprint: 'fp-1',
      category: 'cross_repo_breaking',
      severity: 'high',
      title: 'Card was removed',
      contractId: 'host:component:./ui#Card',
      provider: { repo: 'host', path: 'src/ui.jsx', line: 12 },
      consumers: [
        {
          repo: 'cart',
          path: 'src/App.jsx',
          line: 3,
          verdict: 'breaks-now',
          ai: { assessment: 'breaks', reason: 'Card is rendered here' },
        },
        {
          repo: 'checkout',
          path: 'src/pages/PaymentSummaryWithAVeryLongFileName.tsx',
          line: 41,
          verdict: 'breaks-now',
          verified: {
            by: 'tsc',
            message:
              "TS2322: Type '{ size: \"lg\"; label: string; }' is not assignable to type 'IntrinsicAttributes & ButtonProps'. Property 'size' does not exist on type 'IntrinsicAttributes & ButtonProps'.",
          },
        },
      ],
      reason: 'The PR removes Card and cart still uses it.',
      fixes: [
        { repo: 'host', kind: 'backward-compatible', snippet: 'export { Card } from "./Card"' },
      ],
      verified: true,
      commented: true,
    },
  ],
  brainVersions: [
    { repoId: 'host', version: 3 },
    { repoId: 'cart', version: 2 },
  ],
  tokens: { input: 100, output: 20 },
  modelCalls: [
    {
      role: 'impact-analyser',
      prompt: 'impact-analyser@1',
      provider: 'local-ollama',
      model: 'llama',
      inputTokens: 100,
      outputTokens: 20,
      durationMs: 900,
    },
  ],
  changes: [
    {
      contractId: 'host:component:./ui#Card',
      name: './ui#Card',
      kind: 'component',
      change: 'removed',
      severity: 'breaking',
      path: 'src/ui.jsx',
      line: 12,
    },
  ],
  conflictsWith: [],
  dependsOn: [],
};

export const contract: S['ContractSummary'] = {
  contractId: 'host:component:./ui#Button',
  providerRepo: 'host',
  kind: 'component',
  consumerRepos: 2,
  uses: 5,
};

export const consumers: S['ConsumersResponse'] = {
  contract: {
    contractId: 'host:component:./ui#Button',
    kind: 'component',
    name: './ui#Button',
    location: { path: 'src/ui/index.js', line: 12 },
    confidence: 'high',
    providerRepo: 'host',
    providerVersion: 3,
  },
  consumers: [
    {
      repo: 'cart',
      packagePath: '.',
      version: 2,
      usages: [
        {
          path: 'src/Page.jsx',
          line: 101,
          snippet: '<Button onClick={buy} />',
          foundBy: ['react@1.0.0'],
        },
        // A path too long to share a line with who found it, and enough places to need a second page.
        {
          path: `${'packages/a-very-long-folder-name/'.repeat(6)}CheckoutSummary.jsx`,
          line: 7,
          snippet: '<Button variant="primary" />',
          foundBy: ['react@1.0.0', 'js-modules@1.3.0'],
        },
        ...Array.from({ length: 11 }, (_, i) => ({
          path: `src/pages/Page${String(i + 2)}.jsx`,
          line: i + 20,
          snippet: `<Button id={${String(i + 2)}} />`,
          foundBy: ['react@1.0.0'],
        })),
      ],
    },
  ],
  totalConsumers: 1,
  nextCursor: null,
  builtFromVersions: { host: 3, cart: 2 },
  coverage: { trackedRepos: ['host', 'cart'], consumerRepos: ['cart'], unresolvedRemotes: [] },
  warnings: [],
};

export const auditEntry: S['AuditEntry'] = {
  id: 'e1',
  actor: 'ada@example.com',
  action: 'repo.register',
  target: { type: 'repo', id: 'host' },
  outcome: 'succeeded',
  requestId: 'req-1',
  ip: '10.0.0.1',
  at: '2026-11-10T10:00:00.000Z',
};

export const system: S['SystemStatus'] = {
  checkedAt: '2026-11-11T12:00:00.000Z',
  overall: 'down',
  components: [
    { id: 'api', name: 'Hub API', status: 'up', summary: 'Answering', details: [] },
    { id: 'mongodb', name: 'MongoDB', status: 'up', summary: 'Connected', details: [] },
    { id: 'redis', name: 'Redis', status: 'up', summary: 'Connected', details: [] },
    {
      id: 'worker',
      name: 'Worker',
      status: 'down',
      summary: 'No worker is running',
      details: ['Scans and reviews stay queued until a worker starts.'],
    },
    {
      id: 'settings',
      name: 'Settings',
      status: 'degraded',
      summary: 'A restart is needed to apply 1 setting',
      details: [
        'The hub runs with Allowed Git Hosts github.com, the settings say git.example.com, github.com.',
        'Restart what is listed to apply them. The rest of the settings already apply at once.',
      ],
    },
  ],
};

export const user: S['User'] = {
  id: 'id-ada',
  username: 'ada@example.com',
  name: 'Ada Admin',
  email: 'ada@example.com',
  role: 'admin',
  enabled: true,
  mustChangePassword: false,
  createdBy: 'user:ada@example.com',
  createdAt: '2026-11-01T10:00:00.000Z',
  lastSignInAt: '2026-11-10T09:00:00.000Z',
};

export const provider: S['Provider'] = {
  name: 'local-ollama',
  type: 'openai-compatible',
  model: 'qwen2.5-coder',
  baseUrl: 'http://gpu-box:11434/v1',
  apiVersion: null,
  command: null,
  contextWindow: 32_000,
  maxOutputTokens: 4_096,
  supportsJsonOutput: true,
  temperature: 0,
  timeoutMs: 120_000,
  maxConcurrency: 1,
  dataLocation: 'local',
  acknowledgedBy: null,
  acknowledgedAt: null,
  enabled: true,
  hasCredential: false,
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-10T10:00:00.000Z',
  updatedBy: null,
};

export const analytics: S['AnalyticsReport'] = {
  dataAsOf: '2026-11-20T00:00:00.000Z',
  caught: 24,
  byConfidence: { high: 14, possible: 7, unrecorded: 3 },
  byOutcome: { open: 6, fixed: 10, overridden: 2, merged_unresolved: 4, closed_unmerged: 2 },
  byStage: [
    { stage: 'consumer-build', total: 15, byConfidence: { high: 11, possible: 4 } },
    { stage: 'deploy', total: 6, byConfidence: { high: 3, possible: 3 } },
    { stage: 'none', total: 3, byConfidence: { unrecorded: 3 } },
  ],
  trend: [
    { weekStart: '2026-11-02T00:00:00.000Z', total: 9, byConfidence: { high: 6, possible: 3 } },
    {
      weekStart: '2026-11-09T00:00:00.000Z',
      total: 15,
      byConfidence: { high: 8, possible: 4, unrecorded: 3 },
    },
  ],
  byRepo: [
    { repo: 'host', caughtIn: 10, causedAsProvider: 24 },
    { repo: 'cart', caughtIn: 14, causedAsProvider: 0 },
  ],
  agentQuality: {
    byRepo: [
      { repo: 'cart', posted: 14, handled: 2, rate: 2 / 14 },
      { repo: 'host', posted: 10, handled: 0, rate: 0 },
    ],
    byCategory: [{ category: 'cross_repo_breaking', posted: 24, handled: 2, rate: 2 / 24 }],
  },
};

export const recommendedPrompt: S['RecommendedReviewPrompt'] = {
  repoId: 'host',
  state: 'available',
  build: {
    id: '3f2a9c10b7d4e581',
    source: 'blocks',
    text: '<!-- cross-repo-ai-review recommended-prompt: react-hooks@1 -->\nFlag hooks called conditionally.\nFlag secrets in added lines.',
    chars: 120,
    onlyGeneral: false,
    blocks: [
      {
        id: 'react-hooks',
        version: 1,
        category: 'static',
        sources: [{ url: 'https://react.dev/reference/rules', readAt: '2026-11-24' }],
      },
    ],
    leftOut: ['vue-essentials'],
    suggestedPath: '.github/review-prompt.md',
    suggestedUrl: 'https://github.com/acme/host/blob/main/.github/review-prompt.md',
  },
};

export const promptCheck: S['ReviewPromptCheck'] = {
  repoId: 'host',
  url: 'https://github.com/acme/host/blob/main/.github/review-prompt.md',
  state: 'readable',
  source: 'repo',
  bytes: 120,
  marker: { kind: 'recommended', blocks: [{ id: 'react-hooks', version: 1 }] },
  matchesRecommended: true,
};
