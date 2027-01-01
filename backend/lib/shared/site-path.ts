export const sitePath = (href: string) =>
  /^\/pricing(?:$|[?#/])/.test(href) ? "/request-access" : href;
