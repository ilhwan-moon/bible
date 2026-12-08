// 목록의 기간 고르기: '' (전체) · '7' · '30' (최근 며칠) · 'year' (올해)
import { addDays, today } from './plans.js';
import { t } from './store.js';

export const periods = () => [['', t('nlAllTime')], ['7', t('nl7')], ['30', t('nl30')], ['year', t('nlThisYear')]];
export const periodName = p => periods().find(([v]) => v === p)?.[1] || '';
/** 그 기간의 첫 날 'YYYY-MM-DD' (전체면 '') */
export const sinceDay = p => (!p ? '' : p === 'year' ? today().slice(0, 4) + '-01-01' : addDays(today(), 1 - Number(p)));
/** 그 첫 날 0시 (ms, 전체면 0) */
export const sinceMs = p => (p ? new Date(sinceDay(p) + 'T00:00:00').getTime() : 0);
