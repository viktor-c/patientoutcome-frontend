declare module 'mailparser' {
  export type MailParserSource = string | Uint8Array | Buffer

  export interface ParsedMail {
    subject?: string | null
    text?: string | null
    html?: string | string[] | null
  }

  export function simpleParser(source?: MailParserSource | null): Promise<ParsedMail>
}
