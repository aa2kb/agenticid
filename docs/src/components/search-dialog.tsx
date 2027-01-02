"use client";
import { useStaticSearch } from "fumadocs-core/search/client";
import {
  SearchDialog,
  SearchDialogClose,
  SearchDialogContent,
  SearchDialogHeader,
  SearchDialogIcon,
  SearchDialogInput,
  SearchDialogList,
  SearchDialogOverlay,
} from "fumadocs-ui/components/dialog/search";
import type { SharedProps } from "fumadocs-ui/components/dialog/search";
import { useI18n } from "fumadocs-ui/contexts/i18n";
import type { ReactElement } from "react";

/** The stock search window over the search index that the build writes. */
export function DocsSearchDialog(props: SharedProps): ReactElement {
  const { locale } = useI18n(); // (optional) for i18n
  const search = useStaticSearch({
    // The site lives under /docs (next.config.ts basePath); fumadocs-core does not add it.
    from: "/docs/api/search",
    ...(locale ? { locale } : {}),
  });

  return (
    <SearchDialog {...search} {...props}>
      <SearchDialogOverlay />
      <SearchDialogContent>
        <SearchDialogHeader>
          <SearchDialogIcon />
          <SearchDialogInput />
          <SearchDialogClose />
        </SearchDialogHeader>
        <SearchDialogList />
      </SearchDialogContent>
    </SearchDialog>
  );
}
