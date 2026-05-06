export type CrudOp = 'create' | 'get' | 'update' | 'delete';

export type ErrorCode = 'VALIDATION' | 'NOT_FOUND' | 'CONFLICT' | 'INTERNAL';

export interface CrudRequestBody {
  op: CrudOp;
  type: string;
  id?: string;
  attrs?: Record<string, unknown>;
}

export type CrudResultBody =
  | { id: string; type: string; attrs: Record<string, unknown> }
  | { deleted: true; id: string; type: string };

export type CrudSuccessResponse = {
  ok: true;
  result: CrudResultBody;
};

export type CrudErrorResponse = {
  ok: false;
  error: { code: ErrorCode; message: string };
};

export type CrudResponse = CrudSuccessResponse | CrudErrorResponse;
