import type { ErrorCode } from '@skat/engine';
import type {
  FastifyBaseLogger,
  FastifyInstance,
  FastifySchemaCompiler,
  FastifySerializerCompiler,
  FastifyTypeProvider,
  RawReplyDefaultExpression,
  RawRequestDefaultExpression,
  RawServerDefault,
} from 'fastify';
import { apiError } from '@skat/api';
import type { z } from 'zod';

declare module 'fastify' {
  interface FastifyContextConfig {
    /** status and error code sent when the request fails schema validation (default 400 invalid_input) */
    invalid?: { status?: number; code: ErrorCode };
  }
}

export interface ZodTypeProvider extends FastifyTypeProvider {
  validator: this['schema'] extends z.ZodType ? z.output<this['schema']> : unknown;
  serializer: this['schema'] extends z.ZodType ? z.input<this['schema']> : unknown;
}

export type App = FastifyInstance<
  RawServerDefault,
  RawRequestDefaultExpression,
  RawReplyDefaultExpression,
  FastifyBaseLogger,
  ZodTypeProvider
>;

export const validatorCompiler: FastifySchemaCompiler<z.ZodType> =
  ({ schema }) =>
  (data) => {
    const r = schema.safeParse(data);
    return r.success ? { value: r.data } : { error: r.error };
  };

// parsing strips fields the response schema does not list, so internal columns never leak
export const serializerCompiler: FastifySerializerCompiler<z.ZodType> =
  ({ schema }) =>
  (data) =>
    JSON.stringify(schema.parse(data));

/** response schemas of a route: its success body plus the shared error body */
export const responds = <T extends z.ZodType>(ok: T) => ({ 200: ok, '4xx': apiError });
