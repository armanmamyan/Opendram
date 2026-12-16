import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Link2Off,
  Loader2,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { StatusPill } from "./StatusPill";
import {
  verifyChainLinks,
  type ChainLink,
  type LinkResult,
  type VerificationReport,
} from "@apollo/protocol";
import { exportVerificationReport } from "@apollo/protocol";
import { cn } from "@/lib/utils";
import { useT } from "./i18n";

const STEPS = [
  {
    key: "load",
    labelKey: "ui.verifyChain.step.load.label",
    detailKey: "ui.verifyChain.step.load.detail",
  },
  {
    key: "recompute",
    labelKey: "ui.verifyChain.step.recompute.label",
    detailKey: "ui.verifyChain.step.recompute.detail",
  },
  {
    key: "compare",
    labelKey: "ui.verifyChain.step.compare.label",
    detailKey: "ui.verifyChain.step.compare.detail",
  },
  {
    key: "report",
    labelKey: "ui.verifyChain.step.report.label",
    detailKey: "ui.verifyChain.step.report.detail",
  },
] as const satisfies readonly {
  key: string;
  labelKey: string;
  detailKey: string;
}[];

export function VerifyChainDialog({
  open,
  onOpenChange,
  chain,
  source,
  filePrefix,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  chain: ChainLink[];
  source?: string;
  filePrefix?: string;
}) {
  const t = useT();
  const [step, setStep] = useState(-1);
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<VerificationReport | null>(null);
  const [tamper, setTamper] = useState(false);
  const timers = useRef<number[]>([]);

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  useEffect(() => clearTimers, []);

  const run = useCallback(() => {
    clearTimers();
    setReport(null);
    setRunning(true);
    setStep(0);
    STEPS.forEach((_, i) => {
      timers.current.push(
        window.setTimeout(() => setStep(i + 1), 420 * (i + 1)),
      );
    });
    timers.current.push(
      window.setTimeout(
        () => {
          const tamperEventId = tamper
            ? chain[Math.floor(chain.length / 2)]?.event.id
            : undefined;
          setReport(verifyChainLinks(chain, { tamperEventId }));
          setRunning(false);
        },
        420 * STEPS.length + 220,
      ),
    );
  }, [tamper, chain]);

  useEffect(() => {
    if (open) run();
    else {
      clearTimers();
      setStep(-1);
      setReport(null);
      setRunning(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const failures = report?.results.filter((r) => r.status !== "pass") ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="border-border border-b px-5 py-4">
          <DialogTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="text-primary size-4" />{" "}
            {t("ui.verifyChain.title")}
          </DialogTitle>
          <DialogDescription>
            {t("ui.verifyChain.description")}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[55vh] overflow-y-auto px-5 py-4">
          <ol className="space-y-2">
            {STEPS.map((s, i) => {
              const done = step > i;
              const active = step === i;
              return (
                <li
                  key={s.key}
                  className={cn(
                    "border-border flex items-center gap-3 rounded-md border px-3 py-2.5 transition-colors",
                    active && "border-primary/40 bg-primary/5",
                    done && "bg-secondary/40",
                  )}
                >
                  <span className="grid size-6 shrink-0 place-items-center">
                    {done ? (
                      <CheckCircle2 className="text-success size-4" />
                    ) : active ? (
                      <Loader2 className="text-primary size-4 animate-spin" />
                    ) : (
                      <span className="border-border size-2.5 rounded-full border" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">
                      {t(s.labelKey)}
                    </span>
                    <span className="text-muted-foreground block text-xs">
                      {t(s.detailKey)}
                    </span>
                  </span>
                </li>
              );
            })}
          </ol>

          {report ? (
            <div className="mt-5 space-y-4">
              <div
                className={cn(
                  "flex items-start gap-3 rounded-md border px-4 py-3",
                  report.ok
                    ? "border-success/30 bg-success/5"
                    : "border-destructive/30 bg-destructive/5",
                )}
              >
                {report.ok ? (
                  <CheckCircle2 className="text-success mt-0.5 size-5 shrink-0" />
                ) : (
                  <AlertTriangle className="text-destructive mt-0.5 size-5 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {report.ok
                      ? t("ui.verifyChain.result.ok")
                      : t("ui.verifyChain.result.fail", {
                          failed: report.failed,
                          broken: report.broken,
                        })}
                  </p>
                  <p className="text-muted-foreground mt-0.5 text-xs">
                    {t("ui.verifyChain.result.summary", {
                      count: report.results.length,
                      ms: report.durationMs,
                      head: report.head,
                    })}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <Stat
                  label={t("ui.verifyChain.stat.passed")}
                  value={report.passed}
                  tone="success"
                />
                <Stat
                  label={t("ui.verifyChain.stat.failed")}
                  value={report.failed}
                  tone="destructive"
                />
                <Stat
                  label={t("ui.verifyChain.stat.broken")}
                  value={report.broken}
                  tone="caution"
                />
              </div>

              <ChainVisualization results={report.results} />

              {failures.length > 0 ? (
                <ul className="divide-border border-border divide-y rounded-md border">
                  {failures.map((r) => (
                    <li key={r.link.event.id} className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <Link2Off className="text-destructive size-3.5 shrink-0" />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                          {t("ui.verifyChain.entryLabel", {
                            index: r.link.index + 1,
                            action: r.link.event.action,
                            target: r.link.event.target,
                          })}
                        </span>
                        <StatusPill
                          tone={r.status === "fail" ? "critical" : "caution"}
                        >
                          {r.status === "fail"
                            ? t("ui.verifyChain.tampered")
                            : t("ui.verifyChain.brokenLink")}
                        </StatusPill>
                      </div>
                      <p className="text-muted-foreground mt-1 text-xs">
                        {r.note}
                      </p>
                      <p className="mt-1 font-mono text-[11px]">
                        sealed {r.storedHash} · recomputed {r.recomputedHash}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground text-xs">
                  {t("ui.verifyChain.noDiscrepancies")}
                </p>
              )}
            </div>
          ) : null}
        </div>

        <DialogFooter className="border-border flex-row flex-wrap items-center justify-between gap-2 border-t px-5 py-3">
          <label className="text-muted-foreground flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={tamper}
              onChange={(e) => setTamper(e.target.checked)}
              className="accent-primary size-3.5"
            />
            {t("ui.verifyChain.simulateTamper")}
          </label>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!report}
              onClick={() =>
                report &&
                exportVerificationReport(report, "txt", {
                  ...(source ? { source } : {}),
                  ...(filePrefix ? { prefix: filePrefix } : {}),
                })
              }
            >
              <FileText className="size-3.5" /> {t("ui.verifyChain.reportTxt")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!report}
              onClick={() =>
                report &&
                exportVerificationReport(report, "json", {
                  ...(filePrefix ? { prefix: filePrefix } : {}),
                })
              }
            >
              <Download className="size-3.5" /> {t("ui.verifyChain.reportJson")}
            </Button>
            <Button size="sm" onClick={run} disabled={running}>
              <RotateCcw className="size-3.5" /> {t("ui.verifyChain.runAgain")}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Integrity chain visualization — one node per sealed entry with the hash
 * pointer that links it to its predecessor, coloured by verification status.
 */
function ChainVisualization({ results }: { results: LinkResult[] }) {
  const t = useT();
  const [selected, setSelected] = useState<string | null>(null);
  const active = results.find((r) => r.link.event.id === selected) ?? null;

  const dot: Record<string, string> = {
    pass: "border-success bg-success/15 text-success",
    fail: "border-destructive bg-destructive text-destructive-foreground",
    broken: "border-warning bg-warning/20 text-warning",
  };
  const rail: Record<string, string> = {
    pass: "bg-success/50",
    fail: "bg-destructive",
    broken: "bg-warning/60",
  };

  return (
    <div className="border-border rounded-md border">
      <div className="border-border flex items-center justify-between gap-2 border-b px-3 py-2">
        <p className="text-xs font-medium">{t("ui.verifyChain.viz.title")}</p>
        <div className="text-muted-foreground flex items-center gap-3 text-[10px]">
          <span className="flex items-center gap-1">
            <span className="bg-success size-2 rounded-full" />{" "}
            {t("ui.verifyChain.viz.pass")}
          </span>
          <span className="flex items-center gap-1">
            <span className="bg-destructive size-2 rounded-full" />{" "}
            {t("ui.verifyChain.viz.tampered")}
          </span>
          <span className="flex items-center gap-1">
            <span className="bg-warning size-2 rounded-full" />{" "}
            {t("ui.verifyChain.viz.broken")}
          </span>
        </div>
      </div>

      <div className="overflow-x-auto px-3 py-4">
        <ol className="flex min-w-max items-center">
          {results.map((r, i) => (
            <li key={r.link.event.id} className="flex items-center">
              {i > 0 ? (
                <span
                  aria-hidden
                  className={cn("h-0.5 w-6 shrink-0", rail[r.status])}
                />
              ) : null}
              <button
                type="button"
                onClick={() =>
                  setSelected((c) =>
                    c === r.link.event.id ? null : r.link.event.id,
                  )
                }
                title={t("ui.verifyChain.viz.entryTitle", {
                  index: r.link.index + 1,
                  action: r.link.event.action,
                  status: r.status,
                })}
                aria-label={t("ui.verifyChain.viz.entryAria", {
                  index: r.link.index + 1,
                  status: r.status,
                })}
                className={cn(
                  "grid size-7 shrink-0 place-items-center rounded-full border font-mono text-[10px] transition-transform hover:scale-110",
                  dot[r.status],
                  selected === r.link.event.id &&
                    "ring-primary ring-2 ring-offset-1",
                )}
              >
                {r.link.index + 1}
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div className="border-border bg-secondary/30 border-t px-3 py-2.5">
        {active ? (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">
                #{active.link.index + 1} {active.link.event.action}
              </span>
              <StatusPill
                tone={
                  active.status === "pass"
                    ? "positive"
                    : active.status === "fail"
                      ? "critical"
                      : "caution"
                }
              >
                {active.status === "pass"
                  ? t("ui.verifyChain.viz.verified")
                  : active.status === "fail"
                    ? t("ui.verifyChain.tampered")
                    : t("ui.verifyChain.brokenLink")}
              </StatusPill>
            </div>
            <p className="text-muted-foreground text-xs">
              {active.link.event.at} · {active.link.event.actor} ·{" "}
              {active.link.event.target}
            </p>
            <p className="font-mono text-[11px] break-all">
              prev {active.link.prevHash} → entry {active.storedHash}
            </p>
            <p className="text-muted-foreground text-xs">{active.note}</p>
          </div>
        ) : (
          <p className="text-muted-foreground text-xs">
            {t("ui.verifyChain.viz.selectHint")}
          </p>
        )}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "success" | "destructive" | "caution";
}) {
  return (
    <div className="border-border rounded-md border px-3 py-2">
      <p className="text-muted-foreground text-[10px] font-medium tracking-[0.1em] uppercase">
        {label}
      </p>
      <p
        className={cn(
          "mt-0.5 font-mono text-lg",
          tone === "success" && value > 0 && "text-success",
          tone === "destructive" && value > 0 && "text-destructive",
          tone === "caution" && value > 0 && "text-warning",
        )}
      >
        {value}
      </p>
    </div>
  );
}
