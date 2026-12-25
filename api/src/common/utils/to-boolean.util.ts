import type { TransformFnParams } from 'class-transformer';

// query params are strings; '' means not set
export const toBoolean = ({ value }: TransformFnParams): unknown => {
  if (value === '') return undefined;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
};
