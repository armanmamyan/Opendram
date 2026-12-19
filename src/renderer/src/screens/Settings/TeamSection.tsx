import { useI18n } from "@apollo/kit";
import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SectionTitle } from "../../components/bits";
import { useRouter } from "../../lib/router";

/** Invitation to start or join a team workspace from a local vault. */
export function TeamSection() {
  const { t } = useI18n();
  const { navigate } = useRouter();
  return (
    <section id="team" data-tour="team">
      <SectionTitle>{t("workspace.title")}</SectionTitle>
      <p className="text-muted-foreground">{t("workspace.description")}</p>
      <Button variant="outline" onClick={() => navigate("/team")}>
        <Users aria-hidden /> {t("workspace.start")}
      </Button>
    </section>
  );
}
