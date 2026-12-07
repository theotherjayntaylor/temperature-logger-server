import { useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'

// A patch value of null, undefined, '' or [] deletes that key; an array is
// joined with commas (this app's convention for multi-value params like
// `sensors`); anything else is set as-is. A key left out of the patch is
// untouched, so callers only name what they're actually changing.
export type UrlParamPatch = Record<string, string | string[] | null | undefined>

function applyPatch(params: URLSearchParams, patch: UrlParamPatch) {
  for (const [key, value] of Object.entries(patch)) {
    if (value == null || value === '' || (Array.isArray(value) && value.length === 0)) {
      params.delete(key)
    } else if (Array.isArray(value)) {
      params.set(key, value.join(','))
    } else {
      params.set(key, value)
    }
  }
}

// Thin wrapper around useSearchParams that cuts the repeated "copy prev
// params, set/delete a few keys, replace" boilerplate every page that keeps
// its filters in the URL was writing by hand.
export function useUrlParams() {
  const [searchParams, setSearchParams] = useSearchParams()

  const updateParams = useCallback(
    (patch: UrlParamPatch) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          applyPatch(next, patch)
          return next
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  return [searchParams, updateParams] as const
}
