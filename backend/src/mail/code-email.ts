import { CODE_TTL_MS, type CodePurpose } from '../accounts/verification-code.ts';

export interface CodeEmail {
  subject: string;
  text: string;
}

const MINUTES = CODE_TTL_MS / 60_000;

const TEMPLATES: Record<CodePurpose, { subject: string; intro: string; ignore: string }> = {
  email_verify: {
    subject: 'Kod weryfikacyjny TheGoodPlanner',
    intro: 'Twój kod do potwierdzenia adresu e-mail w TheGoodPlanner:',
    ignore: 'Jeśli nie zakładasz konta w TheGoodPlanner, zignoruj tę wiadomość.',
  },
  password_reset: {
    subject: 'Kod do zmiany hasła w TheGoodPlanner',
    intro: 'Twój kod do zmiany hasła w TheGoodPlanner:',
    ignore: 'Jeśli nie prosisz o zmianę hasła, zignoruj tę wiadomość. Twoje hasło pozostanie bez zmian.',
  },
};

export function buildCodeEmail(purpose: CodePurpose, code: string): CodeEmail {
  const template = TEMPLATES[purpose];
  return {
    subject: template.subject,
    text: [
      template.intro,
      '',
      code,
      '',
      `Kod jest ważny przez ${MINUTES} minut. Wpisz go w aplikacji.`,
      template.ignore,
    ].join('\n'),
  };
}
