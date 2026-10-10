import { marked, type Token } from 'marked';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&#x([0-9a-fA-F]+);?/gi, (_, hex: string) => {
      try {
        return String.fromCodePoint(parseInt(hex, 16));
      } catch {
        return '';
      }
    })
    .replace(/&#([0-9]+);?/g, (_, dec: string) => {
      try {
        return String.fromCodePoint(parseInt(dec, 10));
      } catch {
        return '';
      }
    })
    .replace(/&colon;/gi, ':')
    .replace(/&tab;/gi, '\t')
    .replace(/&newline;/gi, '\n')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&');
}

function isDangerousUri(rawUri: string): boolean {
  let cleaned = rawUri.trim().replace(/^<|>$/g, '');
  cleaned = decodeHtmlEntities(decodeHtmlEntities(cleaned));
  // eslint-disable-next-line no-control-regex
  const stripped = cleaned.replace(/[\u0000-\u0020\u007F-\u009F\s]+/g, '');

  if (
    stripped.startsWith('/') ||
    stripped.startsWith('#') ||
    stripped.startsWith('./') ||
    stripped.startsWith('../')
  ) {
    return false;
  }

  const protocolMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/i.exec(stripped);
  if (protocolMatch?.[1]) {
    const protocol = `${protocolMatch[1].toLowerCase()}:`;
    return !ALLOWED_PROTOCOLS.has(protocol);
  }

  return false;
}

export function isValidMarkdownBody(body: string): boolean {
  try {
    const tokens = marked.lexer(body);
    let isValid = true;

    void marked.walkTokens(tokens, (token: Token) => {
      if (!isValid) return;

      // Từ chối bất kỳ raw HTML block, inline tag, hoặc HTML comment nào
      if (token.type === 'html') {
        isValid = false;
        return;
      }

      // Kiểm tra URL trong link, image hoặc ref def
      if ('href' in token && typeof token.href === 'string') {
        if (isDangerousUri(token.href)) {
          isValid = false;
          return;
        }
      }
    });

    return isValid;
  } catch {
    return false;
  }
}

export const WORDS_PER_MINUTE = 200;

export function calculateReadingTimeMinutes(body: string): number {
  const words = body.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 1;
  return Math.max(1, Math.ceil(words.length / WORDS_PER_MINUTE));
}

export const CreateStorySchema = z
  .object({
    title: z.string().trim().min(1, 'Tiêu đề câu chuyện không được để trống').max(255),
    slug: z
      .string()
      .trim()
      .min(1)
      .max(255)
      .regex(
        /^[a-z0-9]+(-[a-z0-9]+)*$/,
        'Slug chỉ bao gồm chữ thường không dấu, số và dấu gạch nối',
      ),
    excerpt: z.string().trim().min(1, 'Đoạn trích tóm tắt không được để trống').max(500),
    body: z
      .string()
      .trim()
      .min(1, 'Nội dung câu chuyện không được để trống')
      .refine(isValidMarkdownBody, {
        message:
          'Nội dung chỉ hỗ trợ định dạng Markdown an toàn, không chứa mã HTML hoặc URI nguy hiểm',
      }),
    coverAssetId: z.string().uuid('ID ảnh bìa phải là UUID hợp lệ'),
    vendorSlug: z.string().trim().min(1).nullable().optional(),
    provinceCode: z.string().trim().min(1).nullable().optional(),
    isFeatured: z.boolean().default(false),
    featuredSortOrder: z.number().int().min(0).default(0),
  })
  .strict();

export class CreateStoryDto extends createZodDto(CreateStorySchema) {}
