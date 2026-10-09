import { Link, Section, Text } from "@react-email/components";
import React from "react";
import { resolveEmailLocale } from "./resolve-locale";
import { EmailShell, styles } from "./shell";

void React;

export type NotificationEmailProps = {
  title: string;
  message: string;
  actionUrl?: string | null;
  actionLabel?: string;
  locale?: string | null;
};

const messages = {
  en: {
    preview: "You have a new Inbioprojects notification",
    subtitle: "A notification matched your delivery preferences.",
    footer: "Inbioprojects notification",
    actionLabel: "Open in Inbioprojects",
  },
  de: {
    preview: "Du hast eine neue Inbioprojects-Benachrichtigung",
    subtitle:
      "Eine Benachrichtigung entspricht deinen Zustellungs-Einstellungen.",
    footer: "Inbioprojects-Benachrichtigung",
    actionLabel: "In Inbioprojects oeffnen",
  },
  vi: {
    preview: "Bạn có thông báo mới từ Inbioprojects",
    subtitle: "Một thông báo khớp với tùy chọn nhận thông báo của bạn.",
    footer: "Thông báo Inbioprojects",
    actionLabel: "Mở trong Inbioprojects",
  },
  ja: {
    preview: "Inbioprojects の新しい通知",
    subtitle: "配信設定に一致する通知がありました。",
    footer: "Inbioprojects 通知",
    actionLabel: "Inbioprojects で開く",
  },
  "zh-tw": {
    preview: "你有一則新的 Inbioprojects 通知",
    subtitle: "有一則通知符合你的通知設定。",
    footer: "Inbioprojects 通知",
    actionLabel: "在 Inbioprojects 中開啟",
  },
} as const;

const NotificationEmail = ({
  title,
  message,
  actionUrl,
  actionLabel,
  locale,
}: NotificationEmailProps) => {
  const copy = messages[resolveEmailLocale(locale)];

  return (
    <EmailShell preview={copy.preview} title={title} subtitle={copy.subtitle}>
      <Section>
        <Text style={styles.paragraph}>{message}</Text>
        {actionUrl ? (
          <Link style={styles.button} href={actionUrl}>
            {actionLabel ?? copy.actionLabel}
          </Link>
        ) : null}
        <Section style={styles.divider} />
        <Text style={styles.footer}>{copy.footer}</Text>
      </Section>
    </EmailShell>
  );
};

NotificationEmail.PreviewProps = {
  title: "Task assigned to you",
  message: "You were assigned to Design account notifications.",
  actionUrl: "https://kaneo.app",
} as NotificationEmailProps;

export default NotificationEmail;
