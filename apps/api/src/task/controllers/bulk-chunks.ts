/** Split statements well below PostgreSQL's 65,535-parameter limit. */
export function chunks<T>(rows: T[], size = 500): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < rows.length; i += size)
    result.push(rows.slice(i, i + size));
  return result;
}
