import { useMemo, useState } from 'react';
import { CheckCircle2, XCircle, Play } from 'lucide-react';
import type { AuditIssue, ValidationCheckResult } from '../types';

interface AuditPanelProps {
  repoUrl: string;
  issues: AuditIssue[];
  onOpenCode: () => void;
}

export function AuditPanel({ repoUrl, issues, onOpenCode }: AuditPanelProps) {
  const [severityFilter, setSeverityFilter] = useState<'All' | 'Critical' | 'High' | 'Medium'>('All');
  const [running, setRunning] = useState(false);
  const [testResults, setTestResults] = useState<{
    allPassed: boolean;
    checks: ValidationCheckResult[];
  } | null>(null);

  const filtered = useMemo(
    () => (severityFilter === 'All' ? issues : issues.filter((i) => i.severity === severityFilter)),
    [issues, severityFilter]
  );

  const counts = useMemo(
    () => ({
      All: issues.length,
      Critical: issues.filter((i) => i.severity === 'Critical').length,
      High: issues.filter((i) => i.severity === 'High').length,
      Medium: issues.filter((i) => i.severity === 'Medium').length,
    }),
    [issues]
  );

  async function runValidationSuite() {
    setRunning(true);
    try {
      const res = await fetch('/api/run-tests');
      const data = await res.json();
      if (res.ok) setTestResults(data);
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#f3efe6]">
            Repository Audit &amp; Applied Fixes
          </h1>
          <p className="text-sm text-[#94a3b8] mt-1">
            Inspected{' '}
            <a
              href={repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#d5a34a] hover:text-[#e8bd69] underline underline-offset-2"
            >
              Ali-Haider1l/salahuddin-ayyubi-playlist
            </a>{' '}
            and resolved {issues.length} bugs affecting LG webOS TV packaging, playback, and remote
            navigation.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={runValidationSuite}
            disabled={running}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#d5a34a] text-[#14100b] hover:bg-[#e3b65d] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{running ? 'Running checks…' : 'Run validation tests'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenCode}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#2c3645] bg-[#1a222e] text-[#e2e8f0] hover:border-[#d5a34a] cursor-pointer whitespace-nowrap shrink-0"
          >
            View code diffs
          </button>
        </div>
      </div>

      {testResults && (
        <section className="bg-[#141a23] border border-[#252e3b] rounded-xl p-5">
          <div className="flex items-center justify-between gap-4 mb-3">
            <h2 className="text-sm font-semibold text-[#f3efe6]">
              Validation suite result:{' '}
              <span className={testResults.allPassed ? 'text-[#4ade80]' : 'text-[#f87171]'}>
                {testResults.allPassed ? 'All checks passed' : 'Some checks failed'}
              </span>
            </h2>
          </div>
          <div className="divide-y divide-[#1f2836]">
            {testResults.checks.map((check) => (
              <div key={check.name} className="flex items-start gap-3 py-2.5">
                {check.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-[#4ade80] mt-0.5 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-[#f87171] mt-0.5 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#f3efe6]">{check.name}</p>
                  <p className="text-xs font-mono text-[#94a3b8] mt-0.5 break-words">{check.output}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="flex items-center gap-1 p-1 bg-[#141a23] border border-[#252e3b] rounded-lg w-fit">
        {(['All', 'Critical', 'High', 'Medium'] as const).map((level) => (
          <button
            key={level}
            type="button"
            onClick={() => setSeverityFilter(level)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
              severityFilter === level
                ? 'bg-[#232d3d] text-[#f3efe6]'
                : 'text-[#8b98aa] hover:text-[#f3efe6]'
            }`}
          >
            {level} ({counts[level]})
          </button>
        ))}
      </div>

      <section className="bg-[#141a23] border border-[#252e3b] rounded-xl divide-y divide-[#1f2836]">
        {filtered.map((issue, index) => (
          <article key={issue.id} className="p-5 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-mono text-[#7c899c] tabular-nums">
                  {String(index + 1).padStart(2, '0')}.
                </span>
                <span
                  className={
                    issue.severity === 'Critical'
                      ? 'text-[#f87171] font-semibold'
                      : issue.severity === 'High'
                      ? 'text-[#f59e0b] font-semibold'
                      : 'text-[#d5a34a] font-semibold'
                  }
                >
                  {issue.severity}
                </span>
                <span aria-hidden="true" className="text-[#475569]">·</span>
                <span className="text-[#4ade80] font-medium">Fixed</span>
              </div>
              <p className="text-xs font-mono text-[#cbd5e1] break-words">{issue.file}</p>
              <p className="text-[11px] font-mono text-[#7c899c]">{issue.line}</p>
            </div>

            <div className="space-y-2 min-w-0">
              <h3 className="text-base font-semibold text-[#f3efe6]">{issue.title}</h3>
              <p className="text-sm text-[#a6b2c2] leading-relaxed">{issue.problem}</p>
              <p className="text-sm text-[#dbe6db] leading-relaxed pt-1">
                <span className="text-[#4ade80] font-medium">Fix: </span>
                {issue.fix}
              </p>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
