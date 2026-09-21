// Minimal host declaration for offline TypeScript checks. The deployed host is Deno.
declare const Deno: {
  env: { get(name: string): string | undefined }
  serve(handler: (request: Request) => Promise<Response>): void
}
