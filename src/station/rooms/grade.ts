/** The detail grade this page asks for (plan §8 Q4: a dev flag only). Its own module so the episodes can ask without importing the dresser. */
import { pageParam } from '@/input/pageFlags'
import type { DetailGrade } from './types'

/** `?detail=prototype`, else base. */
export function detailGrade(): DetailGrade {
  return pageParam('detail') === 'prototype' ? 'prototype' : 'base'
}
