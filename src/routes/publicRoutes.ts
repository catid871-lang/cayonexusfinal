export function isPublicInvitationPathname(pathname: string): boolean {
  const cleanPath = (pathname || '').split('?')[0].split('#')[0];
  return (
    cleanPath === '/animation-demo' ||
    /^\/i\/[^/]+(?:\/.*)?$/i.test(cleanPath) ||
    /^\/invite\/[^/]+(?:\/.*)?$/i.test(cleanPath) ||
    /^\/invitation\/[^/]+(?:\/.*)?$/i.test(cleanPath)
  );
}
