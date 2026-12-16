import { toast } from "sonner";
import {
  RecordDialog,
  RecordDialogContent,
  RecordDialogCancel,
} from "../../components/RecordDialog";
import {
  Checkbox,
  Input,
  SelectField,
  SelectOption,
} from "../../components/controls";
import { useEffect, useState, useTransition } from "react";
import { useI18n } from "@apollo/kit";
import { PageHeader } from "../../components/PageHeader";
import {
  DOC_TYPES,
  KYC_LEVELS,
  KYC_STATUSES,
  RISK_LEVELS,
  SUBJECT_KINDS,
  SUBJECT_STATUSES,
  type Subject,
} from "@apollo/engine/schema";
import type { SubjectListItem } from "@apollo/engine";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FileText, Link2, Paperclip, Plus, Trash2, Users } from "lucide-react";
import { call, failureMessage, isElectron } from "../../lib/casp";
import { useOp, useApp } from "../../lib/store";
import { useRouter, useNavigationGuard } from "../../lib/router";
import {
  Address,
  ConfirmDialog,
  DataTable,
  EmptyState,
  EnumSelect,
  ErrorBanner,
  Field,
  LocalNo,
  Money,
  OtherFields,
  Pill,
  SectionTitle,
  failureOf,
  otherFields,
  useLocale,
  type Column,
} from "../../components/bits";
import { AttachModal, type AttachMode } from "../../components/AttachModal";
import { fmtDate, fmtDateTime } from "../../lib/format";
import { enumLabel } from "../../i18n";

export function NotesEditor({
  id,
  seed,
}: {
  id: string;
  body?: string;
  seed: boolean;
}) {
  const { t } = useI18n();
  const { data, reload } = useOp(() => call("subject.get", { id }), [id]);
  const [text, setText] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => setText(null), [id]);
  useNavigationGuard(text !== null && text !== data?.body);
  if (!data) return null;
  const value = text ?? data.body;
  const dirty = text !== null && text !== data.body;
  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs">{t("subjects.notesHint")}</p>
      <Textarea
        value={value}
        onChange={(e) => setText(e.target.value)}
        readOnly={seed}
        className="notes min-h-[320px] font-[inherit]"
        spellCheck={false}
      />
      {!seed ? (
        <div className="flex justify-end">
          <Button
            size="sm"
            disabled={!dirty || saving}
            onClick={async () => {
              setSaving(true);
              await call("subject.upsert", {
                expectedRevision: data.meta.rev,
                subject: {
                  id,
                  kind: data.meta.kind,
                  displayName: data.meta.displayName,
                  body: value,
                },
              });
              setSaving(false);
              setText(null);
              reload();
            }}
          >
            {t("common.save")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
