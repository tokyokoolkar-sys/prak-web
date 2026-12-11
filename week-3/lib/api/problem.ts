// RFC 9457 Problem Details
export function problem(
  status: number,
  title: string,
  extra: { detail?: string; errors?: unknown } = {},
  headers: HeadersInit = {},
) {
  return Response.json(
    { type: "about:blank", title, status, ...extra },
    {
      status,
      headers: { "Content-Type": "application/problem+json", ...headers },
    },
  );
}
