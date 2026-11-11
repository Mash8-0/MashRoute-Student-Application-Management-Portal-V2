import { Fragment } from 'react';
import { cn } from '../../lib/utils';
import { amountOnly, money } from './format';

// Comparable amounts are right-aligned by their container and use tabular numerals so digits line up in columns.
export function Amount({ value, currency, className }) {
  return <span className={cn('financial-value whitespace-nowrap tabular-nums', className)}>{money(value, currency)}</span>;
}

// Headline figure: currency code small, digits large, proportional figures (it stands alone, it is not in a column).
// Long balances wrap only between thousands groups so a number is never cut mid-digit.
export function HeroAmount({ value, currency, className, codeClassName }) {
  const groups = amountOnly(value).split(',');
  return <span aria-label={money(value, currency)} className={cn('block min-w-0', className)}>
    <span aria-hidden="true" className="block">
      <span className={cn('mr-2 align-baseline text-[0.42em] font-semibold tracking-[0.14em]', codeClassName)}>{currency}</span>
      {groups.map((group, index) => <Fragment key={index}>{index > 0 && <wbr />}<span className="whitespace-nowrap">{group}{index < groups.length - 1 ? ',' : ''}</span></Fragment>)}
    </span>
  </span>;
}
