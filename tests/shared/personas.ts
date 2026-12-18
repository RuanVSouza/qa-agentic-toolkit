// personas.ts — the six SauceDemo accounts, and what each one is good for.
// The password is shared across all of them (SAUCE_PASSWORD in .env).

export const PERSONAS = {
  standard_user: 'Control — the behavior everything else is compared against',
  problem_user: 'Deliberate UI defects: broken images, sorting, form fields',
  performance_glitch_user: 'Latency — surfaces missing waits and racy assertions',
  error_user: 'Deliberate failures partway through flows',
  visual_user: 'Layout defects',
  locked_out_user: 'Rejected at login with an error banner',
} as const;

export type Persona = keyof typeof PERSONAS;

export function password(): string {
  const value = process.env.SAUCE_PASSWORD;
  if (!value) {
    throw new Error('SAUCE_PASSWORD is not set — copy .env.example to .env');
  }
  return value;
}
