import fs from 'node:fs';
import path from 'node:path';
import type {
  FullConfig,
  FullResult,
  Reporter,
  TestCase,
  TestResult,
} from '@playwright/test/reporter';

type ReporterMode = 'validation' | 'confirmation' | 'regression';

type CaseOutcome = {
  title: string;
  status: TestResult['status'];
  durationMs: number;
  errorMessage?: string;
  screenshotPaths: string[];
};

const JIRA_TAG_RE = /^@([A-Z][A-Z0-9]+-\d+)$/;
const RESERVED_TAGS = new Set(['@health', '@smoke', '@quarantine']);

function getMode(): ReporterMode {
  const raw = (process.env.REPORTER_MODE ?? 'validation').toLowerCase();
  if (raw === 'confirmation' || raw === 'regression') return raw;
  return 'validation';
}

function getJiraConfig(): { baseUrl: string; authHeader: string } | null {
  const rawUrl = process.env.JIRA_URL?.trim();
  const email = process.env.JIRA_EMAIL?.trim();
  const token = process.env.JIRA_TOKEN?.trim();

  if (!rawUrl || !email || !token) return null;

  let baseUrl: string;
  try {
    baseUrl = new URL(rawUrl).origin;
  } catch {
    console.warn(`[jira-reporter] Invalid JIRA_URL: "${rawUrl}" — skipping Jira updates.`);
    return null;
  }

  const credentials = Buffer.from(`${email}:${token}`).toString('base64');
  return { baseUrl, authHeader: `Basic ${credentials}` };
}

function extractIssueKeys(test: TestCase): string[] {
  const keys = new Set<string>();
  for (const tag of test.tags) {
    if (RESERVED_TAGS.has(tag.toLowerCase())) continue;
    const match = JIRA_TAG_RE.exec(tag);
    if (match) keys.add(match[1]);
  }
  return [...keys];
}

function stripAnsi(text: string): string {
  return text.replace(/\u001b\[[0-9;]*m/g, '');
}

function statusIcon(status: TestResult['status']): string {
  if (status === 'passed') return '✅';
  if (status === 'skipped') return '⏭️';
  return '❌';
}

function buildAdfComment(
  header: string,
  mode: ReporterMode,
  outcomes: CaseOutcome[],
  uploadedFiles: string[],
) {
  const passed = outcomes.filter((o) => o.status === 'passed').length;
  const total = outcomes.length;
  const totalSec = (outcomes.reduce((sum, o) => sum + o.durationMs, 0) / 1000).toFixed(1);

  const listItems = outcomes.map((o) => {
    const line = `${statusIcon(o.status)} ${o.title} (${(o.durationMs / 1000).toFixed(1)}s)`;
    const itemContent: Record<string, unknown>[] = [
      { type: 'paragraph', content: [{ type: 'text', text: line }] },
    ];
    if (o.errorMessage) {
      itemContent.push({
        type: 'codeBlock',
        attrs: { language: 'text' },
        content: [{ type: 'text', text: o.errorMessage.slice(0, 1200) }],
      });
    }
    return { type: 'listItem', content: itemContent };
  });

  const content: Record<string, unknown>[] = [
    {
      type: 'heading',
      attrs: { level: 3 },
      content: [{ type: 'text', text: header }],
    },
    {
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: `Mode: ${mode} · Passed: ${passed}/${total} · Duration: ${totalSec}s`,
        },
      ],
    },
    {
      type: 'bulletList',
      content: listItems,
    },
  ];

  if (uploadedFiles.length > 0) {
    content.push({
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: `Screenshots attached: ${uploadedFiles.join(', ')}`,
          marks: [{ type: 'em' }],
        },
      ],
    });
  }

  return {
    body: {
      type: 'doc',
      version: 1,
      content,
    },
  };
}

class JiraReporter implements Reporter {
  private readonly mode: ReporterMode = getMode();
  private readonly config = getJiraConfig();
  private readonly byIssue = new Map<string, CaseOutcome[]>();

  onBegin(_config: FullConfig): void {
    if (this.mode === 'regression') return;
    if (!this.config) {
      // Quiet by design when credentials are absent so local runs work seamlessly.
      return;
    }
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    if (!this.config || this.mode === 'regression') return;

    const issueKeys = extractIssueKeys(test);
    if (issueKeys.length === 0) return;

    const screenshotPaths = result.attachments
      .filter((a) => a.path && a.contentType.startsWith('image/'))
      .map((a) => a.path as string);

    const errorMessage = result.error?.message
      ? stripAnsi(result.error.message).trim()
      : undefined;

    const outcome: CaseOutcome = {
      title: test.title,
      status: result.status,
      durationMs: result.duration,
      errorMessage,
      screenshotPaths,
    };

    for (const key of issueKeys) {
      const list = this.byIssue.get(key) ?? [];
      list.push(outcome);
      this.byIssue.set(key, list);
    }
  }

  async onEnd(_result: FullResult): Promise<void> {
    if (!this.config || this.mode === 'regression' || this.byIssue.size === 0) {
      return;
    }

    for (const [issueKey, outcomes] of this.byIssue.entries()) {
      await this.reportIssue(issueKey, outcomes);
    }
  }

  private async reportIssue(issueKey: string, outcomes: CaseOutcome[]): Promise<void> {
    if (!this.config) return;

    const allPassed = outcomes.every((o) => o.status === 'passed');
    const header = !allPassed
      ? '[QA Failed] 🤖'
      : this.mode === 'confirmation'
        ? '[QA Passed] 🤖'
        : '[QA Validated] 🤖';

    const uploadedFiles: string[] = [];
    const shouldUploadScreenshots = !allPassed || this.mode === 'validation';

    if (shouldUploadScreenshots) {
      const uniquePaths = [...new Set(outcomes.flatMap((o) => o.screenshotPaths))];
      for (const filePath of uniquePaths) {
        const uploaded = await this.uploadAttachment(issueKey, filePath);
        if (uploaded) uploadedFiles.push(uploaded);
      }
    }

    const payload = buildAdfComment(header, this.mode, outcomes, uploadedFiles);
    const url = `${this.config.baseUrl}/rest/api/3/issue/${encodeURIComponent(issueKey)}/comment`;

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: this.config.authHeader,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        console.warn(
          `[jira-reporter] Failed to comment on ${issueKey} (HTTP ${res.status}): ${text.slice(0, 300)}`,
        );
        return;
      }

      console.log(`[jira-reporter] Posted "${header}" on ${issueKey}`);
    } catch (err) {
      console.warn(`[jira-reporter] Network error commenting on ${issueKey}:`, err);
    }
  }

  private async uploadAttachment(issueKey: string, filePath: string): Promise<string | null> {
    if (!this.config || !fs.existsSync(filePath)) return null;

    const fileName = path.basename(filePath);
    const bytes = fs.readFileSync(filePath);
    const form = new FormData();
    form.append('file', new Blob([bytes], { type: 'image/png' }), fileName);

    const url = `${this.config.baseUrl}/rest/api/3/issue/${encodeURIComponent(issueKey)}/attachments`;

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: this.config.authHeader,
          'X-Atlassian-Token': 'no-check',
        },
        body: form,
      });

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        console.warn(
          `[jira-reporter] Failed to upload ${fileName} to ${issueKey} (HTTP ${res.status}): ${text.slice(0, 200)}`,
        );
        return null;
      }

      return fileName;
    } catch (err) {
      console.warn(`[jira-reporter] Network error uploading ${fileName} to ${issueKey}:`, err);
      return null;
    }
  }
}

export default JiraReporter;
