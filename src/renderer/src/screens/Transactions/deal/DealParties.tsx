import { useI18n } from "@apollo/kit";
import type { SubjectListItem } from "@apollo/engine";
import { Input, SelectField, SelectOption } from "../../../components/controls";
import { KycGateNotice } from "../../../components/kyc";
import { useRouter } from "../../../lib/router";
import { TxSection } from "../form/TxSection";
import { CustomerPicker } from "./CustomerPicker";
import { DealField } from "./DealField";
import { fieldA11y, type DealFormApi, type OperatorMode } from "./deal-form";

/** Step 1: who acts for the desk and who the customer is. */
export function DealParties({
  api,
  subjects,
  operatorMode,
  operatorOptions,
  onOperatorPick,
  kycLocked,
  onCreateCustomer,
}: {
  api: DealFormApi;
  subjects: SubjectListItem[];
  operatorMode: OperatorMode;
  /** Workspace members to pick from ("pick" mode). */
  operatorOptions: { id: string; name: string }[];
  onOperatorPick: (id: string) => void;
  kycLocked: boolean;
  onCreateCustomer: () => void;
}) {
  const { t } = useI18n();
  const { navigate } = useRouter();
  const { f, set, errFor } = api;
  const customer = subjects.find((s) => s.id === f.customerId);
  const opErr = errFor("deal.operator.name");
  return (
    <TxSection
      step={1}
      title={t("deal.section.parties")}
      hint={t("deal.section.partiesHint")}
      tourId="tx-kyc-gate"
    >
      <DealField
        label={t("deal.operator")}
        path="deal.operator.name"
        error={opErr}
        className="col-span-2"
      >
        {operatorMode === "pick" ? (
          <SelectField
            {...fieldA11y("deal.operator.name", opErr)}
            value={f.operatorId ?? ""}
            onValueChange={onOperatorPick}
            disabled={operatorOptions.length === 0}
            className="h-8 w-full"
          >
            {operatorOptions.map((o) => (
              <SelectOption key={o.id} value={o.id}>
                {o.name}
              </SelectOption>
            ))}
          </SelectField>
        ) : (
          <Input
            {...fieldA11y("deal.operator.name", opErr)}
            value={f.operatorName}
            readOnly={operatorMode === "fixed"}
            onChange={(e) => set("operatorName", e.target.value)}
            className="h-8"
            autoComplete="name"
          />
        )}
      </DealField>
      <DealField
        label={t("deal.customer")}
        path="customer"
        error={errFor("customer")}
        className="col-span-2"
      >
        <CustomerPicker
          subjects={subjects}
          value={f.customerId}
          onChange={(id) => set("customerId", id)}
          onCreate={onCreateCustomer}
          error={errFor("customer")}
        />
      </DealField>
      {kycLocked && customer ? (
        <div className="col-span-full">
          <KycGateNotice
            subject={customer}
            onOpenUser={() => navigate(`/subjects/${customer.id}`)}
          />
        </div>
      ) : null}
    </TxSection>
  );
}
