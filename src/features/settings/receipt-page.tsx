import { useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { NoOutletAccess } from "../../components/layout/no-outlet-access.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { Card } from "../../components/ui/card/card.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { useGetOutletReceiptSettings } from "../../lib/api/generated/endpoints.ts";
import type {
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import styles from "./cards.module.css";
import { FieldSkeleton } from "./field-skeleton.tsx";
import { NoOutlet, outletsFailedMessage } from "./no-outlet.tsx";
import { OutletField } from "./outlet-field.tsx";
import { ReceiptForm } from "./receipt-form.tsx";
import { ReceiptSample, type ReceiptTexts } from "./receipt-sample.tsx";
import { SettingNotSaved } from "./setting-not-saved.tsx";
import { SettingsPage } from "./settings-page.tsx";
import { useChosenOutlet } from "./use-chosen-outlet.ts";

const messages = defineMessages({
  title: {
    id: "settings.receipt.title",
    defaultMessage: "Struk dan tiket pesanan",
  },
  description: {
    id: "settings.receipt.description",
    defaultMessage:
      "Diatur per outlet. Tablet memakai perubahan setelah sinkron.",
  },
  loadFailed: {
    id: "settings.receipt.loadFailed",
    defaultMessage: "Pengaturan struk belum bisa dibuka",
  },
  notSaved: {
    id: "settings.receipt.notSaved",
    defaultMessage: "Pengaturan struk belum tersimpan",
  },
  sample: { id: "settings.receipt.sample", defaultMessage: "Contoh struk" },
});

type ReceiptPageProps = {
  session: Session;
  /** Without it the first outlet by name is shown. */
  outletId: string | undefined;
  onOutletChange: (outletId: string) => void;
};

export function ReceiptPage(props: ReceiptPageProps) {
  const { session, outletId } = props;
  const isForeign =
    outletId !== undefined && !session.outletIds.includes(outletId);
  return (
    <SettingsPage session={session} part="receipt">
      {isForeign ? (
        <NoOutletAccess hasOtherOutlets={false} />
      ) : (
        <ReceiptCards {...props} />
      )}
    </SettingsPage>
  );
}

function ReceiptCards({ session, outletId, onOutletChange }: ReceiptPageProps) {
  const intl = useIntl();
  // The outlet is chosen in one card and the sample stands in another, so what
  // the form holds is known here as well.
  const [typed, setTyped] = useState<ReceiptTexts & { outlet: Outlet }>();
  const [failure, setFailure] = useState<{ outlet: Outlet; error: Error }>();
  const { outletList, outlets, outlet, lostOutlet } = useChosenOutlet(
    session,
    outletId,
    typed?.outlet,
  );
  const settings = useGetOutletReceiptSettings(outlet?.id ?? "", {
    query: { enabled: outlet !== undefined },
  });
  const failed = [outletList, settings].find(hasFailed);
  const { titleRef, retry } = useRetry(failed ? [failed] : []);
  const texts =
    typed && typed.outlet.id === outlet?.id ? typed : settings.data?.result;
  const error = failure?.outlet.id === outlet?.id ? failure?.error : undefined;

  return (
    <>
      <PendingStatus
        isPending={
          isLoading(outletList) || (outlet !== undefined && isLoading(settings))
        }
      />
      <div className={`${styles.cards} ${styles.hasSample}`}>
        {(lostOutlet || error) && (
          <div className={styles.banner}>
            <SettingNotSaved
              lostOutlet={lostOutlet}
              error={error ?? null}
              session={session}
              title={intl.formatMessage(messages.notSaved)}
            />
          </div>
        )}
        <Card
          ref={titleRef}
          title={intl.formatMessage(messages.title)}
          description={<FormattedMessage {...messages.description} />}
        >
          {renderContent()}
        </Card>
        {!failed && outlets?.length !== 0 && (
          <Card title={intl.formatMessage(messages.sample)}>
            {texts ? (
              <ReceiptSample {...texts} />
            ) : (
              [180, 120, 200].map((width) => (
                <SkeletonBar key={width} width={width} />
              ))
            )}
          </Card>
        )}
      </div>
    </>
  );

  function renderContent() {
    if (failed) {
      const title =
        failed === outletList ? outletsFailedMessage : messages.loadFailed;
      return (
        <LoadFailed
          title={intl.formatMessage(title)}
          isRetrying={failed.isFetching}
          onRetry={() => void retry()}
        />
      );
    }
    if (outlets?.length === 0) return <NoOutlet />;
    return (
      <>
        <OutletField
          outlets={outlets}
          outlet={outlet}
          expectedCount={session.outletIds.length}
          onChange={onOutletChange}
        />
        {outlet && settings.data ? (
          <ReceiptForm
            key={outlet.id}
            session={session}
            outlet={outlet}
            saved={settings.data.result}
            onTyped={(texts) => setTyped(texts && { ...texts, outlet })}
            onFailure={(error) => setFailure(error && { outlet, error })}
          />
        ) : (
          <>
            <FieldSkeleton />
            <FieldSkeleton />
          </>
        )}
      </>
    );
  }
}
