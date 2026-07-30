import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import { renderMailTemplate } from './mail.templates';

interface SendMailOptions {
  to: string;
  subject: string;
  heading: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
}

/**
 * Transactional email via Resend. When RESEND_API_KEY is missing (local dev),
 * emails are logged instead of sent so auth flows remain testable.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly resend: Resend | null;
  private readonly from: string;
  private readonly webUrl: string;

  constructor(config: ConfigService) {
    const apiKey = config.get<string>('mail.resendApiKey');
    this.resend = apiKey ? new Resend(apiKey) : null;
    this.from = config.getOrThrow<string>('mail.from');
    this.webUrl = config.getOrThrow<string>('app.webUrl');
  }

  private async send(options: SendMailOptions): Promise<void> {
    const html = renderMailTemplate(options);
    if (!this.resend) {
      this.logger.log(`[mail:dev] to=${options.to} subject="${options.subject}" cta=${options.ctaUrl ?? '-'}`);
      return;
    }
    try {
      await this.resend.emails.send({
        from: this.from,
        to: options.to,
        subject: options.subject,
        html,
      });
    } catch (err) {
      this.logger.error(`Failed to send email to ${options.to}: ${(err as Error).message}`);
    }
  }

  async sendVerificationEmail(to: string, name: string, token: string): Promise<void> {
    await this.send({
      to,
      subject: 'Verify your DevFlow AI email',
      heading: `Welcome to DevFlow AI, ${name}!`,
      body: 'Confirm your email address to unlock your workspace. This link expires in 24 hours.',
      ctaLabel: 'Verify email',
      ctaUrl: `${this.webUrl}/verify-email?token=${token}`,
    });
  }

  async sendPasswordResetEmail(to: string, name: string, token: string): Promise<void> {
    await this.send({
      to,
      subject: 'Reset your DevFlow AI password',
      heading: `Hi ${name},`,
      body: 'We received a request to reset your password. If this was not you, you can safely ignore this email. The link expires in 30 minutes.',
      ctaLabel: 'Reset password',
      ctaUrl: `${this.webUrl}/reset-password?token=${token}`,
    });
  }

  async sendProjectInviteEmail(
    to: string,
    inviterName: string,
    projectName: string,
    token: string,
  ): Promise<void> {
    await this.send({
      to,
      subject: `${inviterName} invited you to ${projectName} on DevFlow AI`,
      heading: 'You have been invited!',
      body: `${inviterName} invited you to collaborate on <strong>${projectName}</strong>. Accept the invitation to join the project.`,
      ctaLabel: 'Accept invitation',
      ctaUrl: `${this.webUrl}/invitations/${token}`,
    });
  }
}
