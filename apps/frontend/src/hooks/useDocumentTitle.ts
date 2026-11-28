import { useEffect } from 'react';

const BASE_TITLE = 'JOB SEEKER';

export function useDocumentTitle(pageTitle?: string): void {
  useEffect(() => {
    document.title = pageTitle
      ? `${pageTitle} | ${BASE_TITLE}`
      : `${BASE_TITLE} — Internship & Job Portal`;
  }, [pageTitle]);
}
