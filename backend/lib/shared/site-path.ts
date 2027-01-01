export const sitePath = (href: string): string =>
  /^\/pricing(?:$|[?#/])/.test(href) ? "/request-access" : href;
